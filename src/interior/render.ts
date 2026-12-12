import type { BookTerms } from './language';
import { diagramSVG, diagramText } from './researchDiagram';
import type { ChapterNumbering, ChineseScript, InteriorImage } from '../core/types';
import { findImage } from '../core/interior';
import type { Block, Run } from './markdown';
import { runsText } from './markdown';
import { inlineFontStack, writeInlineFormat, readInlineFormat } from './inlineFormat';
import { mathHTML } from './math';
import { isHan, isLatinWord } from './typography';

export const esc = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

export const rightsCreditHTML = (credits: string[] | undefined) =>
  (credits ?? []).map((text) => '<span class="ip-rights-credit">' + esc(text) + '</span>').join('');

// ---------- 數字 ----------

const CN_DIGITS = '零一二三四五六七八九';
/** 中文數字（1–999）：一、十、十一、二十、一百零五 */
export function cnNumber(n: number): string {
  if (n <= 0 || n >= 1000) return String(n);
  const h = Math.floor(n / 100);
  const t = Math.floor((n % 100) / 10);
  const o = n % 10;
  let s = '';
  if (h) s += `${CN_DIGITS[h]}百`;
  if (t) s += `${h || t > 1 ? CN_DIGITS[t] : ''}十`;
  else if (h && o) s += '零';
  if (o) s += CN_DIGITS[o];
  return s;
}

export function roman(n: number): string {
  if (n <= 0) return String(n);
  const map: [number, string][] = [[1000, 'm'], [900, 'cm'], [500, 'd'], [400, 'cd'], [100, 'c'], [90, 'xc'], [50, 'l'], [40, 'xl'], [10, 'x'], [9, 'ix'], [5, 'v'], [4, 'iv'], [1, 'i']];
  let s = '';
  for (const [v, r] of map) while (n >= v) { s += r; n -= v; }
  return s;
}

const CIRCLED = '①②③④⑤⑥⑦⑧⑨⑩⑪⑫⑬⑭⑮⑯⑰⑱⑲⑳';
export const circled = (n: number) => CIRCLED[n - 1] ?? `(${n})`;
/** 英式頁下注符號：* † ‡ § ‖ ¶，用完後重複（**、††…） */
const SYMBOLS = ['*', '†', '‡', '§', '‖', '¶'];
export const noteSymbol = (n: number) => (n <= 0 ? String(n) : SYMBOLS[(n - 1) % SYMBOLS.length]!.repeat(Math.floor((n - 1) / SYMBOLS.length) + 1));

/** 章號：第一章、第 1 章、Chapter 1。 */
export function chapterLabel(n: number, style: ChapterNumbering, terms?: BookTerms): string {
  if (style === 'none' || n <= 0) return '';
  if (terms) return terms.chapter(n, style, cnNumber(n));
  if (style === 'cn') return `第${cnNumber(n)}章`;
  if (style === 'arabic') return `第 ${n} 章`;
  return `Chapter ${n}`;
}

/** 正文小標編號。中文章號：第一節、一、（一）；其他：1.1、1.1.1、1.1.1.1。 */
export function headingLabel(chapter: number, counters: number[], level: 2 | 3 | 4, style: ChapterNumbering, script: ChineseScript): string {
  const n = counters[level - 2] ?? 1;
  if (style === 'cn') {
    if (level === 2) return `第${cnNumber(n)}${script === 'tc' ? '節' : '节'}`;
    if (level === 3) return `${cnNumber(n)}、`;
    return `（${cnNumber(n)}）`;
  }
  const parts = [chapter > 0 ? String(chapter) : '', ...counters.slice(0, level - 1).map(String)].filter(Boolean);
  return parts.join('.');
}
export const continuedWord = (script: ChineseScript, en: boolean) => (en ? '(continued)' : script === 'tc' ? '（續）' : '（续）');

// ---------- 行內 ----------

/** 雙行夾注超過這個字數就不排成兩行（一行放不下會撐開版面），改排成可換行的小字。 */
export const WARI_MAX = 24;

/** 雙行夾注：前一半排上（直排為右）行、後一半排下（左）行，合起來佔一個正文字高。 */
export function wariHTML(text: string, vertical: boolean): string {
  const chars = [...text];
  if (chars.length > WARI_MAX) return `<span class="ip-wari is-long">${textHTML(text, vertical)}</span>`;
  const half = Math.ceil(chars.length / 2);
  const row = (cs: string[]) => `<span class="ip-wari-r">${textHTML(cs.join(''), vertical)}</span>`;
  return `<span class="ip-wari">${row(chars.slice(0, half))}${row(chars.slice(half))}</span>`;
}

/**
 * 注音：注音文字以絕對定位放在被注字上方（直排在右側），不撐高行距，基線格不跑位。
 * 注音用空白分成與被注字同樣多段時逐字對齊（單字注音），否則整組置中（詞注音）。
 */
export function rubyHTML(base: string, ruby: string, vertical: boolean): string {
  const txt = (t: string) => (vertical ? verticalText(t) : esc(t));
  const chars = [...base];
  const parts = ruby.split(' ');
  const one = (b: string, rt: string) => `<span class="ip-ruby"><span class="ip-rb">${txt(b)}</span><span class="ip-rt" aria-hidden="true">${esc(rt)}</span></span>`;
  if (chars.length > 1 && parts.length === chars.length && parts.every(Boolean)) return chars.map((c, i) => one(c, parts[i]!)).join('');
  return one(base, ruby);
}

const isAtom = (r: Run) => !!r.fn || !!r.br || !!r.ix || r.math !== undefined || r.wari !== undefined || r.ruby !== undefined;
const runUnits = (r: Run) => (isAtom(r) ? 1 : [...r.t].length);
export const unitCount = (runs: Run[]) => runs.reduce((n, r) => n + runUnits(r), 0);

/** 每個單位對應的字元（注釋引用記為 U+FFFC，換行記為 \n），用來調整斷頁位置。 */
export function unitChars(runs: Run[]): string[] {
  const out: string[] = [];
  for (const r of runs) {
    if (r.fn) out.push('\uFFFC');
    else if (r.br) out.push('\n');
    else if (r.ix) out.push('\u200B');
    else if (r.math !== undefined || r.wari !== undefined || r.ruby !== undefined) out.push('x');
    else out.push(...r.t);
  }
  return out;
}

export function sliceRuns(runs: Run[], from: number, to: number): Run[] {
  const out: Run[] = [];
  let pos = 0;
  for (const r of runs) {
    const n = runUnits(r);
    const a = Math.max(from, pos);
    const b = Math.min(to, pos + n);
    if (a < b) out.push(isAtom(r) ? r : { ...r, t: [...r.t].slice(a - pos, b - pos).join('') });
    pos += n;
    if (pos >= to) break;
  }
  return out;
}

export const noteIds = (runs: Run[]) => runs.filter((r) => r.fn).map((r) => r.fn!);

/**
 * 直排用的文字：原樣保留標點，一兩位數字直立合字，三四位數字逐字直立。
 */
export function verticalText(text: string): string {
  // 網址裡的數字跟著西文側轉，不直立
  return text
    .split(/(\uE0B0[^\uE0B1]*(?:\uE0B1|$))/)
    .map((x) => (x.startsWith(URL_OPEN) ? esc(x) : esc(x).replace(/(?<![0-9A-Za-z]|\d[.,:])\d{1,4}(?![0-9A-Za-z]|[.,:]\d)/g, (m) => (m.length <= 2 ? `<span class="ip-tcy">${m}</span>` : `<span class="ip-up">${m}</span>`))))
    .join('');
}

/** 一般文字的 HTML；直排時套用 verticalText。 */
export const textHTML = (t: string, vertical = false) => (vertical ? verticalText(t) : esc(t));

// ---------- 中英混排與括號 ----------

/** 正文文字的修飾：括號裡換字體、中英文間距（瀏覽器不支援 text-autospace 時改插窄空白）。 */
export interface Deco {
  paren: boolean;
  space: boolean;
  /** 中文書裡的英文片語標上 lang="en"，行尾長詞可斷字（英文書本來就是 en，不必再標） */
  hyphen?: boolean;
}

let native: boolean | undefined;
/** 瀏覽器是否支援 CSS text-autospace（支援時由 CSS 自動加中英間距） */
export const nativeAutospace = () =>
  (native ??= typeof CSS !== 'undefined' && typeof CSS.supports === 'function' && CSS.supports('text-autospace', 'normal'));

/** 中英文之間的窄空白（六分之一字寬，接近瀏覽器 text-autospace 的八分之一字寬） */
export const AUTOSPACE = '\u2006';

/** 在漢字與英文字母、數字之間插入窄空白。prev 是前一段文字的最後一個字。 */
export function autospace(t: string, prev = '', gap = AUTOSPACE): string {
  let s = '';
  let p = prev;
  for (const ch of t) {
    // 網址標記不算字
    if (ch === URL_OPEN || ch === URL_CLOSE) {
      s += ch;
      continue;
    }
    if ((isHan(p) && isLatinWord(ch)) || (isLatinWord(p) && isHan(ch))) {
      // 間距放在網址外面
      if (s.endsWith(URL_OPEN)) s = s.slice(0, -1) + gap + URL_OPEN;
      else s += gap;
    }
    s += ch;
    p = ch;
  }
  return s;
}

const LATIN_CH = /[A-Za-z0-9\u00c0-\u024f]/;
const LATIN_AFTER = /[A-Za-z0-9\u00c0-\u024f.,;:!?)]/;
/**
 * 英文語境的彎引號與撇號（“Hello”、it’s）用西文字體排成半形，其餘引號照中文全形。回傳已跳脫的 HTML。
 */
export function latinQuotes(t: string): string {
  const chars = [...t];
  let s = '';
  let buf = '';
  chars.forEach((ch, i) => {
    const p = chars[i - 1] ?? '';
    const q = chars[i + 1] ?? '';
    const before = !p || /\s/.test(p) || LATIN_CH.test(p) || p === '(';
    const after = !q || /\s/.test(q) || LATIN_AFTER.test(q);
    const latin =
      ((ch === '“' || ch === '‘') && before && LATIN_CH.test(q)) ||
      ((ch === '”' || ch === '’') && LATIN_AFTER.test(p) && !/[)]/.test(p) && after);
    if (latin) {
      s += esc(buf) + `<span class="ip-lq">${ch}</span>`;
      buf = '';
    } else buf += ch;
  });
  return s + esc(buf);
}

interface DecoState {
  depth: number;
  prev: string;
}

/** 括號層數：這些 runs 之後（例如段落接續上一頁時）停在第幾層括號裡。程式碼裡的括號不算，和 runsHTML 一致。 */
export function parenDepth(runs: Run[]): number {
  let d = 0;
  for (const ch of runs.filter((r) => !r.code && !r.fn && !r.ix && !r.br).map((r) => r.t).join('')) {
    if (ch === '（') d++;
    else if (ch === '）' && d > 0) d--;
  }
  return d;
}

function decoText(t: string, vertical: boolean, deco: Deco, st: DecoState): string {
  let marker = '\u{f0000}';
  while (t.includes(marker)) marker += '\u{f0000}';
  const text = deco.space ? autospace(t, st.prev, marker) : t;
  const piece = (x: string) => (vertical ? verticalText(x) : latinQuotes(x)).split(marker).join('<span class="ip-auto-gap" aria-hidden="true"></span>');
  if (!deco.paren) return piece(text);
  let s = st.depth > 0 ? '<span class="ip-pa">' : '';
  let buf = '';
  for (const ch of text) {
    if (ch === '（') {
      if (st.depth === 0) {
        s += piece(buf) + '（<span class="ip-pa">';
        buf = '';
      } else buf += ch;
      st.depth++;
    } else if (ch === '）' && st.depth > 0) {
      st.depth--;
      if (st.depth === 0) {
        s += piece(buf) + '</span>）';
        buf = '';
      } else buf += ch;
    } else buf += ch;
  }
  s += piece(buf);
  if (st.depth > 0) s += '</span>';
  return s;
}

// ---------- 網址斷行 ----------

/** 網址開頭、結尾的暫用字元（私用區），HTML 組好後換成 <span class="ip-url"> 與 </span> */
export const URL_OPEN = '\uE0B0';
export const URL_CLOSE = '\uE0B1';
/** 網址、DOI、檔案路徑等不含空白的長西文串 */
const LONG_TOKEN = /(?:https?:\/\/|ftp:\/\/|www\.)[!-~]+|[!-~]{10,}/g;

/**
 * 把網址等長西文串標出來，排版時可在任一字元後斷行（interior.css 的 .ip-url）。
 * 不標的話整串網址不能拆，只好整串擠到下一行，上一行的字距就被撐得很開；
 * 只在 / . _ - 處斷也不夠，剩下的一段仍可能比行尾空位長。中文書排網址照字逐格斷，行尾才能齊。
 * 只改 HTML，不影響分頁用的字數，複製出來的網址也不會多出字元。
 */
export function markUrls(t: string): string {
  if (!/[!-~]{10}|https?:|www\./.test(t)) return t;
  return t.replace(LONG_TOKEN, (tok) => {
    // 句首配對符號與句末西文標點留在網址外，先剝除再判斷是否為網址／路徑
    const [, lead = '', core = '', trail = ''] = /^([(['"]*)(.*?)([.,;:!?)\]'"]*)$/.exec(tok) ?? [];
    // 一般長英文字、長數字（沒有分隔符或沒有字母），或剝掉標點後已不夠長，照舊
    if (
      (!/^(?:https?:\/\/|ftp:\/\/|www\.)/.test(core) && core.length < 10) ||
      !/[A-Za-z]/.test(core) ||
      !/[/._\-?#&=%@~:]/.test(core)
    ) {
      return tok;
    }
    return lead + URL_OPEN + core + URL_CLOSE + trail;
  });
}

/**
 * 英文斷字：含七個字母以上長詞的英文片語包上 lang="en"，CSS 開 hyphens:auto，兩端對齊時行尾長詞可加連字號斷開，
 * 不會把整行字距撐開（中文書的 lang 是 zh，瀏覽器只對標了英文的詞斷字）。只動 HTML 文字，不碰標籤。
 */
export function hyphenSpans(h: string): string {
  if (!/[A-Za-z]{7}/.test(h)) return h;
  // 網址（URL_OPEN…URL_CLOSE）照字斷行，不另外斷字
  if (h.includes(URL_OPEN)) return h.split(/(\uE0B0[^\uE0B1]*\uE0B1)/).map((x, i) => (i % 2 ? x : hyphenSpans(x))).join('');
  // 整個英文片語（連同中間的空白與標點）包成一段，只要裡面有七個字母以上的詞
  return h.replace(/(^|>)([^<]+)/g, (_, gt: string, text: string) => gt + text.replace(/(?<![A-Za-z0-9&#])[A-Za-z][A-Za-z'’-]*(?:[ ,.;:]+[A-Za-z][A-Za-z'’-]*)*[.,;:]?(?![A-Za-z0-9;])/g, (w) => (/[A-Za-z]{7}/.test(w) ? `<span class="ip-en" lang="en">${w}</span>` : w)));
}

/** 頁碼交叉引用 [@名稱:頁] 的暫用字元：私用區開頭、結尾，中間是登記號（私用區數字，不受標點整理與中英間距影響）。 */
export const PAGE_REF_OPEN = '\uE0B4';
export const PAGE_REF_CLOSE = '\uE0B5';
const PAGE_REF_IDS: string[] = [];
export const pageRefCode = (id: string) => {
  let n = PAGE_REF_IDS.indexOf(id);
  if (n < 0) n = PAGE_REF_IDS.push(id) - 1;
  return PAGE_REF_OPEN + [...String(n)].map((d) => String.fromCharCode(0xe0c0 + Number(d))).join('') + PAGE_REF_CLOSE;
};
/** 排版時把暫用字元換成固定寬度的頁碼佔位（三位數寬），分頁後再填入實際頁碼。 */
export function pageRefHTML(h: string): string {
  if (!h.includes(PAGE_REF_OPEN)) return h;
  return h.replace(/\uE0B4([\uE0C0-\uE0C9]+)\uE0B5/g, (_, code: string) => {
    const id = PAGE_REF_IDS[Number([...code].map((c) => c.charCodeAt(0) - 0xe0c0).join(''))] ?? '';
    return `<span class="ip-pref" data-ref="${esc(id)}">000</span>`;
  });
}
const urlHTML = (h: string) => (h.includes(URL_OPEN) ? h.replaceAll(URL_OPEN, '<span class="ip-url">').replaceAll(URL_CLOSE, '</span>') : h);

type NoteLabel = ((id: string) => string) & { sourceNoteIds?: true };
export function runsHTML(runs: Run[], label: NoteLabel = () => '*', vertical = false, deco?: Deco, depth = 0): string {
  const st: DecoState = { depth, prev: '' };
  return urlHTML(runs
    .map((r) => {
      if (r.br) {
        st.prev = '';
        return '<br>';
      }
      // 注號前加零寬連字（U+2060），注號不會單獨折到下一行
      if (r.fn) return `\u2060<sup class="ip-fnref"${label.sourceNoteIds ? ` data-note-source="${esc(r.fn)}"` : ''}>${esc(label(r.fn))}</sup>`;
      // 原書頁碼標記：標記本身不佔位；印不印「〔原 12〕」由版式的「正文標出原書頁碼」決定（CSS）
      if (r.ix) return `<span class="ip-ix" data-ix="${esc(r.ix)}"></span>${r.ix.startsWith('__orig::') ? `<span class="ip-origp">${esc(r.ix.slice(8))}</span>` : ''}`;
      if (r.math !== undefined) {
        st.prev = 'x';
        return mathHTML(r.math, false);
      }
      if (r.wari !== undefined) {
        st.prev = 'x';
        return wariHTML(r.wari, vertical);
      }
      if (r.ruby !== undefined) {
        st.prev = [...r.t].pop() ?? st.prev;
        return rubyHTML(r.t, r.ruby, vertical);
      }
      const t = markUrls(r.t);
      let h = r.code ? esc(t) : deco ? decoText(t, vertical, deco, st) : textHTML(t, vertical);
      if (!r.code && !vertical && deco?.hyphen) h = hyphenSpans(h);
      if (!r.code) h = pageRefHTML(h);
      st.prev = [...r.t].pop() ?? st.prev;
      if (r.code) h = `<code>${h}</code>`;
      if (r.sup) h = `<sup>${h}</sup>`;
      if (r.sub) h = `<sub>${h}</sub>`;
      if (r.i) h = `<em>${h}</em>`;
      if (r.b) h = `<strong>${h}</strong>`;
      const format = readInlineFormat(writeInlineFormat(r));
      if (format.underline) h = `<u>${h}</u>`;
      if (format.strike) h = `<s>${h}</s>`;
      const family = inlineFontStack(format.font);
      const style = [family && 'font-family:' + family, format.size && 'font-size:' + format.size + 'pt', format.color && 'color:' + format.color].filter(Boolean).join(';');
      return style ? `<span class="ip-inline-format" style="${esc(style)}">${h}</span>` : h;
    })
    .join(''));
}

// ---------- 區塊 ----------

export interface RenderCtx {
  images: InteriorImage[];
  script: ChineseScript;
  en: boolean;
  /** 續表字樣，依書籍語言；沒有時用中文字形或英文 */
  continued?: string;
  /** 樣式系統：各級標題加上的樣式 class */
  headCls?: Partial<Record<2 | 3 | 4, string>>;
  label: (id: string) => string;
  vertical?: boolean;
  /** 正文文字修飾（括號字體、中英間距）；沒有時照原文輸出 */
  deco?: Deco;
  /** 欄寬（直排為欄高）可放幾個表格字，用來決定哪些短欄不換行；沒有時不限 */
  tableMeasure?: number;
}

/**
 * 表格字號（表題、表頭、表內文字、表注同一號）：比正文小一號，取正文的 0.86 倍、最小 7.5pt，
 * 相當於五號正文配小五號表格、小四正文配五號表格。interior.css 的 .ip-tbl 用同一公式。
 */
export const TABLE_SCALE = 0.86;
export const tableFontPt = (bodyPt: number) => Math.max(bodyPt * TABLE_SCALE, 7.5);

/** 表格內距（左右合計，表格字寬）；與 interior.css 的 padding-inline 一致 */
const CELL_PAD = 1.1;
/** 這麼寬以內的儲存格不換行（表格字寬） */
const SHORT_CELL = 6;
/** 有長儲存格的欄至少要留的寬度 */
const LONG_COL_MIN = 4;
/** 長欄最小寬度的上限 */
const LONG_COL_MAX = 8;

/** 估計一格文字的寬度（以字寬計）：漢字與全形符號 1，西文與數字約半個字寬。 */
export function cellWidth(runs: Run[]): number {
  let w = 0;
  for (const ch of unitChars(runs)) {
    if (ch === '\uFFFC') w += 0.5;
    else if (ch === '\u200B') continue;
    else if (ch === '\n') return Infinity;
    else w += ch.codePointAt(0)! < 0x2e80 ? 0.55 : 1;
  }
  return w;
}

/** 純數字的格子：數字、小數點、千分位、正負號、百分號 */
const NUMERIC_CELL = /^[-+−–—]?[\d.,，%‰\s]*\d[\d.,，%‰\s]*$/;

/** 西文、數字只在空白處換行：最長一個詞的寬度 */
const longestToken = (runs: Run[]) => Math.max(0, ...unitChars(runs).join('').split(/\s+/).map((w) => cellWidth([{ t: w }])));
const hasHan = (runs: Run[]) => unitChars(runs).some((ch) => ch.codePointAt(0)! >= 0x2e80);

/**
 * 每欄的短格寬度（字寬）：整欄正文格都在 SHORT_CELL 字寬以內才算短欄，不夠寬的格子不換行，
 * 免得「地區」「黑龍江省」這類兩到四字的格子被擠成一字一行。長欄為 null，照常換行。
 * 所有短欄加上長欄的最小寬度超過欄寬時，從最寬的含漢字短欄開始減半，最少留兩個字寬；
 * 純數字、西文的格子只能在空白處換行，最多縮到最長一個詞的寬度。
 */
export function tableColumnWidths(b: Extract<Block, { type: 'table' }>, measure = Infinity): { short: (number | null)[]; longMin: number } {
  const n = Math.max(b.head?.length ?? 0, ...b.rows.map((r) => r.length));
  const target: (number | null)[] = [];
  const floor: number[] = [];
  for (let k = 0; k < n; k++) {
    const cells = b.rows.map((r) => r[k] ?? []);
    const widths = cells.map(cellWidth);
    const dataMax = Math.max(0, ...widths);
    const hc = b.head?.[k];
    const head = hc ? cellWidth(hc) : 0;
    target.push(dataMax <= SHORT_CELL ? Math.max(dataMax, head <= SHORT_CELL ? head : 0) : null);
    floor.push(Math.max(2, ...cells.map((c) => (hasHan(c) ? 0 : longestToken(c)))));
  }
  const need = () => target.reduce<number>((sum, t) => sum + CELL_PAD + (t ?? LONG_COL_MIN), 0);
  for (let guard = 0; guard < 4 * n && need() > measure; guard++) {
    let pick = -1;
    for (let k = 0; k < n; k++) {
      const t = target[k];
      if (t != null && t > floor[k]! && (pick < 0 || t > target[pick]!)) pick = k;
    }
    if (pick < 0) break;
    target[pick] = Math.max(floor[pick]!, Math.ceil(target[pick]! / 2));
  }
  // 長欄平分短欄用剩的寬度當最小寬（最多 8 字），免得被短欄擠成兩三字一行
  const long = target.filter((t) => t == null).length;
  // CELL_PAD is already included for every column, including long columns.
  const rest = measure - target.reduce<number>((sum, t) => sum + CELL_PAD + (t ?? 0), 0);
  const share = long && Number.isFinite(rest) ? Math.min(LONG_COL_MAX, rest / long - 0.3) : 0;
  return { short: target, longMin: share >= 2 ? share : 0 };
}

/** 可切開的區塊有多少單位：段落為字數，表格為列數，程式碼為行數；其他區塊不切。 */
export function blockUnits(b: Block): number {
  if (b.type === 'para') return unitCount(b.runs);
  if (b.type === 'table') return b.rows.length;
  if (b.type === 'code') return b.lines.length;
  return 0;
}

export function blockNoteIds(b: Block, from = 0, to = Infinity): string[] {
  if (b.type === 'parallel') return [...noteIds(b.left), ...noteIds(b.right)];
  if (b.type === 'heading') return noteIds(b.runs);
  if (b.type === 'para') return [...(from === 0 && b.box?.first ? noteIds(b.box.title ?? []) : []), ...noteIds(sliceRuns(b.runs, from, to))];
  if (b.type === 'table') {
    const ids = from === 0 ? noteIds(b.caption) : [];
    if (b.head && from === 0) for (const c of b.head) ids.push(...noteIds(c));
    for (const row of b.rows.slice(from, to)) for (const c of row) ids.push(...noteIds(c));
    if (to >= b.rows.length) for (const n of b.note ?? []) ids.push(...noteIds(n));
    return ids;
  }
  if (b.type === 'figure') return [...noteIds(b.caption),...(b.record?.rows.flatMap(row=>row.flatMap(noteIds))??[])];
  if (b.type === 'diagram') return noteIds(b.caption);
  return [];
}

/**
 * 區塊（或區塊的一段）的 HTML。from/to 為單位範圍；cont 表示接續上一頁（段落不縮排、清單不重複符號、表格標「續」）；
 * split 表示這段之後還有下文（兩端對齊時最後一行也撐滿）。
 */
export function plateRecordHTML(b: Extract<Block,{type:'figure'}>,ctx: RenderCtx,image: string): string {
  const record=b.record;
  if(!record)return image;
  return '<section class="ip-plate ip-plate-'+record.kind+'"'+(b.id?' id="'+esc(b.id)+'"':'')+'>'+image+'<dl class="ip-plate-record">'+record.rows.map(([key,value])=>'<div><dt>'+runsHTML(key,ctx.label,ctx.vertical,ctx.deco)+'</dt><dd>'+runsHTML(value,ctx.label,ctx.vertical,ctx.deco)+'</dd></div>').join('')+'</dl></section>';
}

export function mixedBoxHTML(b: Block, html: string): string {
  if(b.editorialGroup===undefined||!b.editorialKind||!['table','figure','math','code','rule'].includes(b.type))return html;
  return '<div class="ip-box-mixed ip-box-mixed-'+b.editorialKind+'" data-editorial-group="'+b.editorialGroup+'">'+html+'</div>';
}

export function blockHTML(b: Block, ctx: RenderCtx, from = 0, to = Infinity, cont = false, split = false, justifyLast = split): string {
  if(b.editorialGroup!==undefined&&b.editorialKind&&['table','figure','math','code','rule'].includes(b.type)){
    return mixedBoxHTML(b,blockHTML({...b,editorialGroup:undefined},ctx,from,to,cont,split));
  }
  switch (b.type) {
    case 'parallel': {
      const labels = ctx.en ? ['Source','Translation'] : ctx.script === 'tc' ? ['原文','譯文'] : ['原文','译文'];
      return '<div class="ip-parallel-pair">' + [b.left,b.right].map((runs,i) =>
        '<section class="ip-parallel-side"><p class="ip-parallel-label">' + labels[i] + '</p><p class="ip-parallel-text">' + runsHTML(runs,ctx.label,ctx.vertical,ctx.deco) + '</p></section>').join('') + '</div>';
    }
    case 'diagram': {
      const cap='<figcaption>'+(b.label?'<span class="ip-cl">'+esc(b.label)+'</span>':'')+runsHTML(b.caption,ctx.label,ctx.vertical,ctx.deco)+'</figcaption>';
      return '<figure class="ip-fig ip-research-diagram"'+(b.id?' id="'+esc(b.id)+'"':'')+'>'+diagramSVG(b.graph)+cap+'<ol class="ip-model-legend">'+diagramText(b.graph).slice(b.graph.nodes.length).map(line=>'<li>'+esc(line.replace(/^\d+\. /,''))+'</li>').join('')+'</ol></figure>';
    }
    case 'math':
      return `<div class="ip-math${b.label ? ' has-num' : ''}">${mathHTML(b.tex, true)}${b.label ? `<span class="ip-eqn">${esc(b.label)}</span>` : ''}</div>`;
    case 'heading': {
      const num = b.num ? `<span class="ip-hn${b.authoredGap ? ' has-authored-gap' : ''}">${esc(b.num)}</span>` : '';
      const es = ctx.headCls?.[b.level as 2 | 3 | 4];
      return `<h${b.level + 1} class="ip-h ip-h${b.level}${es ? ` ${es}` : ''}"${b.id ? ` id="${esc(b.id)}"` : ''}>${num}<span class="ip-ht">${runsHTML(b.runs, ctx.label, ctx.vertical, ctx.deco && { ...ctx.deco, paren: false })}</span></h${b.level + 1}>`;
    }
    case 'para': {
      const cls = ['ip-p'];
      if (b.role) cls.push(`ip-${b.role}`);
      if ((!b.role || b.role === 'quote' || b.role === 'ref') && /^[\s\u3000]/u.test(b.runs.find((r) => r.t)?.t ?? '')) cls.push('ip-authored-indent');
      if (b.box) cls.push('ip-box', `ip-box-${b.box.kind}`, ...((b.box.first || b.box.resume) && !cont ? ['is-box-first'] : []), ...(b.box.resume && !cont ? ['is-box-resume'] : []), ...((b.box.last || b.box.pause) && !split ? ['is-box-last'] : []), ...(b.box.pause && !split ? ['is-box-pause'] : []));
      // 規劃原文框裡的出處行、省略行與說明，各有版式
      if (b.box?.kind === 'plan-text') {
        const text = runsText(b.runs).trim();
        if (/^[…⋯.]{2,}$/.test(text)) cls.push('is-src-gap');
        else if (/^(說明|说明|注|Note)[：:]/.test(text)) cls.push('is-src-note');
        else if (/^《[^》]+》/.test(text) && text.length <= 60) cls.push('is-src-line');
      }
      // 處方框裡的藥物行（「柴胡 12g、黃芩 10g …」）：每味藥一格，排成四欄
      const herbs = b.box?.kind === 'formula' && !cont && !split ? herbItems(b.runs) : null;
      if (herbs) cls.push('is-herbs');
      if (cont) cls.push('ip-cont');
      if (split && justifyLast) cls.push('ip-split');
      // 稿件裡多空的行：留一行空白（在學術區塊裡照樣帶底色與框線）
      if (b.role === 'blank') return `<p class="${cls.join(' ')}" aria-hidden="true">${runsHTML(b.runs, ctx.label, ctx.vertical, ctx.deco)}<br></p>`;
      const style = b.depth ? ` style="--depth:${b.depth}"` : '';
      const marker = (b.role === 'li' || b.role === 'endnote') && b.marker && !cont ? `<span class="ip-mk">${esc(b.marker)}</span>` : '';
      const mk = b.box?.first && !cont && b.box.label ? `<span class="ip-box-l${b.box.authoredGap ? ' has-authored-gap' : ''}">${textHTML(b.box.label, ctx.vertical)}</span>${b.box.title?.length ? `<span class="ip-box-t">${runsHTML(b.box.title, ctx.label, ctx.vertical, ctx.deco)}</span>` : ''}` : '';
      if (herbs) return `<p class="${cls.join(' ')}"${style}${b.id ? ` id="${esc(b.id)}"` : ''}>${mk}${herbCells(b.runs.map((r) => r.t).join('')).map((t, i) => `<span class="ip-herb">${i ? '' : marker}${textHTML(t, ctx.vertical)}</span>`).join('')}</p>`;
      return `<p class="${cls.join(' ')}"${style}${b.id && !cont ? ` id="${esc(b.id)}"` : ''}${b.noteSource && !cont ? ` data-note-source="${esc(b.noteSource)}"` : ''}>${mk}${marker}${runsHTML(sliceRuns(b.runs, from, to), ctx.label, ctx.vertical, ctx.deco, ctx.deco?.paren && from > 0 ? parenDepth(sliceRuns(b.runs, 0, from)) : 0)}</p>`;
    }
    case 'figure': {
      if(b.record){
        const image=blockHTML({...b,record:undefined,id:undefined},ctx);
        return plateRecordHTML(b,ctx,image);
      }
      const img = findImage(ctx.images, b.src);
      const cap = b.caption.length || b.label || b.credits?.length
        ? `<figcaption>${b.label && !b.captionHasOwn ? `<span class="ip-cl">${esc(b.label)}</span>` : ''}${runsHTML(b.caption, ctx.label, ctx.vertical, ctx.deco)}${rightsCreditHTML(b.credits)}</figcaption>`
        : '';
      const w = b.width ?? 100;
      if (!img) return `<figure class="ip-fig is-missing"${b.id ? ` id="${esc(b.id)}"` : ''}><div class="ip-missing" style="width:${w}%">${esc(ctx.en ? 'Missing image' : ctx.script === 'tc' ? '缺圖' : '缺图')}：${esc(b.src)}</div>${cap}</figure>`;
      const ratio = img.width / img.height;
      if (ctx.vertical) {
        // 直排：圖高不超過行長（欄高）的 w%，圖寬不超過版心寬的 70%
        return `<figure class="ip-fig"${b.id ? ` id="${esc(b.id)}"` : ''}><img src="${esc(img.src)}" alt="${esc(b.alt ?? '')}" style="aspect-ratio:${Number(img.width) || 1}/${Number(img.height) || 1};width:auto;height:min(${w}cqh, calc(70cqw / ${ratio.toFixed(4)}))">${cap}</figure>`;
      }
      // 圖文繞排：圖佔欄寬 w%（預設 45%），文字排在另一側
      if (b.wrap) {
        const ww = b.width ?? 45;
        return `<figure class="ip-fig is-wrap is-wrap-${b.wrap}"${b.id ? ` id="${esc(b.id)}"` : ''} style="width:${ww}%"><img src="${esc(img.src)}" alt="${esc(b.alt ?? '')}" style="aspect-ratio:${Number(img.width) || 1}/${Number(img.height) || 1};width:100%">${cap}</figure>`;
      }
      // 寬度不超過版心，高度不超過欄高的 72%
      return `<figure class="ip-fig"${b.id ? ` id="${esc(b.id)}"` : ''}><img src="${esc(img.src)}" alt="${esc(b.alt ?? '')}" style="aspect-ratio:${Number(img.width) || 1}/${Number(img.height) || 1};width:min(${w}%, calc(72cqh * ${ratio.toFixed(4)}))">${cap}</figure>`;
    }
    case 'table': {
      const rows = b.rows.slice(from, to);
      const { short, longMin } = tableColumnWidths(b, ctx.tableMeasure);
      // 短欄：放得下的格子整格不換行；欄寬被縮過時，放不下的格子給最小寬度，至少兩個字一行。長欄給最小寬度。
      // 最小寬度放在格內的區塊上（表格格子本身的 min-width 瀏覽器不理會）
      const cell = (tag: 'th' | 'td', k: number, c: Run[], html: string, rowHeader = false) => {
        if (b.structured && !ctx.vertical) {
          const element = rowHeader ? 'th' : tag;
          const scope = element === 'th' ? ` scope="${rowHeader?'row':'col'}"` : '';
          return `<${element}${scope}>${html}</${element}>`;
        }
        const t = short[k];
        const fit = t != null && cellWidth(c) <= t + 0.01;
        const min = t == null ? longMin : fit ? 0 : t;
        // 表頭與內容一律置中（不跟 Markdown 的對齊標記）
        // 直排時純數字的格子（年份、小數、百分比）一律側轉，免得同一欄裡「2021」直立、「12.35」側躺
        const num = ctx.vertical && NUMERIC_CELL.test(runsText(c).trim());
        const cls = [fit ? 'ip-nw' : '', num ? 'ip-num' : ''].filter(Boolean).join(' ');
        // 會換行的格子：整塊置中，塊內各行靠齊（多行置中會參差不齊）
        const wrap = !fit;
        return `<${tag}${cls ? ` class="${cls}"` : ''}>${wrap ? `<div class="ip-cm"${min ? ` style="min-inline-size:${(min + 0.05).toFixed(2)}em"` : ''}>${html}</div>` : html}</${tag}>`;
      };
      // 續頁重複的表頭不再帶注號：注釋只在表格第一段出現一次
      const headRuns = (c: Run[]) => (from > 0 ? c.filter((r) => !r.fn) : c);
      const head = b.head ? `<thead><tr>${b.head.map((c, k) => cell('th', k, c, runsHTML(headRuns(c), ctx.label, ctx.vertical, ctx.deco))).join('')}</tr></thead>` : '';
      const body = rows.map((r) => `<tr>${r.map((c, k) => cell('td', k, c, runsHTML(c, ctx.label, ctx.vertical, ctx.deco), !!b.structured && k===0)).join('')}</tr>`).join('');
      const capText = cont ? `${b.label ?? ''}${(ctx.continued ?? continuedWord(ctx.script, ctx.en))}` : '';
      const cap = cont
        ? `<p class="ip-tcap is-cont"><span class="ip-cl">${esc(capText)}</span></p>`
        : b.caption.length || b.label ? `<p class="ip-tcap">${b.label && !b.captionHasOwn ? `<span class="ip-cl">${esc(b.label)}</span>` : ''}${runsHTML(b.caption, ctx.label, ctx.vertical, ctx.deco)}</p>` : '';
      // 表注只排在表格最後一段的下面
      const note = to >= b.rows.length && b.note?.length ? `<div class="ip-tnote">${b.note.map((n) => `<p>${runsHTML(n, ctx.label, ctx.vertical, ctx.deco)}</p>`).join('')}</div>` : '';
      return `<div class="ip-tbl${b.structured ? ` ip-structured-${b.structured}` : ''}"${b.id && from === 0 ? ` id="${esc(b.id)}"` : ''}>${cap}<table>${head}<tbody>${body}</tbody></table>${note}</div>`;
    }
    case 'code':
      return `<pre class="ip-code${cont ? ' ip-cont' : ''}">${esc(b.lines.slice(from, to).join('\n'))}</pre>`;
    case 'rule':
      return '<p class="ip-rule" aria-hidden="true"><span></span></p>';
    case 'pagebreak':
      return '';
  }
}

export const noteHTML = (label: string, runs: Run[], ctx: RenderCtx, sourceId?: string) => `<p class="ip-note"${sourceId ? ` data-note-source="${esc(sourceId)}"` : ''}><span class="ip-nl">${esc(label)}</span><span class="ip-note-text">${runsHTML(runs, ctx.label, ctx.vertical, ctx.deco)}</span></p>`;

/** 處方框的藥物行：純文字、至少兩味、每味是「藥名＋劑量」（12g、10 克、3 錢、2 枚…）。其他行照一般段落排。 */
const HERB = /^[\p{Script=Han}（）()]{1,8}\s*\d+(?:\.\d+)?\s*(?:g|G|克|錢|钱|兩|两|枚|片|個|个|ml|mL|毫升)$/u;
const HERB_TOKEN = /[\p{Script=Han}（）()]{1,8}[ \t\u3000]*\d+(?:\.\d+)?[ \t\u3000]*(?:g|G|克|錢|钱|兩|两|枚|片|個|个|ml|mL|毫升)(?![\p{L}\d])/gu;
/** 把藥物行切成「藥味」與「間隔」兩種片段，片段接起來就是原文（空格、頓號一個不少，EPUB 文字核對才對得上）。 */
export function herbSegments(text: string): { herb: boolean; s: string }[] {
  const out: { herb: boolean; s: string }[] = [];
  let at = 0;
  for (const m of text.matchAll(HERB_TOKEN)) {
    if (m.index! > at) out.push({ herb: false, s: text.slice(at, m.index) });
    out.push({ herb: true, s: m[0] });
    at = m.index! + m[0].length;
  }
  if (at < text.length) out.push({ herb: false, s: text.slice(at) });
  return out;
}
/**
 * 藥物格內容：每格是一味藥連同它後面的分隔（頓號、空格），開頭若有字併進第一格。
 * 格子接起來等於原文，而且分隔不會變成格線網格裡自己佔一格的匿名項。
 */
export function herbCells(text: string): string[] {
  const cells: string[] = [];
  let lead = '';
  for (const g of herbSegments(text)) {
    if (g.herb) { cells.push(lead + g.s); lead = ''; } else if (cells.length) cells[cells.length - 1] += g.s;
    else lead = g.s;
  }
  return cells.length ? cells : [text];
}
export function herbItems(runs: readonly Run[]): string[] | null {
  // 只收不帶任何格式的純文字：粗體、斜體、顏色、字體、注釋、公式等一律照一般段落排，格式不丟
  if (runs.some((r) => typeof r.t !== 'string' || Object.entries(r).some(([k, v]) => k !== 't' && v !== undefined && v !== false && v !== ''))) return null;
  const text = runs.map((r) => r.t).join('').trim();
  // 藥名和劑量之間可以有空格：先把「藥名 12g」黏起來，再以空白切開
  const items = text.replace(/([\p{Script=Han}）)])[ \t\u3000]+(?=\d)/gu, '$1').split(/[\s\u3000、，,；;]+/u).filter(Boolean);
  return items.length >= 2 && items.every((it) => HERB.test(it)) ? items : null;
}
