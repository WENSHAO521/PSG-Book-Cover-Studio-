import { expect, test } from '@playwright/test';

test('跨頁與多欄保留各母版的原稿文字和空白', async ({ page }) => {
  test.setTimeout(120_000);
  await page.goto('/');
  await page.evaluate(() => document.fonts.ready);
  const results = await page.evaluate(async () => {
    // Exercise the same measurement, pagination and final-page renderer used
    // by the application, with its actual styles and available browser fonts.
    const load = (url: string) => import(/* @vite-ignore */ url);
    const [core, engine, compose, templates] = await Promise.all([
      load('/src/core/interior.ts'), load('/src/interior/engine.ts'),
      load('/src/interior/compose.ts'), load('/src/interior/templates.ts'),
    ]);
    const read = (node: Node): string => node.nodeType === Node.TEXT_NODE ? node.textContent ?? ''
      : node.nodeName === 'BR' ? '\n' : Array.from(node.childNodes, read).join('');
    const original = Array.from({ length: 30 }, (_, i) => `句${i}  甲\u00a0B\u3000文“引號” العربية 한국어 日本語   `).join('\n');
    const cases = [];
    for (const template of templates.INTERIOR_TEMPLATES) for (const direction of ['horizontal', 'vertical']) for (const columns of [1, 2]) {
      const layout = { ...core.layoutFor(template.id, 'tc'), direction, language: 'zh-Hant', columns, chapterNumbering: 'none', headingNumbers: false, balanceLastColumns: false, autospace: true };
      const chapter = core.createChapter('# 題\n\n' + original + '\n\n\n  末行  ');
      const prepared = engine.prepareChapter(chapter, 1, layout, []);
      const size = { width: 120, height: 170 };
      const measurer = new engine.Measurer(layout, size);
      const result = engine.paginateChapter(prepared, measurer, layout, []);
      measurer.destroy();
      const book = document.createElement('div');
      book.className = engine.bookClass(layout);
      for (const [key, value] of Object.entries(engine.bookVars(layout, size))) book.style.setProperty(key, String(value));
      book.innerHTML = result.pages.map((p: object, i: number) => compose.pageHTML({ ...p, recto: i % 2 === 0, folio: '', showHead: false, showFolio: false, head: '' }, i)).join('');
      document.body.append(book);
      const paragraphs = Array.from(book.querySelectorAll('.ip-frame .ip-p:not(.ip-blank)'));
      cases.push({
        template: template.id, direction, columns, pages: result.pages.length,
        actual: paragraphs.map(read).join(''), blankLines: book.querySelectorAll('.ip-frame .ip-blank').length,
        whitespace: [...new Set(paragraphs.map((p) => getComputedStyle(p).whiteSpace))],
      });
      book.remove();
    }
    const notes = [];
    for (const noteNumbering of ['page', 'endnote']) {
      const layout = { ...core.layoutFor('psg-cn-gb', 'tc'), language: 'zh-Hant', direction: 'horizontal', noteNumbering };
      const chapter = core.createChapter('# 章  [^a]\n\n## 節  [^b]\n\n正文\n\n[^a]: 章  注\n[^b]: 節  注');
      const size = { width: 148, height: 210 };
      const measurer = new engine.Measurer(layout, size);
      const result = engine.paginateChapter(engine.prepareChapter(chapter, 1, layout, []), measurer, layout, []);
      measurer.destroy();
      const html = result.pages.map((p: object, i: number) => compose.pageHTML({ ...p, recto: true, folio: '', showHead: false, showFolio: false, head: '' }, i)).join('');
      notes.push({ noteNumbering, markers: (html.match(/class="ip-fnref"/g) ?? []).length, titleNote: html.includes('章  注'), sectionNote: html.includes('節  注'), warnings: result.warnings });
    }
    return { original, cases, notes };
  });
  expect(results.cases).toHaveLength(44);
  for (const c of results.cases) {
    expect(c.pages, `${c.template} ${c.direction} ${c.columns}`).toBeGreaterThan(1);
    expect(c.actual, `${c.template} ${c.direction} ${c.columns}`).toBe(results.original + '  末行  ');
    expect(c.blankLines).toBe(1);
    expect(c.whitespace).toEqual(['break-spaces']);
  }
  for (const n of results.notes) {
    expect(n.markers, n.noteNumbering).toBe(2);
    expect(n.titleNote && n.sectionNote, n.noteNumbering).toBe(true);
    expect(n.warnings).toEqual([]);
  }
});
