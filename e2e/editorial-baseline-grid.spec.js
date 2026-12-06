import { expect, test } from '@playwright/test';
test('baseline pilot aligns actual body block starts to shared page line grid', async ({ page }) => {
    test.setTimeout(120000);
    await page.goto('/masters/?master=psg-fr-gallimard');
    await expect(page.locator('#proof-output')).toHaveAttribute('data-master', 'psg-fr-gallimard', { timeout: 60000 });
    const rows = await page.evaluate(async ({ engineURL, coreURL, composeURL, mastersURL }) => {
        const { Measurer, bookClass, bookLang, bookVars, loadFonts, prepareChapter, paginateChapter, baselineEnabled, PX_PER_PT } = (await import(engineURL));
        const { layoutFor, createChapter } = (await import(coreURL));
        const { pageHTML } = (await import(composeURL));
        const { SPECS } = (await import(mastersURL));
        const rows = [];
        for (const id of ['psg-fr-gallimard', 'psg-uk-penguin']) {
            const layout = layoutFor(id, 'tc'), spec = SPECS[id], size = { width: spec.trim[0], height: spec.trim[1] };
            const para = '正文排印的行距及段落安排應維持閱讀節奏。'.repeat(9);
            const md = '# 基線校樣\n\n' + Array.from({ length: 18 }, (_, i) => '## 小節 ' + i + '\n\n' + para + '\n\n' + para + '\n\n> 引文校樣：' + para.slice(0, 42)).join('\n\n') + '\n\n終段唯一識別。';
            const chapter = prepareChapter(createChapter(md, 0, 'body'), 1, layout, []);
            await loadFonts(layout, chapter.text);
            const m = new Measurer(layout, size), book = document.createElement('div');
            book.className = bookClass(layout);
            book.lang = bookLang(layout);
            book.style.cssText = 'position:absolute;left:-10000px;top:0';
            for (const [key, value] of Object.entries(bookVars(layout, size)))
                book.style.setProperty(key, value);
            document.body.append(book);
            try {
                const result = paginateChapter(chapter, m, layout, []);
                const step = layout.fontSize * layout.leading * PX_PER_PT;
                let maximum = 0, count = 0, adjusted = 0, second = 0;
                for (const p of result.pages.filter(p => p.kind === 'body')) {
                    book.innerHTML = pageHTML({ ...p, recto: count % 2 === 0, head: '', folio: '1', showHead: false, showFolio: false }, 0);
                    const body = book.querySelector('.ip-body').getBoundingClientRect();
                    const frames = Array.from(book.querySelectorAll('.ip-frame'));
                    if (frames[1]?.children.length)
                        second++;
                    for (const frame of frames)
                        for (const el of Array.from(frame.children)) {
                            const y = el.getBoundingClientRect().top - body.top;
                            maximum = Math.max(maximum, Math.abs(y - Math.round(y / step) * step));
                            count++;
                            if (el.hasAttribute('data-baseline-advance'))
                                adjusted++;
                        }
                }
                rows.push({ id, maximum, count, adjusted, second, columns: layout.columns, enabled: baselineEnabled(layout), vertical: baselineEnabled({ ...layout, direction: 'vertical' }), complete: result.pages.flatMap(p => p.frames.flat()).join('').includes('終段唯一識別'), overflow: result.pages.some(p => p.overflow) });
            }
            finally {
                m.destroy();
                book.remove();
            }
        }
        return rows;
    }, { engineURL: '/src/interior/engine.ts', coreURL: '/src/core/interior.ts', composeURL: '/src/interior/compose.ts', mastersURL: '/src/interior/masters/index.ts' });
    for (const row of rows) {
        expect(row.count).toBeGreaterThan(20);
        expect(row.adjusted).toBeGreaterThan(0);
        expect(row.maximum).toBeLessThan(.5);
        if (row.columns === 2)
            expect(row.second).toBeGreaterThan(0);
        expect(row.enabled && row.complete).toBe(true);
        expect(row.vertical || row.overflow).toBe(false);
    }
});
