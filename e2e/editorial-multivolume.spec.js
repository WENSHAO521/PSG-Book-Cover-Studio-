import { expect, test } from '@playwright/test';
test('whole-set composition converges for independent and continuous folios', async ({ page }) => {
    test.setTimeout(120000);
    await page.goto('/masters/?master=psg-fr-gallimard');
    await expect(page.locator('#proof-output')).toHaveAttribute('data-master', 'psg-fr-gallimard', { timeout: 60000 });
    const result = await page.evaluate(async ({ engineURL, coreURL, projectURL, typesetURL }) => {
        const { Measurer, loadFonts, prepareChapter, paginateChapter } = (await import(engineURL));
        const { layoutFor, createChapter, defaultInterior, defaultIndex } = (await import(coreURL));
        const { createProject } = (await import(projectURL));
        const { composePreparedVolumes, chapterNumbers, volumeChapters } = (await import(typesetURL));
        const project = createProject('blank');
        project.volumes.push({ ...project.volumes[0], id: 'proof-v2' });
        const raw = [createChapter('# 前言：上冊\n\n[[制度]] 校樣。', 0), createChapter('# 上冊研究\n\n[[制度]] 原稿。\n\n' + Array.from({ length: 25 }, (_, i) => '## 上冊節' + (i + 1) + '\n\n原稿資料。').join('\n\n'), 0), createChapter('# 前言：下冊\n\n[[制度]] 校樣。', 1), createChapter('# 下冊研究\n\n[[制度]] 原稿。\n\n## 下冊節\n\n補充內容。', 1)];
        const layout = { ...layoutFor('psg-fr-gallimard', 'tc'), chapterOpening: 'inline' };
        const base = defaultInterior('tc'), results = [];
        for (const continuous of [false, true]) {
            const interior = { ...base, layout, chapters: raw, front: { ...base.front, setToc: 'every', setTocDepth: 2, tocDepth: 2 }, index: { ...defaultIndex('tc'), scope: 'book' }, paging: { [project.volumes[0].id]: { startPage: 7 }, [project.volumes[1].id]: { startPage: continuous ? null : 1 } } };
            const numbers = chapterNumbers(interior, 2);
            const laid = [];
            try {
                for (let v = 0; v < 2; v++) {
                    const prepared = volumeChapters(interior, v).map(c => prepareChapter(c, numbers.get(c.id) ?? 0, layout, []));
                    await loadFonts(layout, prepared.map(c => c.text).join(''));
                    const m = new Measurer(layout, { width: 170, height: 240 });
                    laid.push({ m, prepared, layouts: new Map(prepared.map(c => [c.id, paginateChapter(c, m, layout, [])])) });
                }
                const volumes = composePreparedVolumes(project, interior, laid, 0, 1, [], true);
                const parser = new DOMParser();
                const expected = volumes.flatMap(v => v.contents.filter(e => e.level <= 2).map(e => [e.text, e.folio]));
                let matching = true;
                for (const v of volumes) {
                    const html = v.pages.flatMap(p => p.frames.flat()).join('');
                    const doc = parser.parseFromString(html, 'text/html');
                    const rows = Array.from(doc.querySelectorAll('.ip-toc[data-toc-scope="set"]:not(.ip-toc-vol)')).map(el => [el.querySelector('.ip-toc-t')?.textContent, el.querySelector('.ip-toc-p')?.textContent]);
                    matching = matching && JSON.stringify(rows) === JSON.stringify(expected);
                }
                results.push({ continuous, matching, starts: volumes.map(v => v.bodyFirst), previousLast: volumes[0].bodyLast, parity: volumes.every(v => v.pages.every((p, i) => p.recto === (i % 2 === 0))), mapped: volumes.every(v => v.contents.every(e => v.pages[e.page]?.folio === e.folio)), settled: volumes.every(v => !v.warnings.some(w => w.includes('未達穩定'))), indexLast: volumes[0].indexStart < 0 && volumes[1].indexStart >= 0 });
            }
            finally {
                for (const l of laid)
                    l.m.destroy();
            }
        }
        return results;
    }, { engineURL: '/src/interior/engine.ts', coreURL: '/src/core/interior.ts', projectURL: '/src/core/project.ts', typesetURL: '/src/interior/useTypeset.ts' });
    expect(result[0]?.starts).toEqual([7, 1]);
    expect(result[1]?.starts[1]).toBe(result[1].previousLast + 1);
    for (const row of result) {
        expect(row.matching && row.parity && row.mapped && row.settled && row.indexLast, JSON.stringify(row)).toBe(true);
    }
});
test('three-volume mixed chains preserve real index hits and independent preview ranges', async ({ page }) => {
    test.setTimeout(120000);
    await page.goto('/masters/?master=psg-fr-gallimard');
    await expect(page.locator('#proof-output')).toHaveAttribute('data-master', 'psg-fr-gallimard', { timeout: 60000 });
    const result = await page.evaluate(async ({ engineURL, coreURL, projectURL, typesetURL }) => {
        const { Measurer, loadFonts, prepareChapter, paginateChapter } = (await import(engineURL));
        const { layoutFor, createChapter, defaultInterior, defaultIndex } = (await import(coreURL));
        const { createProject } = (await import(projectURL));
        const { composePreparedVolumes, chapterNumbers, volumeChapters, requiredVolumeRange } = (await import(typesetURL));
        const project = createProject('blank');
        project.volumes.push({ ...project.volumes[0], id: 'mixed-v2' }, { ...project.volumes[0], id: 'mixed-v3' });
        const raw = Array.from({ length: 3 }, (_, v) => [
            createChapter('# 前言：第' + (v + 1) + '冊\n\n[[制度]] 書前資料。', v),
            createChapter('# 第' + (v + 1) + '冊研究\n\n[[制度]] 正文資料。\n\n' + Array.from({ length: 12 }, (_, i) => '## 子節' + (i + 1) + '\n\n' + '研究資料。'.repeat(18)).join('\n\n'), v),
        ]).flat();
        const layout = { ...layoutFor('psg-fr-gallimard', 'tc'), chapterOpening: 'inline' };
        const base = defaultInterior('tc');
        const interior = { ...base, layout, chapters: raw, front: { ...base.front, setToc: 'every', setTocDepth: 2 }, index: { ...defaultIndex('tc'), enabled: true, scope: 'book' }, paging: { [project.volumes[0].id]: { startPage: 7 }, [project.volumes[1].id]: { startPage: 1 }, [project.volumes[2].id]: { startPage: null } } };
        const withoutSet = { ...interior, front: { ...interior.front, setToc: 'off' }, index: { ...interior.index, enabled: false } };
        const ranges = [requiredVolumeRange(project, interior, 1), requiredVolumeRange(project, withoutSet, 1), requiredVolumeRange(project, withoutSet, 2), requiredVolumeRange(project, { ...interior, front: withoutSet.front }, 2)];
        const numbers = chapterNumbers(interior, 3), laid = [];
        try {
            for (let v = 0; v < 3; v++) {
                const prepared = volumeChapters(interior, v).map(c => prepareChapter(c, numbers.get(c.id) ?? 0, layout, []));
                await loadFonts(layout, prepared.map(c => c.text).join(''));
                const m = new Measurer(layout, { width: 160 + v * 5, height: 230 + v * 5 });
                laid.push({ m, prepared, layouts: new Map(prepared.map(c => [c.id, paginateChapter(c, m, layout, [])])) });
            }
            const volumes = composePreparedVolumes(project, interior, laid, 0, 2, [], true);
            const expected = volumes.flatMap(v => v.indexHits.get('制度') ?? []);
            const actual = volumes[2].index.flatMap(g => g.entries).find(e => e.term === '制度')?.hits ?? [];
            const key = (h) => h.volume + ':' + h.page + ':' + h.folio;
            const exact = JSON.stringify(actual.map(key)) === JSON.stringify([...new Set(expected.map(key))]);
            const physical = actual.every(h => volumes[h.volume]?.pages[h.page]?.folio === h.folio);
            const full = composePreparedVolumes(project, withoutSet, laid, 0, 2, [], false);
            const partial = composePreparedVolumes(project, withoutSet, laid.slice(1), 1, 2, [], false);
            return { ranges, exact, physical, hitCount: actual.length, starts: volumes.map(v => v.bodyFirst), last2: volumes[1].bodyLast, settled: volumes.every(v => !v.warnings.some(w => w.includes('未達穩定'))), indexPositions: volumes.map(v => v.indexStart), partialMatches: partial.every((v, i) => v.bodyFirst === full[i + 1].bodyFirst && v.bodyLast === full[i + 1].bodyLast && JSON.stringify(v.contents) === JSON.stringify(full[i + 1].contents)) };
        }
        finally {
            for (const l of laid)
                l.m.destroy();
        }
    }, { engineURL: '/src/interior/engine.ts', coreURL: '/src/core/interior.ts', projectURL: '/src/core/project.ts', typesetURL: '/src/interior/useTypeset.ts' });
    expect(result.ranges).toEqual([{ first: 0, last: 2, needAll: true }, { first: 1, last: 1, needAll: false }, { first: 1, last: 2, needAll: false }, { first: 0, last: 2, needAll: false }]);
    expect(result.starts).toEqual([7, 1, result.last2 + 1]);
    expect(result.hitCount).toBe(6);
    expect(result.exact && result.physical && result.settled && result.partialMatches).toBe(true);
    expect(result.indexPositions.slice(0, 2)).toEqual([-1, -1]);
    expect(result.indexPositions[2]).toBeGreaterThanOrEqual(0);
});
