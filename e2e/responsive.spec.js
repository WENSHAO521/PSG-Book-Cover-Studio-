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
