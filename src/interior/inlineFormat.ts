import { FONT_LIBRARY, libraryFont } from '../core/fontLibrary';
import { readHtmlEmphasis, readMarkdownEmphasis, type EmphasisFlag } from './inlineDelimiters';

export interface InlineFormat { font?: string; size?: number; color?: string; underline?: boolean; strike?: boolean }

export const INLINE_FONTS = FONT_LIBRARY.filter(f => f.uses.includes('body') && !f.fallbackOnly);
export function inlineFont(id: string | undefined) {
  const font = libraryFont(id);
  return font && INLINE_FONTS.includes(font) ? font : undefined;
}
export function inlineFontStack(id: string | undefined): string | undefined {
  const font = inlineFont(id);
  if (!font) return undefined;
  const base = font.base === 'serif' ? 'Serif' : 'Sans';
  const preferred = font.scripts.map(s => ({hant:'TC',hans:'SC',ko:'KR',ja:'JP'} as Partial<Record<string,string>>)[s]).filter((s): s is string => !!s);
  const fallback = [...new Set([...preferred, 'TC', 'SC', 'KR', 'JP'])];
  return ['"' + font.family + '"', ...fallback.map(s => '"Noto ' + base + ' ' + s + '"'), font.base === 'serif' ? 'serif' : 'sans-serif'].join(', ');
}
export function readInlineFormat(value: string): InlineFormat {
  const f: InlineFormat = {};
  for (const item of value.split(';')) {
    const [key, val, extra] = item.split('=');
    if (!val || extra !== undefined) continue;
    if (key === 'font' && inlineFont(val)) f.font = val;
    if (key === 'size' && /^\d{1,2}(?:\.\d)?$/.test(val) && Number(val) >= 6 && Number(val) <= 72) f.size = Number(val);
    if (key === 'color' && /^#[0-9a-f]{6}$/i.test(val)) f.color = val.toLowerCase();
    if (key === 'underline' && val === '1') f.underline = true;
    if (key === 'strike' && val === '1') f.strike = true;
  }
  return f;
}
export function writeInlineFormat(f: InlineFormat): string {
  const value = [f.font && 'font=' + f.font, f.size && 'size=' + f.size, f.color && 'color=' + f.color, f.underline && 'underline=1', f.strike && 'strike=1'].filter(Boolean).join(';');
  const safe = readInlineFormat(value);
  return [safe.font && 'font=' + safe.font, safe.size && 'size=' + safe.size, safe.color && 'color=' + safe.color, safe.underline && 'underline=1', safe.strike && 'strike=1'].filter(Boolean).join(';');
}
export const FORMAT_OPEN = /^<span data-psg-format="([^"<>\r\n]*)">/;
const CLOSE = '</span>';
/** Only consume our allowlisted extension. Count nested wrappers, and leave
 * unrelated markup and malformed source on the existing parser path. */
export function readFormatSpan(source: string): { inner: string; format: InlineFormat; length: number; openLength: number } | undefined {
  const m = FORMAT_OPEN.exec(source);
  if (!m) return undefined;
  const format = readInlineFormat(m[1]!);
  if (!Object.keys(format).length || writeInlineFormat(format) !== m[1]) return undefined;
  const tags = /<span\b[^>]*>|<\/span>/g;
  tags.lastIndex = m[0].length;
  let depth = 1;
  for (let tag = tags.exec(source); tag; tag = tags.exec(source)) {
    if (tag[0] === CLOSE) {
      if (--depth === 0) return { inner: source.slice(m[0].length, tag.index), format, length: tags.lastIndex, openLength: m[0].length };
    } else depth++;
  }
  return undefined;
}
export function formatSpan(text: string, format: InlineFormat): string {
  const value = writeInlineFormat(format);
  return value ? '<span data-psg-format="' + value + '">' + text + CLOSE : text;
}
/** IDs in manuscript extension markup, for the same font preloading used by pagination. */
export function inlineFontFamilies(source: string): string[] {
  const families = new Set<string>();
  for (const m of source.matchAll(/<span data-psg-format="([^"<>\r\n]*)">/g)) {
    const font = inlineFont(readInlineFormat(m[1]!).font);
    if (font) families.add(font.family);
  }
  return [...families];
}

export type FormatCommand = 'span' | 'bold' | 'italic' | 'sup' | 'sub' | 'clear';
type SelectionEdit = { text: string; start: number; end: number };

/** Only work on plain prose or complete supported inline wrappers. A partial
 * selection intersecting Markdown structure is rejected, never reinterpreted. */
type Wrapper = {inner:string; length:number};
/** Read one complete known wrapper at a source boundary. */
function inlineWrapper(text: string, offset = 0): Wrapper | undefined {
  const rest = text.slice(offset);
  return readFormatSpan(rest) ?? readHtmlEmphasis(rest) ?? readMarkdownEmphasis(text,offset);
}
/** Tokenize only known text and complete inline wrappers. Unsupported
 * structure, or a range cutting through a wrapper, cannot be modified. */
function safeInline(text: string, depth = 0): boolean {
  if (depth > 64) return false;
  let i = 0;
  while (i < text.length) {
    const plain = /^[^<>\x60*_[\]{}|\\^~$]+/.exec(text.slice(i));
    if (plain) { i += plain[0].length; continue; }
    const wrapper = inlineWrapper(text,i);
    if (!wrapper || !safeInline(wrapper.inner,depth+1)) return false;
    i += wrapper.length;
  }
  return true;
}
function clearInline(text: string): string {
  let out = '', i = 0;
  while (i < text.length) {
    const plain = /^[^<>\x60*_[\]{}|\\^~$]+/.exec(text.slice(i));
    if (plain) { out += plain[0]; i += plain[0].length; continue; }
    const wrapper = inlineWrapper(text,i);
    if (!wrapper) return text;
    out += clearInline(wrapper.inner);
    i += wrapper.length;
  }
  return out;
}
/** Determine whether every visible selected character already carries a
 * decoration, including inherited span flags and Markdown/HTML emphasis. */
function allDecorated(text: string, flag: 'underline' | 'strike', inherited = false): boolean {
  for (let i = 0; i < text.length;) {
    const plain = /^[^<>\x60*_[\]{}|\\^~$]+/.exec(text.slice(i));
    if (plain) {
      if (plain[0].trim() && !inherited) return false;
      i += plain[0].length;
      continue;
    }
    const span = readFormatSpan(text.slice(i));
    const emphasis = span ? undefined : readHtmlEmphasis(text.slice(i)) ?? readMarkdownEmphasis(text,i);
    const wrapper = span ?? emphasis;
    if (!wrapper || !allDecorated(wrapper.inner,flag,inherited || !!span?.format[flag] || emphasis?.flag === flag)) return false;
    i += wrapper.length;
  }
  return true;
}

const EMPHASIS_TAG: Record<EmphasisFlag,string> = {b:'b',i:'i',sup:'sup',sub:'sub',underline:'u',strike:'s'};
/** Remove only properties targeted by the new command, even from nested
 * wrappers. Retain unrelated properties and emphasis; do not add a competing
 * outer value that would be overridden by an inner span. */
function stripProperties(text: string, target: InlineFormat): string {
  let out = '';
  for (let i = 0; i < text.length;) {
    const plain = /^[^<>\x60*_[\]{}|\\^~$]+/.exec(text.slice(i));
    if (plain) { out += plain[0]; i += plain[0].length; continue; }
    const span = readFormatSpan(text.slice(i));
    if (span) {
      const next = {...span.format};
      for (const key of Object.keys(target) as (keyof InlineFormat)[]) delete next[key];
      const inner = stripProperties(span.inner,target);
      out += formatSpan(inner,next);
      i += span.length;
      continue;
    }
    const emphasis = readHtmlEmphasis(text.slice(i)) ?? readMarkdownEmphasis(text,i);
    if (!emphasis) return text; // safeInline already rejected ambiguous input
    const inner = stripProperties(emphasis.inner,target);
    if ((emphasis.flag === 'underline' && target.underline) || (emphasis.flag === 'strike' && target.strike)) out += inner;
    else if (inner === emphasis.inner) out += text.slice(i,i+emphasis.length);
    else {
      const tag = EMPHASIS_TAG[emphasis.flag];
      out += '<'+tag+'>'+inner+'</'+tag+'>';
    }
    i += emphasis.length;
  }
  return out;
}

function applyLine(text: string, kind: FormatCommand, format: InlineFormat, before: string, after: string): string {
  if (!text.trim()) return text;
  const leading = /^\s*/.exec(text)![0], trailing = /\s*$/.exec(text)![0];
  const core = text.slice(leading.length, text.length - trailing.length);
  if (kind === 'clear') return leading + clearInline(core) + trailing;
  if (kind === 'span') {
    const target = readInlineFormat(writeInlineFormat(format));
    if (!Object.keys(target).length) return text;
    const next = {...target};
    if (target.underline && allDecorated(core,'underline')) delete next.underline;
    if (target.strike && allDecorated(core,'strike')) delete next.strike;
    const stripped = stripProperties(core,target);
    // Merge a single retained outer span to keep canonical, compact source.
    const own = readFormatSpan(stripped);
    if (own?.length === stripped.length) return leading + formatSpan(own.inner,{...own.format,...next}) + trailing;
    return leading + formatSpan(stripped,next) + trailing;
  }
  const markers = {bold:['**','**'],italic:['*','*'],sup:['<sup>','</sup>'],sub:['<sub>','</sub>']}[kind];
  const tags = {bold:['<b>','</b>'],italic:['<i>','</i>'],sup:['<sup>','</sup>'],sub:['<sub>','</sub>']}[kind];
  const wrap = inlineWrapper(core);
  for (const [open,close] of [markers,tags]) {
    if (wrap?.length === core.length && core.startsWith(open!) && core.endsWith(close!) &&
        !(kind === 'italic' && core.startsWith('**') && open === '*')) return leading + wrap.inner + trailing;
  }
  // Avoid ambiguous *** nesting in Markdown. Existing emphasis is kept.
  const adjacent = (!leading && /[*_]$/.test(before)) || (!trailing && /^[*_]/.test(after));
  const [open,close] = adjacent || /[*_<>]/.test(core) ? tags : markers;
  return leading + open + core + close + trailing;
}
/** Handles multi-paragraph selection in one source transaction. Newlines,
 * blank lines, structural prefixes and unselected text are never rewritten.
 * Complex syntax is deliberately not edited by this source-mode command. */
export function editInlineSelection(source: string, start: number, end: number, kind: FormatCommand, format: InlineFormat = {}): SelectionEdit | undefined {
  if (start >= end || start < 0 || end > source.length) return undefined;
  const selected = source.slice(start, end);
  if (!selected.trim()) return undefined;
  const lineStart = start === 0 ? 0 : source.lastIndexOf('\n', start - 1) + 1;
  const nextBreak = source.indexOf('\n', end);
  const lineEnd = nextBreak < 0 ? source.length : nextBreak;
  // Fenced code and directives can contain plain-looking lines. Refuse edits
  // inside an open fence; preserve these blocks until semantic editing exists.
  let fence = '', comment = false, front = false, directives = 0;
  for (const [index,line] of source.slice(0, lineStart).split('\n').entries()) {
    const t = line.trim();
    if (index === 0 && t === '---') { front = true; continue; }
    if (front) { if (t === '---' || t === '...') front = false; continue; }
    if (comment) { if (t.includes('-->')) comment = false; continue; }
    if (!fence && t.startsWith('<!--')) { comment = !t.includes('-->'); continue; }
    const m = /^(\x60{3,}|~{3,}|\$\$)/.exec(t);
    if (m) {
      const mark = m[1]!;
      if (!fence) { if (mark !== '$$' || !t.slice(2).includes('$$')) fence = mark; }
      else if (mark[0] === fence[0] && mark.length >= fence.length) fence = '';
      continue;
    }
    if (!fence && /^:{3,}/.test(t)) directives = /^:{3,}$/.test(t) ? Math.max(0,directives-1) : directives+1;
  }
  if (fence || comment || front || directives) return undefined;
  const lines = source.slice(lineStart, lineEnd).split('\n');
  const result: string[] = [];
  let offset = lineStart;
  let changed = false;
  for (const line of lines) {
    const from = Math.max(0, start - offset), to = Math.min(line.length, end - offset);
    if (from >= to) { offset += line.length + 1; continue; }
    const before = line.slice(0, from), part = line.slice(from, to), after = line.slice(to);
    // Never modify a heading/list/table/footnote/HTML/code structural line.
    if (/^\s*(?:#{1,6}\s|>|[-+*]\s|\d+[.)]\s|!\[|\[\^|:::|---|===|\$\$|<!--| {4}|\t)/.test(line)) return undefined;
    // Check original line context as well as the three fragments. Otherwise
    // a selected _b_ inside a_b_c would look like a valid standalone wrapper.
    if (!safeInline(line) || !safeInline(part) || !safeInline(before) || !safeInline(after)) return undefined;
    const next = applyLine(part, kind, format, before, after);
    // Setext markers can currently be literal at the start of a chapter but
    // become structural if a preceding paragraph is added later. Do not
    // expose such latent block syntax by stripping a formatting wrapper.
    const rebuilt = before + next + after;
    if (rebuilt !== line && /^\s*(?:=+|-+)\s*$/.test(rebuilt)) return undefined;
    result.push(next);
    changed ||= next !== part;
    offset += line.length + 1;
  }
  if (!changed) return undefined;
  // Rebuild the selection from original line fragments, including empty
  // segments at the boundaries and any blank paragraphs.
  let index = 0;
  const replacement = selected.split('\n').map(line => line.length ? result[index++] ?? line : '').join('\n');
  return {text: source.slice(0, start) + replacement + source.slice(end), start, end: start + replacement.length};
}
