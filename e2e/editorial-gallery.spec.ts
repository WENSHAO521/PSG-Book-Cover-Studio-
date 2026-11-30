import { expect, test } from '@playwright/test';

test('the official master gallery uses real 2.0 pagination and artwork', async ({ page }, info) => {
  test.setTimeout(120_000);
  await page.goto('/masters/?master=psg-celue&uniform');
  await expect(page.locator('button[data-master]')).toHaveCount(48);
  await expect(page.locator('#proof-output')).toHaveAttribute('data-master', 'psg-celue', { timeout: 60000 });
  await expect(page.locator('#proof-output .psg-design-r2')).toBeVisible();
  await expect(page.locator('#proof-output .kind-body').first()).toBeVisible();
  await expect(page.locator('#proof-output .kind-toc-first')).toBeVisible();
  await expect(page.locator('#proof-output .kind-opening .psg-art[data-medium="css"]')).toBeVisible();
  await expect(page.locator('#proof-output')).toContainText('正文完整性檢核');
  await info.attach('official-master-proof.png', { body: await page.locator('#proof-output').screenshot(), contentType: 'image/png' });
  await page.locator('button[data-master="psg-yunzhang"]').click();
  await expect(page.locator('#proof-output')).toHaveAttribute('data-master', 'psg-yunzhang', { timeout: 60000 });
  await expect(page.locator('#proof-output .kind-opening .psg-art[data-medium="css"] .u-yunzhang')).toBeVisible();
  await expect(page.locator('#proof-output .kind-opening .u-yunzhang .brocade')).toBeVisible();
  await expect(page.locator('#proof-output .kind-opening .u-yunzhang .medal')).toBeVisible();
  await expect(page.locator('#proof-output .kind-opening .u-yunzhang')).toHaveText('');
  await page.locator('#mono').check();
  await expect(page.locator('#proof-output')).toHaveClass(/proof-mono/);
  await page.locator('#nodeco').check();
  await expect(page.locator('#proof-status')).toContainText('正式組版完成', { timeout: 60000 });
  await expect(page.locator('#proof-output .psg-art')).toHaveCount(0);
});
