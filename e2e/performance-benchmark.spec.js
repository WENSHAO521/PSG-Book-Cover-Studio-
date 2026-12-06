import { expect, test } from '@playwright/test';
import { newBook } from './helpers';
async function palette(page) {
    const id = await newBook(page);
    await page.goto(`/#/p/${id}/cover/style`);
    const input = page.locator('input[type="color"]').first();
    await expect(input).toBeVisible();
    await page.evaluate(() => document.fonts.ready.then(() => undefined));
    return input.evaluate(async (element) => {
        const el = element;
        const setter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set;
        const durations = [];
        const longTasks = [];
        const observer = typeof PerformanceObserver !== 'undefined' && PerformanceObserver.supportedEntryTypes.includes('longtask')
            ? new PerformanceObserver(list => longTasks.push(...list.getEntries().map(e => e.duration))) : null;
        observer?.observe({ entryTypes: ['longtask'] });
        const start = performance.now();
        for (let i = 0; i < 40; i++) {
            const before = performance.now();
            setter.call(el, '#' + (0x294100 + i * 47).toString(16).padStart(6, '0'));
            el.dispatchEvent(new Event('input', { bubbles: true }));
            await new Promise(resolve => requestAnimationFrame(() => resolve()));
            durations.push(performance.now() - before);
        }
        const elapsedMs = performance.now() - start;
        await new Promise(resolve => setTimeout(resolve, 700));
        if (observer) {
            longTasks.push(...observer.takeRecords().map(e => e.duration));
            observer.disconnect();
        }
        const sorted = [...durations].sort((a, b) => a - b);
        return { elapsedMs, sampleCount: durations.length, medianMs: sorted[Math.floor(sorted.length / 2)], p95Ms: sorted[Math.ceil(sorted.length * .95) - 1], maxMs: Math.max(...durations), longTasks, durations };
    });
}
test('performance: base and current continuous palette timing', async ({ page, browser }, info) => {
    const baseline = process.env.PSG_COLOPHON_BASELINE;
    test.skip(!baseline, 'PR 基準伺服器');
    test.setTimeout(120_000);
    const ctx = await browser.newContext({ baseURL: baseline, viewport: { width: 1440, height: 900 } });
    try {
        const before = await palette(await ctx.newPage());
        const after = await palette(page);
        await info.attach('performance-palette-comparison.json', { body: JSON.stringify({ before, after }, null, 2), contentType: 'application/json' });
        await import('node:fs/promises').then(fs => fs.writeFile(info.outputPath('performance-palette-comparison.json'), JSON.stringify({ before, after }, null, 2)));
    }
    finally {
        await ctx.close();
    }
});
