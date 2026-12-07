/**
 * 多索引：主索引（interior.index，ID 固定為 main）加上其他索引（interior.indexes，各有 ID）。
 *
 * - 新版索引（主題、人名、地名、術語、自訂）：詞表自動標記與手動標記收集新版頁碼，沿用 indexer.ts 的筆畫／拼音排序、
 *   別名、多級條目、參見與跨冊索引。手動標記寫 [[人名::孔子]] 或 [[孔丘|人名::孔子]] 指定索引（用索引名稱、種類或 ID）。
 * - 原著索引：照原書錄入的條目與「原版頁碼」，不參與自動收集。正文裡用 [[原頁::12]] 標出原書第 12 頁從哪裡開始，
 *   就能另起一欄列出對應的新版頁碼；原版頁碼與新版頁碼分開標示，絕不混排。
 */
import { defaultIndex, indexOf } from '../core/interior';
import type { Interior, IndexKind, IndexSettings } from '../core/types';
import { parseTerms, type IndexHit, type TermRule } from './indexer';

export const MAIN_INDEX = 'main';
/** 正文的原書頁碼標記 [[原頁::12]] 產生的索引鍵前綴 */
export const ORIG_MARK = '__orig::';
export const ORIG_PREFIXES = ['原頁', '原页', '原書頁', '原书页', '原版頁', '原版页', 'orig'];

export const INDEX_KIND_LABEL: Record<IndexKind, string> = { subject: '主題', person: '人名', place: '地名', term: '術語', original: '原著', custom: '自訂' };
export const INDEX_KIND_TITLE: Record<IndexKind, [string, string]> = {
  subject: ['主題索引', '主题索引'], person: ['人名索引', '人名索引'], place: ['地名索引', '地名索引'], term: ['術語索引', '术语索引'], original: ['原著索引', '原著索引'], custom: ['索引', '索引'],
};

export type IndexDef = IndexSettings & { id: string; kind: IndexKind };

/** 全書所有索引（主索引在前）。 */
export function indexList(it: Pick<Interior, 'index' | 'indexes' | 'layout'>): IndexDef[] {
  const main = indexOf(it as Interior);
  return [{ ...main, id: MAIN_INDEX, kind: main.kind ?? 'subject' }, ...(it.indexes ?? []).map((x) => ({ ...x, id: x.id ?? MAIN_INDEX, kind: x.kind ?? 'custom' }))];
}

export const isOriginal = (d: Pick<IndexSettings, 'kind'>) => d.kind === 'original';

/** 新建一個索引。 */
export function newIndex(kind: IndexKind, script: 'sc' | 'tc', id: string): IndexDef {
  return { ...defaultIndex(script), id, kind, title: INDEX_KIND_TITLE[kind][script === 'tc' ? 0 : 1], ...(kind === 'original' ? { entries: '', mapNew: true } : {}) };
}

/** 索引鍵的前綴（[[人名::孔子]] 的「人名」）對到哪個索引：ID、標題或種類名稱。 */
function prefixTarget(prefix: string, defs: IndexDef[]): IndexDef | undefined {
  const p = prefix.trim();
  return defs.find((d) => d.id === p) ?? defs.find((d) => d.title.trim() === p) ?? defs.find((d) => INDEX_KIND_LABEL[d.kind] === p || INDEX_KIND_TITLE[d.kind].includes(p));
}

/** 拆開索引鍵：原書頁碼標記、指定索引的詞條，或主索引的詞條。 */
export function resolveIndexKey(key: string, defs: IndexDef[]): { orig: string } | { id: string; key: string } {
  if (key.startsWith(ORIG_MARK)) return { orig: key.slice(ORIG_MARK.length) };
  const at = key.indexOf('::');
  if (at > 0) {
    const target = prefixTarget(key.slice(0, at), defs);
    if (target) return { id: target.id, key: key.slice(at + 2) };
  }
  return { id: MAIN_INDEX, key };
}

/** 各新版索引的詞表合成一份自動標記規則：非主索引的索引詞加上「ID::」前綴。 */
export function combinedTerms(defs: IndexDef[]): { rules: TermRule[]; refs: Map<string, string[]> } {
  const rules: TermRule[] = [];
  const refs = new Map<string, string[]>();
  for (const d of defs) {
    if (!d.enabled || isOriginal(d)) continue;
    const t = parseTerms(d.terms);
    refs.set(d.id, t.refs);
    for (const r of t.rules) rules.push(d.id === MAIN_INDEX ? r : { text: r.text, key: `${d.id}::${r.key}` });
  }
  return { rules, refs };
}

/** 把收集到的標記依索引分開（並拿掉前綴）；原書頁碼標記另外收集。 */
export function splitHits(hits: Map<string, IndexHit[]>, defs: IndexDef[]): { byIndex: Map<string, Map<string, IndexHit[]>>; orig: Map<string, IndexHit[]> } {
  const byIndex = new Map<string, Map<string, IndexHit[]>>();
  const orig = new Map<string, IndexHit[]>();
  for (const [k, list] of hits) {
    const r = resolveIndexKey(k, defs);
    if ('orig' in r) { orig.set(r.orig, [...(orig.get(r.orig) ?? []), ...list]); continue; }
    const m = byIndex.get(r.id) ?? new Map<string, IndexHit[]>();
    m.set(r.key, [...(m.get(r.key) ?? []), ...list]);
    byIndex.set(r.id, m);
  }
  return { byIndex, orig };
}

export interface OriginalEntry {
  term: string;
  /** 原版頁碼（照錄） */
  pages: string[];
  /** 子條目深度（行首每個全形或兩個半形空白算一層，或「主詞!子詞」） */
  depth: number;
}

/** 解析原著索引的錄入文字：每行「詞條\u3000頁碼, 頁碼」；頁碼寫在最後，以空白或 Tab 與詞條分開。# 開頭為備註。 */
export function parseOriginalEntries(text: string): OriginalEntry[] {
  const out: OriginalEntry[] = [];
  for (const raw of text.split(/\r?\n/)) {
    if (!raw.trim() || raw.trim().startsWith('#')) continue;
    const lead = /^([\u3000]|\s{2}|\t)*/.exec(raw)![0];
    const depth = [...lead.matchAll(/\u3000|\s{2}|\t/g)].length;
    const line = raw.trim();
    const m = /^(.*?)[\s\u3000]+((?:[ivxlcdm\d]+(?:\s*[-–—~～]\s*[ivxlcdm\d]+)?[a-z]?)(?:\s*[,，、;；]\s*[ivxlcdm\d]+(?:\s*[-–—~～]\s*[ivxlcdm\d]+)?[a-z]?)*)$/i.exec(line);
    const term = (m ? m[1]! : line).trim();
    const pages = m ? m[2]!.split(/\s*[,，、;；]\s*/).map((p) => p.replace(/\s+/g, '').replace(/[-—~～]/g, '–')) : [];
    const parts = term.split(/[!！]/);
    if (parts.length > 1) out.push({ term: parts[parts.length - 1]!.trim(), pages, depth: parts.length - 1 });
    else out.push({ term, pages, depth });
  }
  return out;
}

/**
 * 原版頁碼 → 新版頁碼：只用正文裡明確的 [[原頁::N]] 標記，標記所在頁就是原書第 N 頁開始的新版頁。
 * 範圍「12–14」對應「起頁–迄頁」。找不到標記的頁碼不猜，回傳空字串。
 */
export function mapOriginalPage(page: string, orig: Map<string, IndexHit[]>): string {
  const [a, b] = page.split('–');
  const at = (p: string | undefined) => (p ? orig.get(p)?.[0]?.folio ?? '' : '');
  const from = at(a);
  if (!b) return from;
  const to = at(b);
  if (!from || !to) return '';
  return from === to ? from : `${from}–${to}`;
}
