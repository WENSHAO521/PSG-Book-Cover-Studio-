import { expect, test } from '@playwright/test';
test('long notes retain complete text and reference numbering in dedicated continuation leaves', async ({ page }) => {
    test.setTimeout(120000);
    await page.goto('/masters/?master=psg-ch-swiss');
    await expect(page.locator('#proof-output')).toHaveAttribute('data-master', 'psg-ch-swiss', { timeout: 60000 });
    const rows = await page.evaluate(async ({ engineURL, coreURL, composeURL, projectURL, markdownURL }) => {
        const { Measurer, loadFonts, prepareChapter, paginateChapter, bookClass, bookVars, bookLang } = (await import(engineURL));
        const { layoutFor, createChapter, defaultInterior } = (await import(coreURL));
        const { composeVolume, pageHTML } = (await import(composeURL));
        const { createProject } = (await import(projectURL));
        const { runsText } = (await import(markdownURL));
        const rows = [];
        for (const id of ['psg-ch-swiss', 'psg-fr-gallimard']) {
            const layout = { ...layoutFor(id, 'tc'), noteNumbering: 'chapter' }, size = { width: 170, height: 240 };
            const note = '長注起始。' + '注釋中的文獻證據必須完整保留。'.repeat(250) + '**長注末尾。**';
            const raw = createChapter('# 長注校樣\n\n引用位置。[^a]\n\n<!-- pagebreak -->\n\n## 續注後小節\n\n正文結尾。\n\n[^a]: ' + note, 0, 'body');
            const chapter = prepareChapter(raw, 1, layout, []);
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
                const interior = { ...defaultInterior('tc'), layout, chapters: [raw] };
                const volume = composeVolume({ project: createProject('blank'), interior, volume: 0, chapters: [chapter], layouts: new Map([[raw.id, result]]), startPage: 1, measurer: m });
                const labels = [], parts = [];
                let recovered = '', bounds = true, hasBold = false;
                let reference = -1, refLabel = '', marker = false;
                for (const [i, p] of volume.pages.entries()) {
                    book.innerHTML = pageHTML(p, i);
                    const ref = book.querySelector('.ip-fnref');
                    if (ref) {
                        reference = i;
                        refLabel = ref.textContent ?? '';
                    }
                    const noteEl = book.querySelector('.ip-note');
                    if (!noteEl)
                        continue;
                    const clone = noteEl.cloneNode(true);
                    labels.push(clone.querySelector('.ip-nl')?.textContent ?? '');
                    clone.querySelector('.ip-nl')?.remove();
                    marker = marker || !!clone.querySelector('.ip-note-next');
                    clone.querySelector('.ip-note-next')?.remove();
                    recovered += clone.textContent ?? '';
                    hasBold = hasBold || !!clone.querySelector('strong');
                    if (p.noteContinuation) {
                        parts.push(i);
                        const body = book.querySelector('.ip-body');
                        bounds = bounds && noteEl.getBoundingClientRect().bottom <= body.getBoundingClientRect().bottom + 1;
                    }
                }
                const heading = volume.contents.find(e => e.text.includes('續注後小節'));
                const after = volume.pages.findIndex(p => p.kind === 'body' && p.frames.flat().join('').includes('續注後小節'));
                rows.push({ id, complete: recovered === runsText(chapter.notes.get('a') ?? []), labels, refLabel, marker, hasBold, bounds, parts, reference, after, toc: heading?.page === after, overflow: result.pages.some(p => p.overflow) });
            }
            finally {
                m.destroy();
                book.remove();
            }
        }
        return rows;
    }, { engineURL: '/src/interior/engine.ts', coreURL: '/src/core/interior.ts', composeURL: '/src/interior/compose.ts', projectURL: '/src/core/project.ts', markdownURL: '/src/interior/markdown.ts' });
    for (const row of rows) {
        expect(row.parts.length).toBeGreaterThan(0);
        expect(row.parts[0]).toBe(row.reference + 1);
        expect(row.parts.at(-1)).toBeLessThan(row.after);
        expect(row.labels.every(x => x === row.refLabel)).toBe(true);
        expect(row.complete, row.id + ' complete note text').toBe(true);
        expect(row.marker, row.id + ' continuation marker').toBe(true);
        expect(row.hasBold, row.id + ' inline formatting').toBe(true);
        expect(row.bounds, row.id + ' actual page bounds').toBe(true);
        expect(row.toc, row.id + ' TOC mapping').toBe(true);
        expect(row.overflow).toBe(false);
    }
});
