import { expect, test } from '@playwright/test';
test('spread figures retain identical scale and complementary clipping on physical leaves', async ({ page }) => {
    test.setTimeout(120000);
    await page.goto('/masters/?master=psg-kr-essay');
    await expect(page.locator('#proof-output')).toHaveAttribute('data-master', 'psg-kr-essay', { timeout: 60000 });
    const rows = await page.evaluate(async ({ engineURL, coreURL, composeURL, projectURL }) => {
        const { Measurer, loadFonts, prepareChapter, paginateChapter, bookClass, bookVars, bookLang, PX_PER_MM } = (await import(engineURL));
        const { layoutFor, createChapter, defaultInterior } = (await import(coreURL));
        const { composeVolume, pageHTML } = (await import(composeURL));
        const { createProject } = (await import(projectURL));
        const svg = '<svg xmlns="http://www.w3.org/2000/svg" width="2400" height="800"><rect width="1200" height="800" fill="#284a69"/><rect x="1200" width="1200" height="800" fill="#c1ad86"/></svg>';
        const images = [{ id: 'spread-test', name: 'spread.svg', src: 'data:image/svg+xml,' + encodeURIComponent(svg), width: 2400, height: 800 }];
        const rows = [];
        for (const id of ['psg-kr-essay']) {
            const layout = layoutFor(id, 'tc'), size = { width: 185, height: 260 };
            const raw = createChapter('# 跨頁校樣\n\n前文唯一識別。\n\n![跨頁圖說唯一識別](spread.svg){spread=true width=100%}\n\n## 跨頁後小節\n\n後文唯一識別。', 0, 'body');
            const chapter = prepareChapter(raw, 1, layout, images);
            await loadFonts(layout, chapter.text);
            const m = new Measurer(layout, size), book = document.createElement('div');
            book.className = bookClass(layout);
            book.lang = bookLang(layout);
            book.style.cssText = 'position:absolute;left:-10000px;top:0';
            for (const [key, val] of Object.entries(bookVars(layout, size)))
                book.style.setProperty(key, val);
            document.body.append(book);
            try {
                const result = paginateChapter(chapter, m, layout, images);
                const interior = { ...defaultInterior('tc'), layout, chapters: [raw], images };
                const volume = composeVolume({ project: createProject('blank'), interior, volume: 0, chapters: [chapter], layouts: new Map([[raw.id, result]]), startPage: 1, measurer: m });
                const i = volume.pages.findIndex(p => p.spread === 'left');
                if (i < 0)
                    throw Error('Missing spread: ' + id);
                const measure = (index) => {
                    book.innerHTML = pageHTML(volume.pages[index], index);
                    const panel = book.querySelector('.ip-spread-panel').getBoundingClientRect();
                    const img = book.querySelector('.ip-spread-panel img');
                    const rect = img.getBoundingClientRect();
                    return { panel: panel.width / PX_PER_MM, width: rect.width / PX_PER_MM, height: rect.height / PX_PER_MM, offset: (rect.left - panel.left) / PX_PER_MM,
                        captions: book.querySelectorAll('figcaption').length, alt: img.alt };
                };
                const left = measure(i), right = measure(i + 1);
                const body = volume.pages.filter(p => p.kind === 'body').map(p => (p.span ?? '') + p.frames.flat().join('')).join('');
                const heading = volume.contents.find(e => e.text.includes('跨頁後小節'));
                rows.push({ id, left, right, parity: i % 2 === 1 && !volume.pages[i].recto && volume.pages[i + 1]?.recto && volume.pages[i + 1]?.spread === 'right',
                    order: body.indexOf('前文唯一識別') < body.indexOf('ip-spread-panel') && body.indexOf('ip-spread-panel') < body.indexOf('後文唯一識別'),
                    toc: heading?.page === volume.pages.findIndex(p => p.kind === 'body' && p.frames.flat().join('').includes('跨頁後小節')),
                    overflow: result.pages.some(p => p.overflow) });
            }
            finally {
                m.destroy();
                book.remove();
            }
        }
        return rows;
    }, { engineURL: '/src/interior/engine.ts', coreURL: '/src/core/interior.ts', composeURL: '/src/interior/compose.ts', projectURL: '/src/core/project.ts' });
    for (const row of rows) {
        expect(row.parity && row.order && row.toc).toBe(true);
        expect(row.left.width).toBeCloseTo(row.right.width, 2);
        expect(row.left.height).toBeCloseTo(row.right.height, 2);
        expect(row.left.width / row.left.height).toBeCloseTo(3, 2);
        expect(row.left.offset - row.right.offset).toBeCloseTo(row.left.panel, 1);
        expect(row.left.captions).toBe(0);
        expect(row.right.captions).toBe(1);
        expect(row.right.alt).toBe('');
        expect(row.overflow).toBe(false);
    }
});
