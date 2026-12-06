import { expect, test } from '@playwright/test';
test('bibliography entries and appendix identifiers retain source order and references', async ({ page }) => {
    test.setTimeout(120000);
    await page.goto('/masters/?master=psg-fr-gallimard');
    await expect(page.locator('#proof-output')).toHaveAttribute('data-master', 'psg-fr-gallimard', { timeout: 60000 });
    const result = await page.evaluate(async ({ engineURL, coreURL, composeURL }) => {
        const { Measurer, bookClass, bookLang, bookVars, loadFonts, prepareChapter, paginateChapter, collectAnchors } = (await import(engineURL));
        const { layoutFor, createChapter } = (await import(coreURL));
        const { pageHTML } = (await import(composeURL));
        const layout = { ...layoutFor('psg-fr-gallimard', 'tc'), columns: 1 }, size = { width: 170, height: 240 };
        const entries = Array.from({ length: 36 }, (_, i) => 'R' + String(i + 1).padStart(3, '0') + ' ' + ('文獻資料與出版資訊完整保留。'.repeat(5)) + ' END' + String(i + 1).padStart(3, '0'));
        const raw = createChapter('# 參考文獻\n\n' + entries.join('\n\n'));
        const appendix = createChapter('# 附錄 A：原始資料 {#app}\n\n表：校樣 {#tbl}\n\n| 項目 | 內容 |\n| --- | --- |\n| A | B |');
        const chapter = prepareChapter(raw, 0, layout, []);
        const a = prepareChapter(appendix, 0, layout, []);
        await loadFonts(layout, chapter.text + a.text);
        const m = new Measurer(layout, size), book = document.createElement('div');
        book.className = bookClass(layout);
        book.lang = bookLang(layout);
        book.style.cssText = 'position:absolute;left:-10000px;top:0';
        for (const [k, v] of Object.entries(bookVars(layout, size)))
            book.style.setProperty(k, v);
        document.body.append(book);
        try {
            const output = paginateChapter(chapter, m, layout, []);
            const texts = [];
            let intact = true, fit = true;
            for (const [i, p] of output.pages.entries()) {
                book.innerHTML = pageHTML({ ...p, recto: i % 2 === 0, head: '', folio: String(i + 1), showHead: false, showFolio: false }, i);
                for (const el of book.querySelectorAll('.ip-ref')) {
                    const t = el.textContent ?? '';
                    texts.push(t);
                    intact = intact && /^R\d{3}/.test(t) && /END\d{3}$/.test(t) && !el.classList.contains('ip-cont');
                    const frame = el.closest('.ip-frame');
                    fit = fit && el.getBoundingClientRect().bottom <= frame.getBoundingClientRect().bottom + 1;
                }
            }
            const tbl = a.blocks.find(b => b.type === 'table');
            const anchors = collectAnchors([appendix], new Map(), layout);
            return { pages: output.pages.length, intact, fit, complete: JSON.stringify(texts.map(t => t.replace(/\s/g, ''))) === JSON.stringify(entries.map(t => t.replace(/\s/g, ''))), overflow: output.pages.some(p => p.overflow), label: tbl?.label, reference: anchors.get('tbl') };
        }
        finally {
            m.destroy();
            book.remove();
        }
    }, { engineURL: '/src/interior/engine.ts', coreURL: '/src/core/interior.ts', composeURL: '/src/interior/compose.ts' });
    expect(result.pages).toBeGreaterThan(1);
    expect(result.intact).toBe(true);
    expect(result.fit).toBe(true);
    expect(result.complete).toBe(true);
    expect(result.overflow).toBe(false);
    expect(result.label).toBe('表 A-1');
    expect(result.reference).toBe(result.label);
});
