import { expect, test } from '@playwright/test';
import { newBook } from './helpers';
/** 出版字體庫：封面各元素選字、按需載入、正文扉頁字體。 */
test('字體庫：封面主作者改用傳承明體，樣式表用到才載入；首頁不多宣告字型', async ({ page }) => {
    test.setTimeout(120_000);
    const errors = [];
    page.on('pageerror', (e) => errors.push(e.message));
    await page.goto('/#/');
    await page.waitForTimeout(3000);
    // 第一批新增字體在首頁一個都不宣告
    expect(await page.evaluate(() => [...document.fonts].some((f) => /Chiron|Chuanming|Literata|Crimson|Plex Sans KR|Amiri/.test(f.family)))).toBe(false);
    const id = await newBook(page);
    await page.goto(`/#/p/${id}/cover/style`);
    await page.getByRole('button', { name: /瀏覽全部 \d+ 款母版/ }).click();
    await page.getByRole('dialog', { name: '封面母版' }).locator('.gallery-item[data-template="pcm-a-yedu"]').click();
    await page.getByText('各元素字體（字體庫）').click();
    await page.locator('.fl-slot', { has: page.locator('.field-label', { hasText: /^主作者姓名$/ }) }).locator('.fl-slot-btn').click();
    const d = page.getByRole('dialog', { name: '選擇字體：主作者姓名' });
    await expect(d.getByRole('tab', { name: '書法藝術' })).toBeVisible();
    await d.getByRole('searchbox', { name: '搜尋字體名稱' }).fill('傳承明體');
    await d.locator('.fl-card .fl-pick').first().click();
    const authors = page.locator('#canvas-jacket [data-panel="front"] [data-field="authors"] .cm-fit-in').first();
    await expect.poll(() => authors.evaluate((e) => getComputedStyle(e).fontFamily)).toContain('QJ Chuanming');
    await expect.poll(() => page.evaluate(() => [...document.fonts].some((f) => f.family === 'QJ Chuanming' && f.status === 'loaded')), { timeout: 30_000 }).toBe(true);
    await expect(page.locator('.save-state').first()).toHaveText('已儲存', { timeout: 15_000 });
    await page.reload();
    await expect.poll(() => page.locator('#canvas-jacket [data-panel="front"] [data-field="authors"] .cm-fit-in').first().evaluate((e) => getComputedStyle(e).fontFamily), { timeout: 15_000 }).toContain('QJ Chuanming');
    expect(errors).toEqual([]);
});
test('字體庫：正文扉頁獨立選字', async ({ page }) => {
    test.setTimeout(120_000);
    const id = await newBook(page, true);
    await page.goto(`/#/p/${id}/layout/design`);
    await page.getByText('字體選擇').click();
    await page.locator('.fl-slot', { has: page.locator('.field-label', { hasText: /^扉頁$/ }) }).locator('.fl-slot-btn').click();
    const d = page.getByRole('dialog', { name: '選擇字體：扉頁' });
    await d.getByRole('searchbox', { name: '搜尋字體名稱' }).fill('昭源宋體');
    await d.locator('.fl-card .fl-pick').first().click();
    const book = page.locator('.pv-stage').locator('xpath=..');
    await expect.poll(() => book.evaluate((el) => getComputedStyle(el).getPropertyValue('--f-titlepage'))).toContain('Chiron Sung HK Variable');
    await expect(book).toHaveClass(/has-f-titlepage/);
});
