/**
 * 統一語言登錄（Language Registry）：書籍語言、版權頁語言、署名語言、原著語言、書目語言共用這一份。
 * 主要識別碼是 BCP 47 語言標籤。第一批七種語言已完成正文、封面、版權頁與書目輸出驗收（status: 'full'）；
 * 第二批語言有字體回退、文字方向、署名規則、角色與版權頁欄目詞典，但尚未經母語審校與完整輸出驗收，一律標為實驗性。
 * 新增語言或區域變體（例如 pt-BR、zh-HK）只要在 LANGUAGES 補一筆，並在 roles.ts、colophonTerms.ts 補詞典。
 */
export const CORE_LANGUAGES = ['zh-Hans', 'zh-Hant', 'en', 'ja', 'ko', 'de', 'fr'];
export const EXTENDED_LANGUAGES = ['es', 'pt', 'it', 'ru', 'ar', 'fa', 'he', 'tr', 'vi', 'th', 'id', 'ms', 'hi'];
const ZH_PUNCT = { colon: '：', list: '、', open: '（', close: '）', titleOpen: '《', titleClose: '》' };
const JA_PUNCT = { colon: '：', list: '、', open: '（', close: '）', titleOpen: '『', titleClose: '』' };
const LATIN_PUNCT = { colon: ': ', list: ', ', open: '(', close: ')', titleOpen: '', titleClose: '' };
const FR_PUNCT = { colon: ' : ', list: ', ', open: '(', close: ')', titleOpen: '« ', titleClose: ' »' };
const cjkNames = (list, roles, gap) => ({ order: 'family', join: '', list, last: list, roles, gap, by: '', roleFirst: false });
const westNames = (and, by, order = 'given') => ({ order, join: ' ', list: ', ', last: ` ${and} `, roles: ` ${and} `, gap: ' ', by, roleFirst: true });
const pad = (n) => String(n).padStart(2, '0');
const ymd = (sep) => (y, m, d) => [y, m && pad(m), m && d && pad(d)].filter(Boolean).join(sep);
const zhDate = (y, m, d) => `${y}年${m ? m + '月' : ''}${m && d ? d + '日' : ''}`;
const koDate = (y, m, d) => `${y}년${m ? ' ' + m + '월' : ''}${m && d ? ' ' + d + '일' : ''}`;
const monthName = (names, dayFirst) => (y, m, d) => {
    if (!m)
        return String(y);
    const month = names[m - 1] ?? String(m);
    return d ? (dayFirst ? `${d} ${month} ${y}` : `${month} ${d}, ${y}`) : `${month} ${y}`;
};
const EN_MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
const DE_MONTHS = ['Januar', 'Februar', 'März', 'April', 'Mai', 'Juni', 'Juli', 'August', 'September', 'Oktober', 'November', 'Dezember'];
const FR_MONTHS = ['janvier', 'février', 'mars', 'avril', 'mai', 'juin', 'juillet', 'août', 'septembre', 'octobre', 'novembre', 'décembre'];
const SERIF_LATIN = ['Noto Serif'];
const SANS_LATIN = ['Noto Sans'];
const full = { interior: 'full', cover: 'full', colophon: 'full', metadata: 'full' };
/** 第二批：沒有正文排版（不在書籍語言選單），版權頁與署名為實驗性，書目語言代碼正式支持。 */
const experimental = { interior: 'none', cover: 'experimental', colophon: 'experimental', metadata: 'full' };
export const LANGUAGES = {
    'zh-Hant': {
        tag: 'zh-Hant', name: '繁體中文', native: '繁體中文', dir: 'ltr', script: 'Hant',
        fonts: { serif: ['Noto Serif TC', 'Noto Serif SC'], sans: ['Noto Sans TC', 'Noto Sans SC'] },
        punct: ZH_PUNCT, names: cjkNames('　', '、', '　'), date: zhDate, onix: 'chi', epub: 'zh-Hant', support: full,
    },
    'zh-Hans': {
        tag: 'zh-Hans', name: '簡體中文', native: '简体中文', dir: 'ltr', script: 'Hans',
        fonts: { serif: ['Noto Serif SC', 'Noto Serif TC'], sans: ['Noto Sans SC', 'Noto Sans TC'] },
        punct: ZH_PUNCT, names: cjkNames('　', '、', '　'), date: zhDate, onix: 'chi', epub: 'zh-Hans', support: full,
    },
    en: {
        tag: 'en', name: '英文', native: 'English', dir: 'ltr', script: 'Latn',
        fonts: { serif: SERIF_LATIN, sans: SANS_LATIN }, punct: LATIN_PUNCT, names: westNames('and', 'by'),
        date: monthName(EN_MONTHS, false), onix: 'eng', epub: 'en', support: full,
    },
    ja: {
        tag: 'ja', name: '日文', native: '日本語', dir: 'ltr', script: 'Jpan',
        fonts: { serif: ['Noto Serif JP'], sans: ['Noto Sans JP'] }, punct: JA_PUNCT, names: cjkNames('、', '・', ' '),
        date: zhDate, onix: 'jpn', epub: 'ja', support: full,
    },
    ko: {
        tag: 'ko', name: '韓文', native: '한국어', dir: 'ltr', script: 'Kore',
        fonts: { serif: ['Noto Serif KR'], sans: ['Noto Sans KR'] },
        punct: { colon: ': ', list: ', ', open: '(', close: ')', titleOpen: '《', titleClose: '》' },
        names: { order: 'family', join: '', list: ', ', last: ', ', roles: '·', gap: ' ', by: '', roleFirst: false },
        date: koDate, onix: 'kor', epub: 'ko', support: full,
    },
    de: {
        tag: 'de', name: '德文', native: 'Deutsch', dir: 'ltr', script: 'Latn',
        fonts: { serif: SERIF_LATIN, sans: SANS_LATIN }, punct: LATIN_PUNCT, names: westNames('und', 'von'),
        date: (y, m, d) => (m ? (d ? `${d}. ${DE_MONTHS[m - 1]} ${y}` : `${DE_MONTHS[m - 1]} ${y}`) : String(y)), onix: 'ger', epub: 'de', support: full,
    },
    fr: {
        tag: 'fr', name: '法文', native: 'Français', dir: 'ltr', script: 'Latn',
        fonts: { serif: SERIF_LATIN, sans: SANS_LATIN }, punct: FR_PUNCT, names: westNames('et', 'par'),
        date: monthName(FR_MONTHS, true), onix: 'fre', epub: 'fr', support: full,
    },
    es: { tag: 'es', name: '西班牙文', native: 'Español', dir: 'ltr', script: 'Latn', fonts: { serif: SERIF_LATIN, sans: SANS_LATIN }, punct: LATIN_PUNCT, names: westNames('y', 'por'), date: ymd('-'), onix: 'spa', epub: 'es', support: experimental },
    pt: { tag: 'pt', name: '葡萄牙文', native: 'Português', dir: 'ltr', script: 'Latn', fonts: { serif: SERIF_LATIN, sans: SANS_LATIN }, punct: LATIN_PUNCT, names: westNames('e', 'por'), date: ymd('-'), onix: 'por', epub: 'pt', support: experimental },
    it: { tag: 'it', name: '意大利文', native: 'Italiano', dir: 'ltr', script: 'Latn', fonts: { serif: SERIF_LATIN, sans: SANS_LATIN }, punct: LATIN_PUNCT, names: westNames('e', 'di'), date: ymd('-'), onix: 'ita', epub: 'it', support: experimental },
    ru: { tag: 'ru', name: '俄文', native: 'Русский', dir: 'ltr', script: 'Cyrl', fonts: { serif: SERIF_LATIN, sans: SANS_LATIN }, punct: LATIN_PUNCT, names: { ...westNames('и', ''), roleFirst: false }, date: ymd('.'), onix: 'rus', epub: 'ru', support: experimental },
    ar: { tag: 'ar', name: '阿拉伯文', native: 'العربية', dir: 'rtl', script: 'Arab', fonts: { serif: ['Noto Naskh Arabic'], sans: ['Noto Sans Arabic'] }, punct: { colon: ': ', list: '، ', open: '(', close: ')', titleOpen: '«', titleClose: '»' }, names: { order: 'given', join: ' ', list: '، ', last: ' و', roles: ' و', gap: ' ', by: '', roleFirst: true }, date: ymd('/'), onix: 'ara', epub: 'ar', support: experimental },
    fa: { tag: 'fa', name: '波斯文', native: 'فارسی', dir: 'rtl', script: 'Arab', fonts: { serif: ['Noto Naskh Arabic'], sans: ['Noto Sans Arabic'] }, punct: { colon: ': ', list: '، ', open: '(', close: ')', titleOpen: '«', titleClose: '»' }, names: { order: 'given', join: ' ', list: '، ', last: ' و ', roles: ' و ', gap: ' ', by: '', roleFirst: true }, date: ymd('/'), onix: 'per', epub: 'fa', support: experimental },
    he: { tag: 'he', name: '希伯來文', native: 'עברית', dir: 'rtl', script: 'Hebr', fonts: { serif: ['Noto Serif Hebrew'], sans: ['Noto Sans Hebrew'] }, punct: LATIN_PUNCT, names: { order: 'given', join: ' ', list: ', ', last: ' ו', roles: ' ו', gap: ' ', by: '', roleFirst: true }, date: ymd('.'), onix: 'heb', epub: 'he', support: experimental },
    tr: { tag: 'tr', name: '土耳其文', native: 'Türkçe', dir: 'ltr', script: 'Latn', fonts: { serif: SERIF_LATIN, sans: SANS_LATIN }, punct: LATIN_PUNCT, names: { ...westNames('ve', ''), roleFirst: true }, date: ymd('.'), onix: 'tur', epub: 'tr', support: experimental },
    vi: { tag: 'vi', name: '越南文', native: 'Tiếng Việt', dir: 'ltr', script: 'Latn', fonts: { serif: SERIF_LATIN, sans: SANS_LATIN }, punct: LATIN_PUNCT, names: westNames('và', '', 'family'), date: ymd('/'), onix: 'vie', epub: 'vi', support: experimental },
    th: { tag: 'th', name: '泰文', native: 'ไทย', dir: 'ltr', script: 'Thai', fonts: { serif: ['Noto Serif Thai'], sans: ['Noto Sans Thai'] }, punct: LATIN_PUNCT, names: { order: 'given', join: ' ', list: ', ', last: ' และ ', roles: ' และ', gap: ' ', by: '', roleFirst: true }, date: ymd('/'), onix: 'tha', epub: 'th', support: experimental },
    id: { tag: 'id', name: '印度尼西亞文', native: 'Bahasa Indonesia', dir: 'ltr', script: 'Latn', fonts: { serif: SERIF_LATIN, sans: SANS_LATIN }, punct: LATIN_PUNCT, names: westNames('dan', 'oleh'), date: ymd('-'), onix: 'ind', epub: 'id', support: experimental },
    ms: { tag: 'ms', name: '馬來文', native: 'Bahasa Melayu', dir: 'ltr', script: 'Latn', fonts: { serif: SERIF_LATIN, sans: SANS_LATIN }, punct: LATIN_PUNCT, names: westNames('dan', 'oleh'), date: ymd('-'), onix: 'may', epub: 'ms', support: experimental },
    hi: { tag: 'hi', name: '印地文', native: 'हिन्दी', dir: 'ltr', script: 'Deva', fonts: { serif: ['Noto Serif Devanagari'], sans: ['Noto Sans Devanagari'] }, punct: LATIN_PUNCT, names: { order: 'given', join: ' ', list: ', ', last: ' और ', roles: ' और ', gap: ' ', by: '', roleFirst: false }, date: ymd('-'), onix: 'hin', epub: 'hi', support: experimental },
};
export const ALL_LANGUAGES = [...CORE_LANGUAGES, ...EXTENDED_LANGUAGES];
export const isLanguageTag = (v) => typeof v === 'string' && v in LANGUAGES;
export const isCoreLanguage = (v) => CORE_LANGUAGES.includes(v);
export const languageInfo = (tag) => LANGUAGES[tag];
export const isRtl = (tag) => LANGUAGES[tag].dir === 'rtl';
export const isCjk = (tag) => ['Hans', 'Hant', 'Jpan', 'Kore'].includes(LANGUAGES[tag].script);
export const isChinese = (tag) => tag === 'zh-Hans' || tag === 'zh-Hant';
/** 選單標示：實驗性語言加註。 */
export const languageLabel = (tag, aspect = 'colophon') => LANGUAGES[tag].name + (LANGUAGES[tag].support[aspect] === 'experimental' ? '（實驗性）' : '');
/** 舊資料或外部輸入的語言字串（zh、zh-CN、zh-TW、eng…）對應到登錄語言；認不出時傳回 null。 */
export function normalizeLanguage(raw) {
    if (typeof raw !== 'string' || !raw.trim())
        return null;
    const v = raw.trim();
    if (isLanguageTag(v))
        return v;
    const low = v.toLowerCase().replace('_', '-');
    if (/^zh-(hant|tw|hk|mo)/.test(low))
        return 'zh-Hant';
    if (/^zh(-|$)/.test(low))
        return 'zh-Hans';
    const base = low.split('-')[0];
    if (isLanguageTag(base))
        return base;
    const byOnix = ALL_LANGUAGES.find((t) => LANGUAGES[t].onix === base);
    return byOnix ?? null;
}
/** 語言代碼：ONIX List 74。 */
export const onixLanguage = (tag) => LANGUAGES[tag].onix;
