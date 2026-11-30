import { expect, test } from '@playwright/test';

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
