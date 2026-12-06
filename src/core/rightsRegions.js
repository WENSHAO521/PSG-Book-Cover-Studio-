import { colophonTerms, REGION_IDS } from './colophonTerms';
const WORLDWIDE = new Set(['全球', '全世界', '世界', '全部地區', '全部地区', 'worldwide', 'world', 'global', 'all', 'ww']);
const SPLIT = /[,，、;；/|]+|\s+and\s+|[及和]/;
const NAME_TO_ID = (() => {
    const map = new Map();
    for (const lang of ['zh-Hant', 'zh-Hans', 'en']) {
        const t = colophonTerms(lang);
        for (const id of REGION_IDS) {
            const name = t.regions[id];
            map.set(name.toLowerCase(), id);
            map.set(name.replace(/^the /, '').toLowerCase(), id);
            map.set(name.replace(/^中國|^中国/, ''), id);
        }
    }
    for (const [k, v] of [['香港', 'HK'], ['澳門', 'MO'], ['澳门', 'MO'], ['台灣', 'TW'], ['台湾', 'TW'], ['臺灣', 'TW'], ['內地', 'CN'], ['内地', 'CN'], ['大陸', 'CN'], ['大陆', 'CN'], ['中國大陸', 'CN'], ['中国大陆', 'CN'], ['UK', 'GB'], ['usa', 'US'], ['hong kong', 'HK'], ['macao', 'MO'], ['macau', 'MO'], ['taiwan', 'TW'], ['mainland china', 'CN']])
        map.set(k.toLowerCase(), v);
    return map;
})();
export function parseRegions(text) {
    const out = { ids: [], other: [], worldwide: false };
    const isId = (x) => REGION_IDS.includes(x.toUpperCase());
    // 「HK CN」這類以空白分隔的代碼也接受；「the United States」等名稱保持完整
    const normalized = (text ?? '').replace(/Hong Kong, China/gi, 'HK').replace(/Maca[ou], China/gi, 'MO').replace(/Taiwan, China/gi, 'TW');
    const tokens = normalized.split(SPLIT).flatMap((x) => {
        const parts = x.trim().split(/\s+/);
        return parts.length > 1 && parts.every(isId) ? parts : [x];
    });
    for (const raw of tokens) {
        const token = raw.trim();
        if (!token)
            continue;
        const upper = token.toUpperCase();
        const id = REGION_IDS.includes(upper) ? upper : NAME_TO_ID.get(token.toLowerCase());
        if (WORLDWIDE.has(token.toLowerCase()))
            out.worldwide = true;
        else if (id) {
            if (!out.ids.includes(id))
                out.ids.push(id);
        }
        else if (!out.other.includes(token))
            out.other.push(token);
    }
    return out;
}
export const formatRegions = (ids, other = []) => [...ids, ...other].join(', ');
/** 沒有填地區＝未限定（視為與任何地區重疊）。 */
export const unrestricted = (r) => r.worldwide || (!r.ids.length && !r.other.length);
export function regionsOverlap(a, b) {
    if (unrestricted(a) || unrestricted(b))
        return true;
    return a.ids.some((x) => b.ids.includes(x)) || a.other.some((x) => b.other.includes(x));
}
/** 這組地區是否涵蓋某法域。 */
export const coversRegion = (r, region) => unrestricted(r) || r.ids.includes(region) || r.other.includes(region);
export const mediaOverlap = (a, b) => a === 'all' || b === 'all' || a === b;
export const coversMedium = (m, output) => m === 'all' || m === output;
/** 起訖日期（YYYY-MM-DD，可留空＝不限）是否重疊。 */
export function periodsOverlap(a, b) {
    const aStart = a.start || '0000', aEnd = a.end || '9999', bStart = b.start || '0000', bEnd = b.end || '9999';
    return aStart <= bEnd && bStart <= aEnd;
}
/** 發行地區：版權頁「發行市場」可用法域 ID 或名稱，以逗號分隔；沒填時以出版法域為發行地區。 */
export function marketsOf(col) {
    const parsed = parseRegions(col.distributionMarkets);
    if (parsed.ids.length || parsed.other.length)
        return [...parsed.ids, ...parsed.other];
    return REGION_IDS.includes(col.jurisdiction) ? [col.jurisdiction] : [];
}
