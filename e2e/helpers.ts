import type { Page } from '@playwright/test';

/** 在書庫新建一本範例書，回傳書稿 ID。 */
export async function newBook(page: Page): Promise<string> {
  await page.goto('/#/');
  await page.getByRole('button', { name: /新建/ }).first().click();
  await page.getByRole('button', { name: '建立並開始編輯' }).click();
  await page.waitForURL(/#\/p\//);
  return decodeURIComponent(page.url().split('#/')[1]!.split('/')[1]!);
}
