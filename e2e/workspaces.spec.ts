import { expect, test } from '@playwright/test';
import { newBook } from './helpers';

test('七個工作區都能開啟，舊網址導到新工作區', async ({ page }) => {
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  const id = await newBook(page);
  for (const [path, heading] of [
    ['info/book', '出版資訊'], ['manuscript/text', '稿件管理'], ['cover/cover', '封面設計'], ['layout/design', '正文排版'],
    ['check/overview', '品質檢查'], ['deliver/all', '出版交付'],
  ] as const) {
    await page.goto(`/#/p/${id}/${path}`);
    await expect(page.locator('.topbar-ws').first()).toHaveText(heading);
  }
  await page.goto(`/#/layout/${id}/check`);
  await expect(page).toHaveURL(new RegExp(`#/p/${id}/check/interior$`));
  await page.goto(`/#/set/${id}`);
  await expect(page).toHaveURL(new RegExp(`#/p/${id}/info/set$`));
  expect(errors).toEqual([]);
});

test('樣式中心：系列、搜尋、比較與套用母版', async ({ page }) => {
  const id = await newBook(page);
  await page.goto(`/#/p/${id}/layout/design`);
  await page.getByRole('button', { name: /瀏覽全部 6 款母版/ }).click();
  const dialog = page.getByRole('dialog');
  await expect(dialog.locator('.tpl-grid .ip-tpl')).toHaveCount(6);
  await dialog.getByRole('button', { name: /圖像主導/ }).click();
  await expect(dialog.locator('.tpl-grid .ip-tpl')).toHaveCount(1);
  await expect(dialog.locator('.tpl-grid .psg-art').first()).toBeAttached();
  await dialog.getByRole('button', { name: /^全部/ }).click();
  await dialog.getByLabel('搜尋模板').fill('素簡英文');
  await expect(dialog.locator('.tpl-grid .gallery-name')).toHaveText(['素簡英文']);
  await dialog.getByLabel('搜尋模板').fill('');
  await dialog.getByLabel('比較古雅', { exact: true }).check();
  await dialog.getByLabel('比較叢書', { exact: true }).check();
  await expect(dialog.locator('.tpl-compare-table')).toBeVisible();
  await dialog.getByRole('button', { name: '套用古雅' }).click();
  await expect(page.locator('.tpl-current-name')).toContainText('古雅');
});

test('品質檢查與出版交付互相連通', async ({ page }) => {
  const id = await newBook(page);
  await page.goto(`/#/p/${id}/check`);
  await expect(page).toHaveURL(new RegExp(`/check/overview$`));
  await expect(page.locator('.q-row')).not.toHaveCount(0);
  await page.goto(`/#/p/${id}/deliver/all`);
  await page.getByRole('link', { name: '開啟品質檢查' }).click();
  await expect(page).toHaveURL(new RegExp(`/check/overview$`));
  await page.goto(`/#/p/${id}/deliver/all`);
  await page.getByRole('button', { name: '開啟正文輸出' }).click();
  await expect(page).toHaveURL(new RegExp(`/layout/design$`));
});

test('品質檢查不必先開封面畫布，就會在背景量測封面版面', async ({ page }) => {
  const id = await newBook(page);
  await page.goto(`/#/p/${id}/check/overview`);
  const row = page.locator('.q-row', { hasText: '封面版面' });
  await expect(row.locator('.check-badge')).not.toHaveClass(/q-not-run/, { timeout: 20_000 });
  await expect(row).toContainText('文字溢出、安全區與缺字');
  await page.goto(`/#/p/${id}/check/cover`);
  await expect(page.locator('.check-list .check-title', { hasText: '沒有文字溢出' })).toBeAttached({ timeout: 20_000 });
  await page.goto(`/#/p/${id}/deliver/all`);
  // 只剩正文分頁（要先排版）未檢查，封面版面已量完
  await expect(page.locator('.q-banner')).toContainText('1 項還沒檢查', { timeout: 20_000 });
});

test('一鍵交印包：多個 PDF 一次加框並打包下載', async ({ page }) => {
  const { PDFDocument } = await import('pdf-lib');
  const mm = 72 / 25.4;
  const make = async (w: number, h: number, n: number) => {
    const doc = await PDFDocument.create();
    for (let i = 0; i < n; i++) doc.addPage([w * mm, h * mm]);
    return Buffer.from(await doc.save());
  };
  const id = await newBook(page);
  await page.goto(`/#/p/${id}/deliver/all`);
  // 範例書 170 × 240 mm 內文；封面尺寸不符的檔案標為未認出
  const download = page.waitForEvent('download');
  await page.getByLabel('選擇交印 PDF').setInputFiles([
    { name: '內文.pdf', mimeType: 'application/pdf', buffer: await make(170, 240, 3) },
    { name: '雜項.pdf', mimeType: 'application/pdf', buffer: await make(100, 100, 1) },
  ]);
  // 無頭 Chromium 對中文下載檔名一律回報 download，這裡改驗 ZIP 內容
  const { default: JSZip } = await import('jszip');
  const { readFileSync } = await import('node:fs');
  const zip = await JSZip.loadAsync(readFileSync((await (await download).path())!));
  expect(Object.keys(zip.files)).toEqual(expect.arrayContaining(['內文_交印.pdf', '雜項_交印.pdf']));
  expect(Object.keys(zip.files).some((n) => n.endsWith('_印製規格單.txt'))).toBe(true);
  const status = page.locator('.print-package [role=status]');
  await expect(status).toContainText('內文 內文_交印.pdf：3 頁都加上裁切框與出血框');
  await expect(status).toContainText('未認出 雜項_交印.pdf');
});

test('正文輸出可加 3 mm 出血，頁面四周各大 3 mm', async ({ page }) => {
  const { PDFDocument } = await import('pdf-lib');
  const id = await newBook(page);
  await page.goto(`/#/p/${id}/layout/design`);
  await expect(page.getByRole('button', { name: '輸出 PDF', exact: true })).toBeEnabled({ timeout: 60_000 });
  await page.evaluate(() => { window.print = () => { document.body.dataset.bleedPrint = 'ready'; }; });
  await page.getByRole('button', { name: '輸出 PDF', exact: true }).click();
  const dialog = page.getByRole('dialog', { name: '輸出內文 PDF' });
  await dialog.getByLabel('四周加 3 mm 出血').check();
  await expect(dialog).toContainText('176 × 246 mm');
  await dialog.getByRole('button', { name: '列印為 PDF', exact: true }).click();
  await expect(page.locator('body')).toHaveAttribute('data-bleed-print', 'ready', { timeout: 60_000 });
  await expect(page.locator('#print-root .ip-bleed .ip-sheet').first()).toBeAttached();
  // 延伸出血是在螢幕模式下量的，要真的量到頁面尺寸
  await expect(page.locator('#print-root [data-bleed-measured]')).toHaveAttribute('data-bleed-measured', 'yes');
  const sheets = await page.locator('#print-root .ip-sheet').count();
  const pdf = await PDFDocument.load(await page.pdf({ printBackground: true, preferCSSPageSize: true }));
  const { width, height } = pdf.getPage(0).getSize();
  expect(width / (72 / 25.4)).toBeCloseTo(176, 0);
  expect(height / (72 / 25.4)).toBeCloseTo(246, 0);
  expect(pdf.getPageCount()).toBe(sheets);
  await page.evaluate(() => window.dispatchEvent(new Event('afterprint')));
});

test('稿件一鍵轉繁體，可以復原', async ({ page }) => {
  const id = await newBook(page);
  await page.goto(`/#/p/${id}/manuscript/text`);
  await page.getByRole('button', { name: '載入範例內文' }).click();
  await expect(page.locator('.ch-title').first()).toHaveText('前言');
  await expect(page.locator('.ch-title').nth(1)).toHaveText('转化链：一个分析框架');
  await page.getByRole('button', { name: '開始轉換' }).click();
  await expect(page.getByRole('status').filter({ hasText: '已轉成繁體' })).toBeVisible({ timeout: 20_000 });
  await expect(page.locator('.ch-title').nth(1)).toHaveText('轉化鏈：一個分析框架');
  await page.keyboard.press('Control+z');
  await expect(page.locator('.ch-title').nth(1)).toHaveText('转化链：一个分析框架');
});

test('配色可以直接貼色碼改色', async ({ page }) => {
  const id = await newBook(page);
  await page.goto(`/#/p/${id}/cover/style`);
  const hex = page.locator('.color-row .hex-input').first();
  await hex.fill('#123ABC');
  await hex.press('Enter');
  await expect(page.locator('.color-row .swatch').first()).toHaveValue('#123abc');
  // 儲存有防抖，等寫入後再重新整理
  await page.waitForTimeout(800);
  await expect(page.locator('.save-state')).toHaveText('已儲存', { timeout: 15_000 });
  await page.reload();
  await expect(page.locator('.color-row .hex-input').first()).toHaveValue('#123ABC');
});

test('書前可加圖目錄與表目錄', async ({ page }) => {
  const id = await newBook(page);
  await page.goto(`/#/p/${id}/manuscript/text`);
  await page.getByRole('button', { name: '載入範例內文' }).click();
  await page.goto(`/#/p/${id}/layout/pages`);
  await page.getByLabel('圖目錄', { exact: true }).check();
  await page.getByLabel('表目錄', { exact: true }).check();
  const lists = page.locator('.ip-preview .kind-list .ip-ctitle');
  await expect(lists).toHaveText(['图目录', '表目录'], { timeout: 30_000 });
  const fig = page.locator('.ip-preview .ip-page:has(.kind-list) .ip-toc').first();
  await expect(fig).toContainText('样本领域综合转化指数');
  await expect(page.locator('.ip-preview .ip-page:has(.kind-list) .ip-toc')).toHaveCount(2);
});

test('多冊正文一次輸出，再切成每冊一個交印 PDF', async ({ page }) => {
  test.setTimeout(120_000);
  await page.goto('/#/');
  await page.getByRole('button', { name: /新建/ }).first().click();
  await page.getByRole('button', { name: '增加一冊' }).click();
  await page.getByRole('button', { name: '建立並開始編輯' }).click();
  await page.waitForURL(/#\/p\//);
  const id = decodeURIComponent(page.url().split('#/')[1]!.split('/')[1]!);
  await page.goto(`/#/p/${id}/manuscript/text`);
  await page.getByRole('button', { name: '載入範例內文' }).click();
  await page.goto(`/#/p/${id}/layout/design`);
  await expect(page.getByRole('button', { name: '輸出 PDF', exact: true })).toBeEnabled({ timeout: 60_000 });
  await page.evaluate(() => { window.print = () => { document.body.dataset.allPrint = 'ready'; }; });
  await page.getByRole('button', { name: '輸出 PDF', exact: true }).click();
  const dialog = page.getByRole('dialog', { name: '輸出內文 PDF' });
  await dialog.getByLabel('全部 2 冊一次輸出').check();
  await expect(dialog).toContainText('2 冊都排好了', { timeout: 60_000 });
  await dialog.getByRole('button', { name: '列印為 PDF', exact: true }).click();
  await expect(page.locator('body')).toHaveAttribute('data-all-print', 'ready', { timeout: 60_000 });
  const pages = await page.locator('#print-root .ip-page').count();
  const bytes = await page.pdf({ printBackground: true, preferCSSPageSize: true });
  await page.evaluate(() => window.dispatchEvent(new Event('afterprint')));
  // 重新打開對話框做第二步
  await page.getByRole('button', { name: '輸出 PDF', exact: true }).click();
  await dialog.getByLabel('全部 2 冊一次輸出').check();
  await expect(dialog).toContainText('2 冊都排好了', { timeout: 60_000 });
  await dialog.getByLabel('選擇全套 PDF').setInputFiles({ name: 'all.pdf', mimeType: 'application/pdf', buffer: Buffer.from(bytes) });
  await expect(dialog.getByRole('status')).toContainText('切成 2 個檔案', { timeout: 30_000 });
  expect(pages).toBeGreaterThan(4);
});

test('整書預覽從封面翻到封底', async ({ page }) => {
  const id = await newBook(page);
  await page.goto(`/#/p/${id}/manuscript/text`);
  await page.getByRole('button', { name: '載入範例內文' }).click();
  await page.goto(`/#/p/${id}/deliver/all`);
  await page.getByRole('button', { name: '開啟整書預覽' }).click();
  const d = page.getByRole('dialog', { name: '整書預覽' });
  await expect(d.locator('.bp-cover[aria-label="封面"]')).toBeVisible({ timeout: 30_000 });
  await d.getByRole('button', { name: '下一對頁' }).click();
  await expect(d.locator('.bp-leaf .ip-page').first()).toBeVisible();
  await d.locator('.bp-scrub').focus();
  await page.keyboard.press('End');
  await expect(d.getByRole('status')).toContainText('封底');
  await expect(d.locator('.bp-cover[aria-label="封底"]')).toBeVisible();
});

test('編章辨識、編首頁與學術區塊', async ({ page }) => {
  const id = await newBook(page);
  await page.goto(`/#/p/${id}/manuscript/text`);
  const md = '# 第一編 理論\n\n# 問題的提出\n\n正文。\n\n::: 定理 標題\n內容。\n:::\n\n# 第一部分 背景\n\n正文。\n';
  await page.locator('input[type=file]').first().setInputFiles({ name: 'book.md', mimeType: 'text/markdown', buffer: Buffer.from(md) });
  await expect(page.locator('.ms-ch')).toHaveText(['第一編 理論', '問題的提出', '第一部分 背景']);
  await expect(page.locator('.ms-row .ms-pending')).toHaveCount(1);
  await expect(page.locator('.ip-chead.kind-part')).toHaveCount(1, { timeout: 20_000 });
  await expect(page.locator('.ip-box-l').first()).toHaveText('定理 1.1');
  // 手動把待確認的「第一部分」指定為編
  await page.getByLabel('第一部分 背景的結構').selectOption('part');
  await expect(page.locator('.ip-chead.kind-part')).toHaveCount(2, { timeout: 20_000 });
  await expect(page.locator('.ms-row .ms-pending')).toHaveCount(0);
});
