import { expect, test } from '@playwright/test';
import { newBook } from './helpers';

for (const theme of ['light', 'dark'] as const) {
  test(`共用主按鈕與輸入控制項：${theme}`, async ({ page }) => {
    await page.emulateMedia({ colorScheme: theme });
    await page.goto('/#/');
    const button = page.getByRole('button', { name: /新建/ }).first();
    await expect(button).toBeVisible();
    await expect(button).toHaveCSS('border-radius', '5px');
    const before = await button.evaluate((el) => getComputedStyle(el).backgroundColor);
    await button.hover();
    await expect(button).not.toHaveCSS('background-color', before);
    await button.focus();
    await expect(button).toHaveCSS('outline-style', 'solid');
    await button.click();
    const dialog = page.getByRole('dialog');
    await expect(dialog).toBeVisible();
    await expect(dialog).toHaveCSS('border-radius', '8px');
  });
}


test('封面檢查面板可收合，重新開啟仍保留偏好', async ({ page }) => {
  const id = await newBook(page);
  const toggle = page.getByRole('button', { name: '切換印前檢查面板' });
  const panel = page.locator('#cover-preflight-panel');
  await expect(panel).toBeVisible();
  await toggle.click();
  await expect(panel).toBeHidden();
  await expect(toggle).toHaveAttribute('aria-expanded', 'false');
  await page.goto(`/#/p/${id}/cover/cover`);
  await expect(panel).toBeHidden();
  await toggle.click();
  await expect(panel).toBeVisible();
});

test('書庫可切換真實書稿卡片、列表及排序', async ({ page }) => {
  await newBook(page);
  await page.goto('/#/');
  await expect(page.locator('.book-table tbody tr')).toHaveCount(1);
  await page.getByRole('button', { name: '卡片', exact: true }).click();
  await expect(page.locator('.library-card')).toHaveCount(1);
  await expect(page.locator('.library-card .thumb')).toBeVisible();
  await page.getByLabel('書庫排序').selectOption('title');
  await page.getByRole('button', { name: '列表', exact: true }).click();
  await expect(page.locator('.book-table tbody tr')).toHaveCount(1);
});

test('快速命令可搜尋並開啟品質檢查', async ({ page }) => {
  await newBook(page);
  await page.getByRole('button', { name: '快速命令', exact: true }).click();
  const dialog = page.getByRole('dialog', { name: '快速命令' });
  await expect(dialog).toBeVisible();
  await dialog.getByRole('searchbox', { name: '搜尋命令' }).fill('品質檢查');
  await dialog.getByRole('searchbox', { name: '搜尋命令' }).press('Enter');
  await expect(page).toHaveURL(/\/check\/overview$/);
  await expect(dialog).toBeHidden();
  await page.getByLabel('檢查等級').selectOption('not-run');
  await expect(page.locator('.q-row')).not.toHaveCount(0);
  await expect(page.locator('.q-row .check-badge:not(.q-not-run)')).toHaveCount(0);
});
