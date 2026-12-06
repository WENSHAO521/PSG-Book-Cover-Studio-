import { COLOPHON_TYPE_TEMPLATES } from './colophonTerms';
const STANDARD = ['head', 'credits', 'production', 'publishing', 'original', 'physical', 'identifiers'];
const ORIGINAL_FIRST = ['head', 'original', 'credits', 'production', 'publishing', 'physical', 'identifiers'];
const ALL = ['originalTitle', 'originalAuthor', 'originalLanguage', 'originalPublished', 'originalPublisher', 'originalPlace', 'originalEdition', 'baseText', 'collated', 'history', 'editionType', 'editionYear'];
const REPRINT = ['originalTitle', 'originalPublished', 'originalPublisher', 'originalPlace', 'originalEdition', 'baseText', 'history', 'editionType', 'editionYear'];
export const TYPE_STYLE_RULES = {
    monograph: { id: 'monograph', sections: STANDARD, original: ALL, credits: 'default', setFirst: false, keepSameLanguage: false },
    edited: { id: 'edited', sections: STANDARD, original: ['originalTitle', 'originalPublished', 'originalPublisher', 'history', 'editionType'], credits: 'editors-first', setFirst: false, keepSameLanguage: false },
    proceedings: { id: 'proceedings', sections: STANDARD, original: ['originalTitle', 'originalPublished', 'originalPublisher', 'editionType'], credits: 'editors-first', setFirst: false, keepSameLanguage: false },
    translation: {
        id: 'translation', sections: ORIGINAL_FIRST, credits: 'original-first', setFirst: false, keepSameLanguage: true,
        original: ['originalTitle', 'originalAuthor', 'originalLanguage', 'originalPublished', 'originalPublisher', 'originalPlace', 'originalEdition', 'editionType'],
    },
    'classic-reprint': { id: 'classic-reprint', sections: ORIGINAL_FIRST, original: REPRINT, credits: 'original-first', setFirst: false, keepSameLanguage: false },
    'critical-edition': {
        id: 'critical-edition', sections: ORIGINAL_FIRST, credits: 'original-first', setFirst: false, keepSameLanguage: false,
        original: ['originalTitle', 'originalPublished', 'originalPublisher', 'originalPlace', 'originalEdition', 'baseText', 'collated', 'history', 'editionType', 'editionYear'],
    },
    annotated: {
        id: 'annotated', sections: ORIGINAL_FIRST, credits: 'original-first', setFirst: false, keepSameLanguage: false,
        original: ['originalTitle', 'originalPublished', 'originalPublisher', 'originalPlace', 'baseText', 'collated', 'editionType', 'editionYear'],
    },
    revised: { id: 'revised', sections: ORIGINAL_FIRST, original: ['originalPublished', 'originalPublisher', 'originalEdition', 'history', 'editionType', 'editionYear'], credits: 'default', setFirst: false, keepSameLanguage: false },
    'open-access': { id: 'open-access', sections: STANDARD, original: ['originalTitle', 'originalAuthor', 'originalPublished', 'originalPublisher', 'editionType'], credits: 'default', setFirst: false, keepSameLanguage: false },
    multilingual: { id: 'multilingual', sections: STANDARD, original: ALL, credits: 'default', setFirst: false, keepSameLanguage: true },
    multivolume: { id: 'multivolume', sections: STANDARD, original: ALL, credits: 'default', setFirst: true, keepSameLanguage: false },
};
const ROLES = (p) => new Set(p.content.contributors.flatMap((c) => c.roles.filter((r) => !r.review && r.role !== 'custom').map((r) => r.role)));
const anyOf = (set, list) => list.some((r) => set.has(r));
/** 依貢獻者角色與原著資料推薦出版類型（只是建議，不自動寫入）。 */
export function recommendPublicationType(p) {
    const roles = ROLES(p);
    const rights = p.content.colophon.rights;
    if (anyOf(roles, ['translator', 'co-translator', 'translator-editor', 'translator-annotator', 'translation-reviser']))
        return 'translation';
    if (anyOf(roles, ['collator', 'textual-critic', 'punctuator']))
        return 'critical-edition';
    if (anyOf(roles, ['annotator', 'annotating-editor']))
        return 'annotated';
    if (roles.has('reviser'))
        return 'revised';
    if (roles.has('original-author') || p.content.original)
        return 'reprint';
    if (rights.mode === 'cc' || (rights.mode === 'records' && (rights.records ?? []).some((r) => r.scope === 'original-work' && (r.status === 'cc' || r.status === 'cc0'))))
        return 'open-access';
    return 'original';
}
/** 出版類型 → 推薦的出版類型樣式。 */
export function recommendTypeStyle(p, type = p.content.colophon.rights.publicationType ?? recommendPublicationType(p)) {
    switch (type) {
        case 'translation': return 'translation';
        case 'reprint':
        case 'facsimile': return 'classic-reprint';
        case 'critical-edition': return 'critical-edition';
        case 'annotated': return 'annotated';
        case 'revised': return 'revised';
        case 'open-access': return 'open-access';
        default: break;
    }
    const roles = ROLES(p);
    if (p.volumes.length > 1)
        return 'multivolume';
    if (anyOf(roles, ['chief-editor', 'deputy-editor', 'editor', 'executive-editor']) && !anyOf(roles, ['author', 'co-author', 'corporate-author'].map((r) => r))) {
        return p.content.contributors.some((c) => c.chapters?.length) ? 'proceedings' : 'edited';
    }
    if (roles.has('compiler-author'))
        return 'edited';
    if (p.content.colophon.language2)
        return 'multilingual';
    return 'monograph';
}
/** 實際使用的樣式：使用者選定的優先，否則自動推薦。 */
export function effectiveTypeStyle(p) {
    const chosen = p.content.colophon.layout.typeTemplate;
    return chosen ? { id: chosen, auto: false } : { id: recommendTypeStyle(p), auto: true };
}
export const typeStyleLabel = (id) => COLOPHON_TYPE_TEMPLATES.find((t) => t.id === id)?.label ?? id;
const EDITORIAL = ['chief-editor', 'deputy-editor', 'editor', 'executive-editor', 'compiler', 'selector', 'series-editor'];
const ORIGINAL = ['original-author', 'author', 'co-author', 'corporate-author'];
/** 依樣式排列署名欄（穩定排序，只調整類別先後）。 */
export function orderCredits(rows, rule) {
    if (rule.credits === 'default')
        return rows;
    const first = rule.credits === 'editors-first' ? EDITORIAL : ORIGINAL;
    const rank = (x) => (x.line.roles.some((r) => r.role !== 'custom' && first.includes(r.role)) ? 0 : 1);
    return rows.map((x, i) => ({ x, i })).sort((a, b) => rank(a.x) - rank(b.x) || a.i - b.i).map(({ x }) => x);
}
