import { colophonTerms, REGION_IDS } from './colophonTerms';

/**
 * 權利紀錄的適用地區、發行地區、媒介與期限比對（PSG Smart Colophon 2.0 多法域權利）。
 *
 * 一筆權利紀錄的「適用地區」可以列多個法域（HK, CN, TW）；同一範圍在不同法域可以有不同狀態，
 * 只有地區、媒介、期限三者都重疊時才算互相矛盾。
 */

export interface RegionSet {
  /** 認得的法域 ID（REGION_IDS） */
  ids: string[];
  /** 認不出的自由文字（原樣保留） */
  other: string[];
  /** 寫了「全球」「worldwide」之類 */
  worldwide: boolean;
}

const WORLDWIDE = new Set(['全球', '全世界', '世界', '全部地區', '全部地区', 'worldwide', 'world', 'global', 'all', 'ww']);
const SPLIT = /[,，、;；/|]+|\s+and\s+|[及和]/;

const NAME_TO_ID = (() => {
  const map = new Map<string, string>();
  for (const lang of ['zh-Hant', 'zh-Hans', 'en'] as const) {
    const t = colophonTerms(lang);
    for (const id of REGION_IDS) {
      const name = t.regions[id];
      map.set(name.toLowerCase(), id);
      map.set(name.replace(/^the /, '').toLowerCase(), id);
      map.set(name.replace(/^中國|^中国/, ''), id);
    }
  }
  for (const [k, v] of [['香港', 'HK'], ['澳門', 'MO'], ['澳门', 'MO'], ['台灣', 'TW'], ['台湾', 'TW'], ['臺灣', 'TW'], ['內地', 'CN'], ['内地', 'CN'], ['大陸', 'CN'], ['大陆', 'CN'], ['中國大陸', 'CN'], ['中国大陆', 'CN'], ['UK', 'GB'], ['usa', 'US'], ['hong kong', 'HK'], ['macao', 'MO'], ['macau', 'MO'], ['taiwan', 'TW'], ['mainland china', 'CN']] as const) map.set(k.toLowerCase(), v);
  return map;
})();

export function parseRegions(text: string | undefined): RegionSet {
  const out: RegionSet = { ids: [], other: [], worldwide: false };
  const isId = (x: string) => (REGION_IDS as readonly string[]).includes(x.toUpperCase());
  // 「HK CN」這類以空白分隔的代碼也接受；「the United States」等名稱保持完整
  const normalized = (text ?? '').replace(/Hong Kong, China/gi, 'HK').replace(/Maca[ou], China/gi, 'MO').replace(/Taiwan, China/gi, 'TW');
  const tokens = normalized.split(SPLIT).flatMap((x) => {
    const parts = x.trim().split(/\s+/);
    return parts.length > 1 && parts.every(isId) ? parts : [x];
  });
  for (const raw of tokens) {
    const token = raw.trim();
    if (!token) continue;
    const upper = token.toUpperCase();
    const id = (REGION_IDS as readonly string[]).includes(upper) ? upper : NAME_TO_ID.get(token.toLowerCase());
    if (WORLDWIDE.has(token.toLowerCase())) out.worldwide = true;
    else if (id) { if (!out.ids.includes(id)) out.ids.push(id); }
    else if (!out.other.includes(token)) out.other.push(token);
  }
  return out;
}

export const formatRegions = (ids: string[], other: string[] = []) => [...ids, ...other].join(', ');

/** 沒有填地區＝未限定（視為與任何地區重疊）。 */
export const unrestricted = (r: RegionSet) => r.worldwide || (!r.ids.length && !r.other.length);

export function regionsOverlap(a: RegionSet, b: RegionSet): boolean {
  if (unrestricted(a) || unrestricted(b)) return true;
  return a.ids.some((x) => b.ids.includes(x)) || a.other.some((x) => b.other.includes(x));
}

/** 這組地區是否涵蓋某法域。 */
export const coversRegion = (r: RegionSet, region: string) => unrestricted(r) || r.ids.includes(region) || r.other.includes(region);

export type Medium = 'all' | 'print' | 'epub';
export const mediaOverlap = (a: Medium, b: Medium) => a === 'all' || b === 'all' || a === b;
export const coversMedium = (m: Medium, output: 'print' | 'epub') => m === 'all' || m === output;

/** 起訖日期（YYYY-MM-DD，可留空＝不限）是否重疊。 */
export function periodsOverlap(a: { start: string; end: string }, b: { start: string; end: string }): boolean {
  const aStart = a.start || '0000', aEnd = a.end || '9999', bStart = b.start || '0000', bEnd = b.end || '9999';
  return aStart <= bEnd && bStart <= aEnd;
}

/** 發行地區：版權頁「發行市場」可用法域 ID 或名稱，以逗號分隔；沒填時以出版法域為發行地區。 */
export function marketsOf(col: { distributionMarkets?: string; jurisdiction: string }): string[] {
  const parsed = parseRegions(col.distributionMarkets);
  if (parsed.ids.length || parsed.other.length) return [...parsed.ids, ...parsed.other];
  return (REGION_IDS as readonly string[]).includes(col.jurisdiction) ? [col.jurisdiction] : [];
}
