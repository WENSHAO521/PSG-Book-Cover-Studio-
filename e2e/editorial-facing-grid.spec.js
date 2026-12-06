import { expect, test } from '@playwright/test';
test('facing texts align to physical leaves and remap actual contents and folios', async ({ page }) => {
    test.setTimeout(120000);
    await page.goto('/masters/?master=psg-cn-gb');
    await expect(page.locator('#proof-output')).toHaveAttribute('data-master', 'psg-cn-gb', { timeout: 60000 });
    const result = await page.evaluate(async ({ engineURL, coreURL, composeURL, projectURL }) => {
        const { Measurer, loadFonts, prepareChapter, paginateChapter, bookClass, bookVars, bookLang } = (await import(engineURL));
        const { layoutFor, createChapter, defaultInterior } = (await import(coreURL));
        const { composeVolume, pageHTML } = (await import(composeURL));
        const { createProject } = (await import(projectURL));
        const layout = { ...layoutFor('psg-cn-gb', 'tc'), chapterRecto: false, chapterOpening: 'dedicated' }, size = { width: 176, height: 250 };
        const md = '# 對頁校樣\n\n前文完整性。\n\n::: facing\nOriginal facing text.\n::: translation\n對頁譯文唯一識別。\n:::\n\n## 對頁後小節\n\n後文唯一識別。\n\n::: facing\nSecond original.\n::: translation\n第二組譯文。\n:::';
        const raw = createChapter(md, 0, 'body'), chapter = prepareChapter(raw, 1, layout, []);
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
            const volume = composeVolume({ project: createProject('blank'), interior, volume: 0, chapters: [chapter], layouts: new Map([[raw.id, result]]), startPage: 8, measurer: m });
            const pairs = volume.pages.flatMap((p, i) => p.facing === 'source' ? [{ index: i, left: p.recto, right: volume.pages[i + 1]?.recto, translation: volume.pages[i + 1]?.facing === 'translation', leftFolio: Number(p.folio), rightFolio: Number(volume.pages[i + 1]?.folio) }] : []);
            const heading = volume.contents.find(e => e.text.includes('對頁後小節'));
            const sectionPage = volume.pages.findIndex(p => p.kind === 'body' && p.frames.flat().join('').includes('對頁後小節'));
            const sourceIndex = volume.pages.findIndex(p => p.facing === 'source');
            const source = volume.pages[sourceIndex];
            book.innerHTML = pageHTML(source, sourceIndex);
            const prose = book.querySelector('.ip-facing-text');
            const body = book.querySelector('.ip-body');
            const fullWidth = Math.abs(prose.getBoundingClientRect().width - body.getBoundingClientRect().width) < 1;
            const noteRaw = createChapter('# 回退\n\n::: facing\nOriginal with note.[^a]\n::: translation\n回退譯文。\n:::\n\n[^a]: 回退注釋。', 0, 'body');
            const noteResult = paginateChapter(prepareChapter(noteRaw, 1, layout, []), m, layout, []);
            return { pairs, sectionPage, heading: heading?.page, folio: heading?.folio, actualFolio: volume.pages[sectionPage]?.folio,
                fullWidth, blankBefore: volume.pages[sourceIndex - 1]?.kind === 'blank',
                last: result.pages.at(-1)?.facing, overflow: result.pages.some(p => p.overflow),
                fallback: noteResult.pages.every(p => !p.facing) && noteResult.warnings.some(w => w.includes('對頁內容無法')),
                note: noteResult.pages.some(p => p.notes.join('').includes('回退注釋')) };
        }
        finally {
            m.destroy();
            book.remove();
        }
    }, { engineURL: '/src/interior/engine.ts', coreURL: '/src/core/interior.ts', composeURL: '/src/interior/compose.ts', projectURL: '/src/core/project.ts' });
    expect(result.pairs).toHaveLength(2);
    for (const pair of result.pairs) {
        expect(pair.index % 2).toBe(1);
        expect(pair.left).toBe(false);
        expect(pair.right && pair.translation).toBe(true);
        expect(pair.rightFolio - pair.leftFolio).toBe(1);
    }
    expect(result.sectionPage).toBe(result.heading);
    expect(result.folio).toBe(result.actualFolio);
    expect(result.fullWidth && result.blankBefore && result.fallback && result.note).toBe(true);
    expect(result.last).toBe('translation');
    expect(result.overflow).toBe(false);
});
