import { expect, test } from '@playwright/test';
test('optional chapter-end balancing preserves all text and physical page counts', async ({ page }) => {
    test.setTimeout(150000);
    await page.goto('/masters/?master=psg-ch-swiss');
    await expect(page.locator('#proof-output')).toHaveAttribute('data-master', 'psg-ch-swiss', { timeout: 60000 });
    const rows = await page.evaluate(async ({ engineURL, coreURL, composeURL }) => {
        const { Measurer, bookClass, bookLang, bookVars, loadFonts, prepareChapter, paginateChapter } = (await import(engineURL));
        const { layoutFor, createChapter } = (await import(coreURL));
        const { pageHTML } = (await import(composeURL));
        const rows = [];
        const prose = Array.from({ length: 8 }, (_, i) => '段落' + (i + 1) + '。制度與治理的研究證據。政策研究保持內容完整。').join('\n\n') + '\n\n**唯一尾句**：校樣結束。';
        for (const id of ['psg-ch-swiss', 'psg-kr-essay', 'psg-cn-gb']) {
            const base = { ...layoutFor(id, 'tc'), columns: 2, direction: 'horizontal', chapterOpening: 'dedicated' };
            const size = { width: 185, height: 260 };
            const prepared = prepareChapter(createChapter('# 章末校樣\n\n' + prose, 0, 'body'), 1, base, []);
            await loadFonts(base, prepared.text);
            const run = (on) => {
                const layout = { ...base, balanceLastColumns: on };
                const m = new Measurer(layout, size), book = document.createElement('div');
                book.className = bookClass(layout);
                book.lang = bookLang(layout);
                book.style.cssText = 'position:absolute;left:-10000px;top:0';
                for (const [k, v] of Object.entries(bookVars(layout, size)))
                    book.style.setProperty(k, v);
                document.body.append(book);
                try {
                    const result = paginateChapter(prepared, m, layout, []);
                    const last = result.pages[result.pages.length - 1];
                    book.innerHTML = pageHTML({ ...last, recto: true, head: '', folio: '1', showHead: false, showFolio: false }, result.pages.length - 1);
                    const frames = Array.from(book.querySelectorAll('.ip-frame'));
                    const heights = frames.map(f => f.lastElementChild ? f.lastElementChild.getBoundingClientRect().bottom - f.getBoundingClientRect().top : 0);
                    const source = frames.map(f => f.textContent ?? '').join('');
                    const font = frames[0]?.querySelector('p');
                    return { count: result.pages.length, source, heights, line: m.lineH, leading: font ? getComputedStyle(font).lineHeight : '', fit: frames.every(f => Array.from(f.children).every(el => el.getBoundingClientRect().bottom <= f.getBoundingClientRect().bottom + 1)), overflow: result.pages.some(p => p.overflow), earlier: JSON.stringify(result.pages.slice(0, -1)), bold: !!book.querySelector('strong,b'), kind: last.kind };
                }
                finally {
                    m.destroy();
                    book.remove();
                }
            };
            rows.push({ id, before: run(false), after: run(true) });
        }
        return rows;
    }, { engineURL: '/src/interior/engine.ts', coreURL: '/src/core/interior.ts', composeURL: '/src/interior/compose.ts' });
    for (const { id, before, after } of rows) {
        expect(after.kind, id).toBe('body');
        expect(after.count, id).toBe(before.count);
        expect(after.earlier, id).toBe(before.earlier);
        expect(after.source, id).toBe(before.source);
        expect(after.source, id).toContain('校樣結束');
        expect(after.bold, id).toBe(before.bold);
        expect(after.leading, id).toBe(before.leading);
        expect(after.fit, id).toBe(true);
        expect(after.overflow, id).toBe(false);
        expect(Math.abs(after.heights[0] - after.heights[1]), id).toBeLessThan(Math.abs(before.heights[0] - before.heights[1]));
        expect(after.heights.every(h => h >= after.line * 1.6), id).toBe(true);
    }
});
