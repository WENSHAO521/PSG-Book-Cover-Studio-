/**
 * 參考文獻與引文：稿件裡寫 [@key]、[@key, 第 12 页]、[@a; @b]、[-@key]（不重複作者），
 * 依選定的 CSL 樣式（Citation Style Language）排成引文與書末參考文獻。
 *
 * 引擎：Citation.js（MIT）＋ citeproc-js（CPAL 1.0 / AGPL 1.0 雙授權，本站依 CPAL 使用並標示出處）。
 * 樣式：CSL 官方樣式庫（CC BY-SA 3.0），隨網站部署、用到才載入。
 */
import type { BibSettings, Chapter, ChineseScript, CslItem, Interior } from '../core/types';
import { directCslEngine } from './directCslEngine';

export { defaultBib } from '../core/interior';

export interface StyleDef {
  id: string;
  label: string;
  /** numeric 編號、author-date 著者出版年、note 腳注 */
  kind: 'numeric' | 'author-date' | 'note' | 'author';
  /** 預設語系：中文標準用中文，其餘用英文 */
  lang: 'zh' | 'en';
  load: () => Promise<string>;
}

const raw = (p: Promise<{ default: string }>) => p.then((m) => m.default);

export const CSL_STYLES: StyleDef[] = [
  { id: 'gb2025-numeric', label: 'GB/T 7714—2025 順序編碼制', kind: 'numeric', lang: 'zh', load: () => raw(import('./csl/china-national-standard-gb-t-7714-2025-numeric.csl?raw')) },
  { id: 'gb2025-author-date', label: 'GB/T 7714—2025 著者-出版年制', kind: 'author-date', lang: 'zh', load: () => raw(import('./csl/china-national-standard-gb-t-7714-2025-author-date.csl?raw')) },
  { id: 'gb2025-note', label: 'GB/T 7714—2025 腳注', kind: 'note', lang: 'zh', load: () => raw(import('./csl/china-national-standard-gb-t-7714-2025-note.csl?raw')) },
  { id: 'gb2015-numeric', label: 'GB/T 7714—2015 順序編碼制', kind: 'numeric', lang: 'zh', load: () => raw(import('./csl/china-national-standard-gb-t-7714-2015-numeric.csl?raw')) },
  { id: 'gb2015-author-date', label: 'GB/T 7714—2015 著者-出版年制', kind: 'author-date', lang: 'zh', load: () => raw(import('./csl/china-national-standard-gb-t-7714-2015-author-date.csl?raw')) },
  { id: 'gb2015-note', label: 'GB/T 7714—2015 腳注', kind: 'note', lang: 'zh', load: () => raw(import('./csl/china-national-standard-gb-t-7714-2015-note.csl?raw')) },
  { id: 'apa', label: 'APA 7th', kind: 'author-date', lang: 'en', load: () => raw(import('./csl/apa.csl?raw')) },
  { id: 'chicago-notes', label: 'Chicago 18th 注釋與書目', kind: 'note', lang: 'en', load: () => raw(import('./csl/chicago-notes-bibliography.csl?raw')) },
  { id: 'chicago-author-date', label: 'Chicago 18th 著者-出版年', kind: 'author-date', lang: 'en', load: () => raw(import('./csl/chicago-author-date.csl?raw')) },
  { id: 'mla', label: 'MLA 9th', kind: 'author', lang: 'en', load: () => raw(import('./csl/modern-language-association.csl?raw')) },
  { id: 'ama', label: 'AMA 11th', kind: 'numeric', lang: 'en', load: () => raw(import('./csl/american-medical-association.csl?raw')) },
  { id: 'harvard', label: 'Harvard（Cite Them Right 12th）', kind: 'author-date', lang: 'en', load: () => raw(import('./csl/harvard-cite-them-right.csl?raw')) },
  { id: 'vancouver', label: 'Vancouver（NLM）', kind: 'numeric', lang: 'en', load: () => raw(import('./csl/nlm-citation-sequence.csl?raw')) },
  { id: 'ieee', label: 'IEEE', kind: 'numeric', lang: 'en', load: () => raw(import('./csl/ieee.csl?raw')) },
];

const LOCALES: Record<string, () => Promise<string>> = {
  'zh-CN': () => raw(import('./csl/locales-zh-CN.xml?raw')),
  'zh-TW': () => raw(import('./csl/locales-zh-TW.xml?raw')),
  'en-US': () => raw(import('./csl/locales-en-US.xml?raw')),
};

export const CITE_CREDIT =
  '引文與參考文獻由 citeproc-js 排出（Frank Bennett 著，依 Common Public Attribution License 1.0 使用，原始碼 github.com/Juris-M/citeproc-js），資料轉換用 Citation.js（MIT），樣式取自 CSL 樣式庫（CC BY-SA 3.0）。';

/** 樣式的定義（內建或使用者匯入的 .csl）。 */
export function styleInfo(bib: BibSettings, id = bib.style): { label: string; kind: StyleDef['kind']; lang: 'zh' | 'en' } {
  const s = CSL_STYLES.find((x) => x.id === id);
  if (s) return s;
  const c = bib.customStyles.find((x) => x.id === id);
  if (c) return { label: c.name, kind: cslClass(c.xml), lang: /lang="zh/.test(c.xml) ? 'zh' : 'en' };
  return CSL_STYLES[0]!;
}

/** 讀出 .csl 的標題與類別。 */
export function cslMeta(xml: string): { title: string; kind: StyleDef['kind'] } | null {
  if (!/<style[\s>]/.test(xml) || !/<citation[\s>]/.test(xml)) return null;
  const title = /<title>([^<]*)<\/title>/.exec(xml)?.[1]?.trim() ?? '';
  return { title: unescapeXml(title), kind: cslClass(xml) };
}

function cslClass(xml: string): StyleDef['kind'] {
  const f = /citation-format="([a-z-]+)"/.exec(xml)?.[1];
  if (f === 'numeric' || f === 'note' || f === 'author-date' || f === 'author') return f;
  return /class="note"/.test(xml) ? 'note' : 'author-date';
}

const unescapeXml = (s: string) => s.replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&#39;|&apos;/g, "'").replace(/&amp;/g, '&');

export function localeFor(bib: BibSettings, script: ChineseScript): string {
  if (bib.locale !== 'auto') return bib.locale;
  return styleInfo(bib).lang === 'zh' ? (script === 'tc' ? 'zh-TW' : 'zh-CN') : 'en-US';
}

// ---------- 匯入 ----------

let corePromise: Promise<typeof import('@citation-js/core')> | null = null;
async function core() {
  corePromise ??= (async () => {
    const c = await import('@citation-js/core');
    await Promise.all([import('@citation-js/plugin-bibtex'), import('@citation-js/plugin-ris'), import('@citation-js/plugin-doi')]);
    return c;
  })();
  return corePromise;
}

const HAN = /\p{Script=Han}/u;

/** 依標題或作者推定語言（GB/T 7714 依語言決定「等」或「et al.」）。 */
function withLanguage(item: CslItem, script: ChineseScript): CslItem {
  if (typeof item.language === 'string' && item.language) return item;
  const names = Array.isArray(item.author) ? item.author.map((a) => `${a.family ?? ''}${a.given ?? ''}${a.literal ?? ''}`).join('') : '';
  const zh = HAN.test(String(item.title ?? '')) || HAN.test(names) || HAN.test(String(item['container-title'] ?? ''));
  return { ...item, language: zh ? (script === 'tc' ? 'zh-TW' : 'zh-CN') : 'en-US' };
}

/**
 * 解析 BibTeX、BibLaTeX、RIS、CSL-JSON 或一行一個 DOI。DOI 需要連到 doi.org 查詢。
 * 回傳 CSL-JSON 條目；沒有 id 的自動補上。
 */
export async function parseReferences(text: string, script: ChineseScript): Promise<CslItem[]> {
  const { Cite } = await core();
  const t = text.trim();
  if (!t) return [];
  const lines = t.split(/\s*\n\s*/);
  const doiOnly = lines.every((l) => /^(https?:\/\/(dx\.)?doi\.org\/|doi:\s*)?10\.\d{4,9}\/\S+$/i.test(l));
  const input = doiOnly ? lines.map((l) => l.replace(/^doi:\s*/i, '')) : t;
  const cite = await Cite.async(input as never);
  return (cite.data as CslItem[]).map((item, i) => {
    const it: CslItem = { ...item };
    delete (it as Record<string, unknown>)._graph;
    if (!it.id || typeof it.id !== 'string') it.id = autoKey(it, i);
    return withLanguage(it, script);
  });
}

function autoKey(it: CslItem, i: number): string {
  const name = it.author?.[0]?.family ?? it.author?.[0]?.literal ?? 'ref';
  const year = it.issued?.['date-parts']?.[0]?.[0] ?? '';
  return `${String(name).replace(/\s+/g, '')}${year}` || `ref${i + 1}`;
}

/** 合併新條目：同 id 的取代，其餘附加在後。 */
export function mergeEntries(old: CslItem[], add: CslItem[]): { entries: CslItem[]; added: number; replaced: number } {
  const out = [...old];
  let added = 0, replaced = 0;
  for (const it of add) {
    const i = out.findIndex((x) => x.id === it.id);
    if (i >= 0) {
      out[i] = it;
      replaced++;
    } else {
      out.push(it);
      added++;
    }
  }
  return { entries: out, added, replaced };
}

// ---------- 稿件裡的引文 ----------

export interface CiteItem {
  id: string;
  locator?: string;
  label?: string;
  prefix?: string;
  suffix?: string;
  suppressAuthor?: boolean;
}

/** [@a; @b, 第 12 页] 這種寫法：有 @ 開頭的鍵才算引文。 */
const CITE = /\[([^[\]\n]*@[^[\]\n]*)\]/g;
const ITEM = /^(.*?)(-?)@([^\s;,\]]+)\s*(?:,\s*(.*))?$/;

/** 解析一個引文群組；不是全部鍵都在書目裡時回傳 null（可能是交叉引用的錨點）。 */
export function parseCitation(inner: string, known: (id: string) => boolean): CiteItem[] | null {
  const parts = inner.split(';').map((s) => s.trim()).filter(Boolean);
  const items: CiteItem[] = [];
  for (const p of parts) {
    const m = ITEM.exec(p);
    if (!m || !known(m[3]!)) return null;
    const item: CiteItem = { id: m[3]! };
    if (m[1]!.trim()) item.prefix = `${m[1]!.trim()} `;
    if (m[2]) item.suppressAuthor = true;
    const loc = m[4]?.trim();
    if (loc) Object.assign(item, locator(loc));
    items.push(item);
  }
  return items.length ? items : null;
}

/** 「p. 12」「pp. 12–14」「第12页」「12」→ 頁碼；「chap. 3」「第3章」→ 章；其他寫成後綴。 */
function locator(s: string): Pick<CiteItem, 'locator' | 'label' | 'suffix'> {
  let m: RegExpExecArray | null;
  if ((m = /^(?:pp?\.?\s*|第\s*)?([0-9ivxlcdm]+(?:\s*[-–—~～,，、]\s*[0-9ivxlcdm]+)*)\s*(?:页|頁)?$/i.exec(s))) return { locator: m[1]!.replace(/\s+/g, ''), label: 'page' };
  if ((m = /^(?:chap\.?|chapter|第)\s*([0-9一二三四五六七八九十百]+)\s*章?$/i.exec(s))) return { locator: m[1]!, label: 'chapter' };
  return { suffix: `, ${s}` };
}

/** 稿件文字裡（程式碼除外）找出所有引文，依出現順序。 */
/** 注釋內容的範圍：[^x]: 定義段落與行內注 ^[…]。 */
function noteRanges(md: string): [number, number][] {
  const r: [number, number][] = [];
  for (const m of md.matchAll(/^\[\^[^\]\n]+\]:[^\n]*(?:\n(?![ \t]*\n)(?!\[\^)[^\n]*)*/gm)) r.push([m.index!, m.index! + m[0].length]);
  for (let i = md.indexOf('^['); i >= 0; i = md.indexOf('^[', i + 2)) {
    let depth = 0;
    for (let j = i + 1; j < md.length; j++) {
      const c = md[j];
      if (c === '\\') { j++; continue; }
      if (c === '[') depth++;
      else if (c === ']' && --depth === 0) { r.push([i, j + 1]); break; }
    }
  }
  return r;
}

export function findCitations(md: string, known: (id: string) => boolean): { start: number; end: number; items: CiteItem[]; inNote: boolean }[] {
  const out: { start: number; end: number; items: CiteItem[]; inNote: boolean }[] = [];
  const notes = noteRanges(md);
  const skip: [number, number][] = [];
  for (const m of md.matchAll(/```[\s\S]*?```|~~~[\s\S]*?~~~|`[^`\n]*`/g)) skip.push([m.index!, m.index! + m[0].length]);
  for (const m of md.matchAll(CITE)) {
    const at = m.index!;
    if (skip.some(([a, b]) => at >= a && at < b)) continue;
    // [^注] 與 ![圖] 不是引文
    if (md[at + 1] === '^' || md[at - 1] === '!' || md[at - 1] === '[' || md[at + m[0].length] === '(') continue;
    const items = parseCitation(m[1]!, known);
    if (items) out.push({ start: at, end: at + m[0].length, items, inNote: notes.some(([a, b]) => at >= a && at < b) });
  }
  return out;
}

/** 書目放在哪裡：單獨一行的 {{參考文獻}}、{{参考文献}} 或 {{bibliography}}。 */
export const BIB_PLACEHOLDER = /^[ \t]*\{\{\s*(參考文獻|参考文献|bibliography|references)\s*\}\}[ \t]*$/im;

// ---------- 排版 ----------

/** citeproc 的 HTML 轉成本站 Markdown 子集：保留斜體、粗體、上下標，其餘標籤拿掉，特殊字元跳脫。 */
export function htmlToMd(html: string): string {
  const out: string[] = [];
  const re = /<(\/?)([a-z]+)([^>]*)>|([^<]+)/gi;
  const open: string[] = [];
  for (const m of html.matchAll(re)) {
    if (m[4] !== undefined) {
      out.push(escapeMd(decode(m[4])));
      continue;
    }
    const close = m[1] === '/';
    const tag = m[2]!.toLowerCase();
    const map: Record<string, string> = { i: 'i', em: 'i', b: 'b', strong: 'b', sup: 'sup', sub: 'sub' };
    let t = map[tag];
    if (tag === 'span' && /font-style:\s*italic/.test(m[3] ?? '')) t = 'i';
    if (tag === 'span' && /font-weight:\s*bold/.test(m[3] ?? '')) t = 'b';
    if (close) {
      const last = open.pop();
      if (last) out.push(`</${last}>`);
    } else if (tag === 'br') out.push('<br>');
    else if (t) {
      open.push(t);
      out.push(`<${t}>`);
    } else if (tag === 'span' || tag === 'div' || tag === 'a') open.push('');
  }
  return out.join('').replace(/<(i|b|sup|sub)><\/\1>/g, '').replace(/\s+/g, ' ').trim();
}

const decode = (s: string) => s.replace(/&#(\d+);/g, (_, n: string) => String.fromCodePoint(Number(n))).replace(/&#x([0-9a-f]+);/gi, (_, n: string) => String.fromCodePoint(parseInt(n, 16))).replace(/&nbsp;/g, ' ').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&amp;/g, '&');
const escapeMd = (s: string) => s.replace(/([\\`*_^~[\]<{}|])/g, '\\$1');

export interface CiteResult {
  /** 章 id → 換掉引文後的稿件 */
  chapters: Map<string, string>;
  /** 書目，每條一段 Markdown */
  bibliography: string[];
  kind: StyleDef['kind'];
  styleLabel: string;
}

type Engine = {
  rebuildProcessorState(citations: unknown[], mode: string, uncited: string[]): [string, number, string][];
  makeBibliography(): [unknown, string[]] | false;
};

/**
 * 依書中順序處理全部引文：順序編碼制的號碼依第一次引用的先後，腳注樣式改成行內注 ^[…]。
 * chapters 必須是全書閱讀順序（各冊依序）。
 */
export async function citeBook(chapters: { id: string; md: string }[], bib: BibSettings, script: ChineseScript, anchors: Set<string> = new Set()): Promise<CiteResult> {
  const info = styleInfo(bib);
  const lang = localeFor(bib, script);
  const custom = bib.customStyles.find((c) => c.id === bib.style);
  const xml = custom ? custom.xml : await (CSL_STYLES.find((s) => s.id === bib.style) ?? CSL_STYLES[0]!).load();

  const ids = new Set(bib.entries.map((e) => e.id));
  const known = (id: string) => ids.has(id) && !anchors.has(id);
  const data = bib.entries.map((e) => withLanguage(e, script));
  // Trial: independent engines for built-ins; custom styles retain the existing
  // plugin path until their extra locale and format behavior has been audited.
  let engine: Engine;
  if (!custom && Object.hasOwn(LOCALES, lang)) {
    engine = await directCslEngine(data, xml, lang);
  } else {
    const { plugins } = await core();
    await import('@citation-js/plugin-csl');
    const config = plugins.config.get('@csl') as { styles: { add(id: string, xml: string): void; has(id: string): boolean }; locales: { add(id: string, xml: string): void; has(id: string): boolean }; engine: (data: unknown[], style: string, lang: string, format: string) => Engine };
    const styleKey = `qjyw-${bib.style}`;
    if (!config.styles.has(styleKey)) config.styles.add(styleKey, xml);
    if (!config.locales.has(lang) && LOCALES[lang]) config.locales.add(lang, await LOCALES[lang]());
    engine = config.engine(data.map((d) => ({ ...d })), styleKey, lang, 'html');
  }
  const clusters: { citationID: string; citationItems: unknown[]; properties: { noteIndex: number } }[] = [];
  const plan: { id: string; parts: (string | { i: number; wrap: boolean })[] }[] = [];
  const cited = new Set<string>();
  for (const ch of chapters) {
    const found = findCitations(ch.md, known);
    if (!found.length) continue;
    const parts: (string | { i: number; wrap: boolean })[] = [];
    let last = 0;
    for (const f of found) {
      for (const it of f.items) cited.add(it.id);
      const i = clusters.length;
      clusters.push({
        citationID: `qjyw-cite-${i}`,
        citationItems: f.items.map((it) => ({ id: it.id, locator: it.locator, label: it.label, prefix: it.prefix, suffix: it.suffix, 'suppress-author': it.suppressAuthor })),
        properties: { noteIndex: i + 1 },
      });
      // 已經在注釋裡的引文直接放進該注，不再另開一個注
      parts.push(ch.md.slice(last, f.start), { i, wrap: info.kind === 'note' && !f.inNote });
      last = f.end;
    }
    parts.push(ch.md.slice(last));
    plan.push({ id: ch.id, parts });
  }
  const uncited = bib.include === 'all' ? bib.entries.map((e) => e.id).filter((id) => !cited.has(id)) : [];
  const texts = new Map<string, string>();
  for (const [cid, , html] of engine.rebuildProcessorState(clusters, 'html', uncited)) texts.set(cid, html);
  const out = new Map<string, string>();
  for (const { id, parts } of plan) {
    out.set(id, parts.map((p) => {
      if (typeof p === 'string') return p;
      const text = htmlToMd(texts.get(`qjyw-cite-${p.i}`) ?? '');
      return p.wrap ? `^[${text}]` : text;
    }).join(''));
  }
  let bibliography: string[] = [];
  if (cited.size || bib.include === 'all') {
    const made = engine.makeBibliography();
    if (made) bibliography = made[1].map(entryMd).filter(Boolean);
  }
  return { chapters: out, bibliography, kind: info.kind, styleLabel: info.label };
}

/** 一條書目：編號（[1]）與內容放在同一段。 */
function entryMd(html: string): string {
  const left = /<div class="csl-left-margin">([\s\S]*?)<\/div>/.exec(html)?.[1];
  const right = /<div class="csl-right-inline">([\s\S]*?)<\/div>/.exec(html)?.[1];
  if (left !== undefined && right !== undefined) return `${htmlToMd(left)} ${htmlToMd(right)}`.trim();
  return htmlToMd(html);
}

/** 書目段落開頭若像清單（「1.」「-」）要跳脫，否則會被當成清單。 */
export const bibParagraph = (s: string) => s.replace(/^(\d{1,3})([.)])/, '$1\\$2').replace(/^([-+*])\s/, '\\$1 ');

export const BIB_CHAPTER_ID = '__bibliography';

const REFS_TITLE = /^(參考文獻|参考文献|參考書目|参考书目|引用文獻|引用文献|bibliography|references|works cited)/i;
const chapterHeading = (md: string) => /^\s*#\s+(.+)$/m.exec(md)?.[1]?.trim() ?? '';

/**
 * 把引文與書目套進內文：回傳換好引文的內文設定（不改原書稿）。
 * 書目放在稿件裡 {{參考文獻}} 那一行；沒有時（自動模式）在最後一冊書末加一章。
 */
export async function applyCitations(interior: Interior, volumeCount: number, script: ChineseScript, anchors: Set<string>, order: (it: Interior, v: number) => Chapter[]): Promise<{ interior: Interior; warnings: string[] }> {
  const bib = interior.bib;
  if (!bib || (!bib.entries.length && !interior.chapters.some((c) => BIB_PLACEHOLDER.test(c.md)))) return { interior, warnings: [] };
  const reading = Array.from({ length: volumeCount }, (_, v) => order(interior, v)).flat();
  let r: CiteResult;
  try {
    r = await citeBook(reading, bib, script, anchors);
  } catch (e) {
    return { interior, warnings: [`參考文獻樣式無法使用：${e instanceof Error ? e.message : String(e)}`] };
  }
  const list = r.bibliography.map(bibParagraph).join('\n\n');
  let placed = false;
  const chapters = interior.chapters.map((c) => {
    let md = r.chapters.get(c.id) ?? c.md;
    if (BIB_PLACEHOLDER.test(md)) {
      md = md.replace(BIB_PLACEHOLDER, list);
      placed = true;
    }
    return md === c.md ? c : { ...c, md };
  });
  if (!placed && bib.placement === 'auto' && r.bibliography.length) {
    // 已有「參考文獻」章（例如手寫的書目）就接在那一章後面，不再另開一章
    const last = Math.max(0, volumeCount - 1);
    const own = chapters.findIndex((c) => c.kind === 'back' && c.volume === last && REFS_TITLE.test(chapterHeading(c.md)));
    if (own >= 0) {
      chapters[own] = { ...chapters[own]!, md: `${chapters[own]!.md.trimEnd()}\n\n${list}` };
      return { interior: { ...interior, chapters }, warnings: [] };
    }
    chapters.push({ id: BIB_CHAPTER_ID, kind: 'back', volume: Math.max(0, volumeCount - 1), md: `# ${bib.title || '参考文献'}\n\n${list}` });
  }
  return { interior: { ...interior, chapters }, warnings: [] };
}
