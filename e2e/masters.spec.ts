import { expect, test } from '@playwright/test';

/** 第一階段美術樣張庫：48 款都列出，第一批 11 款各有 4 組對頁，版面文字是真實文字。 */
test('PSG Editorial Masters 樣張庫', async ({ page }) => {
  await page.goto('/masters/');
  await expect(page.locator('body[data-ready="1"]')).toBeAttached({ timeout: 60_000 });
  await expect(page.locator('article.m-full')).toHaveCount(11);
  await expect(page.locator('article.m-full, article.m-card')).toHaveCount(48);
  await expect(page.locator('article.m-full .spread')).toHaveCount(44);
  // 章名是可選取的文字，不是圖片
  await expect(page.locator('#psg-wenheng .op-wenheng h1')).toContainText('制度文本的');
  // 插畫為 PSG 原創程序插畫，不留待補框
  expect(await page.locator('.art[data-art]').count()).toBeGreaterThanOrEqual(12);
  await expect(page.locator('.asset[data-asset]')).toHaveCount(0);
  // 系列篩選
  await page.getByRole('button', { name: '特色出版' }).click();
  await expect(page.locator('section.series[data-series="classic"]')).toBeHidden();
  await expect(page.locator('section.series[data-series="signature"]')).toBeVisible();
});
