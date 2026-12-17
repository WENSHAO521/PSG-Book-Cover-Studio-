import { expect, test, type Page } from '@playwright/test';

/**
 * 全景自適應排版（第六輪）：輸出一致性。
 * 第三輪的扉頁自動適配、第四輪的表格字級都靠 CSS（zoom、容器單位）生效；
 * 這裡確認同一份排好的頁面在螢幕預覽與列印（PDF 輸出走的媒體）下量到的結果一樣：
 * 文字都在版心內、適配比例相同、表格字級相同。
 */
const CASES: { t: string; trim: [number, number]; content: 'std' | 'long' }[] = [
  { t: 'psg-cn-guji', trim: [148, 210], content: 'std' },
  { t: 'psg-jp-bunko', trim: [105, 148], content: 'long' },
  { t: 'psg-cn-gb', trim: [130, 190], content: 'long' },
];

async function measure(page: Page, c: (typeof CASES)[number]) {
  return page.evaluate(async ({ c, urls }) => {
    await import(urls.colophonCss);
    const { Measurer, bookClass, bookLang, bookVars, loadFonts } = (await import(urls.engine)) as typeof import('../src/interior/engine');
    const { layoutFor, defaultInterior } = (await import(urls.core)) as typeof import('../src/core/interior');
    const { composeVolume, pageHTML } = (await import(urls.compose)) as typeof import('../src/interior/compose');
    const { createProject } = (await import(urls.project)) as typeof import('../src/core/project');
    const project = createProject('sample', undefined, undefined, 'tc');
    if (c.content === 'long') {
      project.content.titleLine1 = '國家治理體系與治理能力現代化進程中的制度邏輯';
      project.content.titleLine2 = '實施機制與政策評估';
      project.content.subtitle = '基於國家治理、經濟、文化、健康、教育與人工智慧六大領域的比較研究（2026—2030）';
    }
    const layout = layoutFor(c.t, 'tc');
    const size = { width: c.trim[0]!, height: c.trim[1]! };
    for (const v of project.volumes) v.spec = { ...v.spec, trimWidth: size.width, trimHeight: size.height };
    const base = defaultInterior('tc');
    const interior = { ...base, layout, front: { ...base.front, toc: false, halfTitle: true, colophon: true } };
    await loadFonts(layout, JSON.stringify(project.content));
    const m = new Measurer(layout, size);
    const v = composeVolume({ project, interior, volume: 0, chapters: [], layouts: new Map(), startPage: 1, measurer: m });
    m.destroy();
    const idx = v.pages.findIndex((p) => p.kind === 'title' && !p.html?.includes('ip-title-preliminary') && !p.html?.includes('ip-title-presentation'));
    const book = document.createElement('div');
    book.className = bookClass(layout);
    book.lang = bookLang(layout);
    book.style.cssText = 'position:absolute;left:0;top:0';
    for (const [k, val] of Object.entries(bookVars(layout, size))) book.style.setProperty(k, val);
    book.innerHTML = pageHTML(v.pages[idx]!, idx);
    document.body.append(book);
    (window as unknown as { __book: HTMLElement }).__book = book;
    return { overflow: !!v.pages[idx]!.overflow };
  }, { c, urls: { engine: '/src/interior/engine.ts', core: '/src/core/interior.ts', compose: '/src/interior/compose.ts', project: '/src/core/project.ts', colophonCss: '/src/styles/colophon.css' } });
}

const read = (page: Page) => page.evaluate(() => {
  const book = (window as unknown as { __book: HTMLElement }).__book;
  const body = book.querySelector('.ip-body')!.getBoundingClientRect();
  const title = book.querySelector<HTMLElement>('.ip-title')!;
  let outside = 0;
  const walker = document.createTreeWalker(book.querySelector('.ip-body')!, NodeFilter.SHOW_TEXT);
  for (let n = walker.nextNode(); n; n = walker.nextNode()) {
    let off = 0;
    for (const ch of Array.from(n.textContent ?? '')) {
      const r = document.createRange(); r.setStart(n, off); off += ch.length; r.setEnd(n, off);
      const q = r.getBoundingClientRect();
      if (!ch.trim() || !q.width) continue;
      outside = Math.max(outside, body.left - q.left, q.right - body.right, body.top - q.top, q.bottom - body.bottom);
    }
  }
  return { outsideMm: Math.round((outside * 25.4 / 96) * 100) / 100, fit: title.classList.contains('is-fit') ? title.style.getPropertyValue('--ip-title-fit') : '1', mainPx: Math.round(parseFloat(getComputedStyle(title.querySelector('.ip-t-main')!).fontSize) * 100) / 100, zoom: getComputedStyle(title.querySelector('.ip-t-main')!).zoom };
});

for (const c of CASES) {
  test(`扉頁適配在螢幕與列印一致：${c.t} ${c.trim.join('×')} ${c.content}`, async ({ page }) => {
    test.setTimeout(120_000);
    await page.goto('/masters/?master=psg-fr-gallimard');
    await page.waitForSelector('#proof-output[data-master]', { timeout: 60_000 });
    const { overflow } = await measure(page, c);
    expect(overflow, '排版階段不應標示扉頁超版').toBe(false);
    const screen = await read(page);
    await page.emulateMedia({ media: 'print' });
    const print = await read(page);
    expect(print, '列印與螢幕的扉頁量測應相同').toEqual(screen);
    expect(screen.outsideMm, '扉頁文字不得超出版心').toBeLessThanOrEqual(0.5);
  });
}
