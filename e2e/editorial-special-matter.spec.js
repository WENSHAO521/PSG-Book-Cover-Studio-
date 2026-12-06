import { expect, test } from '@playwright/test';
test('special matter retains authored placement, unnumbered headings and real folios', async ({ page }) => {
    test.setTimeout(120000);
    await page.goto('/masters/?master=psg-kr-essay');
    await expect(page.locator('#proof-output')).toHaveAttribute('data-master', 'psg-kr-essay', { timeout: 60000 });
    const result = await page.evaluate(async ({ engineURL, coreURL, composeURL, projectURL }) => {
        const { Measurer, loadFonts, prepareChapter, paginateChapter } = (await import(engineURL));
        const { layoutFor, createChapter, defaultInterior } = (await import(coreURL));
        const { composeVolume } = (await import(composeURL));
        const { createProject } = (await import(projectURL));
        const raw = [createChapter('# 序言：研究背景\n\n序言內容。'), createChapter('# 導論：研究問題\n\n導論內容。'), createChapter('# 序列分析\n\n正文內容。'), createChapter('# 結語\n\n結語內容。'), createChapter('# 致謝\n\n致謝內容。', 0, 'back'), createChapter('# 跋文\n\n跋文內容。')];
        const layout = layoutFor('psg-kr-essay', 'tc');
        const chapters = raw.map((c, i) => prepareChapter(c, i === 2 ? 1 : 0, layout, []));
        await loadFonts(layout, chapters.map(c => c.text).join(''));
        const m = new Measurer(layout, { width: 170, height: 240 });
        try {
            const layouts = new Map(chapters.map(c => [c.id, paginateChapter(c, m, layout, [])]));
            const base = defaultInterior('tc');
            const volume = composeVolume({ project: createProject('blank'), interior: { ...base, layout, chapters: raw }, volume: 0, chapters, layouts, startPage: 7, measurer: m });
            return chapters.map(c => {
                const idx = volume.chapterStart[c.id], p = volume.pages[idx];
                return { kind: c.kind, role: c.specialRole ?? null, label: c.label, folio: p.folio, deco: !!p.deco, semantic: c.specialRole ? !!p.span?.includes('matter-' + c.specialRole) : true, mapped: volume.contents.some(e => e.chapter === c.id && e.page === idx && e.folio === p.folio), overflow: !!p.overflow };
            });
        }
        finally {
            m.destroy();
        }
    }, { engineURL: '/src/interior/engine.ts', coreURL: '/src/core/interior.ts', composeURL: '/src/interior/compose.ts', projectURL: '/src/core/project.ts' });
    expect(result.map(r => r.kind)).toEqual(['front', 'body', 'body', 'body', 'back', 'back']);
    expect(result.map(r => r.role)).toEqual(['foreword', 'introduction', null, 'conclusion', 'acknowledgements', 'afterword']);
    expect(result[0]?.folio).toMatch(/^[ivxlcdm]+$/);
    expect(result[1]?.folio).toBe('7');
    expect(result[2]?.deco).toBe(true);
    for (const row of result) {
        expect(row.mapped && row.semantic && !row.overflow).toBe(true);
        if (row.role) {
            expect(row.label).toBe('');
            expect(row.deco).toBe(false);
        }
    }
});
