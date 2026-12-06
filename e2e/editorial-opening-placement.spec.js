import { expect, test } from '@playwright/test';
test('automatic part composition and independent recto placement preserve actual contents mapping', async ({ page }) => {
    test.setTimeout(120000);
    await page.goto('/masters/?master=psg-ch-swiss');
    await expect(page.locator('#proof-output')).toHaveAttribute('data-master', 'psg-ch-swiss', { timeout: 60000 });
    const result = await page.evaluate(async ({ engineURL, coreURL, composeURL, projectURL }) => {
        const { Measurer, bookClass, loadFonts, prepareChapter, paginateChapter, resolvedPartStyle } = (await import(engineURL));
        const { layoutFor, createChapter, defaultInterior, parseInterior } = (await import(coreURL));
        const { composeVolume } = (await import(composeURL));
        const { createProject } = (await import(projectURL));
        const raw = [createChapter('# 第一編 制度研究\n\n編首語。', 0, 'body'), createChapter('# 研究方法\n\n正文開頭。\n\n## 第一節 研究資料\n\n正文內容。', 0, 'body'), createChapter('# 第二編 政策研究\n\n第二編首語。', 0, 'body')];
        const layout = { ...layoutFor('psg-ch-swiss', 'tc'), chapterOpening: 'dedicated', partStyle: 'auto', partRecto: true, chapterRecto: false, chapterTextRecto: true, partIntro: 'next' };
        const chapters = raw.map((c, i) => prepareChapter(c, i + 1, layout, []));
        await loadFonts(layout, chapters.map(c => c.text).join(''));
        const m = new Measurer(layout, { width: 170, height: 240 });
        try {
            const layouts = new Map(chapters.map(c => [c.id, paginateChapter(c, m, layout, [])]));
            const interior = { ...defaultInterior('tc'), layout, chapters: raw };
            const args = { project: createProject('blank'), interior, volume: 0, chapters, layouts, startPage: 1, measurer: m };
            const volume = composeVolume(args);
            const parts = chapters.filter(c => c.part).map(c => volume.pages[volume.chapterStart[c.id]]);
            const chapter = chapters.find(c => !c.part);
            const start = volume.chapterStart[chapter.id];
            const firstBody = volume.pages.findIndex((p, i) => i > start && p.chapter === chapter.id && p.kind === 'body');
            const parsed = parseInterior(interior, 'tc', 1);
            return { styles: ['psg-fr-gallimard', 'psg-uk-penguin', 'psg-cn-gb', 'psg-jp-bunko', 'psg-kr-essay', 'psg-ch-swiss'].map(template => resolvedPartStyle({ ...layout, template })), cls: bookClass(layout), legacy: resolvedPartStyle({ ...layout, partStyle: undefined }), manual: resolvedPartStyle({ ...layout, partStyle: 'left' }), parts: parts.length, partRecto: parts.every(p => p?.recto && !p.showFolio && !p.showHead), opening: volume.pages[start]?.kind === 'opening', bodyRecto: firstBody >= 0 && volume.pages[firstBody]?.recto, bodyAfterOpening: firstBody > start, mapped: volume.contents.every(e => volume.pages[e.page]?.folio === e.folio), saved: parsed?.layout.partStyle === 'auto' && parsed.layout.partRecto === true && parsed.layout.chapterTextRecto === true };
        }
        finally {
            m.destroy();
        }
    }, { engineURL: '/src/interior/engine.ts', coreURL: '/src/core/interior.ts', composeURL: '/src/interior/compose.ts', projectURL: '/src/core/project.ts' });
    expect(result.styles).toEqual(['center', 'center', 'center', 'center', 'center', 'left']);
    expect(result.cls).toContain('part-left part-auto');
    expect(result.legacy).toBe('center');
    expect(result.manual).toBe('left');
    expect(result.parts).toBe(2);
    expect(result.partRecto).toBe(true);
    expect(result.opening).toBe(true);
    expect(result.bodyRecto && result.bodyAfterOpening && result.mapped && result.saved).toBe(true);
});
test('chapter-opening art, part folios and pagination in all three modes', async ({ page }) => {
    test.setTimeout(120000);
    await page.goto('/masters/?master=psg-kr-essay');
    await expect(page.locator('#proof-output')).toHaveAttribute('data-master', 'psg-kr-essay', { timeout: 60000 });
    const result = await page.evaluate(async ({ engineURL, coreURL, composeURL, projectURL }) => {
        const { Measurer, loadFonts, prepareChapter, paginateChapter } = (await import(engineURL));
        const { layoutFor, createChapter, defaultInterior, parseInterior } = (await import(coreURL));
        const { composeVolume } = (await import(composeURL));
        const { createProject } = (await import(projectURL));
        const raw = [createChapter('# 第一編 理論研究\n\n編首語。', 0, 'body'), createChapter('# 第一章 制度文本\n\n正文。\n\n## 第一節 研究資料\n\n文字內容。', 0, 'body')];
        const images = [{ id: 'part', name: 'part.png', src: 'data:image/png;base64,AAAA', width: 2000, height: 1200 }, { id: 'chapter', name: 'chapter.png', src: 'data:image/png;base64,AAAB', width: 2000, height: 1200 }];
        const art = { mode: 'custom', opacity: 100, scale: 75, x: 0, y: 0, fit: 'contain' };
        const base = layoutFor('psg-kr-essay', 'tc');
        const rows = [];
        for (const direction of ['horizontal', 'vertical'])
            for (const columns of (direction === 'vertical' ? [1] : [1, 2])) {
                const layout = { ...base, direction, columns, partIntro: 'next', chapterOpening: 'dedicated', partFolio: true, chapterFolio: false, art: { ...art, imageId: 'chapter' } };
                const chapters = raw.map((c, i) => prepareChapter(c, i + 1, layout, images));
                await loadFonts(layout, chapters.map(c => c.text).join(''));
                const m = new Measurer(layout, { width: 170, height: 240 });
                try {
                    const layouts = new Map(chapters.map(c => [c.id, paginateChapter(c, m, layout, images)]));
                    const interior = { ...defaultInterior('tc'), layout, chapters: raw, images };
                    const vol = composeVolume({ project: createProject('blank'), interior, volume: 0, chapters, layouts, startPage: 1, measurer: m });
                    const p = vol.pages[vol.chapterStart[chapters[0].id]], c = vol.pages[vol.chapterStart[chapters[1].id]];
                    const saved = parseInterior(interior, 'tc', 1)?.layout;
                    rows.push({ direction, chapter: !!c?.deco?.includes('base64,AAAB'), openingOverflow: !!c?.overflow, partFolio: p?.showFolio, chapterFolio: c?.showFolio, contents: vol.contents.every(e => vol.pages[e.page]?.folio === e.folio), saved: saved?.art?.imageId === 'chapter', partBody: vol.pages.some(x => x.chapter === chapters[0].id && x.kind === 'body'), chapterBody: vol.pages.some(x => x.chapter === chapters[1].id && x.kind === 'body') });
                }
                finally {
                    m.destroy();
                }
            }
        return rows;
    }, { engineURL: '/src/interior/engine.ts', coreURL: '/src/core/interior.ts', composeURL: '/src/interior/compose.ts', projectURL: '/src/core/project.ts' });
    expect(result).toHaveLength(3);
    // 直排不用母版章首構圖，章首插畫只在橫排出現
    for (const row of result)
        expect(row).toEqual({ direction: row.direction, chapter: row.direction === 'horizontal', openingOverflow: false, partFolio: true, chapterFolio: row.chapterFolio, contents: true, saved: true, partBody: true, chapterBody: true });
});
