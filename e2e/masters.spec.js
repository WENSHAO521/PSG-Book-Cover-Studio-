import { expect, test } from '@playwright/test';
/** 2.0 gallery: every identity selectable, actual pages instead of 192 hand-built mock spreads. */
test('PSG Editorial Masters 樣張庫', async ({ page }) => {
    test.setTimeout(120_000);
    await page.goto('/masters/');
    await expect(page.locator('body[data-ready="1"]')).toBeAttached({ timeout: 60000 });
    await expect(page.locator('button[data-master]')).toHaveCount(10);
    const ids = await page.locator('button[data-master]').evaluateAll(nodes => nodes.map(n => n.getAttribute('data-master')));
    expect(new Set(ids).size).toBe(10);
    await expect(page.locator('#proof-output')).toHaveAttribute('data-master', 'psg-cn-gb');
    await expect(page.locator('#proof-output .kind-opening .ip-ctitle')).toContainText('出版設計');
    await expect(page.locator('#proof-output .psg-art[data-art]')).toHaveCount(0);
    await expect(page.locator('#proof-output .kind-body').first()).toBeVisible();
    await page.locator('button[data-master="psg-kr-essay"]').click();
    await expect(page.locator('#proof-output')).toHaveAttribute('data-master', 'psg-kr-essay', { timeout: 60000 });
    await expect(page.locator('button[data-master="psg-kr-essay"]')).toHaveAttribute('aria-pressed', 'true');
    await expect(page.locator('#proof-output .kind-opening .ip-ctitle')).toContainText('出版設計');
});
