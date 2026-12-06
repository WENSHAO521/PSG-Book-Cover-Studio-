import { expect, test } from '@playwright/test';
test('nested index entries are measured and rendered in actual index leaves', async ({ page }) => {
    test.setTimeout(120000);
    await page.goto('/masters/?master=psg-fr-gallimard');
    await expect(page.locator('#proof-output')).toHaveAttribute('data-master', 'psg-fr-gallimard', { timeout: 60000 });
    const result = await page.evaluate(async ({ engineURL, coreURL, composeURL, indexURL }) => {
        const { Measurer, bookClass, bookLang, bookVars, loadFonts, flowAtoms } = (await import(engineURL));
        const { layoutFor } = (await import(coreURL));
        const { pageHTML } = (await import(composeURL));
        const { buildIndex, indexAtoms } = (await import(indexURL));
        const layout = layoutFor('psg-fr-gallimard', 'tc'), size = { width: 170, height: 240 };
        const hits = new Map();
        for (let i = 1; i <= 90; i++)
            hits.set('制度!治理!資料' + String(i).padStart(3, '0'), [{ volume: 0, page: i, folio: String(i) }, { volume: 1, page: i, folio: String(i) }]);
        hits.set('政策', [{ volume: 1, page: 100, folio: '100' }]);
        const groups = buildIndex(hits, ['制度⇒政策'], 'pinyin', 'tc');
        const atoms = indexAtoms(groups, { en: false, script: 'tc', vertical: false, volumeLabel: v => v === 0 ? '上冊' : '下冊' });
        await loadFonts(layout, atoms.map(a => a.html).join(''));
        const m = new Measurer(layout, size), book = document.createElement('div');
        book.className = bookClass(layout);
        book.lang = bookLang(layout);
        book.style.cssText = 'position:absolute;left:-10000px;top:0';
        for (const [k, v] of Object.entries(bookVars(layout, size)))
            book.style.setProperty(k, v);
        document.body.append(book);
        try {
            const pages = flowAtoms(m, 'index-first', 'index', '<header class="ip-chead kind-index"><h1 class="ip-ctitle">索引</h1></header>', atoms);
            let count = 0, fit = true, also = false, volumes = true;
            for (const [i, p] of pages.entries()) {
                book.innerHTML = pageHTML({ ...p, recto: i % 2 === 0, folio: String(i + 1), head: '', showHead: false, showFolio: false }, i);
                also = also || Array.from(book.querySelectorAll('.ip-ix-also')).some(e => e.textContent?.includes('另見政策'));
                for (const e of book.querySelectorAll('.ip-ixe[data-index-depth="3"]')) {
                    count++;
                    const frame = e.closest('.ip-frame');
                    fit = fit && e.getBoundingClientRect().bottom <= frame.getBoundingClientRect().bottom + 1;
                    volumes = volumes && !!e.textContent?.includes('上冊') && !!e.textContent?.includes('下冊');
                }
            }
            return { count, fit, also, volumes, pages: pages.length };
        }
        finally {
            m.destroy();
            book.remove();
        }
    }, { engineURL: '/src/interior/engine.ts', coreURL: '/src/core/interior.ts', composeURL: '/src/interior/compose.ts', indexURL: '/src/interior/indexer.ts' });
    expect(result.count).toBe(90);
    expect(result.pages).toBeGreaterThan(1);
    expect(result.fit).toBe(true);
    expect(result.also).toBe(true);
    expect(result.volumes).toBe(true);
});
test('index redirects preserve all distinct targets and oversized entries are flagged', async ({ page }) => {
    test.setTimeout(120000);
    await page.goto('/masters/?master=psg-fr-gallimard');
    await expect(page.locator('#proof-output')).toHaveAttribute('data-master', 'psg-fr-gallimard', { timeout: 60000 });
    const result = await page.evaluate(async ({ engineURL, coreURL, indexURL }) => {
        const { Measurer, flowAtoms, loadFonts } = (await import(engineURL));
        const { layoutFor } = (await import(coreURL));
        const { buildIndex, indexAtoms, indexReferenceIssues } = (await import(indexURL));
        const groups = buildIndex(new Map([['甲', [{ volume: 0, page: 1, folio: '1' }]], ['乙', [{ volume: 0, page: 2, folio: '2' }]]]), ['別名→甲', '別名→乙', '別名→甲', '別名⇒乙'], 'pinyin', 'tc');
        const node = groups.flatMap(g => g.entries).find(e => e.term === '別名');
        const layout = layoutFor('psg-fr-gallimard', 'tc');
        const longTerm = '超長索引詞條'.repeat(500);
        await loadFonts(layout, longTerm);
        const m = new Measurer(layout, { width: 120, height: 180 });
        try {
            const atoms = indexAtoms(buildIndex(new Map([[longTerm, [{ volume: 0, page: 1, folio: '1' }]]]), [], 'pinyin', 'tc'), { en: false, script: 'tc', vertical: false });
            const pages = flowAtoms(m, 'index-first', 'index', '<header class="ip-chead kind-index"><h1 class="ip-ctitle">索引</h1></header>', atoms);
            return { primary: node?.see, also: node?.seeAlso, issues: indexReferenceIssues(groups), overflow: pages.some(p => p.overflow), retained: pages.flatMap(p => p.frames.flat()).join('').includes(longTerm) };
        }
        finally {
            m.destroy();
        }
    }, { engineURL: '/src/interior/engine.ts', coreURL: '/src/core/interior.ts', indexURL: '/src/interior/indexer.ts' });
    expect(result.primary).toBe('甲');
    expect(result.also).toEqual(['乙']);
    expect(result.issues).toEqual([]);
    expect(result.overflow).toBe(true);
    expect(result.retained).toBe(true);
});
