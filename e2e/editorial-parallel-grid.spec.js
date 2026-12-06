import { expect, test } from '@playwright/test';
test('Comparative source and translation stay aligned and retain content on fallback', async ({ page }) => {
    test.setTimeout(120000);
    await page.goto('/masters/?master=psg-cn-gb');
    await expect(page.locator('#proof-output')).toHaveAttribute('data-master', 'psg-cn-gb', { timeout: 60000 });
    const result = await page.evaluate(async ({ engineURL, coreURL, composeURL }) => {
        const { Measurer, bookClass, bookLang, bookVars, loadFonts, prepareChapter, paginateChapter, PX_PER_MM } = (await import(engineURL));
        const { layoutFor, createChapter } = (await import(coreURL));
        const { pageHTML } = (await import(composeURL));
        const layout = { ...layoutFor('psg-cn-gb', 'tc'), columns: 2 }, size = { width: 176, height: 250 };
        const md = '# 比較研究\n\n前文完整性。\n\n::: parallel\nSource example one.\n::: translation\n譯文唯一識別一。\n:::\n\n::: parallel\nSource example two.\n::: translation\n譯文唯一識別二。\n:::\n\n後文完整性。\n\n::: parallel\nSource with footnote.[^a]\n::: translation\n含注譯文完整性。\n:::\n\n[^a]: 注釋唯一識別。\n\n::: parallel\n' + '長原文完整性。'.repeat(350) + '\n::: translation\n長譯文結尾唯一識別。\n:::\n\n終段完整性。';
        const prepared = prepareChapter(createChapter(md, 0, 'body'), 1, layout, []);
        await loadFonts(layout, prepared.text);
        const m = new Measurer(layout, size), book = document.createElement('div');
        book.className = bookClass(layout);
        book.lang = bookLang(layout);
        book.style.cssText = 'position:absolute;left:-10000px;top:0';
        for (const [key, value] of Object.entries(bookVars(layout, size)))
            book.style.setProperty(key, value);
        document.body.append(book);
        try {
            const output = paginateChapter(prepared, m, layout, []);
            const band = output.pages.find(p => p.span?.includes('Source example one.'));
            if (!band)
                throw Error('Missing comparison band');
            book.innerHTML = pageHTML({ ...band, recto: true, head: '', folio: '1', showHead: false, showFolio: false }, 0);
            const pair = book.querySelector('.ip-parallel-pair');
            const sides = Array.from(pair.querySelectorAll('.ip-parallel-side')).map(e => e.getBoundingClientRect());
            const all = output.pages.map(p => (p.span ?? '') + p.frames.flat().join('') + p.notes.join('')).join('');
            return { pairs: book.querySelectorAll('.ip-parallel-pair').length, delta: Math.abs(sides[0].top - sides[1].top), gap: (sides[1].left - sides[0].right) / PX_PER_MM,
                equalWidth: Math.abs(sides[0].width - sides[1].width),
                order: ['前文完整性', 'Source example one.', '譯文唯一識別一', 'Source example two.', '譯文唯一識別二', '後文完整性', '含注譯文完整性', '長譯文結尾唯一識別', '終段完整性'].map(x => all.indexOf(x)),
                notes: all.includes('注釋唯一識別'), fallback: output.warnings.filter(w => w.includes('對照段落無法同頁並排')).length,
                overflow: output.pages.some(p => p.overflow) };
        }
        finally {
            m.destroy();
            book.remove();
        }
    }, { engineURL: '/src/interior/engine.ts', coreURL: '/src/core/interior.ts', composeURL: '/src/interior/compose.ts' });
    expect(result.pairs).toBe(2);
    expect(result.delta).toBeLessThan(1);
    expect(result.equalWidth).toBeLessThan(1);
    expect(result.gap).toBeCloseTo(6, 1);
    expect(result.order.every((n, i) => n >= 0 && (i === 0 || n > result.order[i - 1]))).toBe(true);
    expect(result.notes).toBe(true);
    expect(result.fallback).toBe(2);
    expect(result.overflow).toBe(false);
});
