import type { Page } from '@playwright/test';

/** 在書庫新建一本範例書，回傳書稿 ID。預設不帶範例正文（各測試自己載入）；withText 為 true 時帶入。 */
export async function newBook(page: Page, withText = false): Promise<string> {
  await page.goto('/#/');
  await page.getByRole('button', { name: /新建/ }).first().click();
  // PR 對照測試會在舊版（基準分支）上跑同一個流程，舊版沒有這個勾選框
  const create = page.getByRole('button', { name: '建立並開始編輯' });
  await create.waitFor();
  const sample = page.getByLabel(/同時放入範例正文/);
  if (!withText && (await sample.count())) await sample.uncheck();
  await create.click();
  await page.waitForURL(/#\/p\//);
  return decodeURIComponent(page.url().split('#/')[1]!.split('/')[1]!);
}
