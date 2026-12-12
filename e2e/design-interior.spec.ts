import { expect, test } from '@playwright/test';

/** 正文模板 3.0 設計樣張：總覽頁列出全部模板，每個系列抽一款確認整本樣稿由正式引擎排出。 */
test('設計樣張總覽', async ({ page }) => {
  await page.goto('/design/interior/');
  await expect(page.locator('.ov li')).toHaveCount(13);
});

for (const id of ['psg-cn-gb', 'psg-tw-wenku', 'psg-jp-bunko', 'psg-kr-essay', 'psg-uk-penguin', 'psg-us-chicago', 'psg-de-bauhaus', 'psg-fr-gallimard', 'psg-ch-swiss', 'psg-se-nordic', 'psg-cn-songya', 'psg-cn-guji', 'psg-cn-yian']) {
  test(`設計樣張 ${id}`, async ({ page }) => {
    test.setTimeout(120_000);
    const errors: string[] = [];
    page.on('pageerror', (e) => errors.push(String(e)));
    await page.goto(`/design/interior/${id}/`);
    await expect(page.locator('body[data-ready="1"]')).toBeAttached({ timeout: 90_000 });
    const book = page.locator('.ds-book');
    await expect(book).toHaveAttribute('data-template', id);
    // 整本：書名頁、目錄、序、編、章、參考文獻、後記
    await expect(book.locator('.kind-title')).not.toHaveCount(0);
    await expect(book.locator('.kind-toc, .kind-toc-first').first()).toBeAttached();
    for (const t of ['序', '問題與方法', '版面作為論證的結構', '注釋、圖表與證據的距離', '參考文獻', '後記']) {
      await expect(book.locator('.ip-ctitle', { hasText: t }).first()).toBeAttached();
    }
    // 古籍刻本用章末注（卷末校記），其他模板用頁下注
    await expect(book.locator('.ip-notes .ip-note, p[data-note-source]').first()).toBeAttached();
    await expect(book.locator('.ip-tbl').first()).toBeAttached();
    await expect(book.locator('.ip-fig').first()).toBeAttached();
    // The actual full-title leaf must retain its master's font scale rather
    // than silently falling back to the common 2.2em horizontal title.
    const titleScale: Record<string, number> = {
      'psg-cn-gb': 2.3, 'psg-tw-wenku': 2.5, 'psg-jp-bunko': 2.2,
      'psg-kr-essay': 2.3, 'psg-uk-penguin': 2.1, 'psg-us-chicago': 2.5,
      'psg-de-bauhaus': 2.6, 'psg-fr-gallimard': 2.2, 'psg-ch-swiss': 2.6,
      'psg-se-nordic': 2.3, 'psg-cn-songya': 4.2, 'psg-cn-yian': 3.4,
    };
    if (!(await book.evaluate(el => el.classList.contains('is-vertical')))) {
      const fullTitle = book.locator('.kind-title .ip-title:not(.ip-title-preliminary) .ip-t-main').first();
      const scale = await fullTitle.evaluate(el => parseFloat(getComputedStyle(el).fontSize) /
        parseFloat(getComputedStyle(el.parentElement!).fontSize));
      expect(scale).toBeCloseTo(titleScale[id]!, 2);
    }
    // Print legibility: retain the individual master palette, but avoid
    // near-white running heads and low-contrast title text on tinted paper.
    const refinedRunningHeads: Record<string, string> = {
      'psg-kr-essay': 'rgb(100, 116, 139)',
      'psg-se-nordic': 'rgb(82, 103, 92)',
      'psg-cn-songya': 'rgb(75, 108, 72)',
    };
    if (refinedRunningHeads[id]) {
      await expect(book.locator('.kind-body .ip-rh').first()).toHaveCSS('color', refinedRunningHeads[id]!);
    }
    if (id === 'psg-cn-songya') {
      await expect(book.locator('.kind-title .ip-title:not(.ip-title-preliminary) .ip-t-main').first())
        .toHaveCSS('color', 'rgb(53, 95, 78)');
    }
    if (id === 'psg-cn-gb') {
      await expect(book.locator('.ip-box-l').first()).toHaveCSS('white-space', 'normal');
    }
    await expect(book.locator('.is-overflow')).toHaveCount(0);
    expect(errors).toEqual([]);
  });
}

test('宋韻圖文：叢書頁與分冊頁不套用正式扉頁構圖', async ({ page }) => {
  test.setTimeout(120_000);
  await page.goto('/design/interior/psg-cn-songya/?dir=h&cols=1');
  await expect(page.locator('body[data-ready="1"]')).toBeAttached({ timeout: 90_000 });
  const book = page.locator('.ds-book');
  // Use the real publication stylesheet with the same semantic title markup.
  const result = await book.evaluate(el => {
    const host = document.createElement('div');
    host.className = 'ip-page kind-title is-recto';
    host.innerHTML = '<div class="ip-body ip-special"><div class="ip-title ip-title-preliminary ip-title-series"><h1 class="ip-t-main">叢書名</h1></div></div>';
    el.append(host);
    try {
      const title = host.querySelector<HTMLElement>('.ip-title')!;
      const main = title.querySelector<HTMLElement>('.ip-t-main')!;
      const series = { display: getComputedStyle(title).display, writingMode: getComputedStyle(main).writingMode,
        scale: parseFloat(getComputedStyle(main).fontSize) / parseFloat(getComputedStyle(title).fontSize) };
      title.classList.replace('ip-title-series', 'ip-title-volume');
      return { series, volume: { display: getComputedStyle(title).display, writingMode: getComputedStyle(main).writingMode,
        scale: parseFloat(getComputedStyle(main).fontSize) / parseFloat(getComputedStyle(title).fontSize) } };
    } finally { host.remove(); }
  });
  expect(result.series.display).toBe('flex');
  expect(result.series.writingMode).toBe('horizontal-tb');
  expect(result.series.scale).toBeCloseTo(1.4, 2);
  expect(result.volume.display).toBe('flex');
  expect(result.volume.writingMode).toBe('horizontal-tb');
  expect(result.volume.scale).toBeCloseTo(2, 2);
});

/** The running head is deliberately shortened in its reserved area; body
 * content is not clipped or modified. Exercise both mirrored page positions. */
test('running head keeps a clear folio area on narrow horizontal and vertical leaves', async ({ page }) => {
  await page.goto('/');
  const result = await page.evaluate(async () => {
    const load = (path: string) => import(/* @vite-ignore */ path);
    const [{layoutFor},{bookClass,bookVars},{CATALOG}] = await Promise.all([
      load('/src/core/interior.ts'), load('/src/interior/engine.ts'), load('/src/interior/masters/index.ts'),
    ]);
    await load('/src/interior/interior.css');
    await load('/src/interior/design/styles.ts');
    await document.fonts.ready;
    const out: {label: string; collision: boolean; bounded: boolean; ellipsis: string; overflow: string}[] = [];
    for (const item of CATALOG) for (const direction of ['horizontal','vertical']) for (const folio of ['top-inner','top-outer']) {
      const layout = {...layoutFor(item.id,'tc'), language:'zh-Hant', direction, folio};
      const root = document.createElement('div');
      root.className = bookClass(layout);
      root.style.cssText = 'position:absolute;left:-3000px;top:0';
      Object.entries(bookVars(layout,{width:120,height:180})).forEach(([k,v])=>root.style.setProperty(k,String(v)));
      document.body.append(root);
      try {
        for (const side of ['is-recto','is-verso']) {
          root.innerHTML = '<div class="ip-page kind-body '+side+'"><div class="ip-rh"><span class="ip-rh-t">'+('非常長的學術專著書名與章節標題'.repeat(12))+'</span></div><div class="ip-folio"><span>1234</span></div><div class="ip-body"></div></div>';
          const leaf = root.querySelector<HTMLElement>('.ip-page')!, head = root.querySelector<HTMLElement>('.ip-rh-t')!, num = root.querySelector<HTMLElement>('.ip-folio')!;
          const h=head.getBoundingClientRect(), f=num.getBoundingClientRect(), b=leaf.getBoundingClientRect();
          out.push({label:item.id+' '+direction+' '+folio+' '+side,
            collision:Math.min(h.right,f.right)-Math.max(h.left,f.left)>1 && Math.min(h.bottom,f.bottom)-Math.max(h.top,f.top)>1,
            bounded:h.left>=b.left-1 && h.right<=b.right+1 && h.top>=b.top-1 && h.bottom<=b.bottom+1,
            ellipsis:getComputedStyle(head).textOverflow,overflow:getComputedStyle(head).overflow,
          });
        }
      } finally {root.remove();}
    }
    return out;
  });
  expect(result.length).toBeGreaterThan(0);
  for (const r of result) {
    expect(r.collision,r.label).toBe(false);
    expect(r.bounded,r.label).toBe(true);
    expect(r.ellipsis,r.label).toBe('ellipsis');
    expect(r.overflow,r.label).toBe('hidden');
  }
});
