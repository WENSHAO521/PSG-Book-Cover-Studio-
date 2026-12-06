import { expect, test } from '@playwright/test';
test('vertical pilots preserve upper/lower panels, right-to-left rhythm and mirrored margins', async ({ page }) => {
    test.setTimeout(120000);
    await page.goto('/masters/?master=psg-jp-bunko');
    await expect(page.locator('#proof-output')).toHaveAttribute('data-master', 'psg-jp-bunko', { timeout: 60000 });
    const rows = await page.evaluate(async ({ engineURL, coreURL, composeURL }) => {
        const { Measurer, loadFonts, prepareChapter, paginateChapter, bookClass, bookVars, bookLang, verticalGrid, PX_PER_MM, PX_PER_PT } = (await import(engineURL));
        const { layoutFor, createChapter } = (await import(coreURL));
        const { pageHTML } = (await import(composeURL));
        const rows = [];
        for (const [id, columns] of [['psg-jp-bunko', 1], ['psg-jp-bunko', 2]]) {
            const layout = { ...layoutFor(id, 'tc'), direction: 'vertical', columns, marginInner: 24, marginOuter: 18 }, size = { width: 170, height: 240 };
            const grid = verticalGrid(layout, size);
            if (!grid?.ok)
                throw Error('Missing vertical grid');
            const md = '# 直排校樣\n\n' + Array.from({ length: 18 }, (_, i) => '## 小節' + i + '\n\n' + '東亞出版排印維持正文的閱讀順序。'.repeat(15) + '\n\n' + '文獻整理須保留全部文字。'.repeat(9)).join('\n\n') + '\n\n正文末尾識別。';
            const chapter = prepareChapter(createChapter(md, 0, 'body'), 1, layout, []);
            await loadFonts(layout, chapter.text);
            const m = new Measurer(layout, size), book = document.createElement('div');
            book.className = bookClass(layout);
            book.lang = bookLang(layout);
            book.style.cssText = 'position:absolute;left:-10000px;top:0';
            for (const [k, v] of Object.entries(bookVars(layout, size)))
                book.style.setProperty(k, v);
            document.body.append(book);
            try {
                const result = paginateChapter(chapter, m, layout, []);
                const bodies = result.pages.filter(p => p.kind === 'body');
                let maxError = 0, count = 0, second = 0, adjusted = 0;
                for (const [i, p] of bodies.entries()) {
                    book.innerHTML = pageHTML({ ...p, recto: i % 2 === 0, head: '', folio: '1', showHead: false, showFolio: false }, i);
                    const body = book.querySelector('.ip-body').getBoundingClientRect();
                    const frames = Array.from(book.querySelectorAll('.ip-frame'));
                    if (frames[1]?.children.length)
                        second++;
                    for (const frame of frames)
                        for (const block of Array.from(frame.children)) {
                            const offset = body.right - block.getBoundingClientRect().right;
                            const step = layout.fontSize * layout.leading * PX_PER_PT;
                            maxError = Math.max(maxError, Math.abs(offset - Math.round(offset / step) * step));
                            count++;
                            if (block.hasAttribute('data-baseline-advance'))
                                adjusted++;
                        }
                }
                const measure = (recto) => {
                    book.innerHTML = pageHTML({ ...bodies[0], recto, head: '', folio: '1', showHead: false, showFolio: false }, 0);
                    const p = book.querySelector('.ip-page').getBoundingClientRect();
                    const body = book.querySelector('.ip-body');
                    const rect = body.getBoundingClientRect();
                    const frames = Array.from(book.querySelectorAll('.ip-frame')).map(el => el.getBoundingClientRect());
                    return { mode: getComputedStyle(body).writingMode, left: (rect.left - p.left) / PX_PER_MM, heights: frames.map(f => f.height / PX_PER_MM), gap: frames[1] ? (frames[1].top - frames[0].bottom) / PX_PER_MM : 0 };
                };
                rows.push({ id, columns, count, maxError, adjusted, second, recto: measure(true), verso: measure(false), expected: grid.grid.body.map(x => x.height), gap: grid.grid.gutterMm, complete: result.pages.flatMap(p => p.frames.flat()).join('').includes('正文末尾識別'), overflow: result.pages.some(p => p.overflow) });
            }
            finally {
                m.destroy();
                book.remove();
            }
        }
        return rows;
    }, { engineURL: '/src/interior/engine.ts', coreURL: '/src/core/interior.ts', composeURL: '/src/interior/compose.ts' });
    for (const row of rows) {
        expect(row.count).toBeGreaterThan(10);
        expect(row.adjusted).toBeGreaterThan(0);
        expect(row.maxError).toBeLessThan(.5);
        expect(row.recto.mode).toBe('vertical-rl');
        expect(row.recto.left).toBeCloseTo(18, 1);
        expect(row.verso.left).toBeCloseTo(24, 1);
        for (const side of [row.recto, row.verso]) {
            expect(side.heights).toHaveLength(row.columns);
            for (const [i, h] of side.heights.entries())
                expect(h).toBeCloseTo(row.expected[i], 1);
            expect(side.gap).toBeCloseTo(row.gap, 1);
        }
        if (row.columns === 2)
            expect(row.second).toBeGreaterThan(0);
        expect(row.complete).toBe(true);
        expect(row.overflow).toBe(false);
    }
});
