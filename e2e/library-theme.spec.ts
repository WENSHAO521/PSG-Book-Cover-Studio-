import { expect, test } from '@playwright/test';
import { newBook } from './helpers';

test('書庫主題切換、重新整理及工作區往返保持一致', async ({ page }) => {
  await page.emulateMedia({ colorScheme: 'light' });
  const id = await newBook(page);
  await page.goto('/#/');
  const toggle = page.getByRole('button', { name: /切換介面主題/ });
  const root = page.locator('html');
  await expect(toggle).toHaveAccessibleName('切換介面主題（目前：跟隨系統）');
  await toggle.click();
  await expect(root).toHaveAttribute('data-theme', 'light');
  await expect(toggle).toHaveAccessibleName('切換介面主題（目前：亮色）');
  await toggle.click();
  await expect(root).toHaveAttribute('data-theme', 'dark');
  await expect(toggle).toHaveAccessibleName('切換介面主題（目前：深色）');
  await page.reload();
  await expect(root).toHaveAttribute('data-theme', 'dark');
  await expect(toggle).toHaveAccessibleName('切換介面主題（目前：深色）');
  await page.goto('/#/p/' + id + '/cover/cover');
  await expect(root).toHaveAttribute('data-theme', 'dark');
  await expect(toggle).toHaveAccessibleName('切換介面主題（目前：深色）');
  await page.getByRole('button', { name: '快速命令', exact: true }).click();
  await page.getByRole('searchbox', { name: '搜尋命令' }).fill('切換介面主題');
  await page.getByRole('searchbox', { name: '搜尋命令' }).press('Enter');
  await expect(root).not.toHaveAttribute('data-theme', /.+/);
  await expect(toggle).toHaveAccessibleName('切換介面主題（目前：跟隨系統）');
  await page.goto('/#/');
  await expect(toggle).toHaveAccessibleName('切換介面主題（目前：跟隨系統）');
  expect(await page.evaluate(() => localStorage.getItem('qjyw.theme'))).toBeNull();
  await page.setViewportSize({ width: 390, height: 844 });
  await expect(toggle).toBeVisible();
  await expect.poll(() => page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(0);
});

test('所有工作區與法律頁共用頂列主題切換', async ({ page }) => {
  test.setTimeout(120_000);
  const id = await newBook(page);
  const root = page.locator('html');
  const toggle = page.locator('header.topbar').getByRole('button', { name: /切換介面主題/ });
  const routes = ['info/book', 'info/colophon', 'manuscript/text', 'cover/cover', 'layout/design', 'check/overview', 'deliver/all'].map(path => '/#/p/' + id + '/' + path);
  routes.push('/#/legal', '/#/legal/fonts', '/#/');
  const modes = ['system', 'light', 'dark'] as const;
  const labels = { system: '跟隨系統', light: '亮色', dark: '深色' };
  for (const [index, path] of routes.entries()) {
    await page.goto(path);
    const before = modes[index % 3]!;
    const after = modes[(index + 1) % 3]!;
    await expect(toggle).toHaveCount(1);
    await expect(toggle).toBeVisible();
    await expect(toggle).toHaveAccessibleName('切換介面主題（目前：' + labels[before] + '）');
    await toggle.click();
    await expect(toggle).toHaveAccessibleName('切換介面主題（目前：' + labels[after] + '）');
    if (after === 'system') await expect(root).not.toHaveAttribute('data-theme', /.+/);
    else await expect(root).toHaveAttribute('data-theme', after);
  }
});
