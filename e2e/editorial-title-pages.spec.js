import { expect, test } from '@playwright/test';
test('preliminary title leaves preserve recto order and body folios in seven master series', async ({ page }) => {
    test.setTimeout(120000);
    await page.goto('/masters/?master=psg-fr-gallimard&titles');
    await expect(page.locator('#proof-output')).toHaveAttribute('data-master', 'psg-fr-gallimard', { timeout: 60000 });
    const rows = await page.evaluate(async ({ engineURL, coreURL, composeURL, projectURL }) => {
        const { Measurer, bookClass, bookLang, bookVars, loadFonts, prepareChapter, paginateChapter } = (await import(engineURL));
        const { layoutFor, createChapter, defaultInterior, parseInterior } = (await import(coreURL));
        const { composeVolume, pageHTML } = (await import(composeURL));
        const { createProject, createVolume } = (await import(projectURL));
        const project = createProject('blank');
        project.content.titleLine1 = '中國制度與公共治理研究';
        project.content.titleLine2 = '';
        project.content.subtitle = '理論與實踐';
        project.volumes[0].label = '上冊';
        project.volumes.push(createVolume(project.volumes[0].spec, '下冊'));
        const results = [];
        for (const [id, series] of [['psg-fr-gallimard', 'classic'], ['psg-ch-swiss', 'modern'], ['psg-fr-gallimard', 'humanities'], ['psg-uk-penguin', 'international'], ['psg-jp-bunko', 'eastasia'], ['psg-cn-gb', 'applied'], ['psg-kr-essay', 'signature']]) {
            const layout = layoutFor(id, 'tc'), size = { width: 170, height: 240 };
            const raw = createChapter('# 正文校樣\n\n正文資料。', 0, 'body');
            const chapter = prepareChapter(raw, 1, layout, []);
            await loadFonts(layout, chapter.text + '中國制度與公共治理研究理論與實踐校樣叢書上冊');
            const m = new Measurer(layout, size), book = document.createElement('div');
            book.className = bookClass(layout);
            book.lang = bookLang(layout);
            book.style.cssText = 'position:absolute;left:-10000px;top:0';
            for (const [k, v] of Object.entries(bookVars(layout, size)))
                book.style.setProperty(k, v);
            document.body.append(book);
            try {
                const layouts = new Map([[raw.id, paginateChapter(chapter, m, layout, [])]]);
                const baseline = { ...defaultInterior('tc'), layout, chapters: [raw] };
                const interior = { ...baseline, front: { ...baseline.front, halfTitle: true, seriesTitle: '校樣叢書', volumeTitlePage: true } };
                const args = { project, volume: 0, chapters: [chapter], layouts, startPage: 7, measurer: m };
                const before = composeVolume({ ...args, interior: baseline });
                const after = composeVolume({ ...args, interior });
                const sequence = [];
                let correct = true;
                for (const [i, p] of after.pages.entries()) {
                    if (p.kind !== 'title')
                        continue;
                    book.innerHTML = pageHTML(p, i);
                    const title = book.querySelector('.ip-title'), body = book.querySelector('.ip-body');
                    const type = title.classList.contains('ip-title-half') ? 'half' : title.classList.contains('ip-title-series') ? 'series' : title.classList.contains('ip-title-volume') ? 'volume' : 'full';
                    sequence.push(type);
                    correct = correct && p.recto && !p.showHead && !p.showFolio && !p.overflow && title.scrollHeight <= body.clientHeight + 1;
                    if (type !== 'full')
                        correct = correct && after.pages[i + 1]?.kind === 'blank';
                }
                const parsed = parseInterior(interior, 'tc', 2);
                // 3.0 母版不掛舊的 title-series-* 樣式層
                results.push({ id, sequence, correct, series: book.classList.contains('psg-v3') || book.classList.contains('title-series-' + series), frontDelta: after.frontCount - before.frontCount, bodyFirst: after.bodyFirst, bodyLast: after.bodyLast === before.bodyLast, mapped: after.contents.every(e => after.pages[e.page]?.folio === e.folio), persisted: parsed?.front.halfTitle === true && parsed.front.seriesTitle === '校樣叢書' && parsed.front.volumeTitlePage === true });
            }
            finally {
                m.destroy();
                book.remove();
            }
        }
        return results;
    }, { engineURL: '/src/interior/engine.ts', coreURL: '/src/core/interior.ts', composeURL: '/src/interior/compose.ts', projectURL: '/src/core/project.ts' });
    for (const row of rows) {
        expect(row.sequence).toEqual(['half', 'series', 'volume', 'full']);
        expect(row.frontDelta).toBe(6);
        expect(row.bodyFirst).toBe(7);
        expect(row.correct && row.series && row.bodyLast && row.mapped && row.persisted, row.id).toBe(true);
    }
});
test('oversized title metadata is flagged, not silently cropped', async ({ page }) => {
    await page.goto('/masters/?master=psg-fr-gallimard');
    await expect(page.locator('#proof-output')).toHaveAttribute('data-master', 'psg-fr-gallimard', { timeout: 60000 });
    const result = await page.evaluate(async ({ engineURL, coreURL, composeURL, projectURL }) => {
        const { Measurer, loadFonts } = (await import(engineURL));
        const { layoutFor, defaultInterior } = (await import(coreURL));
        const { composeVolume } = (await import(composeURL));
        const { createProject } = (await import(projectURL));
        const project = createProject('blank');
        project.content.titleLine1 = '超長書名校樣'.repeat(250);
        project.content.titleLine2 = '';
        const layout = layoutFor('psg-fr-gallimard', 'tc');
        await loadFonts(layout, project.content.titleLine1);
        const m = new Measurer(layout, { width: 120, height: 180 });
        try {
            const base = defaultInterior('tc');
            const result = composeVolume({ project, interior: { ...base, layout, front: { ...base.front, halfTitle: true } }, volume: 0, chapters: [], layouts: new Map(), startPage: 1, measurer: m });
            return { titles: result.pages.filter(p => p.kind === 'title').map(p => ({ overflow: p.overflow, full: p.html?.includes(project.content.titleLine1) })), warnings: result.warnings };
        }
        finally {
            m.destroy();
        }
    }, { engineURL: '/src/interior/engine.ts', coreURL: '/src/core/interior.ts', composeURL: '/src/interior/compose.ts', projectURL: '/src/core/project.ts' });
    expect(result.titles).toHaveLength(2);
    for (const title of result.titles) {
        expect(title.overflow).toBe(true);
        expect(title.full).toBe(true);
    }
    expect(result.warnings.some(w => w.includes('扉頁文字超出版心'))).toBe(true);
});
