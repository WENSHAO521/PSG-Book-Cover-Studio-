import { expect, test } from '@playwright/test';

test('print package instructions use the full card width', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 1000 });
  await page.goto('/#/');
  const id = await page.evaluate(async ({ projectURL, storageURL }) => {
    const { createProject } = await import(projectURL) as typeof import('../src/core/project');
    const { saveProject } = await import(storageURL) as typeof import('../src/core/storage');
    const p = createProject('blank');
    await saveProject(p);
    return p.id;
  }, { projectURL: '/src/core/project.ts', storageURL: '/src/core/storage.ts' });
  await page.goto('/#/p/' + id + '/deliver/all');
  const pkg = page.locator('#dl-package .print-package');
  const instructions = pkg.locator(':scope > p.note').first();
  const drop = pkg.locator('.drop-zone');
  await expect(instructions).toBeVisible();
  await expect(instructions).toHaveCSS('max-width', 'none');
  for (const width of [1440, 390]) {
    await page.setViewportSize({ width, height: 1000 });
    await expect.poll(async () => {
      const a = await instructions.boundingBox();
      const b = await drop.boundingBox();
      return a && b ? Math.abs(a.width - b.width) : Infinity;
    }).toBeLessThanOrEqual(1);
    expect(await instructions.evaluate(el => el.scrollWidth <= el.clientWidth + 1)).toBe(true);
  }
});
