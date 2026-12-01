import { expect, test } from '@playwright/test';
import { legacy } from './redesigned';

test('the official master gallery uses real 2.0 pagination and artwork', async ({ page }, info) => {
  test.setTimeout(120_000);
  const master = ['psg-celue', 'psg-zonghe', 'psg-modern-academic', 'psg-international'].find(legacy) ?? 'psg-celue';
  await page.goto('/masters/?master=' + master + '&uniform');
  await expect(page.locator('button[data-master]')).toHaveCount(48);
  await expect(page.locator('#proof-output')).toHaveAttribute('data-master', master, { timeout: 60000 });
  if (legacy(master)) await expect(page.locator('#proof-output .psg-design-r2')).toBeVisible();
  await expect(page.locator('#proof-output .kind-body').first()).toBeVisible();
  await expect(page.locator('#proof-output .kind-toc-first')).toBeVisible();
  // 3.0 母版可能以自己的 CSS 圖形取代舊插畫，只在舊版檢查 css 插畫
  if (legacy(master)) await expect(page.locator('#proof-output .kind-opening .psg-art[data-medium="css"]')).toBeVisible();
  else await expect(page.locator('#proof-output .kind-opening').first()).toBeVisible();
  await expect(page.locator('#proof-output')).toContainText('正文完整性檢核');
  await info.attach('official-master-proof.png', { body: await page.locator('#proof-output').screenshot(), contentType: 'image/png' });
  // 雲章已改用 3.0 設計（版口色帶取代錦紋插畫），錦紋檢查只在舊版時執行
  await page.locator('button[data-master="psg-yunzhang"]').click();
  await expect(page.locator('#proof-output')).toHaveAttribute('data-master', 'psg-yunzhang', { timeout: 60000 });
  if (legacy('psg-yunzhang')) {
  await expect(page.locator('#proof-output .kind-opening .psg-art[data-medium="css"] .u-yunzhang')).toBeVisible();
  await expect(page.locator('#proof-output .kind-opening .u-yunzhang .brocade')).toBeVisible();
  await expect(page.locator('#proof-output .kind-opening .u-yunzhang .medal')).toBeVisible();
  await expect(page.locator('#proof-output .kind-opening .u-yunzhang')).toHaveText('');
  }
  await page.locator('#mono').check();
  await expect(page.locator('#proof-output')).toHaveClass(/proof-mono/);
  await page.locator('#nodeco').check();
  await expect(page.locator('#proof-status')).toContainText('正式組版完成', { timeout: 60000 });
  await expect(page.locator('#proof-output .psg-art')).toHaveCount(0);
});
