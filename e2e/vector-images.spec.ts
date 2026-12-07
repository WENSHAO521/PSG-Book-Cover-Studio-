import { expect, test, type Page } from '@playwright/test';
import { PDFDocument } from 'pdf-lib';
import { mkdirSync } from 'node:fs';
import { confirmIsbns, newBook } from './helpers';
import { pdfRasters } from '../src/ui/pdfImages';

/**
 * 向量圖：SVG 匯入後經安全過濾、保持向量；交印 PDF 裡不出現點陣化的 SVG；
 * 圖片類型、印廠要求與印前圖片報告；非破壞性替換可還原。
 */
const dir = process.env.PROOF_DIR;
const shot = async (page: Page, name: string) => {
  if (!dir) return;
  mkdirSync(dir, { recursive: true });
  await page.screenshot({ path: `${dir}/${name}.png`, fullPage: false });
};

// 2:1 的向量示意圖，含一段腳本（應被移除）
const SVG = `<svg xmlns="http://www.w3.org/2000/svg" width="400" height="200" viewBox="0 0 400 200" onload="window.__pwned=1">
<script>window.__pwned = 1</script>
<rect x="4" y="4" width="392" height="192" fill="none" stroke="#123" stroke-width="3"/>
<path d="M20 180 L120 60 L220 140 L380 30" fill="none" stroke="#c33" stroke-width="5"/>
<text x="200" y="110" font-size="28" text-anchor="middle">示意圖</text>
</svg>`;

test('SVG 保持向量：安全過濾、類型、印前報告、交印 PDF 核對與非破壞性替換', async ({ page }) => {
  test.setTimeout(300_000);
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  const id = await newBook(page);
  await confirmIsbns(page, id);
  await page.goto(`/#/p/${id}/manuscript/text`);
  // 3:1 的照片（點陣），尺寸與 SVG 比例不同，方便在 PDF 裡分辨
  const png = await page.evaluate(() => {
    const c = document.createElement('canvas');
    c.width = 900; c.height = 300;
    const g = c.getContext('2d')!;
    const grad = g.createLinearGradient(0, 0, 900, 300);
    grad.addColorStop(0, '#2a6'); grad.addColorStop(1, '#c52');
    g.fillStyle = grad; g.fillRect(0, 0, 900, 300);
    return c.toDataURL('image/png').split(',')[1]!;
  });
  const md = '# 第一章 圖例\n\n向量圖如下。\n\n![示意圖](diagram.svg){width=80%}\n\n照片如下。\n\n![照片](photo.png){width=50%}\n';
  await page.locator('input[type="file"][multiple]').first().setInputFiles([
    { name: 'ch1.md', mimeType: 'text/markdown', buffer: Buffer.from(md) },
    { name: 'diagram.svg', mimeType: 'image/svg+xml', buffer: Buffer.from(SVG) },
    { name: 'photo.png', mimeType: 'image/png', buffer: Buffer.from(png, 'base64') },
  ]);
  await page.getByRole('dialog', { name: '確認書稿結構' }).getByRole('button', { name: /^匯入 1 章/ }).click();

  await page.goto(`/#/p/${id}/manuscript/images`);
  const svgItem = page.locator('.img-item', { has: page.locator('input[value="diagram.svg"]') });
  await expect(svgItem.getByText('向量圖（SVG）')).toBeVisible();
  await expect(svgItem.getByText('向量 · 不受解析度限制')).toBeVisible();
  await expect(svgItem.getByText(/已移除：.*腳本/)).toBeVisible();
  const photoItem = page.locator('.img-item', { has: page.locator('input[value="photo.png"]') });
  await expect(photoItem.getByLabel('photo.png的類型')).toHaveValue('auto');
  await expect(page.getByRole('status').filter({ hasText: '向量圖 1 張保持向量' })).toBeVisible({ timeout: 30_000 });
  // 向量圖放大檢視
  await svgItem.getByText('放大檢視').click();
  await svgItem.getByRole('radio', { name: '400%' }).click();
  expect(await page.evaluate(() => (window as unknown as { __pwned?: number }).__pwned)).toBeUndefined();
  await shot(page, 'v1-圖片庫與印前報告');

  // 照片改成掃描稿、印廠改精印：要求跟著變
  await photoItem.getByLabel('photo.png的類型').selectOption('scan');
  await page.getByRole('radio', { name: '精印／畫冊' }).click();
  await expect(page.locator('.img-report-table tr', { hasText: 'photo.png' })).toContainText('600 ppi');
  await expect(page.getByLabel('掃描稿最低 ppi')).toHaveValue('600');
  await shot(page, 'v2-印廠要求與掃描稿');

  // 非破壞性替換：換成另一張 SVG，名稱與引用不變，可還原
  await photoItem.getByLabel('替換photo.png').setInputFiles({ name: 'other.svg', mimeType: 'image/svg+xml', buffer: Buffer.from(SVG.replace('#c33', '#36c')) });
  await expect(photoItem.getByText('向量圖（SVG）')).toBeVisible();
  await expect(photoItem.locator('input[value="photo.png"]')).toBeVisible();
  await photoItem.getByRole('button', { name: '還原上一版' }).click();
  await expect(photoItem.getByLabel('photo.png的類型')).toHaveValue('scan');

  // 預覽：SVG 以 data:image/svg+xml 放在版面上
  await page.goto(`/#/p/${id}/layout/design`);
  const stage = page.locator('.pv-stage');
  await expect(stage.locator('img[src^="data:image/svg+xml"]').first()).toBeAttached({ timeout: 120_000 });

  // 交印 PDF：SVG 不得被點陣化
  await page.getByRole('button', { name: '輸出正文', exact: true }).click();
  await page.evaluate(() => { window.print = () => { document.body.dataset.proofPrint = 'ready'; }; });
  await page.getByRole('button', { name: '列印為 PDF', exact: true }).click();
  await expect(page.locator('body')).toHaveAttribute('data-proof-print', 'ready', { timeout: 120_000 });
  const raw = await page.pdf({ printBackground: true, preferCSSPageSize: true });
  await page.evaluate(() => { delete document.body.dataset.proofPrint; window.dispatchEvent(new Event('afterprint')); });
  const doc = await PDFDocument.load(raw);
  const rasters = await pdfRasters(doc);
  // 照片原尺寸放進 PDF；沒有任何 2:1 的點陣圖（那會是被點陣化的 SVG）
  expect(rasters.some((r) => r.width === 900 && r.height === 300)).toBe(true);
  expect(rasters.filter((r) => Math.abs(r.width / r.height - 2) < 0.03)).toEqual([]);

  // 交印第二步：把 PDF 拖回來，顯示圖片核對
  await page.getByRole('button', { name: '輸出正文', exact: true }).click();
  const download = page.waitForEvent('download');
  await page.locator('.pdf-finish input[type="file"]').setInputFiles({ name: 'book.pdf', mimeType: 'application/pdf', buffer: Buffer.from(raw) });
  await download;
  const summary = page.getByRole('status', { name: 'PDF 圖片核對' });
  await expect(summary).toContainText('在 PDF 裡保持向量');
  await expect(summary).toContainText('900 × 300');
  await shot(page, 'v3-交印PDF圖片核對');

  // 儲存恢復：SVG 仍是向量
  await page.reload();
  await page.goto(`/#/p/${id}/manuscript/images`);
  await expect(page.locator('.img-item', { has: page.locator('input[value="diagram.svg"]') }).getByText('向量圖（SVG）')).toBeVisible();
  expect(errors).toEqual([]);
});
