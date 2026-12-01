import { expect, test } from '@playwright/test';
import { newBook } from './helpers';

test('Cover-06：在樣式面板換成新母版，畫布改由母版引擎渲染並保存', async ({ page }) => {
  test.setTimeout(120_000);
  const id = await newBook(page);
  await page.goto(`/#/p/${id}/cover/style`);
  const gallery = page.getByRole('radiogroup', { name: '封面模板' });
  await expect(gallery.locator('.gallery-item')).toHaveCount(50);
  await expect(gallery.locator('.gallery-item[aria-checked="true"]')).toHaveAttribute('data-template', 'classic');
  await expect(gallery.locator('.gallery-item[data-template="grid"]')).toHaveCount(0);

  await gallery.locator('.gallery-item[data-template="pcm-shanhe"]').click();
  const flat = page.locator('#canvas-jacket .cm-flat[data-master="pcm-shanhe"]');
  await expect(flat).toBeVisible();
  await expect(page.locator('#canvas-jacket .psg-jacket')).toHaveCount(0);
  await expect(page.getByText('母版自帶的元素', { exact: true })).toBeVisible();
  await expect(page.locator('.palette-grid input[type="color"]')).toHaveCount(4);

  // 等書稿寫入儲存再重新整理（儲存有防抖）
  await page.waitForTimeout(800);
  await expect(page.locator('.save-state')).toHaveText('已儲存', { timeout: 15_000 });
  await page.reload();
  await expect(page.locator('#canvas-jacket .cm-flat[data-master="pcm-shanhe"]')).toBeVisible({ timeout: 15_000 });

  // 換回文衡，畫布回到原有版面
  await page.getByRole('radiogroup', { name: '封面模板' }).locator('.gallery-item[data-template="classic"]').click();
  await expect(page.locator('#canvas-jacket .psg-jacket.tpl-classic')).toBeVisible();
});

test('Cover-06：新母版的書名來自書稿，修改後畫布即時更新', async ({ page }) => {
  const id = await newBook(page);
  await page.goto(`/#/p/${id}/cover/style`);
  await page.getByRole('radiogroup', { name: '封面模板' }).locator('.gallery-item[data-template="pcm-xingtu"]').click();
  const front = page.locator('#canvas-jacket .cm-flat [data-panel="front"]');
  await expect(front).toContainText('中国发展战略');
  await page.goto(`/#/p/${id}/cover/cover`);
  const field = page.locator('input[name="titleLine1"]');
  await field.fill('測試新書名');
  await expect(page.locator('#canvas-jacket .cm-flat [data-panel="front"]')).toContainText('測試新書名');
});
