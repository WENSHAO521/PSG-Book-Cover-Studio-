import { expect, test } from '@playwright/test';
test('set and volume contents retain part folios, hierarchy, leaders and actual page mapping', async ({ page }) => {
    test.setTimeout(120000);
    await page.goto('/masters/?master=psg-cn-gb');
    await expect(page.locator('#proof-output')).toHaveAttribute('data-master', 'psg-cn-gb', { timeout: 60000 });
    const result = await page.evaluate(async ({ engineURL, coreURL, composeURL, projectURL }) => {
        const { Measurer, bookClass, bookLang, bookVars, loadFonts, prepareChapter, paginateChapter } = (await import(engineURL));
        const { layoutFor, createChapter, defaultInterior } = (await import(coreURL));
        const { composeVolume, pageHTML, tocEntryAtoms } = (await import(composeURL));
        const { createProject } = (await import(projectURL));
        const layout = { ...layoutFor('psg-cn-gb', 'tc'), columns: 1 }, size = { width: 170, height: 240 };
        const raw = [createChapter('# 第一編 制度研究', 0, 'body'), createChapter('# 分析研究\n\n' + Array.from({ length: 38 }, (_, i) => '## 小節' + (i + 1) + '：' + '文獻與制度研究'.repeat(4) + '\n\n研究證據。').join('\n\n'), 0, 'body')];
        const chapters = raw.map((c, i) => prepareChapter(c, i, layout, []));
        await loadFonts(layout, chapters.map(c => c.text).join(''));
        const m = new Measurer(layout, size), book = document.createElement('div');
        book.className = bookClass(layout);
        book.lang = bookLang(layout);
        book.style.cssText = 'position:absolute;left:-10000px;top:0';
        for (const [k, v] of Object.entries(bookVars(layout, size)))
            book.style.setProperty(k, v);
        document.body.append(book);
        try {
            const layouts = new Map(chapters.map(c => [c.id, paginateChapter(c, m, layout, [])]));
            const defaults = defaultInterior('tc');
            const interior = { ...defaults, layout, chapters: raw, front: { ...defaults.front, tocDepth: 2, setTocDepth: 1 } };
            const volume = composeVolume({ project: createProject('blank'), interior, volume: 0, chapters, layouts, startPage: 7, measurer: m, setToc: { groups: [{ label: '上冊', entries: [] }, { label: '下冊', entries: [{ level: 1, num: '', text: '其他冊章節', folio: '101' }] }] } });
            const part = volume.contents.find(e => e.part);
            if (!part)
                throw Error('Missing part heading');
            let set = 0, local = 0, sectionSet = 0, sectionLocal = 0, visible = true, leaders = true, bounds = true, partRows = 0, remote = false;
            for (const [i, p] of volume.pages.entries()) {
                if (p.kind !== 'toc' && p.kind !== 'toc-first')
                    continue;
                book.innerHTML = pageHTML(p, i);
                for (const el of book.querySelectorAll('.ip-toc[data-toc-scope]')) {
                    const scope = el.dataset.tocScope;
                    if (scope === 'set')
                        set++;
                    else
                        local++;
                    if (el.classList.contains('l2')) {
                        if (scope === 'set')
                            sectionSet++;
                        else
                            sectionLocal++;
                    }
                    if (el.textContent?.includes('其他冊章節') && el.textContent.includes('101'))
                        remote = true;
                    if (el.classList.contains('is-part')) {
                        partRows++;
                        const folio = el.querySelector('.ip-toc-p');
                        const leader = el.querySelector('.ip-toc-d');
                        visible = visible && getComputedStyle(folio).visibility === 'visible' && folio.textContent === part.folio;
                        const ls = getComputedStyle(leader);
                        leaders = leaders && ls.visibility === 'visible' && ls.display !== 'none' && (parseFloat(ls.borderBlockEndWidth) > 0 || ls.backgroundImage !== 'none');
                    }
                    const frame = el.closest('.ip-frame');
                    bounds = bounds && el.getBoundingClientRect().bottom <= frame.getBoundingClientRect().bottom + 1;
                }
            }
            // Recompose for each combination, including a part in another volume.
            const switches = [];
            for (const [localOn, setOn] of [[false, true], [true, false], [false, false], [true, true]]) {
                const modified = { ...interior, front: { ...interior.front, tocPartFolio: localOn, setTocPartFolio: setOn } };
                const result = composeVolume({ project: createProject('blank'), interior: modified, volume: 0, chapters, layouts, startPage: 7, measurer: m, setToc: { groups: [{ label: '上冊', entries: [] }, { label: '下冊', entries: [{ level: 1, part: true, num: '第二編', text: '遠端編名', folio: '100' }, { level: 1, inPart: true, num: '', text: '其他冊章節', folio: '101' }] }] } });
                const actual = result.contents.find(x => x.part);
                let valid = true, localParts = 0, setParts = 0, chapterRows = 0, remoteParts = 0, hiddenTitle = false;
                for (const [i, p] of result.pages.entries()) {
                    if (p.kind !== 'toc' && p.kind !== 'toc-first')
                        continue;
                    book.innerHTML = pageHTML(p, i);
                    for (const row of book.querySelectorAll('.ip-toc[data-toc-scope]:not(.ip-toc-vol)')) {
                        const folio = row.querySelector('.ip-toc-p'), leader = row.querySelector('.ip-toc-d');
                        const frame = row.closest('.ip-frame');
                        valid = valid && row.getBoundingClientRect().bottom <= frame.getBoundingClientRect().bottom + 1;
                        if (row.classList.contains('is-part')) {
                            const setScope = row.dataset.tocScope === 'set', on = setScope ? setOn : localOn;
                            if (setScope)
                                setParts++;
                            else
                                localParts++;
                            const remote = row.textContent?.includes('遠端編名');
                            if (remote)
                                remoteParts++;
                            valid = valid && !!folio === on && !!leader === on && !!row.querySelector('.ip-toc-t')?.textContent;
                            if (on)
                                valid = valid && folio?.textContent === (remote ? '100' : actual?.folio);
                            if (!on)
                                hiddenTitle = hiddenTitle || !!row.querySelector('.ip-toc-t')?.textContent;
                        }
                        else {
                            chapterRows++;
                            valid = valid && !!folio && !!leader;
                            if (row.textContent?.includes('其他冊章節'))
                                valid = valid && folio?.textContent === '101';
                        }
                    }
                }
                const vertical = tocEntryAtoms([{ level: 1, part: true, num: '第一編', text: '編名', folio: '7' }, { level: 1, inPart: true, num: '第一章', text: '章名', folio: '9' }], true, 'volume', false);
                switches.push({ localOn, setOn, valid, localParts, setParts, remoteParts, chapterRows, hiddenTitle, vertical: !vertical[0].html.includes('ip-toc-p') && !vertical[0].html.includes('ip-toc-d') && vertical[0].keep && vertical[1].html.includes('ip-toc-p'), mapped: result.contents.every(x => result.pages[x.page]?.folio === x.folio) });
            }
            const hierarchy = tocEntryAtoms([{ level: 1, part: true, num: '', text: '編', folio: '1' }, { level: 1, inPart: true, num: '', text: '章', folio: '3' }, { level: 2, num: '', text: '節', folio: '4' }], false, 'volume').map(e => e.keep);
            return { set, local, sectionSet, sectionLocal, visible, leaders, bounds, partRows, remote, hierarchy, switches, mapped: volume.contents.every(e => volume.pages[e.page]?.folio === e.folio), settled: !volume.warnings.some(w => w.includes('目錄分頁未達穩定')) };
        }
        finally {
            m.destroy();
            book.remove();
        }
    }, { engineURL: '/src/interior/engine.ts', coreURL: '/src/core/interior.ts', composeURL: '/src/interior/compose.ts', projectURL: '/src/core/project.ts' });
    expect(result.set).toBeGreaterThan(0);
    expect(result.local).toBeGreaterThan(38);
    expect(result.sectionSet).toBe(0);
    expect(result.sectionLocal).toBe(38);
    expect(result.partRows).toBe(2);
    expect(result.hierarchy).toEqual([true, true, false]);
    expect(result.switches).toHaveLength(4);
    for (const row of result.switches) {
        expect(row.valid && row.vertical && row.mapped).toBe(true);
        expect(row.localParts).toBe(1);
        expect(row.setParts).toBe(2);
        expect(row.remoteParts).toBe(1);
        expect(row.chapterRows).toBeGreaterThan(38);
        expect(row.hiddenTitle).toBe(!row.localOn || !row.setOn);
    }
    expect(result.visible && result.leaders && result.bounds && result.remote && result.mapped && result.settled).toBe(true);
});
test('all contents profiles preserve their design contract, long titles and folios', async ({ page }) => {
    test.setTimeout(240000);
    await page.goto('/masters/?master=psg-fr-gallimard');
    await expect(page.locator('#proof-output')).toHaveAttribute('data-master', 'psg-fr-gallimard', { timeout: 60000 });
    const result = await page.evaluate(async ({ engineURL, coreURL, composeURL, mastersURL }) => {
        const { Measurer, bookClass, bookLang, bookVars, loadFonts, flowAtoms } = (await import(engineURL));
        const { layoutFor } = (await import(coreURL));
        const { pageHTML, tocEntryAtoms } = (await import(composeURL));
        const { CATALOG } = (await import(mastersURL));
        const entries = [{ level: 1, part: true, num: '第一編', text: '制度研究', folio: '7' }, { level: 1, inPart: true, num: '第一章', text: '治理研究', folio: '9' }, ...Array.from({ length: 35 }, (_, i) => ({ level: 2, inPart: true, num: String(i + 1), text: '長題排印與文獻資料研究'.repeat(3), folio: String(i + 10) }))];
        const result = [];
        for (const { id } of CATALOG) {
            const layout = layoutFor(id, 'tc'), size = { width: 170, height: 240 };
            await loadFonts(layout, entries.map(e => e.text + e.num + e.folio).join(''));
            const m = new Measurer(layout, size), book = document.createElement('div');
            book.className = bookClass(layout);
            book.lang = bookLang(layout);
            book.style.cssText = 'position:absolute;left:-10000px;top:0';
            for (const [k, v] of Object.entries(bookVars(layout, size)))
                book.style.setProperty(k, v);
            document.body.append(book);
            try {
                const pages = flowAtoms(m, 'toc-first', 'toc', '<header class="ip-chead kind-toc"><h1 class="ip-ctitle">目錄</h1></header>', tocEntryAtoms(entries, false, 'volume'));
                const folios = [], titles = [];
                const violations = [];
                for (const [i, p] of pages.entries()) {
                    book.innerHTML = pageHTML({ ...p, recto: i % 2 === 0, folio: String(i + 1), head: '', showFolio: false, showHead: false }, i);
                    for (const row of book.querySelectorAll('.ip-toc')) {
                        const folio = row.querySelector('.ip-toc-p'), frame = row.closest('.ip-frame');
                        const fail = (rule, actual) => violations.push({ row: row.textContent ?? '', rule, actual });
                        const folioStyle = getComputedStyle(folio);
                        if (folioStyle.fontWeight !== '400' || folioStyle.visibility !== 'visible')
                            fail('folio', [folioStyle.fontWeight, folioStyle.visibility]);
                        if (row.getBoundingClientRect().bottom > frame.getBoundingClientRect().bottom + 1)
                            fail('row bottom overflow', row.getBoundingClientRect().bottom - frame.getBoundingClientRect().bottom);
                        folios.push(folio.textContent ?? '');
                        titles.push(row.querySelector('.ip-toc-t')?.textContent ?? '');
                        const box = row.getBoundingClientRect(), frameBox = frame.getBoundingClientRect();
                        if (box.left < frameBox.left - 1 || box.right > frameBox.right + 1)
                            fail('row horizontal overflow', { left: box.left - frameBox.left, right: box.right - frameBox.right });
                    }
                }
                result.push({ id, pages: pages.length, correct: violations.length === 0, violations, complete: JSON.stringify(folios) === JSON.stringify(entries.map(e => e.folio)) && JSON.stringify(titles) === JSON.stringify(entries.map(e => e.text)) });
            }
            finally {
                m.destroy();
                book.remove();
            }
        }
        return result;
    }, { engineURL: '/src/interior/engine.ts', coreURL: '/src/core/interior.ts', composeURL: '/src/interior/compose.ts', mastersURL: '/src/interior/masters/index.ts' });
    expect(result.length).toBe(10);
    for (const row of result) {
        expect(row.violations, row.id + ' measured layout').toEqual([]);
        expect(row.complete, row.id + ' original folios').toBe(true);
    }
});
