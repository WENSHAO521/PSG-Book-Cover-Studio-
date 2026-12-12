import { expect, test } from '@playwright/test';

test('the official master gallery uses real 2.0 pagination and artwork', async ({ page }, info) => {
  test.setTimeout(120_000);
  const master = 'psg-cn-gb';
  await page.goto('/masters/?master=' + master + '&uniform');
  await expect(page.locator('button[data-master]')).toHaveCount(13);
  await expect(page.locator('#proof-output')).toHaveAttribute('data-master', master, { timeout: 60000 });
  await expect(page.locator('#proof-output .kind-body').first()).toBeVisible();
  await expect(page.locator('#proof-output .kind-toc-first')).toBeVisible();
  await expect(page.locator('#proof-output .kind-opening').first()).toBeVisible();
  await expect(page.locator('#proof-output')).toContainText('正文完整性檢核');
  await info.attach('official-master-proof.png', { body: await page.locator('#proof-output').screenshot(), contentType: 'image/png' });
  await page.locator('button[data-master="psg-jp-bunko"]').click();
  await expect(page.locator('#proof-output')).toHaveAttribute('data-master', 'psg-jp-bunko', { timeout: 60000 });
  await page.locator('#mono').check();
  await expect(page.locator('#proof-output')).toHaveClass(/proof-mono/);
  await page.locator('#nodeco').check();
  await expect(page.locator('#proof-status')).toContainText('正式組版完成', { timeout: 60000 });
  await expect(page.locator('#proof-output .psg-art')).toHaveCount(0);
});
