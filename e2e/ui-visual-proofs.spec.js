import { expect, test } from '@playwright/test';
import { newBook } from './helpers';
const routes = [
    ['info/book', 'info'], ['info/colophon', 'colophon'],
    ['manuscript/text', 'manuscript'], ['cover/cover', 'cover'],
    ['layout/design', 'layout'], ['check/overview', 'quality'], ['deliver/all', 'deliver'],
];
for (const theme of ['light', 'dark']) {
    test(`工作區視覺驗收取證：${theme}`, async ({ page, browser }, info) => {
        test.setTimeout(180_000);
        const baseline = process.env.PSG_COLOPHON_BASELINE;
        test.skip(!baseline, '只在 PR 的基準伺服器可用時擷取對照證據');
        const capture = async (p, version) => {
            await p.emulateMedia({ colorScheme: theme, reducedMotion: 'reduce' });
            const id = await newBook(p);
            await p.goto('/#/');
            await expect(p.locator('.library-card, .book-table tbody tr')).toHaveCount(1);
            const shot = async (name) => {
                await p.evaluate(() => document.fonts.ready.then(() => undefined));
                await p.screenshot({ path: info.outputPath(`ui-proof-${theme}-${version}-${name}.png`), animations: 'disabled' });
            };
            await shot('library');
            for (const [route, name] of routes) {
                await p.goto(`/#/p/${id}/${route}`);
                await expect(p.locator('.topbar-ws')).toBeVisible();
                await shot(name);
                if (name === 'cover')
                    await p.getByRole('navigation', { name: '工作區' }).screenshot({ path: info.outputPath(`ui-proof-${theme}-${version}-navigation.png`), animations: 'disabled' });
            }
            // 再取有真實書稿的工作台，而不只有空白畫布。
            await p.goto(`/#/p/${id}/manuscript/text`);
            await p.getByRole('button', { name: '載入範例內文' }).click();
            await expect(p.getByRole('button', { name: /^(輸出正文|輸出 PDF)$/ })).toBeEnabled({ timeout: 90_000 });
            await expect(p.locator('.pv-page:not(.is-void)').first()).toBeVisible();
            await shot('manuscript-populated');
            await p.goto(`/#/p/${id}/layout/design`);
            await expect(p.getByRole('button', { name: /^(輸出正文|輸出 PDF)$/ })).toBeEnabled({ timeout: 90_000 });
            await expect(p.locator('.pv-page:not(.is-void)').first()).toBeVisible();
            await shot('layout-populated');
        };
        const ctx = await browser.newContext({ baseURL: baseline, viewport: { width: 1440, height: 900 } });
        try {
            await capture(await ctx.newPage(), 'before');
        }
        finally {
            await ctx.close();
        }
        await capture(page, 'after');
    });
}
