import { expect, test, type Browser, type BrowserContextOptions, type Page, type TestInfo } from '@playwright/test';
import { gzipSync } from 'node:zlib';
import { newBook } from './helpers';

/**
 * PSG Global UI Refinement：全工作區介面巡檢。
 *
 * 每個工作區、子面板與主要對話框，在桌面寬、窄桌面與手機觸控三種視窗、亮色與深色兩種主題下逐一打開，
 * 量出版面問題（整頁橫向溢出、文字被裁切、控制項互相遮擋、觸控目標過小、文字對比不足），並留截圖。
 * PR 事件有基準分支伺服器時，同一流程先跑基準（修改前）再跑本分支（修改後），兩邊的數字放在一起比，
 * 本分支任何一類問題都不得多於基準；整頁橫向溢出一律不允許。
 */

type Viewport = { name: string; options: BrowserContextOptions };
const VIEWPORTS: Viewport[] = [
  { name: '1440', options: { viewport: { width: 1440, height: 900 } } },
  { name: '1024', options: { viewport: { width: 1024, height: 768 } } },
  { name: '390', options: { viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, deviceScaleFactor: 1 } },
];

type Surface = { name: string; route?: string; open?: (page: Page) => Promise<void>; close?: (page: Page) => Promise<void>; desktopOnly?: boolean };
const PANELS: [string, string][] = [
  ['info', 'book'], ['info', 'volumes'], ['info', 'spec'], ['info', 'colophon'], ['info', 'set'],
  ['manuscript', 'text'], ['manuscript', 'images'],
  ['cover', 'cover'], ['cover', 'spine'], ['cover', 'back'], ['cover', 'flaps'], ['cover', 'style'],
  ['layout', 'design'], ['layout', 'chapters'], ['layout', 'pages'], ['layout', 'refs'], ['layout', 'index'],
  ['check', 'overview'], ['check', 'interior'], ['check', 'cover'],
  ['deliver', 'all'],
];

const closeDialog = async (page: Page) => {
  await page.keyboard.press('Escape');
  await expect(page.locator('dialog[open]')).toHaveCount(0);
};

function surfaces(): Surface[] {
  const list: Surface[] = [
    { name: 'library', route: '#/' },
    { name: 'library-new', route: '#/', open: async (p) => { await p.getByRole('button', { name: /新建/ }).first().click(); await expect(p.locator('dialog[open]')).toBeVisible(); }, close: closeDialog },
    { name: 'legal', route: '#/legal' },
    { name: 'legal-fonts', route: '#/legal/fonts' },
  ];
  for (const [ws, panel] of PANELS) list.push({ name: `${ws}-${panel}`, route: `${ws}/${panel}` });
  list.push(
    { name: 'dialog-commands', route: 'cover/cover', open: async (p) => { await p.getByRole('button', { name: '快速命令', exact: true }).click(); await expect(p.getByRole('dialog', { name: '快速命令' })).toBeVisible(); }, close: closeDialog },
    { name: 'dialog-versions', route: 'cover/cover', open: async (p) => { await p.getByRole('button', { name: '版本與校次', exact: true }).click(); await expect(p.getByRole('dialog', { name: '版本與校次' })).toBeVisible(); }, close: closeDialog },
    { name: 'dialog-cover-masters', route: 'cover/style', open: async (p) => { await p.getByRole('button', { name: /瀏覽全部 \d+ 款母版/ }).click(); await expect(p.getByRole('dialog', { name: '封面母版' })).toBeVisible(); }, close: closeDialog },
  );
  return list;
}

/** 在頁面內量版面問題。只看介面，不看紙張預覽（封面、書頁、版權頁、成品樣張）。 */
async function measure(page: Page, touch: boolean) {
  return page.evaluate((touch) => {
    const PAPER = '.psg-sheet, .psg-jacket, .psg-cover-engine, .pv-page, .cp-page, .cp, canvas, .mockup-stage, .ip-tpl-thumb, .gallery-item .thumb, .lib-card .thumb, .cs-thumb, .bp-page';
    // The part of an element the user can actually see: its box cut by the viewport and by every
    // ancestor that clips (scroll areas, overflow hidden). Content inside a closed <details> is skipped.
    const shown = (el: Element) => {
      let l = 0, t = 0, r = innerWidth, b = innerHeight;
      const box = el.getBoundingClientRect();
      l = Math.max(l, box.left); t = Math.max(t, box.top); r = Math.min(r, box.right); b = Math.min(b, box.bottom);
      for (let a = el.parentElement; a && a !== document.documentElement; a = a.parentElement) {
        const cs = getComputedStyle(a);
        if (cs.overflowX === 'visible' && cs.overflowY === 'visible') continue;
        const ar = a.getBoundingClientRect();
        if (cs.overflowX !== 'visible') { l = Math.max(l, ar.left); r = Math.min(r, ar.right); }
        if (cs.overflowY !== 'visible') { t = Math.max(t, ar.top); b = Math.min(b, ar.bottom); }
      }
      return { left: l, top: t, right: r, bottom: b, width: r - l, height: b - t };
    };
    const visible = (el: Element) => {
      const r = el.getBoundingClientRect();
      if (r.width < 1 || r.height < 1) return false;
      if (!el.checkVisibility({ opacityProperty: true, visibilityProperty: true })) return false;
      const s = getComputedStyle(el);
      // Screen-reader-only text (clipped to nothing on purpose) is not visible UI.
      if (s.clipPath.startsWith('inset(50%')) return false;
      const v = shown(el);
      return v.width >= 1 && v.height >= 1;
    };
    const inPaper = (el: Element) => !!el.closest(PAPER);
    const label = (el: Element) => {
      const cls = typeof el.className === 'string' ? el.className.trim().split(/\s+/).slice(0, 3).join('.') : '';
      const text = (el.getAttribute('aria-label') || el.textContent || '').trim().replace(/\s+/g, ' ').slice(0, 24);
      return `${el.tagName.toLowerCase()}${cls ? '.' + cls : ''}${text ? ` "${text}"` : ''}`;
    };
    const root = document.querySelector('dialog[open]') ?? document.body;
    const all = [...root.querySelectorAll('*')].filter((el) => !inPaper(el) && visible(el));

    // 1. 文字被裁切：元素自己有文字，內容寬於框，而且沒有用省略號表示截斷，也不是捲動區。
    const clipped: string[] = [];
    const ellipsized: string[] = [];
    for (const el of all) {
      const own = [...el.childNodes].some((n) => n.nodeType === 3 && n.textContent!.trim());
      if (!own || el instanceof HTMLInputElement || el instanceof HTMLTextAreaElement || el instanceof HTMLSelectElement) continue;
      const s = getComputedStyle(el);
      if (el.scrollWidth <= el.clientWidth + 1 || el.clientWidth === 0) continue;
      if (/(auto|scroll)/.test(s.overflowX)) continue;
      if (s.textOverflow === 'ellipsis') { ellipsized.push(label(el)); continue; }
      if (s.overflowX === 'visible') {
        // Visible overflow only matters when it spills past a clipping ancestor or the viewport.
        const range = document.createRange(); range.selectNodeContents(el);
        const tr = range.getBoundingClientRect();
        if (tr.right > innerWidth + 1 || tr.left < -1) clipped.push(label(el));
        continue;
      }
      clipped.push(label(el));
    }

    // 2. 控制項互相遮擋：兩個可操作元素（彼此不是祖孫）的框重疊。
    const controls = all.filter((el) => el.matches('button, a[href], input:not([type="hidden"]), select, textarea, summary, [role="slider"], [role="separator"][tabindex], [role="tab"], [role="radio"], [role="checkbox"]'));
    const overlaps: string[] = [];
    const rects = controls.map(shown);
    for (let i = 0; i < controls.length; i++) for (let j = i + 1; j < controls.length; j++) {
      const a = controls[i]!, b = controls[j]!;
      if (a.contains(b) || b.contains(a)) continue;
      const ra = rects[i]!, rb = rects[j]!;
      const w = Math.min(ra.right, rb.right) - Math.max(ra.left, rb.left);
      const h = Math.min(ra.bottom, rb.bottom) - Math.max(ra.top, rb.top);
      if (w > 2 && h > 2) {
        // A label wrapping a checkbox and the checkbox are one control.
        if (a.closest('label') && a.closest('label') === b.closest('label')) continue;
        // Elements stacked by a scroll container (one hidden beneath another) are not visible overlaps.
        const cx = Math.max(ra.left, rb.left) + w / 2, cy = Math.max(ra.top, rb.top) + h / 2;
        const top = document.elementFromPoint(cx, cy);
        if (!top || !(a.contains(top) || b.contains(top))) continue;
        overlaps.push(`${label(a)} × ${label(b)}`);
      }
    }

    // 3. 觸控或點擊目標過小。
    const min = touch ? 40 : 20;
    const small = controls.filter((el) => {
      if (el.matches('input[type="checkbox"], input[type="radio"]') && el.closest('label')) return false;
      if (el.matches('a') && getComputedStyle(el).display === 'inline') return false;
      // A panel splitter is a thin drag line by design; its keyboard arrows are the full-size alternative.
      if (el.matches('[role="separator"]')) return false;
      const r = el.getBoundingClientRect();
      return r.height < min || r.width < Math.min(min, 20);
    }).map(label);

    // 4. 文字對比：與實際背景（向上找第一個不透明底色）比。
    const parse = (c: string) => {
      const m = c.match(/rgba?\(([^)]+)\)/); if (!m) return null;
      const v = m[1]!.split(/[ ,/]+/).filter(Boolean).map(Number);
      return { r: v[0]!, g: v[1]!, b: v[2]!, a: v[3] ?? 1 };
    };
    const lum = (c: { r: number; g: number; b: number }) => {
      const f = (x: number) => { x /= 255; return x <= 0.03928 ? x / 12.92 : ((x + 0.055) / 1.055) ** 2.4; };
      return 0.2126 * f(c.r) + 0.7152 * f(c.g) + 0.0722 * f(c.b);
    };
    const bgOf = (el: Element | null): { r: number; g: number; b: number } => {
      for (let e = el; e; e = e.parentElement) {
        const c = parse(getComputedStyle(e).backgroundColor);
        if (c && c.a >= 0.95) return c;
        if (getComputedStyle(e).backgroundImage !== 'none' && !(e instanceof HTMLSelectElement)) return { r: -1, g: 0, b: 0 };
      }
      return parse(getComputedStyle(document.body).backgroundColor) ?? { r: 255, g: 255, b: 255 };
    };
    const lowContrast: string[] = [];
    for (const el of all) {
      const own = [...el.childNodes].some((n) => n.nodeType === 3 && n.textContent!.trim());
      if (!own) continue;
      const s = getComputedStyle(el);
      if (Number(s.opacity) < 1 || el.closest('[disabled], [aria-disabled="true"], :disabled')) continue;
      const fg = parse(s.color); const bg = bgOf(el);
      if (!fg || bg.r < 0) continue;
      const blended = { r: fg.r * fg.a + bg.r * (1 - fg.a), g: fg.g * fg.a + bg.g * (1 - fg.a), b: fg.b * fg.a + bg.b * (1 - fg.a) };
      const [l1, l2] = [lum(blended), lum(bg)].sort((a, b) => b - a);
      const ratio = (l1! + 0.05) / (l2! + 0.05);
      const large = parseFloat(s.fontSize) >= 18.66 || (parseFloat(s.fontSize) >= 14 && Number(s.fontWeight) >= 700);
      if (ratio < (large ? 3 : 4.5)) lowContrast.push(`${label(el)} ${ratio.toFixed(2)}`);
    }

    return {
      pageOverflowX: Math.max(0, document.documentElement.scrollWidth - innerWidth),
      clipped: [...new Set(clipped)], overlaps: [...new Set(overlaps)], small: [...new Set(small)],
      lowContrast: [...new Set(lowContrast)], ellipsized: ellipsized.length,
    };
  }, touch);
}

type Result = Awaited<ReturnType<typeof measure>>;

const STYLE_PROPS = ['display', 'width', 'height', 'margin-top', 'margin-left', 'padding-top', 'padding-left', 'padding-right', 'border-top-width', 'border-top-color', 'border-left-color',
  'border-top-left-radius', 'background-color', 'color', 'font-size', 'font-weight', 'font-family', 'line-height', 'letter-spacing', 'box-shadow', 'gap', 'opacity', 'white-space', 'text-align'];

/** 介面元素的計算樣式（路徑 → 樣式），用來和修改前逐項比對，找出布局跳動與意外改變。 */
async function styleMap(page: Page): Promise<Record<string, string>> {
  return page.evaluate((props) => {
    const PAPER = '.psg-sheet, .psg-jacket, .pv-page, .cp-page, .cp, canvas, .mockup-stage, .ip-tpl-thumb, .gallery-item .thumb, .lib-card .thumb, .cs-thumb, .bp-page';
    const out: Record<string, string> = {};
    const root = document.querySelector('dialog[open]') ?? document.body;
    const walk = (el: Element, path: string) => {
      if (el.matches(PAPER) || el.matches('script, style, #ui-fixture')) return;
      const r = el.getBoundingClientRect();
      if (r.width > 0 && r.height > 0 && r.top < innerHeight && r.bottom > 0) {
        const s = getComputedStyle(el);
        out[path] = props.map((p) => { const v = s.getPropertyValue(p); return /^(width|height)$/.test(p) ? String(Math.round(parseFloat(v))) : v; }).join(';');
      }
      [...el.children].forEach((c, i) => walk(c, `${path}/${c.tagName.toLowerCase()}${i}${typeof c.className === 'string' && c.className ? '.' + c.className.trim().split(/\s+/)[0] : ''}`));
    };
    walk(root, root.tagName.toLowerCase());
    return out;
  }, STYLE_PROPS);
}

function styleDiff(after: Record<string, string>, before: Record<string, string>): string[] {
  const out: string[] = [];
  for (const k of Object.keys(after)) {
    const b = before[k];
    if (b === undefined) { out.push(`+ ${k}`); continue; }
    if (b === after[k]) continue;
    const av = after[k]!.split(';'), bv = b.split(';');
    out.push(`${k}: ${STYLE_PROPS.map((p, i) => av[i] !== bv[i] ? `${p} ${bv[i]} → ${av[i]}` : '').filter(Boolean).join(' | ')}`);
  }
  for (const k of Object.keys(before)) if (!(k in after)) out.push(`- ${k}`);
  return out;
}

/** 縮成小圖寫進 CI 記錄，供審閱者直接看（成品截圖另存 test-results）。 */
async function logThumb(page: Page, png: Buffer, tag: string) {
  const data = await page.evaluate(async (src) => {
    const img = new Image(); img.src = src; await img.decode();
    const scale = Math.min(1, 760 / img.width);
    const c = document.createElement('canvas'); c.width = Math.round(img.width * scale); c.height = Math.round(img.height * scale);
    c.getContext('2d')!.drawImage(img, 0, 0, c.width, c.height);
    return c.toDataURL('image/jpeg', 0.62).split(',')[1];
  }, 'data:image/png;base64,' + png.toString('base64'));
  console.log(`[ui-sweep-thumb] ${tag} ${data}`);
}

/** 精簡 DOM 結構（只留標籤、類名與屬性），寫進 CI 記錄供離線核對選擇器實際命中哪些元素。 */
async function logDom(page: Page, tag: string) {
  const html = await page.evaluate(() => {
    const root = document.documentElement.cloneNode(true) as HTMLElement;
    root.querySelectorAll('script, style, link, template').forEach((n) => n.remove());
    root.querySelectorAll('*').forEach((el) => {
      for (const a of [...el.attributes]) {
        if (a.name === 'd' || a.name === 'points' || a.name === 'transform' || a.name === 'viewBox') el.removeAttribute(a.name);
        else if (a.value.length > 120) el.setAttribute(a.name, a.value.startsWith('data:') ? 'data:' : a.value.slice(0, 120));
      }
    });
    const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
    const texts: Text[] = [];
    while (walker.nextNode()) texts.push(walker.currentNode as Text);
    for (const t of texts) if (t.data.length > 24) t.data = t.data.slice(0, 24);
    return root.outerHTML;
  });
  console.log(`[ui-dom] ${tag} ${gzipSync(Buffer.from(html)).toString('base64')}`);
}

async function settle(page: Page) {
  await page.evaluate(() => document.fonts.ready.then(() => undefined));
  await page.waitForTimeout(350);
}

async function sweep(browser: Browser, info: TestInfo, version: string, baseURL: string | undefined, theme: 'light' | 'dark', thumbs: boolean) {
  const results: Record<string, Result> = {};
  const styles: Record<string, Record<string, string>> = {};
  for (const vp of VIEWPORTS) {
    const ctx = await browser.newContext({ ...vp.options, baseURL, colorScheme: theme, reducedMotion: 'reduce' });
    const page = await ctx.newPage();
    try {
      const id = await newBook(page, true);
      let typeset = false;
      for (const s of surfaces()) {
        if (s.desktopOnly && vp.name === '390') continue;
        const hash = s.route!.startsWith('#') ? s.route! : `#/p/${id}/${s.route}`;
        await page.goto('/' + hash);
        if (!s.route!.startsWith('#')) {
          await expect(page.getByRole('textbox', { name: '書稿名稱' })).toBeAttached();
          if (!typeset && s.route!.startsWith('layout')) {
            await expect(page.locator('.pv-page:not(.is-void)').first()).toBeAttached({ timeout: 90_000 });
            typeset = true;
          }
        }
        if (s.open) await s.open(page);
        await settle(page);
        const key = `${vp.name}/${s.name}`;
        results[key] = await measure(page, vp.name === '390');
        styles[key] = await styleMap(page);
        const png = await page.screenshot({ path: info.outputPath(`ui-proof-sweep-${version}-${theme}-${vp.name}-${s.name}.png`), animations: 'disabled' });
        if (thumbs && (version === 'after' || vp.name === '1440')) await logThumb(page, png, `${version} ${theme} ${key}`);
        if (thumbs && version === 'after' && theme === 'light') await logDom(page, key);
        if (s.close) await s.close(page);
      }
      // 面板拖到最窄與最寬：長文字、單位與箭頭仍要完整。
      if (vp.name !== '390') {
        for (const route of ['info/book', 'cover/cover', 'layout/design', 'cover/style']) {
          await page.goto(`/#/p/${id}/${route}`);
          const handle = page.getByRole('separator', { name: '調整面板寬度' });
          if (!(await handle.count())) continue;
          for (const [k, edge] of [['min', 'Home'], ['max', 'End']] as const) {
            await handle.focus();
            await handle.press(edge);
            await settle(page);
            const key = `${vp.name}/panel-${k}-${route.replace('/', '-')}`;
            results[key] = await measure(page, false);
            styles[key] = await styleMap(page);
            const png = await page.screenshot({ path: info.outputPath(`ui-proof-sweep-${version}-${theme}-${vp.name}-panel-${k}-${route.replace('/', '-')}.png`), animations: 'disabled' });
            if (thumbs && (version === 'after' || vp.name === '1440')) await logThumb(page, png, `${version} ${theme} ${key}`);
          }
          await handle.press('Home');
        }
      }
    } finally {
      await ctx.close();
    }
  }
  return { results, styles };
}

const total = (r: Record<string, Result>, k: 'clipped' | 'overlaps' | 'small' | 'lowContrast') => Object.values(r).reduce((n, x) => n + x[k].length, 0);

for (const theme of ['light', 'dark'] as const) {
  test(`全工作區介面巡檢：${theme}`, async ({ browser, baseURL }, info) => {
    test.setTimeout(1_800_000);
    const baseline = process.env.PSG_COLOPHON_BASELINE;
    const thumbs = !!process.env.CI;
    const head = await sweep(browser, info, 'after', baseURL, theme, thumbs);
    const after = head.results;
    let before: Record<string, Result> | undefined;
    if (baseline) {
      try {
        const base = await sweep(browser, info, 'before', baseline, theme, thumbs);
        before = base.results;
        for (const key of Object.keys(head.styles)) {
          if (!base.styles[key]) continue;
          const d = styleDiff(head.styles[key]!, base.styles[key]!);
          console.log(`[ui-sweep-style] ${theme} ${key} changed=${d.length}`);
          for (const line of d.slice(0, 25)) console.log(`[ui-sweep-style]   ${line}`);
        }
      } catch (e) { console.log(`[ui-sweep] baseline sweep failed: ${String(e).slice(0, 300)}`); }
    }
    for (const [key, r] of Object.entries(after)) {
      const b = before?.[key];
      console.log(`[ui-sweep] ${theme} ${key} ${JSON.stringify({ after: r, before: b && { pageOverflowX: b.pageOverflowX, clipped: b.clipped, overlaps: b.overlaps, small: b.small.length, lowContrast: b.lowContrast } })}`);
    }
    const summary = (r: Record<string, Result>) => ({ clipped: total(r, 'clipped'), overlaps: total(r, 'overlaps'), small: total(r, 'small'), lowContrast: total(r, 'lowContrast') });
    console.log(`[ui-sweep-summary] ${theme} ${JSON.stringify({ after: summary(after), before: before && summary(before) })}`);
    for (const [key, r] of Object.entries(after)) expect.soft(r.pageOverflowX, `${theme} ${key} 整頁橫向溢出`).toBeLessThanOrEqual(0);
    if (before) {
      const a = summary(after), b = summary(before);
      for (const k of Object.keys(a) as (keyof typeof a)[]) expect.soft(a[k], `${theme} ${k} 不得多於修改前`).toBeLessThanOrEqual(b[k]);
    }
  });
}
