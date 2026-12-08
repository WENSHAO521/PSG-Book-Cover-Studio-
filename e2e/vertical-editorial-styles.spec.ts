import { test, expect } from '@playwright/test';

test('vertical style previews have distinct computed layout rather than identical master thumbnails', async ({ page }) => {
  await page.goto('/');
  const result = await page.evaluate(async () => {
    // Run the actual Vite modules and stylesheet cascade in Chromium.
    const load = (path: string) => import(/* @vite-ignore */ path);
    const [{ defaultInterior, layoutFor }, { bookClass, bookVars }, { layoutWithPreset, styleSampleHTML }] = await Promise.all([
      load('/src/core/interior.ts'),
      load('/src/interior/engine.ts'),
      load('/src/interior/styles/thumb.ts'),
    ]);
    await load('/src/interior/design/styles.ts');
    const book = defaultInterior('tc');
    book.layout = { ...layoutFor('psg-cn-gb', 'tc'), language: 'zh-Hant', direction: 'vertical' };
    const root = document.createElement('div');
    root.style.cssText = 'position:absolute;left:-3000px;top:0;';
    document.body.append(root);
    const render = (kind: string, id: string) => {
      const l = layoutWithPreset(book, kind, id);
      root.className = bookClass(l);
      Object.entries(bookVars(l, { width: 148, height: 210 })).forEach(([k, v]) => root.style.setProperty(k, String(v)));
      root.innerHTML = styleSampleHTML(l, kind);
      const row = root.querySelector<HTMLElement>('.ip-toc.l1:not(.ip-toc-vol)');
      const head = root.querySelector<HTMLElement>('.ip-chead');
      const h = root.querySelector<HTMLElement>('.ip-h.es-sec');
      const leader = row?.querySelector<HTMLElement>('.ip-toc-d');
      const folio = row?.querySelector<HTMLElement>('.ip-toc-p');
      return {
        writingMode: getComputedStyle(root.querySelector('.ip-body')!).writingMode,
        html: root.innerHTML,
        frames: root.querySelectorAll('.ip-frame').length,
        leaderBackground: leader ? getComputedStyle(leader).backgroundImage : '',
        leaderBorder: leader ? getComputedStyle(leader).borderBlockStartStyle : '',
        folioOrder: folio ? getComputedStyle(folio).order : '',
        headBorder: head ? getComputedStyle(head).borderTopStyle : '',
        sectionBorder: h ? getComputedStyle(h).borderInlineStartStyle : '',
      };
    };
    try {
      return {
        dots: render('toc', 'TOC-01'),
        line: render('toc', 'TOC-02'),
        folio: render('toc', 'TOC-04'),
        two: render('toc', 'TOC-07'),
        chapter: render('chapter', 'CH-08'),
        section: render('section', 'SEC-03'),
      };
    } finally { root.remove(); }
  });
  for (const sample of Object.values(result)) expect(sample.writingMode).toBe('vertical-rl');
  expect(result.dots.html).toContain('es-TOC-01');
  expect(result.dots.leaderBackground).toContain('radial-gradient');
  expect(result.line.leaderBorder).toBe('solid');
  expect(result.folio.folioOrder).toBe('-1');
  expect(result.two.frames).toBe(2);
  expect(result.chapter.html).toContain('es-CH-08');
  expect(result.chapter.headBorder).toBe('double');
  expect(result.section.html).toContain('es-SEC-03');
  expect(result.section.sectionBorder).toBe('solid');
});
