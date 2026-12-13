import { readdirSync, readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { svgDataUrl, svgText } from '../src/core/imageAssets';
import {
  chromaOf, colorGroupOf, customPages, colorsIn, compactFolios, COLOR_PROPS, initialColorOutput, monoDecider, monoPageHTML,
  monoSelector, monoStylesheet, monoSvgText, monoValue, svgColorsNeutral, monoVars, MONO_SVG_ATTR, parseColor, type CssNode, type PageColor,
} from '../src/interior/mono';

/** 很小的 CSS 解析器：只為了在 Node 裡模擬瀏覽器 CSSOM 給 monoStylesheet 的規則 */
function parse(css: string): CssNode[] {
  const src = css.replace(/\/\*[\s\S]*?\*\//g, '');
  let i = 0;
  const block = (): CssNode[] => {
    const out: CssNode[] = [];
    let buf = '';
    while (i < src.length) {
      const ch = src[i]!;
      if (ch === '"' || ch === "'") {
        const end = src.indexOf(ch, i + 1);
        buf += src.slice(i, end + 1);
        i = end + 1;
        continue;
      }
      if (ch === '}') { i++; return out; }
      if (ch === ';' && buf.trim().startsWith('@')) { buf = ''; i++; continue; }
      if (ch === '{') {
        i++;
        const head = buf.trim();
        buf = '';
        if (/^@(media|supports|container|layer)/.test(head)) { out.push({ at: head, children: block() }); continue; }
        if (head.startsWith('@')) { block(); continue; }
        // 宣告區：數到對應的右括號（值裡可能有括號、引號）
        let depth = 0, body = '', quote = '';
        while (i < src.length) {
          const c = src[i]!;
          if (quote) { if (c === quote) quote = ''; }
          else if (c === '"' || c === "'") quote = c;
          else if (c === '(') depth++;
          else if (c === ')') depth--;
          else if (c === '{') depth++;
          else if (c === '}') { if (depth === 0) break; depth--; }
          body += c;
          i++;
        }
        i++;
        const decls = splitDecls(body).map((d) => {
          const k = d.indexOf(':');
          const raw = d.slice(k + 1).trim();
          const important = /!\s*important\s*$/i.test(raw);
          return { prop: d.slice(0, k).trim(), value: raw.replace(/!\s*important\s*$/i, '').trim(), important };
        }).filter((d) => d.prop && !d.prop.includes('{'));
        out.push({ selector: head, decls });
        continue;
      }
      buf += ch;
      i++;
    }
    return out;
  };
  return block();
}
function splitDecls(body: string): string[] {
  const out: string[] = [];
  let depth = 0, quote = '', start = 0;
  for (let k = 0; k < body.length; k++) {
    const c = body[k]!;
    if (quote) { if (c === quote) quote = ''; continue; }
    if (c === '"' || c === "'") quote = c;
    else if (c === '(') depth++;
    else if (c === ')') depth--;
    else if (c === ';' && depth === 0) { out.push(body.slice(start, k)); start = k + 1; }
  }
  out.push(body.slice(start));
  return out.filter((d) => d.includes(':'));
}

/** 覆寫樣式表裡所有顏色宣告的值（再解析一次） */
function overlayColorValues(sheet: string): { prop: string; value: string }[] {
  const out: { prop: string; value: string }[] = [];
  const walk = (nodes: CssNode[]) => {
    for (const n of nodes) {
      if ('at' in n) walk(n.children);
      else for (const d of n.decls) if (d.prop.startsWith('--') || COLOR_PROPS.has(d.prop)) out.push(d);
    }
  };
  walk(parse(sheet));
  return out;
}

const templates = readdirSync('design/interior', { withFileTypes: true })
  .filter((d) => d.isDirectory() && !d.name.startsWith('_'))
  .map((d) => d.name);
const shared = ['design/interior/_shared/v3-base.css', 'src/interior/interior.css', 'src/interior/styles/presets.css', 'src/interior/styles/vertical-presets.css', 'src/interior/masters/masters.css'];

describe('黑白輸出的顏色換算', () => {
  it('和式縱書的暖黑、藍線、灰綠章首底色都換成中性', () => {
    expect(monoValue('#1c1917')).toBe('#000000');
    expect(monoValue('#23439b')).toBe('#000000');
    const opening = parseColor(monoValue('#e4e8e1'))!;
    expect(chromaOf(opening)).toBe(0);
    expect(opening[0]).toBeGreaterThan(200);
    expect(chromaOf(parseColor(monoValue('#6b6560'))!)).toBe(0);
  });

  it('保留透明度，色名只在顏色屬性裡換，字體名稱不動', () => {
    expect(monoValue('rgba(200, 30, 30, .5)')).toBe('rgba(0, 0, 0, 0.5)');
    expect(monoValue('red', true)).toBe('#000000');
    expect(monoValue('"Red Hat", red', false)).toBe('"Red Hat", red');
    expect(monoValue('url(#clip) #a8261f')).toBe('url(#clip) #000000');
    expect(monoValue("url(\"data:image/svg+xml,%3Csvg stroke='%23b3322b'%3E\")")).toContain('%23000000');
  });

  it('選擇器只在黑白頁裡生效，偽元素接在後面', () => {
    expect(monoSelector('.a .b, .c::before')).toBe(':is(.a .b):where(.ip-mono, .ip-mono *), :is(.c):where(.ip-mono, .ip-mono *)::before');
  });

  it('書本根元素上的字色也讓黑白頁接到黑白版，且排在頁面自己的規則之前', () => {
    const sheet = monoStylesheet([{ selector: '.ip-book', decls: [{ prop: 'color', value: '#1c1917', important: false }] }, { selector: '.ip-page', decls: [{ prop: 'color', value: 'var(--ink)', important: false }] }]);
    expect(sheet.indexOf(':where(.ip-book) .ip-mono{color:#000000}')).toBe(0);
    expect(sheet).toContain(':is(.ip-page):where(.ip-mono, .ip-mono *){color:var(--ink)}');
  });

  it('引用其他變數的變數在黑白頁重新宣告，才會用到黑白版的強調色', () => {
    const sheet = monoStylesheet([{ selector: '.ip-book', decls: [{ prop: '--accent', value: '#a8261f', important: false }, { prop: '--cs-color', value: 'var(--accent)', important: false }] }]);
    expect(sheet).toContain(':where(.ip-book) .ip-mono{--accent:#000000;--cs-color:var(--accent)}');
    expect(monoVars({ '--cs-color': 'var(--accent)' })['--cs-color']).toBe('var(--accent)');
  });

  it('頁面自己的變數排在祖先版本之後，不會被蓋掉', () => {
    const sheet = monoStylesheet([
      { selector: '.ip-book', decls: [{ prop: '--font', value: 'var(--base)', important: false }] },
      { selector: '.ip-page', decls: [{ prop: '--font', value: '"Noto Serif JP"', important: false }] },
    ]);
    expect(sheet.indexOf(':where(.ip-book) .ip-mono{--font:var(--base)}')).toBeLessThan(sheet.indexOf(':is(.ip-page):where(.ip-mono, .ip-mono *){--font:"Noto Serif JP"}'));
  });

  it('紙色變數在黑白頁一律變白', () => {
    const v = monoVars({ '--ip-paper-color': '#f4ecd8', '--ink': '#1c1917', '--font': '"Noto Serif JP"' });
    expect(v['--ip-paper-color']).toBe('#ffffff');
    expect(v['--ip-opening-paper-color']).toBe('#ffffff');
    expect(v['--ink']).toBe('#000000');
    expect(v['--font']).toBeUndefined();
  });

  it('頁面 HTML 加上黑白標記並換掉行內顏色', () => {
    const html = monoPageHTML('<div class="ip-page" style="width:10mm"><svg><path fill="#a8261f" stroke="rgb(0,80,200)"/></svg><span style="color:#23439b">x</span></div>', { '--ink': '#000000' });
    expect(html).toContain('ip-mono');
    expect(html).toContain('--ink:#000000');
    expect(html).not.toMatch(/#a8261f|#23439b|rgb\(0,80,200\)/);
  });

  it('SVG 圖片在原始碼裡轉灰階，保持向量，不靠會讓列印點陣化的濾鏡', () => {
    const svg = '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 10 10"><style>.a{fill:#c0392b;stroke:navy}</style>'
      + '<defs><linearGradient id="g"><stop offset="0" stop-color="#2e86de"/></linearGradient></defs>'
      + '<path class="a" d="M0 0h5v5z"/><circle fill="url(#g)" style="stroke:rgb(20,160,60)" r="2"/></svg>';
    const html = monoPageHTML(`<div class="ip-page"><figure><img src="${svgDataUrl(svg)}" alt="圖 1" style="width:80%"></figure></div>`, {});
    const m = /<img\b[^>]*src="([^"]+)"[^>]*>/.exec(html)!;
    expect(m[0]).toContain(MONO_SVG_ATTR);
    expect(m[0]).toContain('alt="圖 1"');
    const out = svgText(m[1]!)!;
    expect(out).not.toMatch(/#c0392b|navy|#2e86de|rgb\(20,160,60\)/i);
    expect(out).toContain('url(#g)');
    expect(out).toContain('d="M0 0h5v5z"');
    expect(colorsIn(out).every((c) => chromaOf(c) === 0)).toBe(true);
    // 黑白頁的濾鏡不套在已轉灰的 SVG 上
    expect(monoStylesheet([])).toContain(`img:not([${MONO_SVG_ATTR}])`);
  });

  it('SVG 裡有轉不了的顏色時保留灰階濾鏡，不印出彩色', () => {
    for (const fill of ['dodgerblue', 'color(display-p3 1 0 0)', 'var(--c)']) {
      const svg = `<svg xmlns="http://www.w3.org/2000/svg"><path fill="${fill}" d="M0 0h1v1z"/></svg>`;
      const html = monoPageHTML(`<div class="ip-page"><img src="${svgDataUrl(svg)}" alt=""></div>`, {});
      expect(html).not.toContain(MONO_SVG_ATTR);
    }
    const ok = '<svg xmlns="http://www.w3.org/2000/svg"><path fill="none" stroke="currentColor" style="fill:url(#g) #c00"/></svg>';
    expect(svgColorsNeutral(monoSvgText(ok))).toBe(true);
  });

  it('SVG 裡內嵌的點陣圖只對那張小圖套灰階濾鏡', () => {
    const out = monoSvgText('<svg xmlns="http://www.w3.org/2000/svg"><image href="data:image/png;base64,AAAA" width="4" height="4"/></svg>');
    expect(out).toMatch(/^<svg[^>]*><style>image\{filter:grayscale\(1\)\}<\/style>/);
    expect(monoSvgText('<svg><path fill="#000"/></svg>')).not.toContain('filter');
  });

  it('內嵌點陣圖自己的 filter 與灰階疊加，不被行內宣告蓋掉灰階', () => {
    const svg = '<svg xmlns="http://www.w3.org/2000/svg"><image style="filter:opacity(.8)" href="data:image/png;base64,AAAA" width="4" height="4"/></svg>';
    const out = monoSvgText(svg);
    expect(out).toContain('style="filter:grayscale(1) opacity(.8)"');
    expect(svgColorsNeutral(out)).toBe(true);
    const html = monoPageHTML(`<div class="ip-page"><img src="${svgDataUrl(svg)}" alt=""></div>`, {});
    expect(html).toContain(MONO_SVG_ATTR);
    // filter 屬性（url(#…)）同樣疊加，不被注入的 CSS 規則蓋掉
    const attr = monoSvgText('<svg><defs><filter id="soft"><feGaussianBlur stdDeviation="1"/></filter></defs><image filter="url(#soft)" href="data:image/png;base64,AAAA"/></svg>');
    expect(attr).toContain('style="filter:grayscale(1) url(#soft)"');
    expect(attr).not.toContain('<image filter=');
    expect(svgColorsNeutral(attr)).toBe(true);
  });

  it('內嵌點陣圖的灰階保證不了時保留外層濾鏡', () => {
    // <style> 裡的 filter 規則可能蓋掉注入的 image 規則
    const styled = '<svg xmlns="http://www.w3.org/2000/svg"><style>.pic{filter:opacity(.8)}</style><image class="pic" href="data:image/png;base64,AAAA"/></svg>';
    expect(svgColorsNeutral(monoSvgText(styled))).toBe(false);
    const html = monoPageHTML(`<div class="ip-page"><img src="${svgDataUrl(styled)}" alt=""></div>`, {});
    expect(html).not.toContain(MONO_SVG_ATTR);
    // 行內 filter 用 var()：算不出來時整條宣告失效，灰階也跟著沒了
    const varSvg = '<svg xmlns="http://www.w3.org/2000/svg"><image style="filter:var(--f)" href="data:image/png;base64,AAAA"/></svg>';
    expect(svgColorsNeutral(monoSvgText(varSvg))).toBe(false);
  });

  it('能自己生色的 SVG 濾鏡基元保留外層濾鏡', () => {
    // feColorMatrix 把黑矩形變紅：paint 宣告全是中性，輸出卻是彩色
    const svg = '<svg xmlns="http://www.w3.org/2000/svg"><defs><filter id="r"><feColorMatrix type="matrix" values="0 0 0 0 1 0 0 0 0 0 0 0 0 0 0 0 0 0 1 0"/></filter></defs><rect width="4" height="4" fill="#000" filter="url(#r)"/></svg>';
    expect(svgColorsNeutral(monoSvgText(svg))).toBe(false);
    const html = monoPageHTML(`<div class="ip-page"><img src="${svgDataUrl(svg)}" alt=""></div>`, {});
    expect(html).not.toContain(MONO_SVG_ATTR);
    // 不生色的基元（模糊）不影響中性判定
    const blur = '<svg xmlns="http://www.w3.org/2000/svg"><defs><filter id="b"><feGaussianBlur stdDeviation="1"/></filter></defs><rect width="4" height="4" fill="#333" filter="url(#b)"/></svg>';
    expect(svgColorsNeutral(monoSvgText(blur))).toBe(true);
  });

  it('CSS 陰影的顏色也轉灰，換不掉的保留外層濾鏡', () => {
    const red = '<svg xmlns="http://www.w3.org/2000/svg"><rect width="4" height="4" fill="#333" style="filter:drop-shadow(4px 4px 2px red)"/></svg>';
    const mono = monoSvgText(red);
    expect(mono).not.toContain('red');
    expect(svgColorsNeutral(mono)).toBe(true);
    const unknown = '<svg xmlns="http://www.w3.org/2000/svg"><rect width="4" height="4" fill="#333" style="filter:drop-shadow(4px 4px 2px dodgerblue)"/></svg>';
    expect(svgColorsNeutral(monoSvgText(unknown))).toBe(false);
    const box = '<svg xmlns="http://www.w3.org/2000/svg"><style>rect{box-shadow:2px 2px 3px dodgerblue}</style><rect width="4" height="4" fill="#333"/></svg>';
    expect(svgColorsNeutral(monoSvgText(box))).toBe(false);
  });

  it('逐一檢查含巢狀顏色函式的陰影，只有確認中性才移除灰階濾鏡', () => {
    const image = (filter: string) => {
      const svg = `<svg xmlns="http://www.w3.org/2000/svg"><rect style="filter:${filter}"/></svg>`;
      return monoPageHTML(`<div class="ip-page"><img src="${svgDataUrl(svg)}"></div>`, {});
    };
    const first = 'drop-shadow(1px 2px black) blur(1px)';
    for (const color of ['color(display-p3 1 0 0)', 'var(--shadow, rgb(255 0 0))', 'oklch(60% 0.2 30)']) {
      expect(image(`${first} drop-shadow(4px 4px 2px ${color})`)).not.toContain(MONO_SVG_ATTR);
    }
    expect(image('drop-shadow(4px 4px color(display-p3 1 0 0)')).not.toContain(MONO_SVG_ATTR);
    expect(image(`${first} drop-shadow(rgba(255, 0, 0, 0.5) -2px 4px)`)).toContain(MONO_SVG_ATTR);
  });

  it('向量圖的濾鏡透過變數取值時保留外層灰階', () => {
    for (const content of [
      '<rect fill="#888" style="--tone:sepia(1);filter:var(--tone)" width="40" height="40"/>',
      '<style>rect{filter:var(--tone)}</style><rect/>',
      '<rect filter="var(--tone)"/>',
      '<rect filter="sepia(1)"/>',
      '<rect style="filter:blur(1px) var(--tone)"/>',
    ]) {
      const svg = `<svg xmlns="http://www.w3.org/2000/svg">${content}</svg>`;
      expect(svgColorsNeutral(monoSvgText(svg))).toBe(false);
    }
    expect(svgColorsNeutral('<svg><rect style="filter:blur(1px)"/></svg>')).toBe(true);
  });

  it('和式縱書的覆寫樣式把配色變數與章首底色都改掉', () => {
    const css = readFileSync('design/interior/psg-jp-bunko/template.css', 'utf8') + readFileSync('design/interior/_shared/v3-base.css', 'utf8');
    const sheet = monoStylesheet(parse(css));
    expect(sheet).toMatch(/--ai:#000000/);
    expect(sheet).toMatch(/--ink:#000000/);
    expect(sheet).toMatch(/--ip-opening-paper-color:#ffffff/);
  });

  it.each(templates)('%s 的黑白覆寫樣式裡沒有任何彩色', (id) => {
    const css = [`design/interior/${id}/template.css`, ...shared].map((f) => readFileSync(f, 'utf8')).join('\n');
    const sheet = monoStylesheet(parse(css));
    const bad = overlayColorValues(sheet)
      .flatMap((d) => colorsIn(d.value.replace(/"[^"]*"|'[^']*'/g, (q) => (q.includes('%23') ? q : ''))).map((c) => ({ ...d, c })))
      .filter(({ c }) => chromaOf(c) > 0);
    expect(bad.map((b) => `${b.prop}: ${b.value}`)).toEqual([]);
  });
});

describe('彩色黑白混合', () => {
  const page = (index: number, folio: string, extra: Partial<PageColor> = {}): PageColor => ({ index, folio, opening: false, chroma: 0, image: false, ...extra });

  it('依顏色分組', () => {
    expect(colorGroupOf(page(0, '1', { opening: true, chroma: 40 }))).toBe('opening');
    expect(colorGroupOf(page(0, '1', { image: true }))).toBe('image');
    expect(colorGroupOf(page(0, '1', { chroma: 60 }))).toBe('accent');
    expect(colorGroupOf(page(0, '1', { chroma: 5 }))).toBeNull();
  });

  it('頁碼清單縮寫', () => {
    expect(compactFolios(['i', 'ii', '1', '2', '3', '7', '9', '10'])).toBe('i, ii, 1–3, 7, 9–10');
  });

  it('章首頁保留彩色，其他頁轉黑白；全套多冊時序號接續', () => {
    const volumes = [{ pages: [{ folio: '1' }, { folio: '2' }] }, { pages: [{ folio: '1' }, { folio: '2' }] }];
    const state = { ...initialColorOutput(), mode: 'mixed' as const, scan: { key: 'k', pages: [page(0, '1', { opening: true, chroma: 40 }), page(3, '2', { chroma: 60 })] } };
    const mono = monoDecider(state, volumes);
    expect([mono(0, 0), mono(0, 1), mono(1, 0), mono(1, 1)]).toEqual([false, true, true, true]);
    const keepAccent = monoDecider({ ...state, keep: { ...state.keep, accent: true } }, volumes);
    expect(keepAccent(1, 1)).toBe(false);
  });

  it('自己指定的彩色頁優先於分組', () => {
    const volumes = [{ pages: [{ folio: '1' }, { folio: '2' }, { folio: '3' }] }];
    const mono = monoDecider({ ...initialColorOutput(), mode: 'mixed', custom: '2-3', scan: { key: 'k', pages: [] } }, volumes);
    expect([mono(0, 0), mono(0, 1), mono(0, 2)]).toEqual([true, false, false]);
  });

  it('全套多冊時「冊:頁」只算那一冊，沒寫冊號的每冊都算', () => {
    const match = customPages('2:3, 2:5-6, iii', 2);
    expect(match(1, { index: 2, folio: '3' })).toBe(true);
    expect(match(0, { index: 2, folio: '3' })).toBe(false);
    expect(match(1, { index: 5, folio: '6' })).toBe(true);
    expect(match(0, { index: 0, folio: 'iii' })).toBe(true);
    // 單冊時 2-3 仍是頁碼範圍
    expect(customPages('2-3', 1)(0, { index: 0, folio: '3' })).toBe(true);
  });

  it('原色不轉、全黑白全轉', () => {
    const volumes = [{ pages: [{ folio: '1' }] }];
    expect(monoDecider(initialColorOutput(), volumes)(0, 0)).toBe(false);
    expect(monoDecider({ ...initialColorOutput(), mode: 'mono' }, volumes)(0, 0)).toBe(true);
  });
});
