/**
 * 原文與排版結果的差異：把稿件原文與排版引擎實際要印的文字逐段比對，分成
 * - 文字變更（字被改了）、標點變更（標點、引號、符號被改了）：都算「內容變更」，文獻再版不允許；
 * - 純排版差異（只差空白、段首縮排）；
 * - 自動編號（章名前加的章號、小標前加的編號）：原文沒有、排版加上去的字。
 * 稿件本身永遠不改；這裡只是讓出版者看清楚排版會動到哪些字。
 */
import type { Chapter, InteriorLayout } from '../core/types';
import { splitOwnNumber } from '../core/interior';
import { fixParsed, isVertical, prepareChapter } from './engine';
import { parseChapter, runsText, type ParsedChapter, type Run } from './markdown';
import { runsHTML } from './render';

export type HunkKind = 'text' | 'punct' | 'layout';
export interface SourceHunk {
  kind: HunkKind;
  /** 在哪一段（章名、第 3 段、注釋 2…） */
  where: string;
  before: string;
  after: string;
  /** 前後文（以改動後的文字呈現） */
  context: string;
}
export interface SourceDiff {
  chapter: string;
  title: string;
  /** 內容變更處數（文字＋標點） */
  content: number;
  /** 純排版差異處數 */
  layout: number;
  /** 排版自動加上的編號 */
  numbering: string[];
  hunks: SourceHunk[];
}

/** 一章所有會印出的文字段，依固定次序列出（原文與整理後的結構相同，可以逐段對照）。 */
interface Segment { where: string; text: string; runs?: Run[] }
function segments(p: ParsedChapter): Segment[] {
  const out: Segment[] = [];
  const add = (where: string, runs: Run[] | null | undefined) => { if (runs) out.push({ where, text: runs.map((r) => r.br ? '\n' : runsText([r])).join(''), runs }); };
  add('章名', p.title);
  let para = 0;
  p.blocks.forEach((b) => {
    if (b.type === 'para') { para++; if (b.box?.title) add(`第 ${para} 段框題`, b.box.title); if (b.role === 'blank') out.push({ where: `第 ${para} 段空行`, text: b.runs.map((r) => r.t).join('') + '\n' }); else add(`第 ${para} 段`, b.runs); }
    else if (b.type === 'heading') add(`小標「${runsText(b.runs).slice(0, 12)}」`, b.runs);
    else if (b.type === 'parallel') { add('對照原文', b.left); add('對照譯文', b.right); }
    else if (b.type === 'figure') { add('圖說', b.caption); b.record?.rows.forEach(([k, v]) => { add('圖版記錄', k); add('圖版記錄', v); }); }
    else if (b.type === 'diagram') add('圖說', b.caption);
    else if (b.type === 'table') { add('表題', b.caption); b.head?.forEach((c) => add('表頭', c)); b.rows.forEach((r) => r.forEach((c) => add('表格', c))); b.note?.forEach((n) => add('表注', n)); }
    else if (b.type === 'code') out.push({ where: '程式碼', text: b.lines.join('\n') });
  });
  for (const [id, runs] of p.notes) add(`注釋 ${id}`, runs);
  return out;
}

export function textSegments(p: ParsedChapter): { where: string; text: string }[] {
  return segments(p).map(({ where, text }) => ({ where, text }));
}

/** Reconstruct text from the HTML that the renderer will use.  A br is an
 * authored line break; the visual CJK spacing spans contain no characters. */
export function renderedText(html: string): string {
  const root = document.createElement('div');
  root.innerHTML = html;
  const read = (node: Node): string => node.nodeType === Node.TEXT_NODE ? node.textContent ?? ''
    : node.nodeName === 'BR' ? '\n' : Array.from(node.childNodes, read).join('');
  return read(root);
}

type Op = { t: '=' | '-' | '+'; c: string };
/** Myers 差異（逐字，以 code point 計）；超過上限時退回成「整段替換」。 */
export function diffChars(a: string, b: string, maxD = 2000): Op[] {
  const A = [...a];
  const B = [...b];
  let s = 0;
  while (s < A.length && s < B.length && A[s] === B[s]) s++;
  let ea = A.length;
  let eb = B.length;
  while (ea > s && eb > s && A[ea - 1] === B[eb - 1]) { ea--; eb--; }
  const head: Op[] = A.slice(0, s).map((c) => ({ t: '=', c }));
  const tail: Op[] = A.slice(ea).map((c) => ({ t: '=', c }));
  const x = A.slice(s, ea);
  const y = B.slice(s, eb);
  const n = x.length;
  const m = y.length;
  if (!n || !m) return [...head, ...x.map((c): Op => ({ t: '-', c })), ...y.map((c): Op => ({ t: '+', c })), ...tail];
  const max = Math.min(n + m, maxD);
  const off = max + 1;
  const v = new Int32Array(2 * max + 3);
  const trace: Int32Array[] = [];
  let found = -1;
  for (let d = 0; d <= max && found < 0; d++) {
    trace.push(v.slice());
    for (let k = -d; k <= d; k += 2) {
      let i = k === -d || (k !== d && v[off + k - 1]! < v[off + k + 1]!) ? v[off + k + 1]! : v[off + k - 1]! + 1;
      let j = i - k;
      while (i < n && j < m && x[i] === y[j]) { i++; j++; }
      v[off + k] = i;
      if (i >= n && j >= m) { found = d; break; }
    }
  }
  if (found < 0) return [...head, ...x.map((c): Op => ({ t: '-', c })), ...y.map((c): Op => ({ t: '+', c })), ...tail];
  const mid: Op[] = [];
  let i = n;
  let j = m;
  for (let d = found; d > 0; d--) {
    const vv = trace[d]!;
    const k = i - j;
    const prevK = k === -d || (k !== d && vv[off + k - 1]! < vv[off + k + 1]!) ? k + 1 : k - 1;
    const pi = vv[off + prevK]!;
    const pj = pi - prevK;
    while (i > pi && j > pj) { mid.push({ t: '=', c: x[--i]! }); j--; }
    if (i === pi) mid.push({ t: '+', c: y[--j]! });
    else mid.push({ t: '-', c: x[--i]! });
  }
  while (i > 0 && j > 0) { mid.push({ t: '=', c: x[--i]! }); j--; }
  return [...head, ...mid.reverse(), ...tail];
}

const SPACE_ONLY = /^[\p{White_Space}\u200b\u2060\ufeff]*$/u;
const LETTER = /[\p{L}\p{N}]/u;

/** 把連續的改動合成一處，分類為文字、標點或純排版差異。 */
export function hunksOf(before: string, after: string, where: string): SourceHunk[] {
  if (before === after) return [];
  const ops = diffChars(before, after);
  const out: SourceHunk[] = [];
  let k = 0;
  let pos = 0; // 改動後文字的位置
  const afterChars = [...after];
  while (k < ops.length) {
    if (ops[k]!.t === '=') { pos++; k++; continue; }
    let del = '';
    let ins = '';
    const start = pos;
    while (k < ops.length && ops[k]!.t !== '=') {
      if (ops[k]!.t === '-') del += ops[k]!.c;
      else { ins += ops[k]!.c; pos++; }
      k++;
    }
    const changed = del + ins;
    const kind: HunkKind = SPACE_ONLY.test(changed) ? 'layout' : LETTER.test(changed) ? 'text' : 'punct';
    out.push({ kind, where, before: del, after: ins, context: afterChars.slice(Math.max(0, start - 8), pos + 8).join('') });
  }
  return out;
}

/** Independently check ordinary manuscript lines before parsing against the
 * parsed content. Syntax-rich regions have their own semantics and are left
 * to the cleanup/render comparison instead of guessing what should print. */
export function auditPlainSource(md: string, parsed: ParsedChapter): SourceHunk[] {
  const normal = md.replace(/\r\n?/g, '\n');
  const lines = normal.split('\n');
  const printed = textSegments(parsed).flatMap((s) => s.text.split('\n'));
  const exact = new Set(printed);
  const unspaced = (s: string) => s.replace(/[\p{White_Space}\u200b\u2060\ufeff]/gu, '');
  const similar = new Map(printed.map((s) => [unspaced(s), s]));
  const letters = (s: string) => unspaced(s).replace(/[\p{P}\p{S}]/gu, '');
  const similarLetters = new Map(printed.map((s) => [letters(s), s]));
  const out: SourceHunk[] = [];
  let front = /^\uFEFF?---[ \t]*\n[\s\S]*?\n(?:---|\.\.\.)[ \t]*(?:\n|$)/.test(normal);
  let fence = false;
  let directive = false;
  let math = false;
  let comment = false;
  let note = false;
  for (let i = 0; i < lines.length; i++) {
    const line = lines[i]!;
    if (front) { if (i > 0 && /^(?:---|\.\.\.)[ \t]*$/.test(line)) front = false; continue; }
    if (comment) { if (line.includes('-->')) comment = false; continue; }
    if (/^[ \t]*<!--/.test(line)) { comment = !line.includes('-->'); continue; }
    if (/^[ \t]*(```|~~~)/.test(line)) { fence = !fence; continue; }
    if (fence) continue;
    if (/^[ \t]*\$\$/.test(line)) { if (!/^[ \t]*\$\$.*\$\$[ \t]*$/.test(line)) math = !math; continue; }
    if (math) continue;
    if (/^[ \t]*:::/.test(line)) { directive = !/^[ \t]*:::[ \t]*$/.test(line); continue; }
    if (directive) continue;
    if (/^[ \t]*\[\^[^\]]+\]:/.test(line)) { note = true; continue; }
    if (note && /^(?: {2,}|\t)/.test(line)) continue;
    note = false;
    if (!line.trim() || /^[ \t]*(?:#{1,6}[ \t]|>|[-+*][ \t]|\d{1,3}[.)][ \t]|[-=_]{3,}[ \t]*$)/.test(line)) continue;
    if (/[`*_[\]{}<>|\\^~$]/.test(line)) continue;
    if (!exact.has(line)) {
      out.push(...hunksOf(line, similar.get(unspaced(line)) ?? similarLetters.get(letters(line)) ?? '', `原稿第 ${i + 1} 行（解析）`));
    }
  }
  return out;
}

/**
 * 比對一章：原文（稿件解析結果）對排版要印的文字（照版式整理後）。
 * number：本章章序（自動章號用）；不給時不檢查章號。
 */
export function sourceDiff(ch: Pick<Chapter, 'id' | 'md' | 'kind' | 'role' | 'volume'>, layout: InteriorLayout, number = 0): SourceDiff {
  const raw = parseChapter(ch.md);
  const fixed = parseChapter(ch.md);
  fixParsed(fixed, layout);
  const a = textSegments(raw);
  const b = textSegments(fixed);
  const hunks: SourceHunk[] = auditPlainSource(ch.md, raw);
  for (let i = 0; i < Math.max(a.length, b.length); i++) hunks.push(...hunksOf(a[i]?.text ?? '', b[i]?.text ?? '', a[i]?.where ?? b[i]?.where ?? ''));
  // Inspect the renderer as well as the cleanup stage. Markup with formulae,
  // annotations or generated references has its own semantics and is not
  // compared as plain text here.
  if (typeof document !== 'undefined') for (const segment of segments(fixed)) {
    if (!segment.runs || segment.runs.some((r) => r.fn || r.ix || r.math !== undefined || r.wari !== undefined || r.ruby !== undefined)) continue;
    const rendered = renderedText(runsHTML(segment.runs, undefined, isVertical(layout), { paren: false, space: layout.autospace }));
    hunks.push(...hunksOf(segment.text, rendered, `${segment.where}（輸出）`));
  }
  const numbering: string[] = [];
  const prepared = prepareChapter({ ...ch, kindManual: true } as Chapter, number, layout, []);
  if (prepared.label && !splitOwnNumber(raw.titleText)) numbering.push(`章名前加「${prepared.label}」`);
  const rawHeads = raw.blocks.flatMap((x) => (x.type === 'heading' ? [runsText(x.runs).trim()] : []));
  let h = 0;
  for (const x of prepared.blocks) {
    if (x.type !== 'heading') continue;
    const src = rawHeads[h++] ?? '';
    if (x.num && !src.startsWith(x.num.trim())) numbering.push(`小標「${src.slice(0, 12)}」前加「${x.num.trim()}」`);
  }
  const content = hunks.filter((x) => x.kind !== 'layout').length;
  return { chapter: ch.id, title: raw.titleText || '未命名章節', content, layout: hunks.length - content, numbering, hunks };
}
