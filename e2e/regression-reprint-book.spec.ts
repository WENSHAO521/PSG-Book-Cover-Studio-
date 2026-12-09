import { expect, test, type Page } from '@playwright/test';
import { PDFDocument } from 'pdf-lib';
import { mkdirSync } from 'node:fs';
import { confirmIsbns, newBook } from './helpers';

/**
 * 完整回歸：十七篇正文、四個附錄、特殊書前頁（出版說明、凡例、導讀、序言）、三個獨立索引（主題、人名、原著）。
 * 驗證匯入結構、目錄、頁碼（附錄獨立頁碼）、索引排序與分離、PDF 頁數與儲存恢復的一致性。
 */
const dir = process.env.PROOF_DIR;
const shot = async (page: Page, name: string) => {
  if (!dir) return;
  mkdirSync(dir, { recursive: true });
  await page.screenshot({ path: `${dir}/${name}.png` });
};
const CN = ['一', '二', '三', '四', '五', '六', '七', '八', '九', '十', '十一', '十二', '十三', '十四', '十五', '十六', '十七'];
const PEOPLE = ['孔子', '孟子', '荀子', '老子', '莊子'];
const para = (n: number) => `第${n}篇所論，[[仁]]為本。${PEOPLE[n % 5]}曰:"學而時習之,不亦說乎?"${'有朋自遠方來,不亦樂乎?'.repeat(20)}`;
const manuscript = [
  '# 出版說明\n\n本書據民國刊本整理,標點照錄。',
  '# 凡例\n\n一、異體字照錄。\n\n二、原書頁碼以〔原〕標出。',
  '# 導讀\n\n導讀文字。',
  '# 序言\n\n序言文字。',
  ...CN.map((n, i) => `# 第${n}篇 論題${i + 1}\n\n[[原頁::${i + 1}]]${para(i + 1)}\n\n## 一、緣起\n\n${para(i + 1)}`),
  ...['一', '二', '三', '四'].map((n) => `# 附錄${n} 資料${n}\n\n附錄${n}內容,${PEOPLE[0]}語錄。`),
  '# 後記\n\n後記文字。',
].join('\n\n');

test('回歸：十七篇＋四附錄＋三個索引＋特殊書前頁，目錄、頁碼、PDF 與儲存恢復一致', async ({ page }) => {
  test.setTimeout(420_000);
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  const id = await newBook(page);
  await confirmIsbns(page, id);
  await page.goto(`/#/p/${id}/manuscript/text`);
  await page.locator('input[type="file"][multiple]').first().setInputFiles({ name: '十七篇.md', mimeType: 'text/markdown', buffer: Buffer.from(manuscript) });
  const dialog = page.getByRole('dialog', { name: '確認書稿結構' });
  await dialog.getByLabel('一級標題 #「篇」排成').selectOption('chapter');
  await dialog.getByRole('radio', { name: '文獻再版' }).click();
  await expect(dialog.locator('.ir-ch.kind-front')).toHaveCount(4);
  await expect(dialog.locator('.ir-ch.kind-back')).toHaveCount(5);
  const comparison=dialog.locator('.ir-compare');
  await expect(comparison).toContainText('匯入後比對：切章後的文字、順序與空白和原稿一致');
  await expect(comparison).not.toHaveClass(/is-warn/);
  await dialog.getByRole('button', { name: /^匯入 26 章/ }).click();

  // 附錄一：獨立頁碼「附1」起算
  await page.locator('.ch-open', { hasText: '附錄一 資料一' }).click();
  await page.locator('.ce-overrides summary').click();
  await page.getByLabel('頁碼前綴').fill('附');
  await page.getByLabel('頁碼起算').fill('1');

  // 三個索引：主題（主索引）、人名（放在書後資料之前）、原著
  await page.goto(`/#/p/${id}/layout/index`);
  await page.locator('#ix-terms').fill('仁');
  await page.locator('#ix-terms').blur();
  await page.getByLabel('新索引的種類').selectOption('person');
  await page.getByRole('button', { name: '新增索引' }).click();
  await page.locator('#ix-terms').fill(PEOPLE.join('\n'));
  await page.locator('#ix-terms').blur();
  await page.getByRole('radio', { name: '正文之後、書後資料之前' }).click();
  await page.getByLabel('新索引的種類').selectOption('original');
  await page.getByRole('button', { name: '新增索引' }).click();
  await page.locator('#ix-terms').fill('孔子　1, 5\n孟子　2\n莊子　99');
  await page.locator('#ix-terms').blur();
  await expect(page.locator('.save-state')).toHaveText(/已儲存/, { timeout: 15_000 });

  // 目錄：書前四篇、十七篇、四附錄、三個索引都在；人名索引在附錄之前
  const stage = page.locator('.pv-stage');
  await expect(stage.locator('.ip-toc', { hasText: '原著索引' }).first()).toBeAttached({ timeout: 180_000 });
  const toc = await stage.locator('.ip-toc[data-toc-scope="volume"] .ip-toc-t').allTextContents();
  const tocText = toc.map((t) => t.trim());
  for (const t of ['出版說明', '凡例', '導讀', '序言', '論題1', '論題17', '附錄一 資料一', '附錄四 資料四', '人名索引', '索引', '原著索引', '後記']) expect(tocText.some((x) => x.includes(t)), t).toBe(true);
  const at = (t: string) => tocText.findIndex((x) => x.includes(t));
  expect(at('人名索引')).toBeLessThan(at('附錄一 資料一'));
  expect(at('後記')).toBeLessThan(at('原著索引'));
  const nums = await stage.locator('.ip-toc[data-toc-scope="volume"] .ip-toc-n').allTextContents();
  expect(nums).toContain('第十七篇');
  // 附錄一頁碼「附1」
  const appendixFolio = await stage.locator('.ip-toc[data-toc-scope="volume"]', { hasText: '附錄一 資料一' }).locator('.ip-toc-p').textContent() ?? "";
  expect(appendixFolio.trim()).toBe('附1');
  await shot(page, 'r1-目錄');

  // 三個索引各自成章：人名索引用新版頁碼，原著索引照錄原版頁碼並另標〔今〕
  const heads = stage.locator('.ip-chead.kind-index .ip-ctitle');
  await expect(heads).toHaveCount(3);
  const person = stage.locator('.ip-page:has([data-index-id]:not([data-index-id="main"]))');
  await expect(stage.locator('.ip-ixe', { hasText: '莊子' }).first()).toBeAttached();
  const orig = stage.locator('.ip-ixe:has(.ip-ixp-orig)');
  await expect(orig).toHaveCount(3);
  await expect(orig.filter({ hasText: '孔子' }).locator('.ip-ixp-orig')).toHaveText('1，5');
  await expect(orig.filter({ hasText: '孔子' }).locator('.ip-ixp-new')).toContainText('今');
  await expect(orig.filter({ hasText: '莊子' }).locator('.ip-ixp-new')).toHaveCount(0);
  expect(await person.count()).toBeGreaterThan(0);
  await orig.first().scrollIntoViewIfNeeded();
  await shot(page, 'r2-原著索引');

  // 文獻再版：原文標點照錄
  const pages = await stage.locator('.ip-page').count();
  expect(await stage.textContent()).toContain('本書據民國刊本整理,標點照錄。');

  // PDF：列印 DOM 的頁數與預覽一致
  await page.getByRole('button', { name: '輸出正文', exact: true }).click();
  await page.evaluate(() => { window.print = () => { document.body.dataset.proofPrint = 'ready'; }; });
  await page.getByRole('button', { name: '列印為 PDF', exact: true }).click();
  await expect(page.locator('body')).toHaveAttribute('data-proof-print', 'ready', { timeout: 120_000 });
  const printed = await page.locator('#print-root .ip-page').count();
  expect(printed).toBe(pages);
  const raw = await page.pdf({ printBackground: true, preferCSSPageSize: true });
  const doc = await PDFDocument.load(raw);
  expect(doc.getPageCount()).toBe(pages);
  await page.evaluate(() => { delete document.body.dataset.proofPrint; window.dispatchEvent(new Event('afterprint')); });

  // 儲存恢復：重新整理後結構、索引與頁碼不變
  await page.reload();
  await expect(page.locator('.pv-stage .ip-toc', { hasText: '原著索引' }).first()).toBeAttached({ timeout: 180_000 });
  expect(await page.locator('.pv-stage .ip-page').count()).toBe(pages);
  const toc2 = (await page.locator('.pv-stage .ip-toc[data-toc-scope="volume"] .ip-toc-t').allTextContents()).map((t) => t.trim());
  expect(toc2).toEqual(tocText);
  await expect(page.getByRole('radio', { name: '原著索引' })).toBeVisible();
  expect(errors).toEqual([]);
});
