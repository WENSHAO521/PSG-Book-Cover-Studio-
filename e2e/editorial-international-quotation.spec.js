import { expect, test } from '@playwright/test';
test('international masters paginate a long English quotation without losing source text', async ({ page }) => {
    test.setTimeout(180000);
    await page.goto('/masters/?master=psg-uk-penguin');
    await expect(page.locator('#proof-output')).toHaveAttribute('data-master', 'psg-uk-penguin', { timeout: 60000 });
    const results = await page.evaluate(async ({ engineURL, coreURL, composeURL }) => {
        const { Measurer, bookClass, bookLang, bookVars, loadFonts, prepareChapter, paginateChapter } = (await import(engineURL));
        const { layoutFor, createChapter } = (await import(coreURL));
        const { pageHTML } = (await import(composeURL));
        const masters = ['collegiate', 'english-humanities', 'english-theory', 'modern-academic', 'comparative', 'global-studies', 'interdisciplinary', 'international'];
        // Synthetic editorial test prose, not a quotation attributed to a real author.
        const quote = Array.from({ length: 140 }, (_, i) => 'Passage ' + String(i + 1).padStart(3, '0') + ': The editorial proof preserves the sequence of the original words and the boundaries of the printed text.').join(' ');
        const normalize = (s) => s.replace(/\s+/g, '');
        const md = '# Evidence and Interpretation\n\nOpening paragraph.\n\n> ' + quote + '\n\nEnd of the quotation proof.';
        const results = [];
        for (const name of masters) {
            const id = 'psg-' + name;
            const layout = { ...layoutFor(id, 'tc'), chapterOpening: 'inline', art: { mode: 'off', opacity: 100, scale: 100, x: 0, y: 0, fit: 'cover' } };
            const size = { width: 170, height: 240 };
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
                const output = paginateChapter(chapter, m, layout, []);
                const recovered = [];
                let fit = true, quotePages = 0;
                for (const [i, p] of output.pages.entries()) {
                    book.innerHTML = pageHTML({ ...p, recto: i % 2 === 0, head: '', folio: String(i + 1), showHead: false, showFolio: false }, i);
                    const fragments = Array.from(book.querySelectorAll('.ip-frame .ip-quote'));
                    if (fragments.length)
                        quotePages++;
                    for (const el of fragments) {
                        const frame = el.closest('.ip-frame');
                        const bounds = frame.getBoundingClientRect(), box = el.getBoundingClientRect();
                        fit = fit && box.left >= bounds.left - 1 && box.right <= bounds.right + 1 && box.bottom <= bounds.bottom + 1 && el.scrollWidth <= el.clientWidth + 1;
                        recovered.push(el.textContent ?? '');
                    }
                }
                results.push({ id, quotePages, fit, complete: normalize(recovered.join('')) === normalize(quote),
                    overflow: output.pages.some(p => p.overflow), ending: output.pages.flatMap(p => p.frames.flat()).join('').includes('End of the quotation proof.') });
            }
            finally {
                m.destroy();
                book.remove();
            }
        }
        return results;
    }, { engineURL: '/src/interior/engine.ts', coreURL: '/src/core/interior.ts', composeURL: '/src/interior/compose.ts' });
    for (const row of results) {
        expect(row.quotePages, row.id).toBeGreaterThan(1);
        expect(row.complete, row.id + ' exact source').toBe(true);
        expect(row.fit, row.id + ' physical bounds').toBe(true);
        expect(row.overflow, row.id + ' overflow').toBe(false);
        expect(row.ending, row.id + ' following text').toBe(true);
    }
});
