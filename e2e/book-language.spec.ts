import { expect, test } from '@playwright/test';
import { mkdirSync } from 'node:fs';
import { newBook, openLayoutGroup } from './helpers';

const dir = process.env.PROOF_DIR;

test('書籍語言與字體：在版式分頁換成英文與韓文，預覽的目錄字樣、頁面語言與字體跟著換', async ({ page }) => {
  test.setTimeout(120_000);
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  const id = await newBook(page, true);
  await page.goto(`/#/p/${id}/layout/design`);
  await openLayoutGroup(page, '字體與間距');
  const lang = page.getByLabel('書籍語言', { exact: true });
  await expect(lang).toHaveValue(/zh-Han[st]/);
  await lang.selectOption('en');
  const book = page.locator('.pv-stage').locator('xpath=..');
  await expect(book).toHaveAttribute('lang', 'en');
  await expect(page.locator('.ip-page.kind-toc-first .ip-ctitle').first()).toHaveText('Contents', { timeout: 60_000 });
  // 字體（預設展開）：宋體西文改用 EB Garamond，書本根節點的字族變數跟著換
  await page.getByRole('button',{name:'宋體（西文）',exact:true}).click();
  const fontDialog=page.getByRole('dialog',{name:'選擇字體：宋體（西文）'});
  await fontDialog.getByRole('searchbox',{name:'搜尋字體名稱'}).fill('EB Garamond');
  await fontDialog.getByRole('button',{name:'選取 EB Garamond',exact:true}).click();
  await fontDialog.getByRole('button',{name:'套用字體',exact:true}).click();
  await expect(page.getByRole('button',{name:'宋體（西文）',exact:true})).toContainText('EB Garamond');
  await expect.poll(async () => book.evaluate((el) => getComputedStyle(el).getPropertyValue('--f-body'))).toContain('EB Garamond');
  if (dir) { mkdirSync(dir, { recursive: true }); await page.screenshot({ path: `${dir}/ui-language-en.png` }); }
  await lang.selectOption('ko');
  await expect(book).toHaveAttribute('lang', 'ko');
  await expect(page.locator('.ip-page.kind-toc-first .ip-ctitle').first()).toHaveText('차례', { timeout: 60_000 });
  // 重新整理後設定還在（讀檔不丟欄位）；換語言後封面也跟著換字族、重新量字，先等自動儲存寫完
  await expect(page.locator('.save-state').first()).toHaveText('已儲存', { timeout: 15_000 });
  await page.reload();
  await openLayoutGroup(page, '字體與間距');
  await expect(page.getByLabel('書籍語言', { exact: true })).toHaveValue('ko');
  if (dir) await page.screenshot({ path: `${dir}/ui-language-ko.png` });
  expect(errors).toEqual([]);
});
