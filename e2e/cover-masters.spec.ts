import { expect, test } from '@playwright/test';

test('封面母版樣張庫：50 款縮圖、文衡走正式 Jacket、標準內容不溢出', async ({ page }) => {
  test.setTimeout(120_000);
  await page.goto('/cover-masters/');
  await expect(page.locator('.card')).toHaveCount(50);
  await page.evaluate(() => document.fonts.ready);
  await expect(page.locator('[data-master="pcm-wenheng"] .psg-jacket.tpl-classic').first()).toBeVisible();
  await expect(page.locator('[data-over]')).toHaveCount(0);
  await page.getByRole('button', { name: '科技現代' }).click();
  await expect(page.locator('.card')).toHaveCount(7);
});

test('母版詳頁：全部視圖、灰階與無裝飾、書名可選取', async ({ page }) => {
  test.setTimeout(120_000);
  await page.goto('/cover-masters/#/m/pcm-shanhe?v=all&z=0.4');
  await expect(page.locator('.vs')).toHaveCount(10);
  await expect(page.locator('[data-master="pcm-shanhe"] [data-field="title"]').first()).toContainText('中國發展戰略與政策實踐');
  await expect(page.locator('.credits')).toContainText('Landscape in the Style of Mi Fu');
  await page.getByLabel('無裝飾').check();
  await expect(page.locator('[data-master="pcm-shanhe"] image')).toHaveCount(0);
  await page.getByLabel('灰階').check();
  await expect(page.locator('main.stage.bw')).toBeVisible();
});

test('並排比較三款母版', async ({ page }) => {
  await page.goto('/cover-masters/#/c/pcm-yazheng,pcm-xingtu,pcm-cangzhen?v=spine');
  await expect(page.locator('main.compare > section')).toHaveCount(3);
});
