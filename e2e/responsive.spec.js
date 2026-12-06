import { expect, test } from '@playwright/test';
import { newBook } from './helpers';
test('手機寬度下各工作區沒有橫向捲動', async ({ page }) => {
    const id = await newBook(page);
    for (const path of ['info/book', 'manuscript/text', 'cover/cover', 'layout/design', 'check/overview', 'check/cover', 'deliver/all']) {
        await page.goto(`/#/p/${id}/${path}`);
        await page.waitForTimeout(500);
        const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
        expect(overflow, path).toBeLessThanOrEqual(0);
    }
});
test('手機書庫視圖、版權頁及封面專注模式保持可操作', async ({ page }) => {
    const id = await newBook(page);
    await page.goto('/#/');
    await expect(page.locator('.library-card')).toHaveCount(1);
    const checkWidth = async () => expect.poll(() => page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(0);
    await checkWidth();
    await page.getByRole('button', { name: '列表', exact: true }).click();
    await expect(page.locator('.book-table tbody tr')).toHaveCount(1);
    await checkWidth();
    await page.goto(`/#/p/${id}/info/colophon`);
    await expect(page.getByRole('heading', { name: '版權頁', exact: true })).toBeVisible();
    await checkWidth();
    await page.goto(`/#/p/${id}/cover/cover`);
    await page.getByRole('button', { name: '專注模式', exact: true }).click();
    await expect(page.locator('.panel-edit')).toBeHidden();
    await expect(page.locator('.canvas')).toBeVisible();
    await checkWidth();
    await page.getByRole('button', { name: '專注模式', exact: true }).click();
    await expect(page.locator('.panel-edit')).toBeVisible();
});
test('手機導航使用底部短指示線，切換工作區不溢出', async ({ page }) => {
    await newBook(page);
    await page.emulateMedia({ reducedMotion: 'reduce' });
    const nav = page.getByRole('navigation', { name: '工作區' });
    const layout = nav.getByRole('link', { name: '正文排版', exact: true });
    await layout.click();
    await expect(layout).toHaveAttribute('aria-current', 'page');
    const marker = await layout.evaluate(el => {
        const s = getComputedStyle(el, '::before');
        return { width: s.width, height: s.height };
    });
    expect(marker).toEqual({ width: '24px', height: '2px' });
    await expect.poll(() => page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(0);
});
