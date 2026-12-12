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

/** 找不到輸出視窗或 EPUB 區塊時，把頁面狀態寫進 CI 記錄（產物下載不到時也能判斷原因）。 */
const logDiagnostics = async (page: Page, pageErrors: string[]) => {
  const state = await page.evaluate(() => ({
    url: location.href,
    sinceLoadMs: Math.round(performance.now()),
    dialogs: [...document.querySelectorAll('dialog')].map((d) => ({
      open: d.open, modal: d.matches(':modal'), label: d.getAttribute('aria-labelledby'),
      title: d.querySelector('h2,h3')?.textContent ?? '', display: getComputedStyle(d).display,
    })),
    epubSections: [...document.querySelectorAll('section[aria-label="EPUB 電子書"]')].length,
    outputButtons: [...document.querySelectorAll('button')].filter((b) => b.textContent?.trim() === '輸出正文').map((b) => ({ disabled: b.disabled, title: b.title })),
    loading: !!document.querySelector('.workspace-loading'),
    rootChildren: document.getElementById('root')?.childElementCount ?? -1,
    text: document.body.innerText.slice(0, 600),
  })).catch((e: unknown) => ({ evaluateFailed: String(e) }));
  console.log(`[epub-images-diag] ${JSON.stringify({ ...state, pageErrors })}`);
  const shot = await page.screenshot({ type: 'jpeg', quality: 35, scale: 'css' }).catch(() => null);
  if (shot) console.log(`[epub-images-diag-thumb] ${shot.toString('base64')}`);
};

test('EPUB 圖片：正文點陣圖與 SVG 以 PNG 進可重排套件，預覽可見，不再提供固定版式', async ({ page }) => {
  test.setTimeout(300_000);
  const pageErrors: string[] = [];
  page.on('pageerror', (e) => pageErrors.push(e.message));
  page.on('console', (m) => { if (m.type() === 'error' || /vite|reload/i.test(m.text())) pageErrors.push(`console.${m.type()}: ${m.text().slice(0, 300)}`); });
  page.on('load', () => pageErrors.push(`load ${new Date().toISOString()} ${page.url()}`));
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
  await expect(page.locator('.toast', { hasText: '已匯入 1 章' })).toBeVisible();
  await page.goto(`/#/p/${id}/layout/design`);
  await expect(page.locator('aside[aria-label="排版設定"]')).toBeVisible();
  const output = page.getByRole('button', { name: '輸出正文', exact: true });
  await expect(output).toBeEnabled({ timeout: 120_000 });
  await output.click();
  const dialog = page.getByRole('dialog', { name: '輸出正文' });
  const epub = dialog.getByRole('region', { name: 'EPUB 電子書' });
  try {
    await expect(dialog).toBeVisible({ timeout: 30_000 });
    await expect(epub.getByRole('button', { name: '預覽 EPUB 正文' })).toBeVisible({ timeout: 30_000 });
  } catch (error) {
    await logDiagnostics(page, pageErrors);
    throw error;
  }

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
