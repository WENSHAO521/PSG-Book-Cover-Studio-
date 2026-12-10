import { expect, test, type Page } from '@playwright/test';
import JSZip from 'jszip';
import { copyFileSync, readFileSync } from 'node:fs';
import { confirmIsbns, newBook } from './helpers';

/**
 * 電子書圖片：正文引用的點陣圖與 SVG 都要打包進可重排與固定版式 EPUB，
 * 預覽裡實際顯示（不是破圖），固定版式可以正式下載。
 */
const SVG = '<svg xmlns="http://www.w3.org/2000/svg" width="400" height="200" viewBox="0 0 400 200"><rect x="4" y="4" width="392" height="192" fill="#cde" stroke="#123" stroke-width="3"/></svg>';

const loadedImages = async (page: Page, title: string) => page.frameLocator(`iframe[title="${title}"]`).locator('img').evaluateAll((imgs) => imgs.map((img) => {
  const el = img as HTMLImageElement;
  return { complete: el.complete, width: el.naturalWidth, src: el.src.slice(0, 22) };
}));

test('EPUB 圖片：正文點陣圖與 SVG 進可重排與固定版式套件，預覽可見，固定版式可下載', async ({ page }) => {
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
  expect(opf).toMatch(/href="images\/img-\d+\.svg" media-type="image\/svg\+xml"/);
  expect(opf).toMatch(/href="images\/img-\d+\.(?:png|jpg)" media-type="image\/(?:png|jpeg)"/);

  // 固定版式：含 SVG 也能打包、預覽並正式下載
  await epub.getByRole('button', { name: '預覽固定版式', exact: true }).click();
  await expect(epub.getByText(/已從固定版式 EPUB 讀取頁面/)).toBeVisible({ timeout: 200_000 });
  const pages = epub.getByLabel('預覽頁面');
  const label = await pages.locator('option').evaluateAll((opts) => opts.map((o) => o.textContent ?? ''));
  const [fixed] = await Promise.all([page.waitForEvent('download'), epub.getByRole('button', { name: '下載固定版式 EPUB' }).click()]);
  // 無頭瀏覽器回報的中文檔名會變成「download」，改由狀態訊息核對檔名
  await expect(epub.getByText(/已下載 .*_固定版式\.epub/)).toBeVisible();
  const fixedZip = await JSZip.loadAsync(readFileSync(await fixed.path()));
  const fixedOpf = await fixedZip.file('OEBPS/content.opf')!.async('string');
  expect(fixedOpf).toContain('<meta property="rendition:layout">pre-paginated</meta>');
  expect(fixedOpf).toMatch(/href="images\/leaf-\d+\.svg" media-type="image\/svg\+xml"/);
  expect(fixedOpf).toContain('<dc:publisher>');
  // 找到有圖的那一頁，預覽裡圖片要真的顯示
  const names = Object.keys(fixedZip.files).filter((n) => /text\/p\d+\.xhtml$/.test(n)).sort();
  const withImage = (await Promise.all(names.map(async (n) => (await fixedZip.file(n)!.async('string')).includes('<img')))).indexOf(true);
  expect(withImage).toBeGreaterThanOrEqual(0);
  await pages.selectOption({ label: label[withImage]! });
  await expect.poll(async () => (await loadedImages(page, 'EPUB 固定頁面閱讀預覽')).filter((i) => i.complete && i.width > 0).length, { timeout: 30_000 }).toBeGreaterThan(0);

  if (process.env.EPUB_OUT) {
    copyFileSync(await reflow.path(), `${process.env.EPUB_OUT}/reflow.epub`);
    copyFileSync(await fixed.path(), `${process.env.EPUB_OUT}/fixed.epub`);
  }
});
