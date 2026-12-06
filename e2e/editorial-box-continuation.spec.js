import { expect, test } from '@playwright/test';
test('scholarly box continuation headings repeat once per page without duplicating content or notes', async ({ page }) => {
    test.setTimeout(120000);
    await page.goto('/masters/?master=psg-fr-gallimard');
    await expect(page.locator('#proof-output')).toHaveAttribute('data-master', 'psg-fr-gallimard', { timeout: 60000 });
    const result = await page.evaluate(async ({ engineURL, coreURL, composeURL, markdownURL }) => {
        const { Measurer, bookClass, bookLang, bookVars, loadFonts, prepareChapter, paginateChapter } = (await import(engineURL));
        const { layoutFor, createChapter } = (await import(coreURL));
        const { pageHTML } = (await import(composeURL));
        const { runsText } = (await import(markdownURL));
        const layout = { ...layoutFor('psg-fr-gallimard', 'tc'), columns: 2 }, size = { width: 170, height: 240 };
        const text = '研究證據應按照原始文獻與作者提供的分析順序完整呈現。';
        const md = '# 續題校樣\n\n::: 定理 第一區塊[^a] {#first}\n' + text.repeat(100) + '\n\n' + text.repeat(80) + '\n:::\n\n::: 定理 第二區塊 {#second}\n' + text.repeat(90) + '\n:::\n\n正文結尾。\n\n[^a]: 標題注釋。';
        const chapter = prepareChapter(createChapter(md, 0, 'body'), 1, layout, []);
        const expected = chapter.blocks.filter(b => b.type === 'para' && b.box?.kind === 'theorem' && b.role !== 'blank').map(b => b.type === 'para' ? runsText(b.runs) : '').join('');
        await loadFonts(layout, chapter.text);
        const m = new Measurer(layout, size), book = document.createElement('div');
        book.className = bookClass(layout);
        book.lang = bookLang(layout);
        book.style.cssText = 'position:absolute;left:-10000px;top:0';
        for (const [k, v] of Object.entries(bookVars(layout, size)))
            book.style.setProperty(k, v);
        document.body.append(book);
        try {
            const output = paginateChapter(chapter, m, layout, []);
            const counts = [];
            const groups = [];
            let actual = '', first = 0, second = 0, refs = 0, notes = 0, correct = true;
            for (const [i, p] of output.pages.entries()) {
                book.innerHTML = pageHTML({ ...p, recto: i % 2 === 0, head: '', folio: String(i + 1), showHead: false, showFolio: false }, i);
                const headings = Array.from(book.querySelectorAll('.ip-box-continued')).map(x => x.textContent ?? '');
                groups.push(headings);
                counts.push(headings.length);
                correct = correct && new Set(headings).size === headings.length && headings.every(x => x.includes('（續）'));
                first += book.querySelectorAll('#first').length;
                second += book.querySelectorAll('#second').length;
                refs += book.querySelectorAll('.ip-box-t .ip-fnref').length;
                notes += book.querySelectorAll('.ip-note').length;
                for (const para of book.querySelectorAll('.ip-box-theorem:not(.ip-blank)')) {
                    const clone = para.cloneNode(true);
                    clone.querySelectorAll('.ip-box-l,.ip-box-t,.ip-box-continued').forEach(x => x.remove());
                    actual += clone.textContent ?? '';
                }
            }
            return { counts, groups, complete: actual === expected, first, second, refs, notes, correct, overflow: output.pages.some(p => p.overflow), ending: output.pages.flatMap(p => p.frames.flat()).join('').includes('正文結尾') };
        }
        finally {
            m.destroy();
            book.remove();
        }
    }, { engineURL: '/src/interior/engine.ts', coreURL: '/src/core/interior.ts', composeURL: '/src/interior/compose.ts', markdownURL: '/src/interior/markdown.ts' });
    expect(result.counts.filter(n => n > 0).length).toBeGreaterThan(2);
    expect(result.groups.flat().some(s => s.includes('第一區塊'))).toBe(true);
    expect(result.groups.flat().some(s => s.includes('第二區塊'))).toBe(true);
    expect(result.correct).toBe(true);
    expect(result.complete).toBe(true);
    expect(result.first).toBe(1);
    expect(result.second).toBe(1);
    expect(result.refs).toBe(1);
    expect(result.notes).toBe(1);
    expect(result.overflow).toBe(false);
    expect(result.ending).toBe(true);
});
