/** EPUB font assets are collected from the app's own installed font library,
 * not from the network's Google Fonts service or arbitrary CSS supplied by a manuscript.
 * Keep license notices with the embedded slices. */
import { libraryFontByFamily } from '../core/fontLibrary';
import { ensureFamilies } from '../core/fontLoader';
import { parseUnicodeRange, unquote } from '../core/fonts';

export interface EpubFontAsset {
  name: string;
  bytes: Uint8Array;
  css: string;
}
export interface EpubFontBundle {
  assets: EpubFontAsset[];
  licenses: { name: string; text: string }[];
  warnings: string[];
}
export type EpubFontCollector = (chapters: string[]) => Promise<EpubFontBundle>;

const licenseFiles = import.meta.glob<string>([
  '/node_modules/@fontsource/*/LICENSE',
  '/node_modules/@fontsource-variable/*/LICENSE',
], { query: '?raw', import: 'default', exhaustive: true });

/** Browser-only collector. The EPUB builder accepts an explicit collector so
 * headless callers do not silently depend on CSSOM or fetch. */
export async function collectEpubFonts(chapters: string[]): Promise<EpubFontBundle> {
  const bundle: EpubFontBundle = {assets:[],licenses:[],warnings:[]};
  const requests = new Map<string,Set<number>>();
  const parser = new DOMParser();
  for (const html of chapters) {
    const doc = parser.parseFromString(html,'text/html');
    for (const element of doc.querySelectorAll<HTMLElement>('.ip-inline-format')) {
      const primary = unquote(element.style.fontFamily.split(',')[0] ?? '');
      if (!primary || !libraryFontByFamily(primary)) continue;
      const set = requests.get(primary) ?? new Set<number>();
      for (const ch of element.textContent ?? '') set.add(ch.codePointAt(0)!);
      requests.set(primary,set);
    }
  }
  if (!requests.size) return bundle;
  await import('../styles/fonts.css');
  await ensureFamilies([...requests.keys()]);
  const permitted = new Set<string>();
  for (const family of requests.keys()) {
    const font = libraryFontByFamily(family);
    const pkg = font?.pkg;
    if (!font || !pkg || font.license.id !== 'OFL-1.1' || !font.license.redistribute) {
      bundle.warnings.push('EPUB 字體未內嵌（未確認再分發條件）：' + family);
      continue;
    }
    const key = '/node_modules/' + (pkg.startsWith('@') ? pkg : '@fontsource/' + pkg) + '/LICENSE';
    const read = licenseFiles[key];
    let notice = '';
    try { notice = read ? await read() : ''; } catch { /* report below */ }
    if (!notice || !/SIL OPEN FONT LICENSE/i.test(notice)) {
      bundle.warnings.push('EPUB 字體未內嵌（缺少完整授權檔）：' + family);
      continue;
    }
    permitted.add(family);
    bundle.licenses.push({name:font.id + '.txt',text:notice});
  }
  const sheets = [...document.styleSheets];
  const visited = new Set<CSSStyleSheet>();
  const files = new Map<string,Promise<Uint8Array>>();
  const seen = new Set<string>();
  const matched = new Set<string>();
  for (const sheet of sheets) {
    if (visited.has(sheet)) continue;
    visited.add(sheet);
    let rules: CSSRuleList;
    try { rules = sheet.cssRules; } catch { continue; }
    for (const rule of rules) {
      if (rule instanceof CSSImportRule && rule.styleSheet) { sheets.push(rule.styleSheet); continue; }
      if (!(rule instanceof CSSFontFaceRule)) continue;
      const style = rule.style;
      const family = unquote(style.getPropertyValue('font-family'));
      if (!permitted.has(family)) continue;
      const range = style.getPropertyValue('unicode-range');
      const ranges = parseUnicodeRange(range);
      if (![...(requests.get(family) ?? [])].some(cp => ranges.some(([a,b]) => cp >= a && cp <= b))) continue;
      const src = /url\(\s*["']?([^"')]+)["']?\s*\)/.exec(style.getPropertyValue('src'));
      if (!src) continue;
      const url = new URL(src[1]!,sheet.href ?? location.href);
      if (url.origin !== location.origin || !/\.woff2$/i.test(url.pathname)) continue;
      const weight = style.getPropertyValue('font-weight') || '400';
      const kind = style.getPropertyValue('font-style') || 'normal';
      const descriptor = [family,weight,kind,range,url.href].join('|');
      if (seen.has(descriptor)) continue;
      seen.add(descriptor);
      let pending = files.get(url.href);
      if (!pending) {
        pending = fetch(url.href).then(async r => {
          if (!r.ok) throw new Error('EPUB 字體資源下載失敗：' + family);
          const bytes = new Uint8Array(await r.arrayBuffer());
          if (String.fromCharCode(...bytes.slice(0,4)) !== 'wOF2') throw new Error('EPUB 字體資源格式不符：' + family);
          return bytes;
        });
        files.set(url.href,pending);
      }
      const bytes = await pending;
      const name = 'fonts/inline-' + (bundle.assets.length + 1) + '.woff2';
      // All descriptors come from same-origin application CSS, not the manuscript.
      const css = '@font-face{font-family:"' + family + '";font-weight:' + weight + ';font-style:' + kind + ';src:url("' + name + '") format("woff2");' + (range ? 'unicode-range:' + range + ';' : '') + '}';
      bundle.assets.push({name,bytes,css});
      matched.add(family);
    }
  }
  for (const family of permitted) if (!matched.has(family)) bundle.warnings.push('EPUB 字體未內嵌（未找到適用字體切片）：' + family);
  return bundle;
}
