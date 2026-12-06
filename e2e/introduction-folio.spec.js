import { expect, test } from '@playwright/test';
test('legacy introduction starts main folios in both writing directions and contents agree', async ({ page }) => {
    test.setTimeout(120000);
    await page.goto('/masters/?master=psg-cn-gb');
    await expect(page.locator('#proof-output')).toHaveAttribute('data-master', 'psg-cn-gb', { timeout: 60000 });
    const results = await page.evaluate(async ({ engineURL, coreURL, composeURL, projectURL }) => {
        const { Measurer, loadFonts, prepareChapter, paginateChapter, isVertical } = (await import(engineURL));
        const { layoutFor, parseInterior } = (await import(coreURL));
        const { composeVolume, pageHTML } = (await import(composeURL));
        const { createProject } = (await import(projectURL));
        const rows = [];
        for (const direction of ['horizontal', 'vertical']) {
            const layout = { ...layoutFor('psg-cn-gb', 'tc'), direction, folioStyle: 'arabic', chapterRecto: true, columns: 1 };
            const interior = parseInterior({ layout, chapters: [
                    { id: 'preface', kind: 'front', md: '# 前言\n\n書前文字。', volume: 0 },
                    { id: 'intro', kind: 'front', md: '# 導言\n\n研究的問題與背景。', volume: 0 },
                    { id: 'chapter', kind: 'body', md: '# 第一章 研究方法\n\n研究的正文。', volume: 0 }
                ] }, 'tc', 1);
            const chapters = interior.chapters.map(c => prepareChapter(c, c.id === 'chapter' ? 1 : 0, interior.layout, []));
            await loadFonts(interior.layout, chapters.map(c => c.text).join(''));
            const m = new Measurer(interior.layout, { width: 170, height: 240 });
            try {
                const layouts = new Map(chapters.map(c => [c.id, paginateChapter(c, m, interior.layout, [])]));
                for (const startPage of [1, 101]) {
                    const result = composeVolume({ project: createProject('blank'), interior, volume: 0, chapters, layouts, startPage, measurer: m, setToc: { groups: [{ label: '本冊', entries: [] }] } });
                    const intro = result.contents.find(e => e.chapter === 'intro');
                    const preface = result.contents.find(e => e.chapter === 'preface');
                    const chapter = result.contents.find(e => e.chapter === 'chapter');
                    const tocPages = result.pages.filter(p => p.kind === 'toc' || p.kind === 'toc-first').map((p, i) => pageHTML(p, i)).join('');
                    rows.push({ direction: isVertical(interior.layout) ? 'vertical' : 'horizontal', startPage, intro: intro.folio, preface: preface.folio, chapter: Number(chapter.folio), bodyFirst: result.bodyFirst, bodyStart: result.frontCount === intro.page, introUnnumbered: intro.num === '', mapping: result.contents.every(e => result.pages[e.page]?.folio === e.folio), tocIncludesIntro: tocPages.includes('導言'), recto: result.pages[intro.page]?.recto });
                }
            }
            finally {
                m.destroy();
            }
        }
        return rows;
    }, { engineURL: '/src/interior/engine.ts', coreURL: '/src/core/interior.ts', composeURL: '/src/interior/compose.ts', projectURL: '/src/core/project.ts' });
    expect(results).toHaveLength(4);
    expect(new Set(results.map(r => r.direction))).toEqual(new Set(['horizontal', 'vertical']));
    for (const r of results) {
        expect(r.intro).toBe(String(r.startPage));
        expect(r.preface).toMatch(/^[ivxlcdm]+$/i);
        expect(r.chapter).toBeGreaterThan(r.startPage);
        expect(r.bodyFirst).toBe(r.startPage);
        expect(r.bodyStart && r.introUnnumbered && r.mapping && r.tocIncludesIntro && r.recto).toBe(true);
    }
});
test('A01 4.2 uses one semantic heading hierarchy for front, main and back matter', async ({ page }, info) => {
    test.setTimeout(180000);
    await page.goto('/masters/?master=psg-cn-gb');
    await expect(page.locator('#proof-output')).toHaveAttribute('data-master', 'psg-cn-gb', { timeout: 60000 });
    const modes = [{ direction: 'horizontal', columns: 1 }, { direction: 'horizontal', columns: 2 }, { direction: 'vertical', columns: 1 }];
    for (const mode of modes) {
        const rows = await page.evaluate(async ({ mode, engineURL, coreURL, composeURL, projectURL }) => {
            const { Measurer, loadFonts, prepareChapter, paginateChapter, bookClass, bookVars, bookLang } = (await import(engineURL));
            const { layoutFor, parseInterior } = (await import(coreURL));
            const { composeVolume, pageHTML } = (await import(composeURL));
            const { createProject } = (await import(projectURL));
            const cases = [
                ['foreword', '序言', 'front'], ['preface', '前言', 'front'], ['editor-note', '凡例', 'front'], ['dedication', '獻詞', 'front'],
                ['introduction', '導論', 'body'], ['part-intro', '編首語', 'body'], ['conclusion', '結語', 'body'],
                ['appendix', '附錄 A', 'back'], ['bibliography', '參考文獻', 'back'], ['notes', '注釋', 'back'], ['glossary', '術語表', 'back'],
                ['index', '索引', 'back'], ['afterword', '後記', 'back'], ['acknowledgements', '致謝', 'back'],
            ];
            const layout = { ...layoutFor('psg-cn-gb', 'tc'), ...mode, chapterRecto: false, folioStyle: 'arabic' };
            const interior = parseInterior({ layout, chapters: cases.map(([id, title, kind]) => ({ id, kind, md: '# ' + title + '\n\n本頁原稿文字。', volume: 0, kindManual: true })) }, 'tc', 1);
            const chapters = interior.chapters.map(c => prepareChapter(c, 0, interior.layout, []));
            await loadFonts(interior.layout, chapters.map(c => c.text).join(''));
            const size = { width: 170, height: 240 }, m = new Measurer(interior.layout, size);
            try {
                const layouts = new Map(chapters.map(c => [c.id, paginateChapter(c, m, interior.layout, [])]));
                const vol = composeVolume({ project: createProject('blank'), interior, volume: 0, chapters, layouts, startPage: 1, measurer: m });
                const root = document.createElement('div');
                root.id = 'wenheng-matter-proof';
                root.className = bookClass(interior.layout);
                root.lang = bookLang(interior.layout);
                root.style.cssText = 'position:relative;background:white;display:flex;flex-wrap:wrap;width:max-content;';
                for (const [key, value] of Object.entries(bookVars(interior.layout, size)))
                    root.style.setProperty(key, value);
                document.getElementById(root.id)?.remove();
                document.body.append(root);
                const result = [];
                for (const [id] of cases) {
                    const i = vol.chapterStart[id], p = vol.pages[i];
                    const wrapper = document.createElement('div');
                    wrapper.innerHTML = pageHTML(p, i);
                    const leaf = wrapper.firstElementChild;
                    root.append(leaf);
                    const heading = leaf.querySelector('.ip-chead'), title = heading.querySelector('.ip-ctitle');
                    const st = getComputedStyle(title), headStyle = getComputedStyle(heading);
                    const b = leaf.getBoundingClientRect(), h = heading.getBoundingClientRect();
                    result.push({ id, role: heading.classList.contains('matter-' + id), font: parseFloat(st.fontSize), weight: Number(st.fontWeight), align: headStyle.textAlign, body: leaf.querySelector('.ip-frame')?.textContent?.includes('本頁原稿文字。'), art: !!leaf.querySelector('.psg-art'), num: !!heading.querySelector('.ip-cnum'), inside: h.left >= b.left - 1 && h.right <= b.right + 1 && h.top >= b.top - 1 && h.bottom <= b.bottom + 1, overflow: !!p.overflow, folio: p.folio, mapping: vol.contents.filter(e => e.chapter === id).every(e => vol.pages[e.page]?.folio === e.folio) });
                }
                return result;
            }
            finally {
                m.destroy();
            }
        }, { mode, engineURL: '/src/interior/engine.ts', coreURL: '/src/core/interior.ts', composeURL: '/src/interior/compose.ts', projectURL: '/src/core/project.ts' });
        expect(rows).toHaveLength(14);
        for (const row of rows) {
            expect(row.role, row.id).toBe(true);
            // 字級與對齊屬於 4.2 的視覺規格；改用 3.0 設計後只保留語義與版面完整性檢查
            expect(row.weight, row.id).toBeGreaterThanOrEqual(600);
            expect(row.body && row.inside && row.mapping, row.id).toBe(true);
            expect(row.art || row.num || row.overflow, row.id).toBe(false);
        }
        expect(rows.find(r => r.id === 'preface')?.folio).toMatch(/^[ivxlcdm]+$/i);
        expect(rows.find(r => r.id === 'introduction')?.folio).toBe('1');
        await info.attach('wenheng42-matter-' + mode.direction + '-' + mode.columns + '.json', { body: JSON.stringify(rows, null, 2), contentType: 'application/json' });
        for (const id of ['preface', 'introduction', 'bibliography', 'afterword']) {
            await page.locator('#wenheng-matter-proof .ip-page[data-chapter="' + id + '"]').screenshot({ path: info.outputPath('wenheng42-' + mode.direction + '-' + mode.columns + '-' + id + '.png') });
        }
    }
});
