import { expect, test } from '@playwright/test';
test('double-column flow preserves mixed-script source and gutter rules follow occupied frames', async ({ page }) => {
    test.setTimeout(150000);
    await page.goto('/masters/?master=psg-ch-swiss');
    await expect(page.locator('#proof-output')).toHaveAttribute('data-master', 'psg-ch-swiss', { timeout: 60000 });
    const results = await page.evaluate(async ({ engineURL, coreURL, composeURL, renderURL, breakURL }) => {
        const { Measurer, bookClass, bookLang, bookVars, loadFonts, prepareChapter, paginateChapter } = (await import(engineURL));
        const { layoutFor, createChapter } = (await import(coreURL));
        const { pageHTML } = (await import(composeURL));
        const { unitChars } = (await import(renderURL));
        const { safeFlowCut } = (await import(breakURL));
        const results = [];
        for (const [id, width] of [['psg-ch-swiss', 185], ['psg-ch-swiss', 115], ['psg-kr-essay', 185], ['psg-cn-gb', 170]]) {
            const layout = { ...layoutFor(id, 'tc'), columns: 2, chapterOpening: 'inline', autospace: false };
            const size = { width, height: 160 };
            const prose = ('制度研究（跨欄測試）與治理能力。 governance cross-cultural 12,345.67 administrative accountability 행정관리와 제도. 研究證據與政策。 ').repeat(90) + '終段唯一識別。';
            const chapter = prepareChapter(createChapter('# 跨欄校樣\n\n' + prose, 0, 'body'), 1, layout, []);
            const para = chapter.blocks.find(b => b.type === 'para');
            if (!para || para.type !== 'para')
                throw Error('missing paragraph');
            const source = unitChars(para.runs);
            await loadFonts(layout, chapter.text);
            const m = new Measurer(layout, size);
            const book = document.createElement('div');
            book.className = bookClass(layout);
            book.lang = bookLang(layout);
            book.style.cssText = 'position:absolute;left:-10000px;top:0';
            for (const [k, v] of Object.entries(bookVars(layout, size)))
                book.style.setProperty(k, v);
            document.body.append(book);
            try {
                const result = paginateChapter(chapter, m, layout, []);
                const pieces = [];
                let clipped = false, defaultLines = false, full = false, ruleCorrect = true, singleRule = true;
                let singleLineTails = 0;
                for (const [i, p] of result.pages.entries()) {
                    book.innerHTML = pageHTML({ ...p, recto: i % 2 === 0, head: '', folio: String(i + 1), showHead: false, showFolio: false }, i);
                    const cols = book.querySelector('.ip-cols');
                    const frames = Array.from(cols.querySelectorAll(':scope > .ip-frame'));
                    for (const f of frames) {
                        const bounds = f.getBoundingClientRect();
                        for (const el of f.querySelectorAll(':scope > .ip-p')) {
                            pieces.push(el.textContent ?? '');
                            const box = el.getBoundingClientRect();
                            if (box.bottom > bounds.bottom + 1 || box.right > bounds.right + 1)
                                clipped = true;
                            // Test actual rendered text rectangles, not only paragraph boxes.
                            const range = document.createRange();
                            range.selectNodeContents(el);
                            for (const rect of Array.from(range.getClientRects()))
                                if (rect.bottom > bounds.bottom + 1 || rect.right > bounds.right + 2 || rect.left < bounds.left - 2)
                                    clipped = true;
                            if (el.classList.contains('ip-cont') && !el.classList.contains('ip-split') && el.textContent?.includes('終段唯一識別') && box.height < m.lineH * 1.6)
                                singleLineTails++;
                        }
                    }
                    defaultLines ||= getComputedStyle(cols).backgroundImage !== 'none';
                    book.classList.add('has-column-rule');
                    const occupied = frames.length === 2 && frames.every(f => f.childElementCount > 0);
                    full ||= occupied;
                    ruleCorrect &&= (getComputedStyle(cols).backgroundImage !== 'none') === occupied;
                    if (occupied) {
                        frames[1].replaceChildren();
                        ruleCorrect &&= getComputedStyle(cols).backgroundImage === 'none';
                    }
                    if (frames.length === 2) {
                        frames[1].remove();
                        singleRule &&= getComputedStyle(cols).backgroundImage === 'none';
                    }
                    book.classList.remove('has-column-rule');
                }
                const norm = (s) => s.replace(/\s+/g, '');
                let offset = 0, legal = true;
                for (const piece of pieces) {
                    const count = [...piece].length;
                    offset += count;
                    if (offset < source.length)
                        legal &&= safeFlowCut(source, 0, offset) === offset;
                }
                results.push({ id, width, complete: norm(pieces.join('')) === norm(source.join('')), legal, clipped, defaultLines, full, ruleCorrect, singleRule, singleLineTails, overflow: result.pages.some(p => p.overflow) });
            }
            finally {
                m.destroy();
                book.remove();
            }
        }
        return results;
    }, { engineURL: '/src/interior/engine.ts', coreURL: '/src/core/interior.ts', composeURL: '/src/interior/compose.ts', renderURL: '/src/interior/render.ts', breakURL: '/src/interior/flowBreak.ts' });
    for (const row of results) {
        const label = row.id + ' ' + row.width;
        expect(row.complete, label).toBe(true);
        expect(row.legal, label).toBe(true);
        expect(row.clipped, label).toBe(false);
        expect(row.overflow, label).toBe(false);
        expect(row.defaultLines, label).toBe(false);
        expect(row.full, label).toBe(true);
        expect(row.ruleCorrect, label).toBe(true);
        expect(row.singleRule, label).toBe(true);
    }
});
