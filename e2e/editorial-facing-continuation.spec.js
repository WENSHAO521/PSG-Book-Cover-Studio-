import { expect, test } from '@playwright/test';
test('long facing pairs preserve every run, physical order and exhausted-side markers', async ({ page }) => {
    test.setTimeout(120000);
    await page.goto('/masters/?master=psg-cn-gb');
    await expect(page.locator('#proof-output')).toHaveAttribute('data-master', 'psg-cn-gb', { timeout: 60000 });
    const result = await page.evaluate(async ({ engineURL, coreURL, composeURL, projectURL, markdownURL }) => {
        const { Measurer, loadFonts, prepareChapter, paginateChapter, bookClass, bookVars, bookLang } = (await import(engineURL));
        const { layoutFor, createChapter, defaultInterior } = (await import(coreURL));
        const { composeVolume, pageHTML } = (await import(composeURL));
        const { createProject } = (await import(projectURL));
        const { runsText } = (await import(markdownURL));
        const layout = layoutFor('psg-cn-gb', 'tc'), size = { width: 176, height: 250 };
        const source = '原文起始。' + '研究內容需要保持完整的排印順序。'.repeat(240) + '**原文結尾識別。**';
        const translation = '譯文起始。' + '翻譯內容需要保持完整。'.repeat(120) + '**譯文結尾識別。**';
        const raw = createChapter('# 長篇對頁\n\n::: facing\n' + source + '\n::: translation\n' + translation + '\n:::\n\n## 續排後小節\n\n正文終段。', 0, 'body');
        const chapter = prepareChapter(raw, 1, layout, []);
        const pair = chapter.blocks.find(b => b.type === 'parallel');
        if (!pair || pair.type !== 'parallel')
            throw Error('Missing pair');
        await loadFonts(layout, chapter.text);
        const m = new Measurer(layout, size), book = document.createElement('div');
        book.className = bookClass(layout);
        book.lang = bookLang(layout);
        book.style.cssText = 'position:absolute;left:-10000px;top:0';
        for (const [k, v] of Object.entries(bookVars(layout, size)))
            book.style.setProperty(k, v);
        document.body.append(book);
        try {
            const paginated = paginateChapter(chapter, m, layout, []);
            const interior = { ...defaultInterior('tc'), layout, chapters: [raw] };
            const volume = composeVolume({ project: createProject('blank'), interior, volume: 0, chapters: [chapter], layouts: new Map([[raw.id, paginated]]), startPage: 11, measurer: m });
            let original = '', translated = '', empty = 0, aligned = true, overflow = false, bold = 0;
            const parts = [];
            for (const [i, p] of volume.pages.entries()) {
                if (!p.facing)
                    continue;
                book.innerHTML = pageHTML(p, i);
                const side = book.querySelector('.ip-facing-text');
                const body = book.querySelector('.ip-body');
                const text = side.querySelector('.ip-facing-prose')?.textContent ?? '';
                bold += side.querySelectorAll('strong').length;
                if (p.facing === 'source') {
                    original += text;
                    parts.push(Number(side.dataset.facingPart));
                    aligned = aligned && i % 2 === 1 && !p.recto && volume.pages[i + 1]?.facing === 'translation' && volume.pages[i + 1]?.recto === true;
                }
                else
                    translated += text;
                if (side.querySelector('.ip-facing-empty'))
                    empty++;
                if (side.getBoundingClientRect().bottom > body.getBoundingClientRect().bottom + 1)
                    overflow = true;
            }
            const heading = volume.contents.find(e => e.text.includes('續排後小節'));
            return { parts, aligned, empty, bold, overflow, sourceComplete: original === runsText(pair.left), translationComplete: translated === runsText(pair.right),
                toc: heading?.page === volume.pages.findIndex(p => p.kind === 'body' && p.frames.flat().join('').includes('續排後小節')),
                warnings: paginated.warnings, engineOverflow: paginated.pages.some(p => p.overflow) };
        }
        finally {
            m.destroy();
            book.remove();
        }
    }, { engineURL: '/src/interior/engine.ts', coreURL: '/src/core/interior.ts', composeURL: '/src/interior/compose.ts', projectURL: '/src/core/project.ts', markdownURL: '/src/interior/markdown.ts' });
    expect(result.parts.length).toBeGreaterThan(2);
    expect(result.parts).toEqual(Array.from({ length: result.parts.length }, (_, i) => i + 1));
    expect(result.empty).toBeGreaterThan(0);
    expect(result.bold).toBe(2);
    expect(result.aligned && result.sourceComplete && result.translationComplete && result.toc).toBe(true);
    expect(result.overflow || result.engineOverflow).toBe(false);
    expect(result.warnings.some(w => w.includes('對頁內容無法'))).toBe(false);
});
