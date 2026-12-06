import { expect, test } from '@playwright/test';
test('wide tables with long notes retain manuscript order and every row across double-column pages', async ({ page }) => {
    test.setTimeout(150000);
    await page.goto('/masters/?master=psg-ch-swiss');
    await expect(page.locator('#proof-output')).toHaveAttribute('data-master', 'psg-ch-swiss', { timeout: 60000 });
    const rows = await page.evaluate(async ({ engineURL, coreURL, composeURL, markdownURL }) => {
        const { Measurer, bookClass, bookLang, bookVars, loadFonts, prepareChapter, paginateChapter } = (await import(engineURL));
        const { layoutFor, createChapter } = (await import(coreURL));
        const { pageHTML } = (await import(composeURL));
        const { runsText } = (await import(markdownURL));
        const results = [];
        for (const id of ['psg-ch-swiss', 'psg-cn-gb']) {
            const layout = { ...layoutFor(id, 'tc'), columns: 2, direction: 'horizontal', chapterOpening: 'dedicated', noteNumbering: 'chapter' };
            const size = { width: 185, height: 240 };
            // Maritime has a wider eight-track first column. Use a broader table
            // there, rather than assume a ten-column numeric fixture must span.
            const columnCount = id === 'psg-kr-essay' ? 12 : 10;
            const headers = Array.from({ length: columnCount }, (_, i) => 'H' + (i + 1));
            const data = Array.from({ length: 65 }, (_, i) => ['ROW' + String(i + 1).padStart(3, '0') + (i === 0 ? '[^a]' : ''), ...Array.from({ length: columnCount - 1 }, (_, j) => String((id === 'psg-kr-essay' ? 1000 : 100) + j + i))]);
            const table = [headers, headers.map(() => '---'), ...data].map(r => '| ' + r.join(' | ') + ' |').join('\n');
            const note = '長注起始。' + '資料來源與政策證據必須完整保留。'.repeat(170) + '**長注結束。**';
            const raw = createChapter('# 跨欄表格校樣\n\n前置唯一標記。' + '先讀正文再讀表格。'.repeat(20) + '\n\n' + table + '\n\n後置唯一標記。' + '後續雙欄內容維持順序。'.repeat(50) + '\n\n[^a]: ' + note, 0, 'body');
            const prepared = prepareChapter(raw, 1, layout, []);
            await loadFonts(layout, prepared.text);
            const m = new Measurer(layout, size), book = document.createElement('div');
            book.className = bookClass(layout);
            book.lang = bookLang(layout);
            book.style.cssText = 'position:absolute;left:-10000px;top:0';
            for (const [k, v] of Object.entries(bookVars(layout, size)))
                book.style.setProperty(k, v);
            document.body.append(book);
            try {
                const result = paginateChapter(prepared, m, layout, []);
                const ids = [];
                let before = -1, after = -1, first = -1, last = -1, spans = 0, header = true, fit = true, reference = '', refs = 0;
                let recovered = '';
                const labels = [];
                for (const [i, p] of result.pages.entries()) {
                    book.innerHTML = pageHTML({ ...p, recto: i % 2 === 0, head: '', folio: String(i + 1), showHead: false, showFolio: false }, i);
                    const body = book.querySelector('.ip-body');
                    if (!body)
                        continue;
                    const bounds = body.getBoundingClientRect();
                    const span = body.querySelector('.ip-span');
                    const table = span?.querySelector('table');
                    const frameText = Array.from(body.querySelectorAll('.ip-frame')).map(f => f.textContent ?? '').join('');
                    if (frameText.includes('前置唯一標記'))
                        before = i;
                    if (frameText.includes('後置唯一標記'))
                        after = i;
                    if (table) {
                        spans++;
                        if (first < 0)
                            first = i;
                        last = i;
                        header &&= table.querySelectorAll('thead th').length === columnCount;
                        for (const tr of table.querySelectorAll('tbody tr')) {
                            const row = tr.textContent?.match(/ROW\d{3}/)?.[0];
                            if (row)
                                ids.push(row);
                        }
                        const rect = table.getBoundingClientRect();
                        fit &&= rect.bottom <= bounds.bottom + 1 && rect.right <= bounds.right + 1 && rect.left >= bounds.left - 1;
                    }
                    for (const ref of body.querySelectorAll('.ip-fnref')) {
                        refs++;
                        reference = ref.textContent ?? '';
                    }
                    for (const note of body.querySelectorAll('.ip-note')) {
                        const clone = note.cloneNode(true);
                        labels.push(clone.querySelector('.ip-nl')?.textContent ?? '');
                        clone.querySelector('.ip-nl')?.remove();
                        clone.querySelector('.ip-note-next')?.remove();
                        recovered += clone.textContent ?? '';
                        fit &&= note.getBoundingClientRect().bottom <= bounds.bottom + 1;
                    }
                    for (const frame of body.querySelectorAll('.ip-frame')) {
                        for (const el of Array.from(frame.children))
                            fit &&= el.getBoundingClientRect().bottom <= frame.getBoundingClientRect().bottom + 1;
                    }
                }
                results.push({ id, ids, spans, header, fit, before, after, first, last, refs, complete: recovered === runsText(prepared.notes.get('a') ?? []), numbering: labels.length > 1 && labels.every(n => n === reference), overflow: result.pages.some(p => p.overflow) });
            }
            finally {
                m.destroy();
                book.remove();
            }
        }
        return results;
    }, { engineURL: '/src/interior/engine.ts', coreURL: '/src/core/interior.ts', composeURL: '/src/interior/compose.ts', markdownURL: '/src/interior/markdown.ts' });
    for (const r of rows) {
        expect(r.spans, r.id).toBeGreaterThan(1);
        expect(r.ids, r.id).toEqual(Array.from({ length: 65 }, (_, i) => 'ROW' + String(i + 1).padStart(3, '0')));
        expect(r.before, r.id).toBeGreaterThanOrEqual(0);
        expect(r.first, r.id).toBeGreaterThan(r.before);
        expect(r.after, r.id).toBeGreaterThanOrEqual(r.last);
        expect(r.header && r.fit && r.complete && r.numbering, r.id).toBe(true);
        expect(r.refs, r.id).toBe(1);
        expect(r.overflow, r.id).toBe(false);
    }
});
