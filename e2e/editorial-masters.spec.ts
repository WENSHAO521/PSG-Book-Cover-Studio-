import { expect, test } from '@playwright/test';

for (const revision of [1, 2] as const) {
  test('正文第 ' + revision + ' 版：48 款使用相同稿件的黑白比較', async ({ page }, info) => {
    test.setTimeout(120_000);
    await page.goto('/');
    const rows = await page.evaluate(async ({ engineURL, composeURL, mastersURL, projectURL, interiorURL, fontsURL, revision }) => {
      const { Measurer, bookClass, bookLang, bookVars, loadFonts, paginateChapter, prepareChapter } =
        (await import(engineURL)) as typeof import('../src/interior/engine');
      const { composeVolume, pageHTML } = (await import(composeURL)) as typeof import('../src/interior/compose');
      const { CATALOG, SPECS, masterBase } = (await import(mastersURL)) as typeof import('../src/interior/masters');
      const { createProject } = (await import(projectURL)) as typeof import('../src/core/project');
      const { createChapter, defaultInterior, layoutFor } =
        (await import(interiorURL)) as typeof import('../src/core/interior');
      await import(fontsURL);
      const project = createProject('blank');
      const size = { width: 170, height: 240 };
      const prose = '制度能力取決於不同層級能否交換資訊。The evidence is read alongside historical context. 本節以地域、時段及資料來源三個層次說明分析方法。各節應完整保留數值、引文及頁碼。';
      const paragraphs = Array.from({ length: 27 }, (_, i) => (i + 1) + '．' + prose + prose);
      const md = [
        '# 統一測試章', '## 第一節 制度與社會', ...paragraphs.slice(0, 9),
        '### 資料來源', '> 引文：以同一份記錄核對正文及書後索引。',
        '本段包含頁下注。[^record]', '[^record]: 此為比較樣張使用的虛構排版測試文字。',
        '| 類別 | 觀測 |\n| --- | ---: |\n| A | 12 |\n| B | 20 |',
        '## 第二節 比較研究', ...paragraphs.slice(9), '正文完整性檢核。', '',
      ].join('\n\n');
      const chapter = createChapter(md, 0, 'body');

      const sheet = document.createElement('section');
      sheet.id = 'editorial-audit';
      sheet.style.cssText = 'position:relative;z-index:2147483647;background:#e9ecef;color:#151515;padding:12px;display:grid;width:max-content;gap:12px;filter:grayscale(1)';
      sheet.style.gridTemplateColumns = 'repeat(' + (revision === 2 ? 2 : 4) + ', max-content)';
      document.body.replaceChildren(sheet);

      const rows = [];
      for (const { id, name, no } of CATALOG) {
        const spec = SPECS[id];
        if (!spec) throw new Error('缺少母版規格 ' + id);
        const layout = layoutFor(id, 'tc');
        if (revision === 2) layout.masterRevision = 2;
        layout.art = { mode: 'off', opacity: 100, scale: 100, x: 0, y: 0, fit: 'cover' };
        const interior = { ...defaultInterior('tc'), layout, chapters: [chapter] };
        const prepared = prepareChapter(chapter, 1, layout, []);
        await loadFonts(layout, prepared.text);

        const measurer = new Measurer(layout, size);
        try {
          const chapterLayout = paginateChapter(prepared, measurer, layout, []);
          const volume = composeVolume({
            project, interior, volume: 0, chapters: [prepared], layouts: new Map([[chapter.id, chapterLayout]]),
            startPage: 1, measurer,
          });
          const body = volume.pages.filter((p) => p.kind === 'body' && p.frames.some((f) => f.length));
          if (!body.length) throw new Error('缺少普通正文頁 ' + id);
          const first = body[0]!;
          const last = body.at(-1)!;

          const card = document.createElement('article');
          const label = document.createElement('h2');
          label.style.cssText = 'font:600 13px sans-serif;margin:0 0 6px';
          label.textContent = no + ' ' + name + ' · ' + id;
          const book = document.createElement('div');
          book.className = bookClass(layout);
          book.lang = bookLang(layout);
          for (const [key, value] of Object.entries(bookVars(layout, size))) book.style.setProperty(key, value);
          book.innerHTML = body.slice(0, revision === 2 ? 2 : 1).map((p) => pageHTML(p, volume.pages.indexOf(p))).join('');
          book.style.display = 'flex';
          book.style.zoom = '0.39';
          card.append(label, book);
          sheet.append(card);

          const bodyBox = book.querySelector<HTMLElement>('.ip-body')!;
          const paragraph = book.querySelector<HTMLElement>('.ip-frame p')!;
          const style = getComputedStyle(paragraph);
          // 同一量測容器中的固定段落與節標題，直接讀取正文實際樣式。
          measurer.reset('body', layout.columns);
          const probe = measurer.frames[0]!;
          measurer.append(probe, '<p class="ip-p">同一段落。</p><p class="ip-p">相鄰段落。</p><h3 class="ip-h ip-h2">節標題</h3>');
          const proseStyle = getComputedStyle(probe.children[1]!);
          const headingStyle = getComputedStyle(probe.children[2]!);
          const fingerprint = [proseStyle.textIndent, proseStyle.marginBlockStart, headingStyle.marginBlockStart, headingStyle.marginBlockEnd, headingStyle.textAlign].join('|');
          rows.push({
            id, name, no, fingerprint, editorial: book.classList.contains('psg-editorial-body'), gridSpec: spec.cols, columns: first.frames.length,
            base: masterBase(id, false), verticalBase: masterBase(id, true),
            specFont: spec.body.font, bodyFont: layout.bodyFont, lineHeight: style.lineHeight,
            width: bodyBox.clientWidth, height: bodyBox.clientHeight,
            bodyPages: body.length, overflowPages: body.filter((p) => p.overflow).length,
            hasToc: volume.pages.some((p) => p.kind === 'toc-first'),
            complete: last.frames.flat().join('').includes('正文完整性檢核'),
            ordinaryHasArt: Boolean(book.querySelector('.psg-art')),
          });
        } finally {
          measurer.destroy();
        }
      }
      return rows;
    }, {
      revision, engineURL: '/src/interior/engine.ts', composeURL: '/src/interior/compose.ts',
      mastersURL: '/src/interior/masters/index.ts', projectURL: '/src/core/project.ts', interiorURL: '/src/core/interior.ts', fontsURL: '/src/styles/fonts.css',
    });

    expect(rows).toHaveLength(48);
    expect(new Set(rows.map((r) => r.id)).size).toBe(48);
    expect(rows.filter((r) => r.name === '博雅').map((r) => r.id)).toEqual(['psg-boya-research', 'psg-boya-humanities']);
    expect(rows.filter((r) => !r.hasToc || !r.complete || r.ordinaryHasArt)).toEqual([]);
    expect(rows.filter((r) => r.width <= 0 || r.height <= 0)).toEqual([]);
    expect(rows.filter((r) => r.editorial)).toHaveLength(revision === 2 ? 48 : 0);
    if (revision === 2) expect(new Set(rows.map((r) => r.fingerprint)).size).toBe(48);
    await info.attach('editorial-v' + revision + '-runtime.json', { body: JSON.stringify(rows, null, 2), contentType: 'application/json' });
    const screenshot = await page.locator('#editorial-audit').screenshot();
    await info.attach('editorial-v' + revision + '-normal-body.png', { body: screenshot, contentType: 'image/png' });
    const grids = rows.filter((r) => typeof r.gridSpec === 'string');
    console.log('Editorial body v' + revision + ' · ' + JSON.stringify({
      distinctComputedProseLayouts: new Set(rows.map((r) => r.fingerprint)).size,
      masters: rows.length,
      legacyHorizontalBases: new Set(rows.map((r) => r.base)).size,
      legacyVerticalBases: new Set(rows.map((r) => r.verticalBase)).size,
      sideOrAsideReducedToOne: grids.filter((r) => r.columns === 1).length,
      lightSerifCollapsed: rows.filter((r) => r.specFont === 'serif-light' && r.bodyFont === 'serif').length,
      overflowMasters: rows.filter((r) => r.overflowPages).map((r) => r.id),
    }));
  });
}

test('母版試用版本在真實量測套用欄距與細宋，讀檔保留原有版式決定', async ({ page }) => {
  await page.goto('/');
  const results = await page.evaluate(async ({ engineURL, interiorURL, fontsURL }) => {
    const { Measurer, loadFonts, PX_PER_MM } = (await import(engineURL)) as typeof import('../src/interior/engine');
    const { layoutFor, parseInterior } = (await import(interiorURL)) as typeof import('../src/core/interior');
    await import(fontsURL);
    const layout = layoutFor('psg-comparative');
    const versioned = parseInterior({ layout: { ...layout, masterRevision: 2 } }, 'sc', 1)!.layout;
    const legacy = parseInterior({ layout }, 'sc', 1)!.layout;
    const light = parseInterior({ layout: { ...layoutFor('psg-qingxu'), masterRevision: 2 } }, 'sc', 1)!.layout;
    await loadFonts(light, '正文排印');

    const sample = (config: typeof layout) => {
      const m = new Measurer(config, { width: 170, height: 240 });
      try {
        m.reset('body', config.columns);
        m.append(m.frames[0]!, '<p class="ip-p">正文排印</p>');
        const style = getComputedStyle(m.frames[0]!.firstElementChild!);
        return {
          gap: parseFloat(getComputedStyle(m.frames[0]!.parentElement!).columnGap) / PX_PER_MM,
          frame: m.frames[0]!.getBoundingClientRect().width,
          weight: style.fontWeight, family: style.fontFamily,
        };
      } finally {
        m.destroy();
      }
    };
    const faces = Array.from(document.fonts).some((face) => face.family.includes('PSG Noto Serif SC') && face.weight === '300' && face.status === 'loaded');
    const originalLight = parseInterior({ layout: layoutFor('psg-qingxu') }, 'sc', 1)!.layout;
    return { v1: sample(legacy), v2: sample(versioned), light: sample(light), originalLight: sample(originalLight), faces, oldVersion: legacy.masterRevision, version: versioned.masterRevision };
  }, {
    engineURL: '/src/interior/engine.ts', interiorURL: '/src/core/interior.ts', fontsURL: '/src/styles/fonts.css',
  });
  expect(results.oldVersion).toBeUndefined();
  expect(results.version).toBe(2);
  expect(results.v1.gap).toBeCloseTo(6);
  expect(results.v2.gap).toBeCloseTo(7);
  expect(results.v2.frame).toBeLessThan(results.v1.frame);
  expect(results.light.weight).toBe('300');
  expect(results.light.family).toContain('PSG Noto Serif SC');
  expect(results.originalLight.weight).toBe('400');
  expect(results.originalLight.family).not.toContain('PSG Noto Serif SC');
  expect(results.faces).toBe(true);
});

test('48 款章首各有 HTML／CSS 構圖並保留舊插畫選項', async ({ page }, info) => {
  await page.goto('/');
  const rows = await page.evaluate(async ({ mastersURL, engineURL, interiorURL }) => {
    const { CATALOG, openingDecoHTML } = (await import(mastersURL)) as typeof import('../src/interior/masters');
    const { bookClass, bookVars } = (await import(engineURL)) as typeof import('../src/interior/engine');
    const { DEFAULT_OPENING_ART, layoutFor, parseInterior } = (await import(interiorURL)) as typeof import('../src/core/interior');
    const paper = { width: 170, height: 240 };
    const sheet = document.createElement('section');
    sheet.id = 'css-art-audit';
    sheet.style.cssText = 'display:grid;width:max-content;grid-template-columns:repeat(6,max-content);gap:12px;padding:12px;background:#e9ecef';
    document.body.replaceChildren(sheet);

    return CATALOG.map(({ id, name }) => {
      const saved = parseInterior({ layout: { ...layoutFor(id, 'tc'), art: { ...DEFAULT_OPENING_ART, mode: 'css' } } }, 'tc', 1)!;
      const layout = saved.layout;
      const book = document.createElement('div');
      book.className = bookClass(layout);
      book.style.zoom = '0.29';
      for (const [key, value] of Object.entries(bookVars(layout, paper))) book.style.setProperty(key, value);
      const element = document.createElement('article');
      const label = document.createElement('p');
      label.textContent = name;
      label.style.cssText = 'font:600 13px sans-serif;margin:0 0 4px';
      element.append(label, book);
      sheet.append(element);
      book.innerHTML = '<div class="ip-page is-recto has-deco">' + openingDecoHTML(id, 1, '第一章', layout.art) + '</div>';
      const art = book.querySelector('.psg-css-art');
      const shape = art?.querySelector<HTMLElement>('.psg-css-mark');
      return {
        id,
        mode: layout.art?.mode,
        drawing: art?.innerHTML,
        markupOnly: !!art && !book.querySelector('svg, img'),
        visible: !!shape && shape.getBoundingClientRect().width > 0 && shape.getBoundingClientRect().height > 0,
        off: !openingDecoHTML(id, 1, '', { ...DEFAULT_OPENING_ART, mode: 'off' }).includes('psg-css-art'),
        original: openingDecoHTML(id, 1),
      };
    });
  }, {
    mastersURL: '/src/interior/masters/index.ts', engineURL: '/src/interior/engine.ts', interiorURL: '/src/core/interior.ts',
  });
  expect(rows).toHaveLength(48);
  expect(rows.filter((r) => r.mode !== 'css' || !r.markupOnly || !r.visible || !r.off)).toEqual([]);
  expect(new Set(rows.map((r) => r.drawing)).size).toBe(48);
  expect(rows.find((r) => r.id === 'psg-wenheng')?.original).toContain('<svg');
  await info.attach('editorial-css-art-contact-sheet.png', {
    body: await page.locator('#css-art-audit').screenshot(),
    contentType: 'image/png',
  });
});
