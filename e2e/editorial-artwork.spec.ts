import { expect, test } from '@playwright/test';
import { legacy } from './redesigned';

test('R2 hybrid artwork uses the real opening renderer', async ({ page }, info) => {
  test.setTimeout(120_000);
  await page.goto('/');
  const ids = ['psg-celue', 'psg-modern-academic', 'psg-zonghe', 'psg-moxing', 'psg-creative-arts', 'psg-guancha', 'psg-pinggu', 'psg-yunzhang', 'psg-cangshu'].filter(legacy);
  const results = await page.evaluate(async ({ ids, engineURL, composeURL, coreURL, fontsURL }) => {
    const { Measurer, bookVars, bookClass, bookLang, loadFonts, prepareChapter, paginateChapter } =
      (await import(engineURL)) as typeof import('../src/interior/engine');
    const { pageHTML } = (await import(composeURL)) as typeof import('../src/interior/compose');
    const { layoutFor, createChapter } = (await import(coreURL)) as typeof import('../src/core/interior');
    await import(fontsURL);
    const sheet = document.createElement('section');
    sheet.id = 'artwork-proof';
    sheet.style.cssText = 'position:relative;z-index:2147483647;background:#ddd;padding:16px;display:grid;grid-template-columns:repeat(2,max-content);gap:16px;width:max-content';
    document.body.replaceChildren(sheet);
    const rows = [];
    for (const id of ids) {
      const layout = layoutFor(id, 'tc');
      const size = { width: 170, height: 240 };
      const chapter = createChapter('# 出版設計與研究方法\n\n本段用於排版測試。', 0, 'body');
      const prepared = prepareChapter(chapter, 1, layout, []);
      await loadFonts(layout, prepared.text);
      const m = new Measurer(layout, size);
      try {
        const opening = paginateChapter(prepared, m, layout, []).pages[0]!;
        const book = document.createElement('div');
        book.className = bookClass(layout);
        book.lang = bookLang(layout);
        for (const [key, value] of Object.entries(bookVars(layout, size))) book.style.setProperty(key, value);
        book.innerHTML = pageHTML({ ...opening, recto: true, showHead: false, showFolio: false, head: '', folio: '1' }, 0);
        book.style.zoom = '0.5';
        sheet.append(book);
        const slot = book.querySelector<HTMLElement>('.psg-art[data-medium]')!;
        const artwork = slot.firstElementChild!;
        rows.push({ id, medium: slot.dataset.medium, width: artwork.getBoundingClientRect().width, height: artwork.getBoundingClientRect().height, title: book.querySelector('.ip-ctitle')?.textContent });
      } finally { m.destroy(); }
    }
    return rows;
  }, { ids, engineURL: '/src/interior/engine.ts', composeURL: '/src/interior/compose.ts', coreURL: '/src/core/interior.ts', fontsURL: '/src/styles/fonts.css' });
  const media: Record<string, string> = {
    'psg-celue':'css', 'psg-modern-academic':'css', 'psg-zonghe':'css',
    'psg-moxing':'svg', 'psg-creative-arts':'svg', 'psg-guancha':'css', 'psg-pinggu':'css',
    'psg-yunzhang':'css', 'psg-cangshu':'svg',
  };
  expect(Object.fromEntries(results.map(r => [r.id,r.medium]))).toEqual(Object.fromEntries(ids.map(id => [id, media[id]])));
  expect(results.every(r => r.width > 0 && r.height > 0 && r.title?.includes('出版設計'))).toBe(true);
  await info.attach('r2-artwork-proof.png', { body: await page.locator('#artwork-proof').screenshot(), contentType: 'image/png' });
});
