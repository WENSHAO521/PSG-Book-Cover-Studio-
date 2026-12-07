/**
 * 統一語言登錄（Language Registry）：書籍語言、版權頁語言、署名語言、原著語言、書目語言共用這一份。
 * 主要識別碼是 BCP 47 語言標籤。第一批七種語言已完成正文、封面、版權頁與書目輸出驗收（status: 'full'）；
 * 第二批語言有字體回退、文字方向、署名規則、角色與版權頁欄目詞典，但尚未經母語審校與完整輸出驗收，一律標為實驗性。
 * 新增語言或區域變體（例如 pt-BR、zh-HK）只要在 LANGUAGES 補一筆，並在 roles.ts、colophonTerms.ts 補詞典。
 */

export const CORE_LANGUAGES = ['zh-Hans', 'zh-Hant', 'en', 'ja', 'ko', 'de', 'fr'] as const;
export const EXTENDED_LANGUAGES = ['es', 'pt', 'it', 'ru', 'ar', 'fa', 'he', 'tr', 'vi', 'th', 'id', 'ms', 'hi', 'uk', 'el', 'sa', 'my', 'km', 'bo', 'mn'] as const;

/** 第一批：正式支持（正文、封面、版權頁、書目）。 */
export type CoreLanguage = (typeof CORE_LANGUAGES)[number];
/** 全部登錄語言。 */
export type LanguageTag = CoreLanguage | (typeof EXTENDED_LANGUAGES)[number];

export type ScriptCode = 'Hans' | 'Hant' | 'Latn' | 'Jpan' | 'Kore' | 'Cyrl' | 'Grek' | 'Arab' | 'Hebr' | 'Thai' | 'Deva' | 'Mymr' | 'Khmr' | 'Tibt';
export type SupportLevel = 'full' | 'experimental' | 'none';

/** 人名與署名規則。 */
export interface NameRules {
  /** 姓名顯示順序：family 姓在前（中日韓、越南）、given 名在前（西文） */
  order: 'family' | 'given';
  /** 姓與名之間 */
  join: string;
  /** 多個姓名之間 */
  list: string;
  /** 最後兩個姓名之間（西文用 and／et／und；中日韓與 list 相同） */
  last: string;
  /** 多個角色之間（中文「、」、日文「・」、韓文「·」；西文用 and 連接詞） */
  roles: string;
  /** 姓名與角色之間（中日韓） */
  gap: string;
  /** 西文的「由」：Edited by、Texte établi par、Einführung von */
  by: string;
  /** 角色片語是否寫在姓名前（西文 Edited by X）；中日韓為 false（王亞南 著） */
  roleFirst: boolean;
}

export interface Punctuation {
  /** 冒號（欄目與內容之間） */
  colon: string;
  /** 一般列舉 */
  list: string;
  /** 括號 */
  open: string;
  close: string;
  /** 書名號或引號 */
  titleOpen: string;
  titleClose: string;
}

export interface LanguageInfo {
  tag: LanguageTag;
  /** 介面用名稱（繁體中文介面） */
  name: string;
  /** 本族語名稱 */
  native: string;
  dir: 'ltr' | 'rtl';
  script: ScriptCode;
  /** 字體回退（襯線、無襯線），全部是 src/styles/fonts.css 已載入的開源字族 */
  fonts: { serif: string[]; sans: string[] };
  punct: Punctuation;
  names: NameRules;
  /** 日期格式 */
  date: (y: number, m?: number, d?: number) => string;
  /** ONIX List 74（ISO 639-2/B），已對照 EDItEUR Issue 75 */
  onix: string;
  /** EPUB dc:language（BCP 47） */
  epub: string;
  /** 已完成的輸出支持範圍 */
  support: { interior: SupportLevel; cover: SupportLevel; colophon: SupportLevel; metadata: SupportLevel };
}

const ZH_PUNCT: Punctuation = { colon: '：', list: '、', open: '（', close: '）', titleOpen: '《', titleClose: '》' };
const JA_PUNCT: Punctuation = { colon: '：', list: '、', open: '（', close: '）', titleOpen: '『', titleClose: '』' };
const LATIN_PUNCT: Punctuation = { colon: ': ', list: ', ', open: '(', close: ')', titleOpen: '', titleClose: '' };
const FR_PUNCT: Punctuation = { colon: ' : ', list: ', ', open: '(', close: ')', titleOpen: '« ', titleClose: ' »' };

const cjkNames = (list: string, roles: string, gap: string): NameRules => ({ order: 'family', join: '', list, last: list, roles, gap, by: '', roleFirst: false });
const westNames = (and: string, by: string, order: 'family' | 'given' = 'given'): NameRules => ({ order, join: ' ', list: ', ', last: ` ${and} `, roles: ` ${and} `, gap: ' ', by, roleFirst: true });

const pad = (n: number) => String(n).padStart(2, '0');
const ymd = (sep: string) => (y: number, m?: number, d?: number) => [y, m && pad(m), m && d && pad(d)].filter(Boolean).join(sep);
const zhDate = (y: number, m?: number, d?: number) => `${y}年${m ? m + '月' : ''}${m && d ? d + '日' : ''}`;
const koDate = (y: number, m?: number, d?: number) => `${y}년${m ? ' ' + m + '월' : ''}${m && d ? ' ' + d + '일' : ''}`;
const monthName = (names: string[], dayFirst: boolean) => (y: number, m?: number, d?: number) => {
  if (!m) return String(y);
  const month = names[m - 1] ?? String(m);
  return d ? (dayFirst ? `${d} ${month} ${y}` : `${month} ${d}, ${y}`) : `${month} ${y}`;
};
const EN_MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
const DE_MONTHS = ['Januar', 'Februar', 'März', 'April', 'Mai', 'Juni', 'Juli', 'August', 'September', 'Oktober', 'November', 'Dezember'];
const FR_MONTHS = ['janvier', 'février', 'mars', 'avril', 'mai', 'juin', 'juillet', 'août', 'septembre', 'octobre', 'novembre', 'décembre'];

const SERIF_LATIN = ['Noto Serif'];
const SANS_LATIN = ['Noto Sans'];
const full = { interior: 'full', cover: 'full', colophon: 'full', metadata: 'full' } as const;
/**
 * 第二批：正文排版、版權頁與署名為實驗性（字體、文字方向、斷行與排印規則已接上，固定用語未經母語審校），
 * 書目語言代碼正式支持。正文的排印規則見 src/interior/scriptTypography.ts。
 */
const experimental = { interior: 'experimental', cover: 'experimental', colophon: 'experimental', metadata: 'full' } as const;

export const LANGUAGES: Record<LanguageTag, LanguageInfo> = {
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
  uk: { tag: 'uk', name: '烏克蘭文', native: 'Українська', dir: 'ltr', script: 'Cyrl', fonts: { serif: SERIF_LATIN, sans: SANS_LATIN }, punct: LATIN_PUNCT, names: { ...westNames('і', ''), roleFirst: false }, date: ymd('.'), onix: 'ukr', epub: 'uk', support: experimental },
  el: { tag: 'el', name: '希臘文', native: 'Ελληνικά', dir: 'ltr', script: 'Grek', fonts: { serif: SERIF_LATIN, sans: SANS_LATIN }, punct: LATIN_PUNCT, names: { ...westNames('και', ''), roleFirst: false }, date: ymd('/'), onix: 'gre', epub: 'el', support: experimental },
  sa: { tag: 'sa', name: '梵文', native: 'संस्कृतम्', dir: 'ltr', script: 'Deva', fonts: { serif: ['Noto Serif Devanagari'], sans: ['Noto Sans Devanagari'] }, punct: LATIN_PUNCT, names: { order: 'given', join: ' ', list: ', ', last: ' च ', roles: ' च ', gap: ' ', by: '', roleFirst: false }, date: ymd('-'), onix: 'san', epub: 'sa', support: experimental },
  my: { tag: 'my', name: '緬甸文', native: 'မြန်မာ', dir: 'ltr', script: 'Mymr', fonts: { serif: ['Noto Sans Myanmar'], sans: ['Noto Sans Myanmar'] }, punct: { colon: ': ', list: '၊ ', open: '(', close: ')', titleOpen: '“', titleClose: '”' }, names: { order: 'given', join: ' ', list: '၊ ', last: ' နှင့် ', roles: ' နှင့် ', gap: ' ', by: '', roleFirst: false }, date: ymd('-'), onix: 'bur', epub: 'my', support: experimental },
  km: { tag: 'km', name: '高棉文', native: 'ខ្មែរ', dir: 'ltr', script: 'Khmr', fonts: { serif: ['Noto Sans Khmer'], sans: ['Noto Sans Khmer'] }, punct: LATIN_PUNCT, names: { order: 'family', join: ' ', list: ', ', last: ' និង ', roles: ' និង ', gap: ' ', by: '', roleFirst: false }, date: ymd('-'), onix: 'khm', epub: 'km', support: experimental },
  bo: { tag: 'bo', name: '藏文', native: 'བོད་ཡིག', dir: 'ltr', script: 'Tibt', fonts: { serif: ['Noto Serif Tibetan'], sans: ['Noto Serif Tibetan'] }, punct: { colon: '། ', list: '། ', open: '(', close: ')', titleOpen: '《', titleClose: '》' }, names: { order: 'given', join: ' ', list: '། ', last: ' དང་ ', roles: ' དང་ ', gap: ' ', by: '', roleFirst: false }, date: ymd('-'), onix: 'tib', epub: 'bo', support: experimental },
  mn: { tag: 'mn', name: '蒙古文（西里爾字母）', native: 'Монгол', dir: 'ltr', script: 'Cyrl', fonts: { serif: SERIF_LATIN, sans: SANS_LATIN }, punct: LATIN_PUNCT, names: { ...westNames('ба', ''), roleFirst: false }, date: ymd('.'), onix: 'mon', epub: 'mn', support: experimental },
  hi: { tag: 'hi', name: '印地文', native: 'हिन्दी', dir: 'ltr', script: 'Deva', fonts: { serif: ['Noto Serif Devanagari'], sans: ['Noto Sans Devanagari'] }, punct: LATIN_PUNCT, names: { order: 'given', join: ' ', list: ', ', last: ' और ', roles: ' और ', gap: ' ', by: '', roleFirst: false }, date: ymd('-'), onix: 'hin', epub: 'hi', support: experimental },
};

export const ALL_LANGUAGES = [...CORE_LANGUAGES, ...EXTENDED_LANGUAGES] as readonly LanguageTag[];
export const isLanguageTag = (v: unknown): v is LanguageTag => typeof v === 'string' && v in LANGUAGES;
export const isCoreLanguage = (v: unknown): v is CoreLanguage => (CORE_LANGUAGES as readonly string[]).includes(v as string);
export const languageInfo = (tag: LanguageTag): LanguageInfo => LANGUAGES[tag];
export const isRtl = (tag: LanguageTag) => LANGUAGES[tag].dir === 'rtl';
export const isCjk = (tag: LanguageTag) => ['Hans', 'Hant', 'Jpan', 'Kore'].includes(LANGUAGES[tag].script);
export const isChinese = (tag: LanguageTag) => tag === 'zh-Hans' || tag === 'zh-Hant';
/** 選單標示：實驗性語言加註。 */
export const languageLabel = (tag: LanguageTag, aspect: keyof LanguageInfo['support'] = 'colophon') =>
  LANGUAGES[tag].name + (LANGUAGES[tag].support[aspect] === 'experimental' ? '（實驗性）' : '');

/** 舊資料或外部輸入的語言字串（zh、zh-CN、zh-TW、eng…）對應到登錄語言；認不出時傳回 null。 */
export function normalizeLanguage(raw: unknown): LanguageTag | null {
  if (typeof raw !== 'string' || !raw.trim()) return null;
  const v = raw.trim();
  if (isLanguageTag(v)) return v;
  const low = v.toLowerCase().replace('_', '-');
  if (/^zh-(hant|tw|hk|mo)/.test(low)) return 'zh-Hant';
  if (/^zh(-|$)/.test(low)) return 'zh-Hans';
  const base = low.split('-')[0]!;
  if (isLanguageTag(base)) return base;
  const byOnix = ALL_LANGUAGES.find((t) => LANGUAGES[t].onix === base);
  return byOnix ?? null;
}

/** 語言代碼：ONIX List 74。 */
export const onixLanguage = (tag: LanguageTag) => LANGUAGES[tag].onix;
