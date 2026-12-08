import { FONT_LIBRARY, libraryFont } from '../core/fontLibrary';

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
