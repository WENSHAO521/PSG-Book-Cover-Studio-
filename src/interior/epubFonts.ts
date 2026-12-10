/** EPUB font assets are collected from the app's own installed font library,
 * not from the network's Google Fonts service or arbitrary CSS supplied by a manuscript.
 * Keep license notices with the embedded slices. */
import { libraryFontByFamily } from '../core/fontLibrary';
import { ensureFamilies } from '../core/fontLoader';
import { parseUnicodeRange, unquote } from '../core/fonts';
import { onlineIdFromFamily } from '../core/onlineFontIdentity';
import { collectPinnedEpubFonts } from './epubPinnedFonts';
import type {FontSourceEvidence} from './epubFontProvenance';
import {collectEpubFontPlanRequests,type EpubFontPlan} from './epubFontPlan';

export interface EpubFontAsset {
  name: string;
  bytes: Uint8Array;
  css: string;
  /** Collector-side review evidence; legacy callers may omit it. */
  sources?: FontSourceEvidence[];
}
export interface EpubFontBundle {
  assets: EpubFontAsset[];
  licenses: { name: string; text: string }[];
  warnings: string[];
}
export interface EpubFontRoles { body: string[]; heading: string[]; fixed?: boolean; }
export type EpubFontOptions = EpubFontPlan & Partial<EpubFontRoles>;
export type EpubFontCollector = (chapters: string[], options?: EpubFontOptions) => Promise<EpubFontBundle>;

// Latin-only aliases use the same licensed source binaries as their parent face.
function licensedFamily(family: string) {
  const base = family === 'QJ Latin Serif' ? 'Noto Serif' : family === 'QJ Latin Sans' ? 'Noto Sans' : family.replace(/^QJ Latin /, '');
  return libraryFontByFamily(base);
}

const licenseFiles = import.meta.glob<string>([
  '/node_modules/@fontsource/*/LICENSE',
  '/node_modules/@fontsource-variable/*/LICENSE',
], { query: '?raw', import: 'default', exhaustive: true });

const officialChironNotices = import.meta.glob<string>([
  '/docs/third-party-notices/chiron-hei-hk-official-OFL-review.md',
  '/docs/third-party-notices/chiron-sung-hk-official-OFL-review.md',
], {query:'?raw',import:'default'});

/** Known specialized roles in the shared fixed-page CSS. A nearest explicit
 * inline override wins, except the dedicated title-page slot which is !important.
 * These are conservative resource requests, not a computed glyph-coverage audit. */
export function fixedTextFontStack(parent:Element,roles:EpubFontRoles):string[] {
  const root=parent.closest<HTMLElement>('.ip-book');
  const read=(name:string,fallback:string[])=>{
    const value=root?.style.getPropertyValue('--f-'+name).trim();
    return value&&value!=='inherit'?value.split(','):fallback;
  };
  if(parent.closest('.kind-title .ip-body')&&root?.classList.contains('has-f-titlepage'))return read('titlepage',roles.heading);
  if(parent.closest('.kind-colophon .ip-body')&&root?.classList.contains('has-f-colophon'))return read('colophon',roles.body);
  for(let el:Element|null=parent;el&&el!==root;el=el.parentElement){
    if(el.classList.contains('ip-inline-format')){
      const family=(el as HTMLElement).style.fontFamily;
      if(family)return family.split(',');
    }
    if(el.matches('.ip-fnref,.ip-h4,.ip-box-plan-text.is-src-note'))return read('body',roles.body);
    if(el.matches('.ip-pa'))return read('paren',roles.body);
    if(el.matches('.ip-lq'))return read('lq',roles.body);
    if(el.matches('code,.ip-code'))return read('mono',roles.body);
    if(el.matches('.cp,.cp-lang')){
      const tc=el.closest('[lang]')?.getAttribute('lang')==='zh-Hant';
      return ['QJ Latin Serif',tc?'Noto Serif TC':'Noto Serif SC',tc?'Noto Serif SC':'Noto Serif TC','serif'];
    }
    if(el.matches('em,.ip-quote,.ip-epigraph,.ip-box-editor,.ip-box-historical-source,.ip-box-plan-text,.ip-box-proof .ip-box-l'))return read('kai',roles.body);
    if(el.matches('.psg-band-no,.psg-split span,.psg-num.nf-sans'))return ['QJ Latin Sans',...read('sans',roles.heading)];
    if(el.matches('h1,h2,h3,h4,h5,h6,.ch-num,.ip-cnum,.ip-ctitle,.ip-t-main,.ip-t-vol,.ip-toc.l1,.ip-toc-vol,.ip-toc.is-part,.ip-ixg,.ip-box-l,.ip-box-t,.ip-parallel-label,.ip-plate-record dt,.ip-structured-artwork-record tbody th,.ip-box-thesis,.ip-box-plan-text.is-src-line'))return read('head',roles.heading);
  }
  return read('body',roles.body);
}

/** Browser-only collector. The EPUB builder accepts an explicit collector so
 * headless callers do not silently depend on CSSOM or fetch. */
export async function collectEpubFonts(chapters: string[], options?: EpubFontOptions): Promise<EpubFontBundle> {
  const roles=options?.body&&options.heading?{body:options.body,heading:options.heading,fixed:options.fixed}:undefined;
  const {codes:pinned,required,weights}=collectEpubFontPlanRequests(chapters,options??{rules:[],css:''});
  const bundle: EpubFontBundle = {assets:[],licenses:[],warnings:[]};
  const stacks = new Map<string,{families:string[];codes:Set<number>}>();
  const parser = new DOMParser();
  const unsupported = new Set<string>();
  const normalized = new Map<string, string[]>();
  const request = (requested: string[], text: string) => {
    if (!/\S/u.test(text)) return;
    const rawKey = requested.join('|');
    let families = normalized.get(rawKey);
    if (!families) {
      const names = requested.map(unquote);
      // Pinned role resources are collected by the strict plan; do not silently downgrade to a built-in family.
      if(names.some(onlineIdFromFamily)) return;
      for (const family of names) if (family.startsWith('PSG Custom ')) unsupported.add(family);
      if (roles?.fixed && names[0] && !licensedFamily(names[0]) && !/^(serif|sans-serif|monospace|system-ui|inherit)$/i.test(names[0])) unsupported.add(names[0]);
      families = [...new Set(names.filter(f => !!licensedFamily(f)))];
      normalized.set(rawKey, families);
    }
    if (!families.length) return;
    const key = families.join('|');
    const stack = stacks.get(key) ?? {families,codes:new Set<number>()};
    for (const ch of text) if (!/\s/u.test(ch)) stack.codes.add(ch.codePointAt(0)!);
    if (stack.codes.size) stacks.set(key,stack);
  };
  for (const html of chapters) {
    const doc = parser.parseFromString(html,'text/html');
    for (const element of doc.querySelectorAll<HTMLElement>('.ip-inline-format')) {
      const rawFamilies = element.style.fontFamily.split(',').map(unquote);
      const online = rawFamilies.map(onlineIdFromFamily).filter((id):id is string=>!!id);
      if (online.length) {
        // Only an explicit primary online family is supported. Do not silently
        // reinterpret unsupported mixed online fallback stacks.
        if (online.length!==1||onlineIdFromFamily(rawFamilies[0]??'')!==online[0]) throw Error('EPUB 尚未支援此線上字體後備組合');
        const reference=rawFamilies[0]!;
        const set=pinned.get(reference)??new Set<number>();
        for(const ch of element.textContent??'')if(!/\s/u.test(ch))set.add(ch.codePointAt(0)!);
        pinned.set(reference,set);
        const strict=required.get(reference)??new Set<number>();
        for(const ch of element.textContent??'')if(!/\s/u.test(ch))strict.add(ch.codePointAt(0)!);
        required.set(reference,strict);
        continue;
      }
    }

    // Each text node belongs to its nearest explicitly formatted ancestor, a
    // heading, or the body. Avoid embedding body fallback glyphs twice for
    // a passage whose local font overrides the book font.
    const walker = doc.createTreeWalker(doc.body, NodeFilter.SHOW_TEXT);
    while (walker.nextNode()) {
      const node = walker.currentNode;
      const parent = node.parentElement;
      if (!parent || parent.closest('script,style,math,svg') || (roles?.fixed && parent.closest('.katex'))) continue;
      if (roles?.fixed) { request(fixedTextFontStack(parent,roles),node.textContent ?? ''); continue; }
      let local = parent.closest<HTMLElement>('.ip-inline-format');
      while (local && !local.style.fontFamily) local = local.parentElement?.closest<HTMLElement>('.ip-inline-format') ?? null;
      if (local?.style.fontFamily) request(local.style.fontFamily.split(','), node.textContent ?? '');
      else if (roles) request(parent.closest('h1,h2,h3,h4,h5,h6,.ch-num') ? roles.heading : roles.body, node.textContent ?? '');
    }
  }
  for (const family of unsupported) bundle.warnings.push('EPUB 字體未內嵌（未確認再分發條件）：' + family);
  await collectPinnedEpubFonts(bundle,pinned,required,weights);
  if (!stacks.size) return bundle;
  const families = [...new Set([...stacks.values()].flatMap(s => s.families))];
  const primary = new Set([...stacks.values()].map(s => s.families[0]));
  await import('../styles/fonts.css');
  await ensureFamilies(families);
  const permitted = new Map<string,{name:string;text:string;packageName:string}>();
  for (const family of families) {
    const font = licensedFamily(family);
    const pkg = font?.pkg;
    if (!font || !pkg || font.license.id !== 'OFL-1.1' || !font.license.redistribute) {
      if (primary.has(family)) bundle.warnings.push('EPUB 字體未內嵌（未確認再分發條件）：' + family);
      continue;
    }
    const official = /^chiron-(hei|sung)-hk-webfont-truetype$/.test(pkg);
    const key = official ? '/docs/third-party-notices/'+font.id+'-official-OFL-review.md' :
      '/node_modules/' + (pkg.startsWith('@') ? pkg : '@fontsource/' + pkg) + '/LICENSE';
    const read = official ? officialChironNotices[key] : licenseFiles[key];
    let notice = '';
    try { notice = read ? await read() : ''; } catch { /* report below */ }
    if (!notice || !/SIL OPEN FONT LICENSE/i.test(notice)) {
      if (primary.has(family)) bundle.warnings.push('EPUB 字體未內嵌（缺少完整授權檔）：' + family);
      continue;
    }
    permitted.set(family,{name:font.id + '.txt',text:notice,packageName:official||pkg.startsWith('@')?pkg:'@fontsource/'+pkg});
  }
  const sheets = [...document.styleSheets];
  const visited = new Set<CSSStyleSheet>();
  const files = new Map<string,EpubFontAsset>();
  const seen = new Set<string>();
  type Face = {family:string;range:string;ranges:[number,number][];url:string;weight:string;kind:string};
  const faces = new Map<string,Face[]>();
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
      const src = /url\(\s*["']?([^"')]+)["']?\s*\)/.exec(style.getPropertyValue('src'));
      if (!src) continue;
      const url = new URL(src[1]!,sheet.href ?? location.href);
      if (url.origin !== location.origin || !/\.woff2$/i.test(url.pathname)) continue;
      const weight = style.getPropertyValue('font-weight') || '400';
      const kind = style.getPropertyValue('font-style') || 'normal';
      const descriptor = [family,weight,kind,range,url.href].join('|');
      if (seen.has(descriptor)) continue;
      seen.add(descriptor);
      const face = {family,range,ranges,url:url.href,weight,kind};
      const list = faces.get(family) ?? [];
      list.push(face);
      faces.set(family,list);
    }
  }
  // Assign each Unicode code point to the first licensed family that covers
  // it. Do not embed every fallback font for an entire CJK book.
  const requests = new Map<string,Set<number>>();
  let missing = 0;
  for (const stack of stacks.values()) {
    for (const cp of stack.codes) {
      const family = stack.families.find(f => faces.get(f)?.some(face => face.ranges.some(([a,b]) => cp >= a && cp <= b)));
      if (!family) { missing++; continue; }
      const set = requests.get(family) ?? new Set<number>();
      set.add(cp);
      requests.set(family,set);
    }
  }
  if (missing) bundle.warnings.push('部分電子書字體字元缺少可內嵌字形（' + missing + ' 項），由閱讀器補字。');
  for (const family of primary) if (family && permitted.has(family) && !faces.has(family)) bundle.warnings.push('EPUB 字體未內嵌（未找到適用字體切片）：' + family);
  for (const [family,codes] of requests) {
    const notice = permitted.get(family);
    if (notice && !bundle.licenses.some(l => l.name === notice.name)) bundle.licenses.push({name:notice.name,text:notice.text});
    for (const face of faces.get(family) ?? []) {
      if (![...codes].some(cp => face.ranges.some(([a,b]) => cp >= a && cp <= b))) continue;
      let asset = files.get(face.url);
      if (!asset) {
        const response = await fetch(face.url);
        if (!response.ok) throw new Error('EPUB 字體資源下載失敗：' + family);
        const bytes = new Uint8Array(await response.arrayBuffer());
        if (String.fromCharCode(...bytes.slice(0,4)) !== 'wOF2') throw new Error('EPUB 字體資源格式不符：' + family);
        asset = {name:'fonts/inline-' + (bundle.assets.length+1) + '.woff2',bytes,css:''};
        files.set(face.url,asset);
        bundle.assets.push(asset);
      }
      if(notice){
        const evidence:FontSourceEvidence={family,noticeName:notice.name,packageName:notice.packageName,kind:'served-local',sourcePath:new URL(face.url).pathname};
        const sources=asset.sources??(asset.sources=[]);
        if(!sources.some(s=>s.family===family))sources.push(evidence);
      }
      // A shared URL may have several weight/style declarations. Keep one
      // binary in the ZIP and all descriptors in the stylesheet.
      asset.css += '@font-face{font-family:"' + family + '";font-weight:' + face.weight + ';font-style:' + face.kind + ';src:url("' + asset.name + '") format("woff2");' + (face.range ? 'unicode-range:' + face.range + ';' : '') + '}\n';
    }
  }
  return bundle;
}
