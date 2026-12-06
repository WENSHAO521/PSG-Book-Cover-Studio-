import { expect, test } from '@playwright/test';
test('the marginal-note master render measured mirrored outer rails', async ({ page }) => {
    test.setTimeout(120_000);
    await page.goto('/masters/?master=psg-ch-swiss&uniform');
    await expect(page.locator('#proof-output')).toHaveAttribute('data-master', 'psg-ch-swiss', { timeout: 60000 });
    const rows = await page.evaluate(async ({ engineURL, composeURL, coreURL, mastersURL }) => {
        const { Measurer, bookClass, bookVars, bookLang, loadFonts, prepareChapter, paginateChapter, marginGrid, PX_PER_MM } = (await import(engineURL));
        const { pageHTML } = (await import(composeURL));
        const { createChapter, layoutFor } = (await import(coreURL));
        const { SPECS } = (await import(mastersURL));
        const rows = [];
        for (const id of ['psg-ch-swiss']) {
            const layout = layoutFor(id, 'tc');
            const size = { width: 170, height: 240 };
            const text = '# 旁註校樣\n\n' + Array.from({ length: 20 }, () => '正文排版需保持閱讀連續性。'.repeat(10)).join('\n\n') + '\n\n這是正文與注釋。[^a]\n\n[^a]: 旁註完整性檢核。\n\n正文末尾完整性檢核。';
            const prepared = prepareChapter(createChapter(text, 0, 'body'), 1, layout, []);
            await loadFonts(layout, prepared.text);
            const m = new Measurer(layout, size);
            const book = document.createElement('div');
            book.className = bookClass(layout);
            book.lang = bookLang(layout);
            book.style.cssText = 'position:absolute;left:-10000px;top:0';
            for (const [key, val] of Object.entries(bookVars(layout, size)))
                book.style.setProperty(key, val);
            document.body.append(book);
            try {
                const result = paginateChapter(prepared, m, layout, []);
                const withNote = result.pages.find(p => p.kind === 'body' && p.notes.length && p.marginNotes);
                if (!withNote)
                    throw new Error('Missing actual marginal note: ' + id);
                const sample = (recto) => {
                    book.innerHTML = pageHTML({ ...withNote, recto, head: '', folio: '1', showHead: false, showFolio: false }, 0);
                    const frame = book.querySelector('.ip-frame').getBoundingClientRect();
                    const notes = book.querySelector('.ip-notes');
                    const rect = notes.getBoundingClientRect();
                    return { frame: frame.width / PX_PER_MM, rail: rect.width / PX_PER_MM, gap: (recto ? rect.left - frame.right : frame.left - rect.right) / PX_PER_MM,
                        note: notes.textContent, fits: notes.scrollHeight <= notes.clientHeight + 1 };
                };
                const spec = SPECS[id];
                rows.push({ id, right: sample(true), left: sample(false), target: spec.sideW, gutter: spec.gutter,
                    fallback: marginGrid(layout, { width: 70, height: 240 })?.ok,
                    endnotes: marginGrid({ ...layout, noteNumbering: 'endnote' }, size) === undefined,
                    complete: result.pages.flatMap(p => p.frames.flat()).join('').includes('正文末尾完整性檢核'),
                    overflow: result.pages.some(p => p.overflow) });
            }
            finally {
                m.destroy();
                book.remove();
            }
        }
        return rows;
    }, { engineURL: '/src/interior/engine.ts', composeURL: '/src/interior/compose.ts', coreURL: '/src/core/interior.ts', mastersURL: '/src/interior/masters/index.ts' });
    expect(rows).toHaveLength(1);
    for (const row of rows) {
        expect(row.right.rail).toBeCloseTo(row.target, 1);
        expect(row.left.rail).toBeCloseTo(row.target, 1);
        expect(row.right.gap).toBeCloseTo(row.gutter, 1);
        expect(row.left.gap).toBeCloseTo(row.gutter, 1);
        expect(row.right.frame).toBeCloseTo(row.left.frame, 1);
        expect(row.right.note).toContain('旁註完整性檢核');
        expect(row.left.note).toEqual(row.right.note);
        expect(row.right.fits && row.left.fits && row.complete && row.endnotes).toBe(true);
        expect(row.fallback).toBe(false);
        expect(row.overflow).toBe(false);
    }
});
