import { expect, test, type Page } from '@playwright/test';
import JSZip from 'jszip';
import { copyFileSync, readFileSync } from 'node:fs';
import { confirmIsbns, newBook } from './helpers';

/**
 * 電子書圖片：正文引用的點陣圖與 SVG 都要打包進可重排 EPUB，預覽裡實際顯示（不是破圖）。
 * SVG 轉成高解析度 PNG，因為不少閱讀器以 <img> 載入 SVG 會顯示破圖。固定版式 EPUB 已移除。
 */
const SVG = '<svg xmlns="http://www.w3.org/2000/svg" width="400" height="200" viewBox="0 0 400 200"><rect x="4" y="4" width="392" height="192" fill="#cde" stroke="#123" stroke-width="3"/></svg>';

const loadedImages = async (page: Page, title: string) => page.frameLocator(`iframe[title="${title}"]`).locator('img').evaluateAll((imgs) => imgs.map((img) => {
  const el = img as HTMLImageElement;
  return { complete: el.complete, width: el.naturalWidth, src: el.src.slice(0, 22) };
}));

test('EPUB 圖片：正文點陣圖與 SVG 以 PNG 進可重排套件，預覽可見，不再提供固定版式', async ({ page }) => {
  test.setTimeout(300_000);
  const id = await newBook(page);
  await confirmIsbns(page, id);
  await page.goto(`/#/p/${id}/manuscript/text`);
  const png = await page.evaluate(() => {
    const c = document.createElement('canvas');
    c.width = 900; c.height = 300;
    const g = c.getContext('2d')!;
    g.fillStyle = '#c52'; g.fillRect(0, 0, 900, 300);
    return c.toDataURL('image/png').split(',')[1]!;
  });
  const md = '# 第一章 圖例\n\n向量圖如下。\n\n![示意圖](diagram.svg){width=80%}\n\n照片如下。\n\n![照片](photo.png){width=50%}\n';
  await page.locator('input[type="file"][multiple]').first().setInputFiles([
    { name: 'ch1.md', mimeType: 'text/markdown', buffer: Buffer.from(md) },
    { name: 'diagram.svg', mimeType: 'image/svg+xml', buffer: Buffer.from(SVG) },
    { name: 'photo.png', mimeType: 'image/png', buffer: Buffer.from(png, 'base64') },
  ]);
  await page.getByRole('dialog', { name: '確認書稿結構' }).getByRole('button', { name: /^匯入 1 章/ }).click();
  await page.goto(`/#/p/${id}/layout/design`);
  await page.getByRole('button', { name: '輸出正文', exact: true }).click();
  const epub = page.getByRole('region', { name: 'EPUB 電子書' });

  await epub.getByRole('button', { name: '預覽 EPUB 正文' }).click();
  await expect(epub.getByText(/已從正式 EPUB 讀取正文.*2 張圖/)).toBeVisible({ timeout: 120_000 });
  await expect(epub.getByLabel('預覽章節')).toBeVisible();
  await epub.getByLabel('預覽章節').selectOption({ label: '1. 圖例' });
  await expect.poll(async () => (await loadedImages(page, 'EPUB 正文閱讀預覽')).filter((i) => i.complete && i.width > 0).length, { timeout: 30_000 }).toBe(2);

  const [reflow] = await Promise.all([page.waitForEvent('download'), epub.getByRole('button', { name: '下載 EPUB', exact: true }).click()]);
  const reflowZip = await JSZip.loadAsync(readFileSync(await reflow.path()));
  const opf = await reflowZip.file('OEBPS/content.opf')!.async('string');
  // SVG 轉成 PNG，照片保持點陣（匯入時可能已轉為 JPEG），套件裡不留 SVG 圖片
  expect(opf.match(/href="images\/img-\d+\.(?:png|jpg)" media-type="image\/(?:png|jpeg)"/g)).toHaveLength(2);
  expect(opf).toMatch(/href="images\/img-\d+\.png" media-type="image\/png"/);
  expect(opf).not.toContain('image/svg+xml');
  expect(opf).not.toMatch(/\.svg"/);
  // 400×200 的 SVG 轉成至少 1600 px 寬、比例不變的 PNG
  const sizes = await Promise.all(Object.keys(reflowZip.files).filter((n) => /^OEBPS\/images\/img-\d+\.png$/.test(n)).map(async (n) => {
    const b = await reflowZip.file(n)!.async('uint8array');
    const v = new DataView(b.buffer, b.byteOffset);
    return { w: v.getUint32(16), h: v.getUint32(20) };
  }));
  expect(sizes).toContainEqual({ w: 1600, h: 800 });
  expect(opf).not.toContain('<meta property="rendition:layout">pre-paginated</meta>');
  await expect(epub.getByRole('button', { name: /固定版式/ })).toHaveCount(0);

  if (process.env.EPUB_OUT) {
    copyFileSync(await reflow.path(), `${process.env.EPUB_OUT}/reflow.epub`);
  }
});
