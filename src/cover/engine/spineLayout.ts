/**
 * 自動書脊排版引擎（Automatic Spine Layout Engine）
 *
 * 所有封面母版（文衡、A–F 版式母版、舊 Jacket 模板）共用這一套計算：輸入書脊厚度、書籍高度、書名、作者、
 * 分冊標識、出版社與書籍語言，輸出一份完整的書脊版面（每個元素的位置、字級、字距、方向）。
 * 母版只決定書脊的背景、色彩、字體與裝飾，以及上下要讓出的裝飾區（例如底部色帶）。
 *
 * 舊做法的問題（2026-12-07 定位）：
 * - 書名字級是固定上限（14 pt）乘上 spineK 係數（20–26 mm 之間恆為 1，最多放大到 1.4 倍），與書脊寬度幾乎無關，
 *   28 mm 書脊上書名只佔寬度的 18%，40–60 mm 更只有 12%，看起來又小又散；
 * - 書名、作者固定從天頭排起，出版社固定在地腳，中間不論空多少都不處理；
 * - 西文書名沿用中文直排，字母一個一個直立，字距被拉散；
 * - 文衡（Jacket）與其他母版（StdSpine）是兩套各自估算的程式，結果不一致。
 *
 * 本引擎的原則：
 * 1. 字級由書脊「可用寬度」決定：書名主體約佔書脊寬度的 50–75%（越窄比例越高），再由書名長度與可用高度收斂；
 * 2. 視覺層級固定比例：作者約為書名的 0.58 倍、分冊 0.7 倍、出版社名 0.5 倍，標誌寬度約等於社名組合寬度；
 * 3. 依厚度與文字自動選版式：中日韓直排（vertical）、西文轉 90°（rotated）、厚書脊的西文短書名橫排（horizontal）、
 *    極窄書脊只留書名（minimal），太薄不印字（blank）；
 * 4. 書名預設完整單列；只有選擇智能或自訂分列時才允許分兩列，多作者可改「某某 等」；
 * 5. 印刷安全區：左右至少 1.5 mm（厚書脊依比例加大），上下避開母版裝飾區；
 * 6. 書名、分冊、作者以同一個比例一起縮放（二分搜尋放得下的最大書名字身），再比較各種取捨方案
 *    （書名分兩列、作者改「等」；中英社名一律保留），選書名最大、取捨最少的；做過的取捨記在 notes，
 *    修不好的寫進 warnings 交給印前檢查。verifySpine 檢查元素重疊與越界。
 *
 * 純函式、不量 DOM：編輯器、即時預覽、縮圖與 PDF 輸出拿到同一份結果。渲染端只在實際字型比估算寬時做最後的安全縮字。
 */

import type { SpineArrangement } from '../../core/contributors';
import { abbreviateGroups, arrangementCandidates, planCreditBlock, type SpineCredits, type SpineCreditsInput } from './spineCredits';

export type SpineMode = 'vertical' | 'rotated' | 'horizontal' | 'minimal' | 'blank';
export type SpineTitleStrategy = 'single' | 'smart' | 'custom';

/** 自訂斷點存斷點前的原文，書名變動後可檢查斷點是否仍有效。 */
export interface SpineTitleLayout {
  strategy: SpineTitleStrategy;
  splitAfter?: string;
}

export function parseSpineTitleLayout(raw: unknown): SpineTitleLayout | undefined {
  if (!raw || typeof raw !== 'object') return undefined;
  const v = raw as Record<string, unknown>;
  if (v.strategy !== 'single' && v.strategy !== 'smart' && v.strategy !== 'custom') return undefined;
  return { strategy: v.strategy, ...(typeof v.splitAfter === 'string' && v.splitAfter ? { splitAfter: v.splitAfter } : {}) };
}

/** 手動微調（可選）：在自動結果上加減，不填就是全自動。 */
export interface SpineAdjust {
  /** 書名字級（自動結果的百分比，60–140） */
  title?: number;
  /** 作者字級（自動結果的百分比，60–140） */
  author?: number;
  /** 書名字距加減（em） */
  tracking?: number;
}

export interface SpineInput {
  /** 書脊厚度、書籍高度（mm） */
  S: number;
  H: number;
  title: string;
  authors: string[];
  /** 署名方式（著、主編、編著…），接在作者之後 */
  role?: string;
  /** Honor the credit engine's name/role order. */
  roleFirst?: boolean;
  /** 分冊標識（上冊、卷二…）；沒有分冊時為空字串 */
  volume?: string;
  publisher?: string;
  publisherEn?: string;
  /** 母版是否放出版社標誌 */
  logo?: boolean;
  /** 書籍語言（BCP 47，例如 zh-Hant、en、ja、ko）；未填時依書名文字判斷 */
  lang?: string;
  /** 母版上方裝飾區的下緣（mm），文字從這裡以下排 */
  top?: number;
  /** 母版下方裝飾區的上緣（mm，例如底部色帶），出版社組合排在這裡以上 */
  bottom?: number;
  /** 未設定時以完整單列排版。 */
  titleLayout?: SpineTitleLayout;
  adjust?: SpineAdjust;
  /**
   * 書脊責任者署名（多組、多人排列）。有值時作者區塊由 spineCredits 排版，authors／role 只作為西文側轉書脊的備用文字；
   * 沒有值時沿用單組署名（舊版行為）。
   */
  credits?: SpineCreditsInput;
}

export interface SpineBox {
  x: number;
  y: number;
  w: number;
  h: number;
}

/** 一段書脊文字：位置（mm）、字級（pt）、字距（em）、列數，以及方向。 */
export interface SpineText extends SpineBox {
  text: string;
  pt: number;
  tracking: number;
  /** 直排列數（vertical／rotated）或橫排行數（horizontal） */
  lines: number;
  /** vertical：中日韓直排，西文側轉；horizontal：橫排 */
  dir: 'vertical' | 'horizontal';
  /** 已斷好的各列（分兩列書名、多列作者） */
  rows: string[];
}

export interface SpineLayout {
  mode: SpineMode;
  S: number;
  H: number;
  /** 左右安全距離（mm） */
  safe: number;
  title?: SpineText;
  /** 作者（rows 為每列的名字）；共同署名若獨立置中，見 authorRole。 */
  authors?: SpineText & { role: string; roleFirst?: boolean };
  /** 兩位直排作者的共同署名，位於姓名組合下方中軸。 */
  authorRole?: SpineText;
  /** 多組、多人署名（責任者署名系統）；有值時不輸出 authors／authorRole */
  credits?: SpineCredits;
  /** 完整署名放不下時的建議（只提示，由使用者決定） */
  creditSuggestion?: 'abbreviate';
  volume?: SpineText;
  logo?: SpineBox;
  pressZh?: SpineText;
  /** 英文社名：轉 90°；書脊 ≥ 11 mm 與中文社名並排（長度相同，textLength 鎖定），較窄時兩欄一起縮小，仍左右並排 */
  pressEn?: SpineText;
  /** 自動修復做過的事 */
  notes: string[];
  /** 修不好、需要人看的問題 */
  warnings: string[];
}

export { PT_MM } from '../../adaptive/units';
import { PT_MM } from '../../adaptive/units';
const mm = (pt: number) => pt * PT_MM;
const pt = (m: number) => m / PT_MM;
const clamp = (v: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, v));
const r2 = (v: number) => Math.round(v * 100) / 100;

/* ---------------- 文字度量（估算，em 為單位） ---------------- */

const CJK = new RegExp('[\\u1100-\\u11FF\\u2E80-\\u2FDF\\u3000-\\u303F\\u3040-\\u30FF\\u3100-\\u31FF\\u3400-\\u4DBF\\u4E00-\\u9FFF\\uA960-\\uA97F\\uAC00-\\uD7AF\\uF900-\\uFAFF\\uFE30-\\uFE4F\\uFF00-\\uFFEF]|[\\u{20000}-\\u{3134F}]', 'u');
export const isCjkChar = (ch: string) => CJK.test(ch);

/** 西文字元的平均字寬（em）：大寫 0.68、窄字 0.28、空白 0.27、其他 0.52。 */
function latinAdv(ch: string) {
  if (ch === ' ') return 0.27;
  if (/[A-Z]/.test(ch)) return /[IJ]/.test(ch) ? 0.36 : /[MW]/.test(ch) ? 0.86 : 0.68;
  if (/[iljt.,:;'!|]/.test(ch)) return 0.3;
  if (/[mw]/.test(ch)) return 0.8;
  if (/[0-9]/.test(ch)) return 0.55;
  return 0.52;
}

/** 一段文字的排列長度（em）：中日韓字 1 em，西文依字寬；字距加在每個字之後（與 CSS letter-spacing 相同，最後一字也算）。 */
export function advance(s: string, tracking: number): number {
  return [...s].reduce((n, ch) => n + (isCjkChar(ch) ? 1 : latinAdv(ch)) + tracking, 0);
}

/** 文字是否以西文為主（中日韓字少於字母）。 */
export function isLatinMain(s: string): boolean {
  let latin = 0;
  let cjk = 0;
  for (const ch of s) {
    if (isCjkChar(ch)) cjk++;
    else if (/\p{L}/u.test(ch)) latin++;
  }
  return latin > cjk * 2 && latin > 0;
}

const CJK_LANG = /^(zh|ja|ko)/;

/** 書脊書名：書名兩行之間若都是西文，中間補空白（「Political Economy of」+「Development」）。 */
export function joinTitle(...parts: string[]): string {
  return parts.map((p) => p.trim()).filter(Boolean).reduce((a, b) => (a && /[\p{Script=Latin}\d,:;]$/u.test(a) && /^[\p{Script=Latin}\d]/u.test(b) ? a + ' ' + b : a + b), '');
}

/* ---------------- 比例規則 ---------------- */

/** 書名字身佔書脊寬度的比例：越窄的書脊比例越高（參考圖：9 mm 書脊約 0.66）。 */
function titleRatio(S: number): number {
  const pts: [number, number][] = [[4, 0.8], [7, 0.72], [10, 0.66], [16, 0.58], [25, 0.5], [40, 0.4], [60, 0.32], [120, 0.22]];
  if (S <= pts[0]![0]) return pts[0]![1];
  for (let i = 1; i < pts.length; i++) {
    const [s1, r1] = pts[i]!;
    const [s0, r0] = pts[i - 1]!;
    if (S <= s1) return r0 + ((S - s0) / (s1 - s0)) * (r1 - r0);
  }
  return pts[pts.length - 1]![1];
}

/** 左右安全距離：至少 1.5 mm，厚書脊依比例加大（最多 4 mm）；6 mm 以下的極窄書脊只能留 18%（印前檢查另提醒）。 */
export const spineSafe = (S: number) => r2(S < 6 ? Math.max(0.6, S * 0.18) : clamp(S * 0.09, 1.5, 4));

/** 書名可讀下限（pt）與絕對下限 */
const TITLE_FLOOR = 8;
const TITLE_HARD_MIN = 5.5;
const TITLE_CAP = 48;
const AUTHOR_FLOOR = 6;

/* ---------------- 排版 ---------------- */

interface Params {
  enName: boolean;
  zhName: boolean;
  /** 作者：all＝全部、first＝第一位＋等、none＝不印 */
  authors: 'all' | 'first' | 'none';
  titleCols: 1 | 2;
  /** 允許書名縮到可讀下限以下 */
  belowFloor: boolean;
  /** 責任者署名的排列方式（有 credits 時） */
  arr?: Exclude<SpineArrangement, 'auto'>;
}

const START: Params = { enName: true, zhName: true, authors: 'all', titleCols: 1, belowFloor: false };

/** 以字素為單位選斷點，避免拆開代理對、組合字元與 emoji。 */
const titleSegmenter = typeof Intl.Segmenter === 'function' ? new Intl.Segmenter(undefined, { granularity: 'grapheme' }) : undefined;
export function titleGraphemes(s: string): string[] {
  return titleSegmenter ? [...titleSegmenter.segment(s)].map((x) => x.segment) : s ? [s] : [];
}

/** 書名分兩列：保留所有原字元，優先在空白、標點或「的、與、和」之後斷開。 */
export function splitTitle(s: string): [string, string] {
  if (/[\r\n\u2028\u2029]/u.test(s)) return [s, ''];
  const chars = titleGraphemes(s);
  const total = advance(s, 0);
  let best = 0;
  let bestScore = Infinity;
  const word = (ch: string | undefined) => !!ch && /[\p{L}\p{N}\p{M}]/u.test(ch) && !isCjkChar(ch);
  const joiner = (ch: string | undefined) => !!ch && /['’\-‐]/u.test(ch);
  for (let i = 1; i < chars.length; i++) {
    const a = advance(chars.slice(0, i).join(''), 0);
    const prev = chars[i - 1]!;
    const next = chars[i]!;
    if ((word(prev) && word(next)) || (word(prev) && joiner(next) && word(chars[i + 1])) || (word(next) && joiner(prev) && word(chars[i - 2]))) continue;
    const bonus = /[\s，、：:,;；·—–-]/.test(prev) ? 0.35 : /[的與与和及之]/.test(prev) ? 0.2 : chars[i] === ' ' ? 0.3 : 0;
    const score = Math.abs(a / total - 0.5) - bonus;
    if (score < bestScore) {
      bestScore = score;
      best = i;
    }
  }
  return best ? [chars.slice(0, best).join(''), chars.slice(best).join('')] : [s, ''];
}

/** 自訂斷點必須仍是完整書名的字素邊界，否則不擅自改用別的斷點。 */
export function customTitleRows(title: string, prefix?: string): [string, string] | undefined {
  if (/[\r\n\u2028\u2029]/u.test(title) || !prefix || !title.startsWith(prefix) || prefix.length >= title.length) return undefined;
  let left = '';
  for (const part of titleGraphemes(title)) {
    left += part;
    if (left === prefix) return [left, title.slice(left.length)];
    if (left.length >= prefix.length) break;
  }
  return undefined;
}

/** 橫排換行（厚書脊的西文書名）：依字寬貪婪換行。 */
function wrapWords(s: string, width: number, em: number): string[] {
  const words = s.split(/\s+/).filter(Boolean);
  const lines: string[] = [];
  let cur = '';
  for (const w of words) {
    const next = cur ? cur + ' ' + w : w;
    if (cur && advance(next, 0) * em > width) {
      lines.push(cur);
      cur = w;
    } else cur = next;
  }
  if (cur) lines.push(cur);
  return lines;
}

function chunk<T>(a: T[], n: number): T[][] {
  const out: T[][] = [];
  for (let i = 0; i < a.length; i += n) out.push(a.slice(i, i + n));
  return out;
}

interface Built {
  layout: SpineLayout;
  /** 放不下的長度（mm），≤ 0 表示放得下 */
  over: number;
  /** 書名字身（mm），選方案用 */
  em: number;
}

type Inp = SpineInput & { S: number; H: number };

/** 出版社組合（由下往上：社名、標誌），回傳組合上緣。 */
function placePress(inp: Inp, p: Params, mode: SpineMode, layout: SpineLayout, floorY: number, titleEm0: number): number {
  const { S, H } = inp;
  const U = S - 2 * layout.safe;
  const cx = S / 2;
  let pressTop = floorY;
  const zhName = (inp.publisher ?? '').trim();
  const enName = (inp.publisherEn ?? '').trim();
  if (mode === 'blank') return pressTop;
  // 中文、英文社名一律都印，並且左右並排（用戶要求）；書脊窄時兩欄一起縮小字級，不改上下疊放
  const showEn = p.enName && !!enName;
  const showZh = p.zhName && !!zhName;
  let pressW = 0;
  if (showZh || showEn) {
    const n = Math.max(2, [...zhName].length);
    const both = showZh && showEn;
    const EN = 0.56; // 英文社名字身／中文社名字身
    const gapOf = (em: number) => (both ? 0.3 + em * 0.1 : 0);
    const minimal = mode === 'minimal';
    // 社名字級約為書名的一半，受書高限制
    let em = clamp(titleEm0 * 0.5, mm(5.5), mm(10.5));
    if (showZh) em = Math.min(em, (H * (minimal ? 0.12 : 0.22)) / (n * 1.12));
    else em = Math.min(em, mm(6.5) / EN);
    // 並排總寬不超過可用寬度（社名組合最多佔 0.95 U）
    const groupW = (e: number) => (showZh ? e : 0) + (showEn ? e * EN * 1.25 : 0) + gapOf(e);
    const maxW = U * 0.95;
    if (groupW(em) > maxW) em = Math.max(0.2, (maxW - (both ? 0.3 : 0)) / ((showZh ? 1 : 0) + (showEn ? EN * 1.25 : 0) + (both ? 0.1 : 0)));
    const enEm = em * EN;
    const len = showZh ? n * em * 1.12 : Math.min(H * 0.18, advance(enName, 0) * enEm);
    const gw = groupW(em);
    const x0 = cx - gw / 2;
    const y = floorY - len;
    if (showEn) layout.pressEn = { x: r2(x0), y: r2(y), w: r2(enEm * 1.25), h: r2(len), text: enName, pt: r2(pt(enEm)), tracking: 0, lines: 1, dir: 'vertical', rows: [enName] };
    if (showZh) layout.pressZh = { x: r2(showEn ? x0 + enEm * 1.25 + gapOf(em) : x0), y: r2(y), w: r2(em), h: r2(len), text: zhName, pt: r2(pt(em)), tracking: 0, lines: 1, dir: 'vertical', rows: [zhName] };
    if (showEn && pt(enEm) < 4 - 0.01) layout.warnings.push(`書脊 ${S} mm 較窄，英文社名只有 ${pt(enEm).toFixed(1)} pt，可能不易閱讀`);
    pressW = gw;
    pressTop = y;
  }
  if (inp.logo !== false && U >= 2.6) {
    // 標誌寬度約等於社名組合寬度，不小於書名字身的 0.85
    const ls = r2(clamp(Math.max(pressW, titleEm0 * 0.85), 3, Math.min(U, 12)));
    const ly = pressTop - (pressTop < floorY ? Math.max(1.6, ls * 0.28) : 0) - ls;
    layout.logo = { x: r2(cx - ls / 2), y: r2(ly), w: ls, h: ls };
    pressTop = ly;
  }
  return pressTop;
}

function build(inp: Inp, p: Params, mode: SpineMode): Built {
  const { S, H } = inp;
  const safe = spineSafe(S);
  const U = S - 2 * safe;
  const adj = inp.adjust ?? {};
  const aTitle = clamp((adj.title ?? 100) / 100, 0.6, 1.4);
  const aAuthor = clamp((adj.author ?? 100) / 100, 0.6, 1.4);
  const aTrk = clamp(adj.tracking ?? 0, -0.1, 0.5);
  const title = inp.title.trim();
  const latin = mode === 'rotated' || mode === 'horizontal' || (mode === 'minimal' && isLatinMain(title));
  const layout: SpineLayout = { mode, S, H, safe, notes: [], warnings: [] };

  // 上下界：天頭至少 8.5% 書高（參考圖約 14%），地腳避開母版色帶
  const topY = Math.max(inp.top ?? 0, r2(H * 0.085));
  const floorY = Math.min(inp.bottom ?? H, H) - Math.max(3, H * 0.02);
  const cx = S / 2;
  const titleEm0 = Math.min(U * 0.98, titleRatio(S) * S, mm(TITLE_CAP));
  const pressTop = placePress(inp, p, mode, layout, floorY, titleEm0);
  const zoneEnd = pressTop - (pressTop < floorY ? Math.max(4, Math.min(titleEm0 * 0.9, 12)) : 0);
  if (!title) return { layout, over: 0, em: 0 };

  const authorNames = inp.authors.map((a) => a.trim()).filter(Boolean);
  const role = (inp.role ?? '').trim();
  const vol = (inp.volume ?? '').trim();
  const cols = p.titleCols;
  // Manual enlargement is still bounded by the actual single-column width.
  const singleWidthFactor = mode === 'horizontal' ? 1 : latin ? 1.3 : 1.1;
  const emMax = cols === 2 ? Math.min(U / 2.45, titleEm0 * 0.8 * aTitle) : Math.min(U / singleWidthFactor, titleEm0 * aTitle);
  const floorEm = Math.min(emMax, mm(p.belowFloor ? TITLE_HARD_MIN : Math.min(TITLE_FLOOR, pt(U) * 0.95)));

  if (mode === 'horizontal') {
    // 橫排：書名在可用寬度內換行，最長的單字不超過寬度，最多四行
    const words = title.split(/\s+/);
    const longW = Math.max(...words.map((w) => advance(w, 0)));
    let em = Math.min(emMax, U / Math.max(1, longW), mm(30));
    let lines = wrapWords(title, U, em);
    while (lines.length > 4 && em > floorEm) {
      em *= 0.92;
      lines = wrapWords(title, U, em);
    }
    em = Math.max(em, floorEm);
    const th = lines.length * em * 1.12;
    layout.title = { x: r2(safe), y: r2(topY), w: r2(U), h: r2(th), text: title, pt: r2(pt(em)), tracking: 0, lines: lines.length, dir: 'horizontal', rows: lines };
    let y = topY + th;
    if (vol) {
      // 分冊字樣整行要放得進可用寬度
      const vEm = Math.min(Math.max(em * 0.55, mm(7)), (U * 0.98) / Math.max(1, advance(vol, 0.06)));
      y += em * 0.6;
      layout.volume = { x: r2(safe), y: r2(y), w: r2(U), h: r2(vEm * 1.25), text: vol, pt: r2(pt(vEm)), tracking: 0.06, lines: 1, dir: 'horizontal', rows: [vol] };
      y += vEm * 1.25;
    }
    if (authorNames.length && p.authors !== 'none') {
      const names = p.authors === 'first' && authorNames.length > 1 ? [authorNames[0]! + ' et al.'] : authorNames;
      // 不能斷開的長單字（例如長姓氏）與署名方式也要放得進可用寬度
      const longA = Math.max(1, ...names.flatMap((n) => n.split(/\s+/)).concat(role ? [role] : []).map((w) => advance(w, 0.02)));
      const aEm = Math.min(clamp(em * 0.5 * aAuthor, mm(AUTHOR_FLOOR), mm(14)), (U * 0.98) / longA);
      if (aEm < mm(AUTHOR_FLOOR) - 1e-6) layout.warnings.push(`書脊作者名有長單字，字級縮到 ${pt(aEm).toFixed(1)} pt`);
      const aLines = names.flatMap((n) => wrapWords(n, U, aEm));
      if (role) { if (inp.roleFirst) aLines.unshift(role); else aLines.push(role); }
      y += Math.max(3, em * 0.9);
      const ah = aLines.length * aEm * 1.3;
      layout.authors = { x: r2(safe), y: r2(y), w: r2(U), h: r2(ah), text: names.join('\n'), pt: r2(pt(aEm)), tracking: 0.02, lines: aLines.length, dir: 'horizontal', rows: names, role, roleFirst: inp.roleFirst };
      y += ah;
    }
    return { layout, over: r2(y - zoneEnd), em };
  }

  // 直排（中日韓直立、西文側轉 90°）：書名字身 em 決定整組比例，二分搜尋放得下的最大 em
  const rows = cols === 2 ? (inp.titleLayout?.strategy === 'custom' ? customTitleRows(title, inp.titleLayout.splitAfter)! : splitTitle(title)) : [title];
  const longest = (trk: number) => Math.max(...rows.map((r) => advance(r, trk)));
  let trk0 = (latin ? 0.02 : 0.12) + aTrk;
  const aTrk2 = latin ? 0.02 : 0.12;
  const sep = latin ? ', ' : '　';
  // 署名方式本身已含「等」（等著、等編）時不再加「等」
  const etAl = latin ? ' et al.' : /^等/.test(role) ? '' : '　等';
  const list = authorNames.length && p.authors !== 'none' ? (p.authors === 'first' && authorNames.length > 1 ? [authorNames[0]! + etAl] : authorNames) : [];
  const roleGap = latin ? ' ' : '　';
  const roleTail = role && list.length ? roleGap + role : '';
  // 責任者署名：使用者選定的簡略署名先套用；自動簡略只在使用者允許時（authors＝first）
  const cs = inp.credits?.settings ?? {};
  const cgroups0 = inp.credits && mode === 'vertical' ? abbreviateGroups(inp.credits.groups, cs.abbreviate) : undefined;
  const cgroups = cgroups0 && p.authors === 'first' ? abbreviateGroups(cgroups0, { mode: 'first' }) : p.authors === 'none' ? undefined : cgroups0;
  const creditMin = mm(cs.minPt ?? Math.min(AUTHOR_FLOOR, pt(U) * 0.9));
  const creditBlock = (aEm0: number, compact: boolean) => {
    if (!cgroups?.length) return undefined;
    const arr = p.arr ?? 'single';
    const attempt = (tight: boolean) => {
      const o = { U, gap: compact ? 0.75 : 1, tight };
      let aEm = aEm0;
      let b = planCreditBlock(cgroups, arr, cs, { ...o, em: aEm });
      // 先調間距（compact、收緊字距），再等比縮小字身到放得下寬度；不低於最小字級。
      // 上下橫排的姓名最多佔可用寬度的 82%（留出左右呼吸），太窄時才用滿可用寬度。
      if (cs.fixedPt === undefined) {
        for (const lim of arr === 'stackH' ? [U * 0.82, U] : [U]) {
          if (b.w <= lim + 1e-6) break;
          const k = lim / b.w;
          if (aEm * k * (cs.nameScale ?? 1) >= creditMin - 1e-6) {
            aEm = aEm * k * 0.999;
            b = planCreditBlock(cgroups, arr, cs, { ...o, em: aEm });
            break;
          }
        }
      }
      return { b, aEm, arr };
    };
    const r = attempt(false);
    return arr === 'stackH' && r.b.w > U + 1e-6 ? attempt(true) : r;
  };
  const plan = (em: number, trk: number, compact: boolean) => {
    const aEm0 = Math.min(Math.max(clamp(em * 0.58, mm(AUTHOR_FLOOR), mm(14)) * aAuthor, mm(Math.min(AUTHOR_FLOOR, pt(U) * 0.9))), U * 0.92);
    // 最小字級是縮放後的姓名字級：姓名比例小於 1 時，未縮放的字身要相應放大
    const cb = creditBlock(cs.fixedPt !== undefined ? mm(cs.fixedPt) : Math.max(aEm0, creditMin / (cs.nameScale ?? 1)), compact);
    const aEm = cb ? cb.aEm : aEm0;
    // 作者每列最多三位（西文兩位），列數受寬度限制
    // 作者平均分到放得下的列數：厚書脊列數多、每列短，作者區越短書名越大；窄書脊只有一列
    const maxCols = Math.max(1, Math.floor(U / (aEm * 1.6)));
    const aRows = chunk(list, Math.max(1, Math.ceil(list.length / maxCols))).map((r) => r.join(sep));
    // The credit engine supplies one shared role. Only a genuine two-name
    // CJK credit, already laid out as two columns, receives a centered suffix.
    // Explicit role-first, rotated/Latin, abbreviated and single-column
    // credits keep their existing layout.
    const centeredRole = mode === 'vertical' && !inp.roleFirst && p.authors === 'all' &&
      list.length === 2 && aRows.length === 2 &&
      list.every(n => [...n].some(isCjkChar) && !isLatinMain(n) && !/[\r\n\u2028\u2029]/u.test(n)) &&
      /^(?!等)[\p{Script=Han}]{1,4}$/u.test(role);
    const aLen = aRows.length ? Math.max(...aRows.map((r, i) => advance(centeredRole ? r : inp.roleFirst ? (i === 0 && roleTail ? role + roleGap : '') + r : r + (i === aRows.length - 1 ? roleTail : ''), aTrk2))) * aEm : 0;
    const roleEm = centeredRole ? aEm * 0.8 : 0;
    const roleLen = centeredRole ? advance(role, aTrk2) * roleEm + 0.6 : 0;
    const roleSpace = centeredRole ? aEm + roleLen : 0;
    // 作者框寬：單列 1.15 em，多列每列 1.6 em（與渲染的行高相同）
    const aW = aRows.length ? (aRows.length === 1 ? aEm * 1.15 : aRows.length * aEm * 1.6) : 0;
    const vEm = vol ? clamp(em * 0.68, mm(7), Math.min(mm(16), U * 0.9)) : 0;
    const vLen = vol ? advance(vol, 0.16) * vEm : 0;
    const gapTA = clamp(em * 1.15, 4, 14) * (compact ? 0.75 : 1);
    const gapTV = clamp(em * 0.7, 3, 10) * (compact ? 0.75 : 1);
    const tLen = longest(trk) * em;
    const total = tLen + 0.6 + (vol ? gapTV + vLen + 0.4 : 0) + (cb ? gapTA + cb.b.h + 0.6 : aRows.length ? gapTA + aLen + 0.6 + roleSpace : 0);
    return { em, aEm, aRows: cb ? [] : aRows, aLen, aW: cb ? cb.b.w : aW, roleEm, roleLen, roleSpace, centeredRole, vEm, vLen, gapTA, gapTV, tLen, total, cb };
  };
  const zone = zoneEnd - topY;
  let compact = false;
  let best = plan(emMax, trk0, compact);
  if (best.total > zone) {
    trk0 = aTrk;
    best = plan(emMax, trk0, compact);
  }
  if (best.total > zone) {
    compact = true;
    best = plan(emMax, trk0, compact);
  }
  if (best.total > zone) {
    let lo = floorEm;
    let hi = emMax;
    if (plan(lo, trk0, compact).total > zone) best = plan(lo, trk0, compact);
    else {
      while (hi - lo > 0.02) {
        const m = (lo + hi) / 2;
        if (plan(m, trk0, compact).total <= zone) lo = m;
        else hi = m;
      }
      best = plan(lo, trk0, compact);
    }
  }
  const { em, aEm, aRows, aLen, aW, roleEm, roleLen, centeredRole, vEm, vLen, gapTA, gapTV, cb } = best;
  // 短書名加大字距（中日韓最多 0.9 em），讓書名佔文字區約三分之一，不顯得孤零零
  let trk = trk0;
  let tLen = best.tLen;
  const spare = zone - best.total;
  if (!latin && spare > 0) {
    const target = Math.min(tLen + spare, zone * 0.34);
    // advance() counts letter spacing on every code point, including the last.
    const n = Math.max(1, ...rows.map((r) => [...r].length));
    if (target > tLen && em > 0) trk = Math.floor(clamp(trk + (target - tLen) / em / n, trk, 0.9) * 100 + 1e-8) / 100;
    tLen = longest(trk) * em;
  }
  // 直排框寬：單列 1.1 em（西文側轉 1.3 em 容納升降部），兩列各 1.2 em（與渲染的行高相同）
  const boxW = Math.min(U, cols === 2 ? 2.45 * em : em * (latin ? 1.3 : 1.1));
  layout.title = { x: r2(cx - boxW / 2), y: r2(topY), w: r2(boxW), h: r2(tLen + 0.6), text: title, pt: r2(pt(em)), tracking: r2(trk), lines: cols, dir: 'vertical', rows };
  let y = topY + tLen + 0.6;
  if (vol) {
    y += gapTV;
    const vw = Math.min(U, vEm * 1.2);
    layout.volume = { x: r2(cx - vw / 2), y: r2(y), w: r2(vw), h: r2(vLen + 0.4), text: vol, pt: r2(pt(vEm)), tracking: 0.16, lines: 1, dir: 'vertical', rows: [vol] };
    y += vLen + 0.4;
  }
  if (cb) {
    y += gapTA;
    const x0 = cx - cb.b.w / 2;
    const y0 = y;
    layout.credits = {
      arrangement: cb.arr, x: r2(x0), y: r2(y0), w: r2(cb.b.w), h: r2(cb.b.h), pt: r2(pt(cb.aEm * (cs.nameScale ?? 1))),
      items: cb.b.items.map((it) => ({ ...it, x: r2(x0 + it.x), y: r2(y0 + it.y), w: r2(it.w), h: r2(it.h), em: r2(it.em) })),
      ...(cs.abbreviate ? { abbreviated: cs.abbreviate.mode } : p.authors === 'first' ? { abbreviated: 'first' as const } : {}),
    };
    y += cb.b.h + 0.6;
    if (pt(cb.aEm * (cs.nameScale ?? 1)) < (cs.minPt ?? AUTHOR_FLOOR) - 0.01) layout.warnings.push(`書脊署名只有 ${pt(cb.aEm * (cs.nameScale ?? 1)).toFixed(1)} pt，低於最小字級`);
  } else if (aRows.length) {
    y += gapTA;
    const w = Math.min(U, aW);
    layout.authors = { x: r2(cx - w / 2), y: r2(y), w: r2(w), h: r2(aLen + 0.6), text: aRows.join('\n'), pt: r2(pt(aEm)), tracking: aTrk2, lines: aRows.length, dir: 'vertical', rows: aRows, role, roleFirst: inp.roleFirst };
    y += aLen + 0.6;
    if (centeredRole) {
      y += aEm;
      const rw = roleEm * 1.15;
      layout.authorRole = { x: r2(cx - rw / 2), y: r2(y), w: r2(rw), h: r2(roleLen), text: role, pt: r2(pt(roleEm)), tracking: aTrk2, lines: 1, dir: 'vertical', rows: [role] };
      y += roleLen;
    }
  }
  const over = Math.max(y - zoneEnd, aW > U + 0.05 ? aW - U : 0);
  return { layout, over: r2(over), em };
}

/** 依厚度與語言選版式。 */
export function chooseMode(inp: Pick<SpineInput, 'S' | 'H' | 'title' | 'lang'>): SpineMode {
  const { S } = inp;
  if (S < 3) return 'blank';
  if (S < 6) return 'minimal';
  // 中日韓書籍的書名只要有中日韓字就直排（西文側轉夾排）；以西文為主的書名才改旋轉或橫排
  const cjkBook = CJK_LANG.test(inp.lang ?? '') && [...inp.title].some(isCjkChar);
  if (cjkBook || !isLatinMain(inp.title)) return 'vertical';
  // 厚書脊、書名的每個字都排得下一行：橫排比側轉更好讀
  const U = S - 2 * spineSafe(S);
  const words = inp.title.trim().split(/\s+/);
  const longW = Math.max(...words.map((w) => advance(w, 0)));
  if (S >= 38 && U / longW >= mm(18) && words.length <= 8) return 'horizontal';
  return 'rotated';
}

const ARR_LABEL: Record<Exclude<SpineArrangement, 'auto'>, string> = { single: '單列直排', stack: '上下單列直排', columns: '左右並列直排', stackH: '上下橫排', matrix: '多列矩陣' };

/** 候選方案與它的取捨（偏好分數越高越好；書名字身大小是主要依據）。 */
const VARIANTS: { p: Partial<Params>; score: number; note?: string }[] = [
  { p: {}, score: 1 },
  { p: { titleCols: 2 }, score: 0.75, note: '書名分兩列' },
  { p: { authors: 'first' }, score: 0.85, note: '作者改為「第一位作者 等」' },
  { p: { titleCols: 2, authors: 'first' }, score: 0.58, note: '書名分兩列，作者改為「第一位作者 等」' },
  { p: { authors: 'none' }, score: 0.3, note: '省略作者' },
];

/**
 * 計算書脊版面。相同輸入一定得到相同結果。
 * 預設只比較單列方案；使用者允許時才比較智能分列，或依指定斷點分列。
 * 都放不下時允許書名縮到可讀下限以下，並在 warnings 說明。
 */
export function computeSpineLayout(input: SpineInput): SpineLayout {
  if (input.credits?.preferLegacy) {
    // 單組署名：原來的作者排法放得下全部姓名就沿用；要省略作者時才改用多人署名排版
    const rest: SpineInput = { ...input };
    delete rest.credits;
    const legacy = computeSpineLayout(rest);
    const names = input.authors.filter((a) => a.trim());
    const shown = (legacy.authors?.rows ?? []).join('\n');
    const dropped = (legacy.mode === 'vertical' || legacy.mode === 'rotated' || legacy.mode === 'horizontal') && names.some((n) => !shown.includes(n));
    if (!dropped) return legacy;
    const credits = { ...input.credits };
    delete credits.preferLegacy;
    return computeSpineLayout({ ...input, credits });
  }
  const S = Math.max(0, input.S);
  const H = Math.max(1, input.H);
  let inp: Inp = { ...input, S, H };
  const mode = chooseMode(inp);
  // 責任者署名只在中日韓直排書脊排成多人版面；西文側轉、橫排書脊每組署名排成一列（沿用作者區塊）
  // 原始署名設定：側轉、橫排書脊改用作者區塊後仍要照它判斷能否省略作者
  const guard = input.credits;
  if (inp.credits && (mode !== 'vertical' || !inp.credits.groups.length)) {
    const groups = abbreviateGroups(inp.credits.groups, inp.credits.settings?.abbreviate);
    const rest: Inp = { ...inp };
    delete rest.credits;
    inp = groups.length ? { ...rest, authors: groups.map((g) => g.text), role: '', roleFirst: false } : rest;
  }
  const credits = inp.credits;
  if (mode === 'blank') {
    return { mode, S, H, safe: spineSafe(S), notes: [], warnings: input.title.trim() ? [`書脊只有 ${S} mm，太薄不印字`] : [] };
  }
  if (mode === 'minimal') {
    // 極窄書脊：書名一列＋中英社名（不放標誌與作者）；社名放不下才只印書名
    const nl: Inp = { ...inp, logo: false };
    let b = build(nl, { ...START, authors: 'none' }, 'minimal');
    let note = `書脊 ${S} mm 較窄，只印書名與中英社名（左右並排）`;
    if (b.over > 0 || b.em < mm(TITLE_FLOOR) - 1e-6) {
      const t = build(nl, { ...START, authors: 'none', enName: false, zhName: false }, 'minimal');
      if (t.over <= 0 || b.over > 0) {
        b = t.over > 0 ? build(nl, { ...START, authors: 'none', enName: false, zhName: false, belowFloor: true }, 'minimal') : t;
        note = `書脊 ${S} mm 太窄，放不下社名，只印書名`;
        if (inp.publisher?.trim() || inp.publisherEn?.trim()) b.layout.warnings.push(note);
      }
    }
    delete b.layout.logo;
    b.layout.notes.push(note);
    if (inp.titleLayout?.strategy === 'custom' && inp.title.trim()) b.layout.warnings.push('書脊太窄，暫以單列排版；自訂分列需要較寬的書脊');
    if (b.over > 0) b.layout.warnings.push('書名在窄書脊上放不下，請使用簡短的書脊書名');
    return b.layout;
  }
  const U = S - 2 * spineSafe(S);
  const title = inp.title.trim();
  const requested = inp.titleLayout?.strategy ?? 'single';
  const count = requested === 'single' ? 0 : titleGraphemes(title).length;
  const splitPossible = mode !== 'horizontal' && U >= mm(TITLE_HARD_MIN) * 2.45 && count > 1;
  const customValid = requested === 'custom' && !!customTitleRows(title, inp.titleLayout?.splitAfter);
  const smartRows = requested === 'smart' && splitPossible ? splitTitle(title) : undefined;
  let strategy: SpineTitleStrategy = requested;
  let strategyWarning = '';
  if (!title) strategy = 'single';
  if (requested === 'custom' && title) {
    if (mode === 'horizontal') strategyWarning = '西文橫排依字詞換行，不使用自訂分列位置';
    else if (!customValid) strategyWarning = '自訂分列位置無效或書名已變更，暫以單列排版，請重新選擇斷點';
    else if (!splitPossible) strategyWarning = '書脊太窄，暫以單列排版；自訂分列需要較寬的書脊';
    if (strategyWarning) strategy = 'single';
  }
  const multi = credits ? credits.groups.some((g) => g.names.length > 1) : guard ? guard.groups.length > 1 || guard.groups.some((g) => g.names.length > 1) : inp.authors.filter((a) => a.trim()).length > 1;
  const cs = guard?.settings ?? {};
  // 責任者署名：不擅自省略作者。改「第一位 等」只在使用者允許自動簡略、且沒有自己選定簡略方式時
  const autoAbbrev = !!cs.allowAutoAbbrev && !cs.abbreviate;
  const variants = VARIANTS.filter((v) => {
    const two = v.p.titleCols === 2;
    if (v.p.authors === 'first' && !multi) return false;
    if (guard?.groups.length && v.p.authors === 'none') return false;
    if (guard?.groups.length && v.p.authors === 'first' && !autoAbbrev) return false;
    if (strategy === 'custom') return two && splitPossible && customValid;
    if (two && (strategy !== 'smart' || !splitPossible || count < 6 || !smartRows?.[0] || !smartRows[1])) return false;
    return true;
  });
  // 責任者署名的排列候選（自動時依書脊寬度偏好；使用者選定時只有一種）
  const arrs = credits ? arrangementCandidates(credits.groups, cs, S) : [{ arr: undefined, pref: 1 }];
  const hasCredit = credits ? credits.groups.length > 0 : inp.authors.some((a) => a.trim());
  let pick: { b: Built; score: number; note?: string; creditPriority?: number } | null = null;
  for (const v of variants) {
    if (v.p.titleCols === 2 && U < mm(TITLE_FLOOR) * 2.45) continue;
    for (const a of arrs) {
      const b = build(inp, { ...START, ...v.p, ...(a.arr ? { arr: a.arr } : {}) }, mode);
      if (b.over > 0) continue;
      // Prefer complete contributor credits whenever the readable layout fits.
      const creditPriority = !hasCredit ? 0 : v.p.authors === 'none' ? 0 : v.p.authors === 'first' ? 1 : 2;
      const score = b.em * v.score * a.pref;
      if (!pick || creditPriority > (pick.creditPriority ?? 0) || (creditPriority === pick.creditPriority && score > pick.score + 1e-6)) {
        const notes = [guard && v.p.authors === 'first' ? '署名依你的設定改為「第一位 等」' : v.note, 'fallback' in a && a.fallback ? `所選的署名排列在 ${S} mm 書脊上放不下，暫用${ARR_LABEL[a.arr!]}` : undefined].filter(Boolean);
        pick = { b, score, note: notes.join('；') || undefined, creditPriority };
      }
    }
  }
  if (!pick) {
    // 都放不下：允許書名縮到可讀下限以下，取放不下最少的方案
    for (const v of variants) {
      for (const a of arrs) {
        const b = build(inp, { ...START, ...v.p, ...(a.arr ? { arr: a.arr } : {}), belowFloor: true }, mode);
        const score = b.over <= 0 ? b.em * v.score * a.pref : -b.over;
        if (!pick || b.over < pick.b.over - 1e-6 || (b.over <= 0 && score > pick.score)) pick = { b, score, note: v.note };
      }
    }
  }
  const layout = pick!.b.layout;
  if (pick!.note) layout.notes.push(strategy === 'custom' ? pick!.note.replace('書名分兩列', '書名依自訂位置分兩列') : pick!.note);
  if (strategyWarning) layout.warnings.push(strategyWarning);
  if (pick!.b.over > 0) layout.warnings.push('書脊文字縮到最小仍放不下，請縮短書脊書名或作者');
  // 完整署名放不下（或低於最小字級）時只提示簡略署名，由使用者決定
  if (guard?.groups.length && !cs.abbreviate && layout.credits?.abbreviated !== 'first' && pick!.creditPriority !== 1 && multi && (pick!.b.over > 0 || layout.warnings.some((w) => w.startsWith('書脊署名只有')))) {
    layout.creditSuggestion = 'abbreviate';
    layout.warnings.push('完整署名在這個書脊上放不下或字太小，可改用簡略署名（例如「第一位作者 等著」）；不會自動省略作者');
  }
  if (layout.title && layout.title.pt < TITLE_FLOOR - 0.01) layout.warnings.push(`書脊書名只有 ${layout.title.pt.toFixed(1)} pt，可能不易閱讀`);
  return layout;
}


/** 所有元素的方框（檢查重疊與越界用）。 */
export function spineBoxes(l: SpineLayout): { id: string; box: SpineBox }[] {
  const out: { id: string; box: SpineBox }[] = [];
  const push = (id: string, b?: SpineBox) => b && out.push({ id, box: b });
  push('title', l.title);
  push('volume', l.volume);
  push('authors', l.authors);
  push('authorRole', l.authorRole);
  push('credits', l.credits);
  push('logo', l.logo);
  push('pressZh', l.pressZh);
  push('pressEn', l.pressEn);
  return out;
}

/** 驗證：元素互不重疊、都在書脊安全區內（測試與印前檢查用）。 */
export function verifySpine(l: SpineLayout, bounds: { top?: number; bottom?: number } = {}): string[] {
  const errs: string[] = [];
  const bs = spineBoxes(l);
  const eps = 0.05;
  for (const { id, box } of bs) {
    if (box.x < l.safe - eps - 0.5 || box.x + box.w > l.S - l.safe + eps + 0.5) errs.push(`${id} 超出左右安全區`);
    if (box.y < (bounds.top ?? 0) - eps || box.y + box.h > (bounds.bottom ?? l.H) + eps) errs.push(`${id} 超出上下界`);
  }
  // 出版社組合內的中英社名本來就並排，不算重疊
  const ok = (a: string, b: string) => (a === 'pressZh' && b === 'pressEn') || (a === 'pressEn' && b === 'pressZh');
  // 署名區塊內的姓名與責任方式互不重疊、都在區塊內
  if (l.credits) {
    const it = l.credits.items;
    for (let i = 0; i < it.length; i++) {
      const a = it[i]!;
      if (a.x < l.credits.x - eps || a.x + a.w > l.credits.x + l.credits.w + eps || a.y < l.credits.y - eps || a.y + a.h > l.credits.y + l.credits.h + eps) errs.push(`署名「${a.text}」超出署名區塊`);
      for (let j = i + 1; j < it.length; j++) {
        const b = it[j]!;
        if (a.x < b.x + b.w - eps && b.x < a.x + a.w - eps && a.y < b.y + b.h - eps && b.y < a.y + a.h - eps) errs.push(`署名「${a.text}」與「${b.text}」重疊`);
      }
    }
  }
  for (let i = 0; i < bs.length; i++) {
    for (let j = i + 1; j < bs.length; j++) {
      const a = bs[i]!;
      const b = bs[j]!;
      if (ok(a.id, b.id)) continue;
      const ov = a.box.x < b.box.x + b.box.w - eps && b.box.x < a.box.x + a.box.w - eps && a.box.y < b.box.y + b.box.h - eps && b.box.y < a.box.y + a.box.h - eps;
      if (ov) errs.push(`${a.id} 與 ${b.id} 重疊`);
    }
  }
  return errs;
}
