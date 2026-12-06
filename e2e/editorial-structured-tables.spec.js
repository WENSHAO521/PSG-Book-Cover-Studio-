import { expect, test } from '@playwright/test';
test('long structured chronology repeats its header and preserves all source rows', async ({ page }) => {
    test.setTimeout(120000);
    await page.goto('/masters/?master=psg-fr-gallimard');
    await expect(page.locator('#proof-output')).toHaveAttribute('data-master', 'psg-fr-gallimard', { timeout: 60000 });
    const result = await page.evaluate(async ({ engineURL, coreURL, composeURL }) => {
        const { Measurer, bookClass, bookLang, bookVars, loadFonts, prepareChapter, paginateChapter } = (await import(engineURL));
        const { layoutFor, createChapter } = (await import(coreURL));
        const { pageHTML } = (await import(composeURL));
        const layout = { ...layoutFor('psg-fr-gallimard', 'tc'), columns: 1 }, size = { width: 170, height: 240 };
        const ids = Array.from({ length: 65 }, (_, i) => 'R' + String(i + 1).padStart(3, '0'));
        const source = '# 年表校樣\n\n::: timeline 紀年 {#chronology}\n| 時間 | 事件 | 來源 |\n| --- | --- | --- |\n' + ids.map(id => '| ' + id + ' | ' + '資料保持原稿順序及完整性。'.repeat(3) + ' | 校樣 |').join('\n') + '\n:::\n\n結尾完整性。';
        const chapter = prepareChapter(createChapter(source, 0, 'body'), 1, layout, []);
        await loadFonts(layout, chapter.text);
        const m = new Measurer(layout, size), book = document.createElement('div');
        book.className = bookClass(layout);
        book.lang = bookLang(layout);
        book.style.cssText = 'position:absolute;left:-10000px;top:0';
        for (const [key, value] of Object.entries(bookVars(layout, size)))
            book.style.setProperty(key, value);
        document.body.append(book);
        try {
            const output = paginateChapter(chapter, m, layout, []);
            const recovered = [];
            let fragments = 0, headers = true, bounds = true, anchors = 0;
            for (const [i, p] of output.pages.entries()) {
                book.innerHTML = pageHTML({ ...p, recto: i % 2 === 0, head: '', folio: String(i + 1), showHead: false, showFolio: false }, i);
                for (const table of book.querySelectorAll('.ip-structured-timeline')) {
                    fragments++;
                    headers = headers && table.querySelectorAll('thead th[scope=col]').length === 3;
                    if (table.id === 'chronology')
                        anchors++;
                    recovered.push(...Array.from(table.querySelectorAll('tbody th[scope=row]')).map(e => e.textContent ?? ''));
                    const frame = table.closest('.ip-frame');
                    const t = table.getBoundingClientRect(), f = frame.getBoundingClientRect();
                    bounds = bounds && t.right <= f.right + 1 && t.bottom <= f.bottom + 1;
                }
            }
            return { fragments, headers, bounds, anchors, complete: JSON.stringify(recovered) === JSON.stringify(ids), overflow: output.pages.some(p => p.overflow), end: output.pages.flatMap(p => p.frames.flat()).join('').includes('結尾完整性') };
        }
        finally {
            m.destroy();
            book.remove();
        }
    }, { engineURL: '/src/interior/engine.ts', coreURL: '/src/core/interior.ts', composeURL: '/src/interior/compose.ts' });
    expect(result.fragments).toBeGreaterThan(1);
    expect(result.anchors).toBe(1);
    expect(result.headers && result.bounds && result.complete && result.end).toBe(true);
    expect(result.overflow).toBe(false);
});
