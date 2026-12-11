import { expect, test } from '@playwright/test';

/** 正文模板 3.0 設計樣張：總覽頁列出全部模板，每個系列抽一款確認整本樣稿由正式引擎排出。 */
test('設計樣張總覽', async ({ page }) => {
  await page.goto('/design/interior/');
  await expect(page.locator('.ov li')).toHaveCount(11);
});

for (const id of ['psg-cn-gb', 'psg-tw-wenku', 'psg-jp-bunko', 'psg-kr-essay', 'psg-uk-penguin', 'psg-us-chicago', 'psg-de-bauhaus', 'psg-fr-gallimard', 'psg-ch-swiss', 'psg-se-nordic', 'psg-cn-songya']) {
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
    await expect(book.locator('.ip-notes .ip-note').first()).toBeAttached();
    await expect(book.locator('.ip-tbl').first()).toBeAttached();
    await expect(book.locator('.ip-fig').first()).toBeAttached();
    // The actual full-title leaf must retain its master's font scale rather
    // than silently falling back to the common 2.2em horizontal title.
    const titleScale: Record<string, number> = {
      'psg-cn-gb': 2.3, 'psg-tw-wenku': 2.5, 'psg-jp-bunko': 2.2,
      'psg-kr-essay': 2.3, 'psg-uk-penguin': 2.1, 'psg-us-chicago': 2.5,
      'psg-de-bauhaus': 2.6, 'psg-fr-gallimard': 2.2, 'psg-ch-swiss': 2.6,
      'psg-se-nordic': 2.3, 'psg-cn-songya': 4.2,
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
