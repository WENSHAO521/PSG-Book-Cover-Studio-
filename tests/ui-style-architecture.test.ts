import { readFileSync, readdirSync } from 'node:fs';

/**
 * 介面樣式架構守門（PSG Global UI Refinement 1.0）。
 * 介面樣式分層：tokens.css（設計變數）→ components.css（共用元件）→ shell.css（外框與工作區版面）
 * → pages/*.css（各頁局部版面）。出版物樣式（封面、內文、版權頁）不得引用介面變數。
 * 這裡只檢查能機械判斷的約定，數字是「不得再增加」的上限，清理後隨之下修。
 */
const S = 'src/styles/';
const UI_FILES = [
  ...[...readFileSync(S + 'ui.css', 'utf8').matchAll(/@import '\.\/([^']+)'/g)].map((m) => m[1]!),
  'contributors.css',
];
const read = (f: string) => readFileSync(S + f, 'utf8');
const strip = (css: string) => css.replace(/\/\*[\s\S]*?\*\//g, '');

/** 展開 @media／@supports，回傳每條規則的 [條件, 選擇器, 宣告]。 */
function rules(css: string): { media: string; selector: string; body: string }[] {
  const out: { media: string; selector: string; body: string }[] = [];
  const stack: string[] = [];
  let buf = '';
  for (const ch of strip(css)) {
    if (ch === '{') { stack.push(buf.trim()); buf = ''; }
    else if (ch === '}') {
      const head = stack.pop() ?? '';
      if (!head.startsWith('@') && !stack.some((h) => /^@(font-face|keyframes|page)/.test(h))) {
        out.push({ media: stack.filter((h) => h.startsWith('@')).join(' && '), selector: head.replace(/\s+/g, ' '), body: buf.trim() });
      }
      buf = '';
    } else buf += ch;
  }
  return out;
}

describe('介面樣式架構', () => {
  it('介面樣式檔都存在且由 ui.css 依序載入', () => {
    expect(UI_FILES.slice(0, 3)).toEqual(['components.css', 'font-picker.css', 'shell.css']);
    for (const f of UI_FILES) expect(read(f).length).toBeGreaterThan(0);
  });

  // 尺規刻度與條碼數字模擬紙上印刷的小字，不屬介面字級。
  const PRINT_LIKE = new Set(['shell.css .ruler', 'pages/info.css .set-barcode span']);
  it('介面文字用字級變數，不寫 9–15px 的字面值（含小數）', () => {
    const hits: string[] = [];
    for (const f of UI_FILES) for (const r of rules(read(f))) {
      if (PRINT_LIKE.has(`${f} ${r.selector}`)) continue;
      for (const m of r.body.matchAll(/(?:^|;)\s*(font(?:-size)?)\s*:([^;]*)/g)) {
        if (/(?:^|[\s/])(9|1[0-5])(?:\.\d+)?px(?=[\s/;]|$)/.test(m[2]!.split('/')[0]!)) hits.push(`${f} ${r.selector} → ${m[1]}:${m[2]}`);
      }
    }
    expect(hits).toEqual([]);
  });

  it('圓角只用圓角變數；字面值只允許膠囊形 999px', () => {
    const hits: string[] = [];
    for (const f of UI_FILES) for (const r of rules(read(f))) {
      for (const m of r.body.matchAll(/border(?:-[a-z]+)*-radius\s*:([^;]*)/g)) {
        const px = [...m[1]!.matchAll(/(?<![\w.-])(\d+(?:\.\d+)?)px\b/g)].map((x) => x[1]).filter((v) => v !== '999' && v !== '0');
        if (px.length) hits.push(`${f} ${r.selector} → ${m[1]}`);
      }
    }
    expect(hits).toEqual([]);
  });

  it('!important 只留在列管的地方', () => {
    const found: string[] = [];
    for (const f of UI_FILES) for (const r of rules(read(f))) if (/!important/.test(r.body)) found.push(`${f} ${r.selector}`);
    expect(found.sort()).toEqual([
      'contributors.css .ctb-onix',
      'pages/colophon.css .cpm-picker',
      'pages/colophon.css .cpm-saved',
    ]);
  });

  it('同一檔、同一條件下不重複寫同一個選擇器（上限只降不升）', () => {
    const dups: string[] = [];
    for (const f of UI_FILES) {
      const seen = new Map<string, number>();
      for (const r of rules(read(f))) { const k = `${r.media}|${r.selector}`; seen.set(k, (seen.get(k) ?? 0) + 1); }
      for (const [k, n] of seen) if (n > 1) dups.push(`${f} ${k}`);
    }
    expect(dups.length).toBeLessThanOrEqual(DUPLICATE_LIMIT);
  });

  it('components.css 只放共用元件，頁面情境微調移回各頁（上限只降不升）', () => {
    const n = (read('components.css').match(/情境調整（/g) ?? []).length;
    expect(n).toBeLessThanOrEqual(CONTEXT_LIMIT);
  });

  it('深色主題的兩組變數（跟隨系統、手動選深色）完全一致', () => {
    const css = strip(read('tokens.css'));
    const block = (start: number) => {
      const open = css.indexOf('{', start);
      let depth = 0, i = open;
      for (; i < css.length; i++) { if (css[i] === '{') depth++; else if (css[i] === '}' && --depth === 0) break; }
      return css.slice(open + 1, i);
    };
    const decls = (body: string) => body.replace(/^[^{]*\{/, '').replace(/\}\s*$/, '').split(';').map((d) => d.trim()).filter((d) => d.startsWith('--')).sort();
    const system = decls(block(css.indexOf(':root:not([data-theme="light"])')));
    const manual = decls(block(css.indexOf(':root[data-theme="dark"]')));
    expect(system.length).toBeGreaterThan(20);
    expect(manual).toEqual(system);
  });

  it('出版物樣式不引用介面變數，介面改版不會改動成品', () => {
    const publication = [
      'src/template/jacket.css', 'src/template/volume-marks.css', 'src/cover/masters/cover-masters.css',
      'src/interior/interior.css', 'src/interior/masters/masters.css', 'src/styles/colophon.css',
      ...readdirSync('src/interior/styles').filter((f) => f.endsWith('.css')).map((f) => `src/interior/styles/${f}`),
    ];
    const hits = publication.filter((f) => /var\(--(ui|radius)-/.test(readFileSync(f, 'utf8')));
    expect(hits).toEqual([]);
  });
});

/** 清理後的現況上限：重複選擇器與 components.css 內的頁面情境規則。 */
const DUPLICATE_LIMIT = 18;
const CONTEXT_LIMIT = 53;
