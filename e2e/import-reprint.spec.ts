import { expect, test } from '@playwright/test';
import { mkdirSync } from 'node:fs';
import { newBook, openLayoutGroup } from './helpers';

const dir = process.env.PROOF_DIR;
const CN = ['一', '二', '三', '四', '五', '六', '七', '八', '九', '十', '十一', '十二', '十三', '十四', '十五', '十六', '十七'];
const shot = async (page: import('@playwright/test').Page, name: string) => {
  if (!dir) return;
  mkdirSync(dir, { recursive: true });
  await page.screenshot({ path: `${dir}/${name}.png` });
};

/** 十七篇書稿：Word 用二級標題寫篇名，書前有出版說明、凡例、導讀、序言。 */
const manuscript = [
  '## 出版說明\n\n本書據民國刊本整理,原文標點照錄。',
  '## 凡例\n\n一、異體字「爲」「為」並存,不作統一。',
  '## 導讀\n\n讀者可先讀第一篇。',
  '## 序言\n\n子曰:"學而時習之,不亦說乎?"',
  ...CN.map((n, i) => `## 第${n}篇 論題${i + 1}\n\n### 一、緣起\n\n第${n}篇正文,有朋自遠方來...`),
  '## 附錄一 年表\n\n略。',
].join('\n\n');

test('匯入結構確認：二級標題的十七篇一次映射成章，篇名照錄；文獻再版不改原文標點；重新整理後保留', async ({ page }) => {
  test.setTimeout(180_000);
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  const id = await newBook(page);
  await page.goto(`/#/p/${id}/manuscript/text`);
  await page.locator('input[type="file"][multiple]').first().setInputFiles({ name: '民國文獻.md', mimeType: 'text/markdown', buffer: Buffer.from(manuscript) });

  const dialog = page.getByRole('dialog', { name: '確認書稿結構' });
  await expect(dialog).toBeVisible();
  // 預設：沒有一級標題，整份一章
  await expect(dialog.getByRole('button', { name: /^匯入 1 章/ })).toBeVisible();
  await dialog.getByLabel('二級標題 ##「篇」排成').selectOption('chapter');
  await dialog.getByLabel('二級標題 ##「其他」排成').selectOption('chapter');
  await dialog.getByLabel('三級標題 ###「其他」排成').selectOption('section');
  await expect(dialog.getByRole('button', { name: /^匯入 22 章/ })).toBeVisible();
  const comparison=dialog.locator('.ir-compare');
  await expect(comparison).toContainText('匯入後比對：切章後的文字、順序與空白和原稿一致');
  await expect(comparison).not.toHaveClass(/is-warn/);
  // 出版說明、凡例、導讀、序言自動歸書前，附錄歸書後；把序言改到正文
  await expect(dialog.locator('.ir-ch.kind-front')).toHaveCount(4);
  await dialog.getByLabel('序言的位置').selectOption('body');
  await dialog.getByRole('radio', { name: '文獻再版' }).click();
  await shot(page, '01-匯入結構確認');
  await dialog.getByRole('button', { name: /^匯入 22 章/ }).click();
  await expect(dialog).toBeHidden();

  // 書籍結構：十七篇都是章，依規則
  const tree = page.locator('.ms-tree');
  // 書籍結構預設收合，展開檢查
  await tree.locator('summary', { hasText: '書籍結構' }).first().click();
  await expect(tree.locator('.ms-part')).toHaveCount(0);
  await expect(tree.getByRole('button', { name: '第十七篇 論題17' })).toBeVisible();
  await expect(tree.getByLabel('標題寫「篇」的一律排成')).toHaveValue('chapter');
  await shot(page, '02-書籍結構');

  // 多選批量：把導讀、凡例改到正文，再復原自動識別
  await tree.getByLabel('選取凡例').check();
  await tree.getByLabel('選取導讀').check();
  await tree.getByLabel('批量設定位置').selectOption('body');
  await expect(tree.locator('.ms-kind', { hasText: '書前' })).toHaveCount(1);
  await tree.getByRole('button', { name: '復原自動識別' }).click();
  await expect(page.locator('.ch-item.kind-front')).toHaveCount(3);

  // 文獻再版：排版結果與原文一字不差，章名沒有自動加章號
  await page.goto(`/#/p/${id}/layout/design`);
  await expect(page.getByRole('radio', { name: '文獻再版' })).toHaveAttribute('aria-checked', 'true');
  await page.getByText('原文與排版結果差異').click();
  await expect(page.getByText('已比較的文字、標點與空白沒有差異，也沒有自動加上的編號。',{exact:true})).toBeVisible({ timeout: 30_000 });
  // Reprint uses the complete source heading, not an extra generated number.
  const lastHeading=page.locator('.pv-stage .ip-chead.kind-body').filter({has:page.locator('.ip-ctitle',{hasText:'第十七篇 論題17'})}).first();
  await expect(lastHeading.locator('.ip-ctitle')).toHaveText('第十七篇 論題17',{timeout:90_000});
  await expect(lastHeading.locator('.ip-cnum')).toHaveCount(0);
  // 用 textContent 而非 innerText：.pv-spread 有 content-visibility:auto，
  // innerText 只含已渲染（接近捲動位置）的頁，書前後面的頁會被漏掉；這裡要驗的是全文照錄。
  const body = await page.locator('.pv-stage').textContent() ?? '';
  expect(body).toContain('本書據民國刊本整理,原文標點照錄。');
  expect(body).toContain('異體字「爲」「為」並存,不作統一。');
  expect(body).not.toContain('整理，原文');
  await shot(page, '03-文獻再版');

  // 標點整理預覽：還沒打開就能看到會改哪些地方
  // 標點在「字體與間距」裡；文獻再版時「標點與中英混排」預設展開
  await openLayoutGroup(page, '字體與間距');
  await page.getByText('預覽：打開自動整理標點會改哪些地方').click();
  await expect(page.locator('.sd-hunk.is-punct').first()).toBeVisible({ timeout: 30_000 });
  await shot(page, '04-標點預覽');

  await expect(page.locator('.save-state')).toHaveText(/已儲存/, { timeout: 15_000 });
  await page.reload();
  await expect(page.getByRole('radio', { name: '文獻再版' })).toHaveAttribute('aria-checked', 'true', { timeout: 30_000 });
  await page.goto(`/#/p/${id}/manuscript/text`);
  await expect(page.locator('.ch-item.kind-front')).toHaveCount(3);
  await expect(page.locator('.ms-tree').getByLabel('標題寫「篇」的一律排成')).toHaveValue('chapter');
  expect(errors).toEqual([]);
});
