import { expect, test } from '@playwright/test';
test('mixed scholarly groups preserve component order and continued headings', async ({ page }) => {
    test.setTimeout(120000);
    await page.goto('/masters/?master=psg-fr-gallimard');
    await expect(page.locator('#proof-output')).toHaveAttribute('data-master', 'psg-fr-gallimard', { timeout: 60000 });
    const result = await page.evaluate(async ({ engineURL, coreURL, composeURL }) => {
        const { Measurer, bookClass, bookLang, bookVars, loadFonts, prepareChapter, paginateChapter } = (await import(engineURL));
        const { layoutFor, createChapter } = (await import(coreURL));
        const { pageHTML } = (await import(composeURL));
        const layout = { ...layoutFor('psg-fr-gallimard', 'tc'), columns: 1, floatFigures: true }, size = { width: 170, height: 240 };
        const svg = '<svg xmlns="http://www.w3.org/2000/svg" width="1000" height="400"><rect width="1000" height="400" fill="#ddd"/></svg>';
        const images = [{ id: 'proof', name: 'proof.svg', src: 'data:image/svg+xml,' + encodeURIComponent(svg), width: 1000, height: 400 }];
        const ids = Array.from({ length: 48 }, (_, i) => 'R' + String(i + 1).padStart(3, '0'));
        const md = ['# 混合校樣', '::: 案例 混合元件 {#case1}', '原稿前文。', '<!-- pagebreak -->', '| 項目 | 內容 |', '| --- | --- |', ...ids.map(id => '| ' + id + ' | 原始資料完整性。 |'), '', '$$x=1$$', '', '![原稿圖版](proof.svg)', '', '~~~text', 'SOURCE_CODE_SENTINEL', '~~~', '', '原稿後文。', ':::', '', '::: 案例 第二區塊 {#case2}', '![第二圖版](proof.svg)', '', '末尾段落。', ':::', '', '區塊之外。'].join('\n');
        const chapter = prepareChapter(createChapter(md, 0, 'body'), 1, layout, images);
        const members = chapter.blocks.filter(b => b.editorialGroup !== undefined);
        await loadFonts(layout, chapter.text);
        const m = new Measurer(layout, size), book = document.createElement('div');
        book.className = bookClass(layout);
        book.lang = bookLang(layout);
        book.style.cssText = 'position:absolute;left:-10000px;top:0';
        for (const [k, v] of Object.entries(bookVars(layout, size)))
            book.style.setProperty(k, v);
        document.body.append(book);
        try {
            const output = paginateChapter(chapter, m, layout, images);
            const recovered = [], order = [], heads = [];
            let first = 0, second = 0, repeat = false, correct = true;
            for (const [i, p] of output.pages.entries()) {
                book.innerHTML = pageHTML({ ...p, recto: i % 2 === 0, head: '', folio: String(i + 1), showHead: false, showFolio: false }, i);
                const h = Array.from(book.querySelectorAll('.ip-box-continued')).map(x => x.textContent ?? '');
                correct = correct && new Set(h).size === h.length;
                heads.push(...h);
                first += book.querySelectorAll('#case1').length;
                second += book.querySelectorAll('#case2').length;
                for (const el of book.querySelectorAll('.ip-frame > *')) {
                    if (el.querySelector('table')) {
                        if (order.at(-1) !== 'table')
                            order.push('table');
                        recovered.push(...Array.from(el.querySelectorAll('tbody tr td:first-child')).map(x => x.textContent ?? ''));
                        if (el.querySelector('.ip-box-continued'))
                            repeat = true;
                    }
                    else if (el.querySelector('.ip-math'))
                        order.push('math');
                    else if (el.querySelector('figure img'))
                        order.push('figure');
                    else if (el.querySelector('.ip-code'))
                        order.push('code');
                    else if (el.textContent?.includes('原稿前文'))
                        order.push('before');
                    else if (el.textContent?.includes('原稿後文'))
                        order.push('after');
                    else if (el.textContent?.includes('區塊之外'))
                        order.push('outside');
                }
            }
            return { groups: new Set(members.map(b => b.editorialGroup)).size, types: members.map(b => b.type), order, heads, repeat, first, second, correct, complete: JSON.stringify(recovered) === JSON.stringify(ids), overflow: output.pages.some(p => p.overflow) };
        }
        finally {
            m.destroy();
            book.remove();
        }
    }, { engineURL: '/src/interior/engine.ts', coreURL: '/src/core/interior.ts', composeURL: '/src/interior/compose.ts' });
    expect(result.groups).toBe(2);
    expect(result.types).toEqual(expect.arrayContaining(['table', 'figure', 'math', 'code']));
    expect(result.order).toEqual(['before', 'table', 'math', 'figure', 'code', 'after', 'figure', 'outside']);
    expect(result.first).toBe(1);
    expect(result.second).toBe(1);
    expect(result.heads.some(s => s.includes('混合元件'))).toBe(true);
    // 方框裡的表照正文排，跨頁不帶方框的「（續）」，方框接回的段落才帶
    expect(result.repeat).toBe(false);
    expect(result.correct && result.complete).toBe(true);
    expect(result.overflow).toBe(false);
});
