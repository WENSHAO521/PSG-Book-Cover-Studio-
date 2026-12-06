import type { ChineseScript, Interior, InteriorLayout } from '../core/types';

/**
 * 書籍語言：決定頁面 lang（瀏覽器依此套用斷行禁則與西文連字號）、預設字樣（目錄、章號、圖表、續）與預設字體。
 * 舊書稿沒有這一項，依中文字形視為簡體或繁體中文。原稿文字一律不翻譯，副語言只顯示作者填寫的內容。
 */
import { convertTocName, type TocNameKey } from './tocNames';

export type BookLanguage = 'zh-Hans' | 'zh-Hant' | 'en' | 'ja' | 'ko' | 'de' | 'fr';

export const BOOK_LANGUAGES: { id: BookLanguage; name: string }[] = [
  { id: 'zh-Hant', name: '繁體中文' },
  { id: 'zh-Hans', name: '简体中文' },
  { id: 'en', name: 'English' },
  { id: 'ja', name: '日本語' },
  { id: 'ko', name: '한국어' },
  { id: 'de', name: 'Deutsch' },
  { id: 'fr', name: 'Français' },
];

export const isBookLanguage = (v: unknown): v is BookLanguage => BOOK_LANGUAGES.some((l) => l.id === v);

export const bookLanguage = (layout: Pick<InteriorLayout, 'language' | 'script'>): BookLanguage =>
  layout.language ?? (layout.script === 'tc' ? 'zh-Hant' : 'zh-Hans');

/** 西文書（英、德、法）：西文字族在前、彎引號、西文章號與圖表字樣。 */
export const isLatinLanguage = (l: BookLanguage) => l === 'en' || l === 'de' || l === 'fr';
export const isCjkLanguage = (l: BookLanguage) => !isLatinLanguage(l);

/** 各語言的書籍固定用語。 */
export interface BookTerms {
  toc: string;
  setToc: string;
  lof: string;
  lot: string;
  index: string;
  figure: string;
  table: string;
  continued: string;
  /** 章號：cn 中文數字、arabic 阿拉伯數字、en 西文；依各語言語序 */
  chapter: (n: number, style: 'cn' | 'arabic' | 'en', cn: string) => string;
  /** 圖號、表號後面要不要加句點（西文慣例 Figure 1.） */
  labelDot: boolean;
}

const latinChapter = (word: string) => (n: number) => `${word} ${n}`;
const zhChapter = (spaced: boolean) => (n: number, style: 'cn' | 'arabic' | 'en', cn: string) =>
  style === 'cn' ? `第${cn}章` : style === 'arabic' ? (spaced ? `第 ${n} 章` : `第${n}章`) : `Chapter ${n}`;

export const TERMS: Record<BookLanguage, BookTerms> = {
  'zh-Hant': { toc: '目錄', setToc: '總目錄', lof: '圖目錄', lot: '表目錄', index: '索引', figure: '圖', table: '表', continued: '（續）', chapter: zhChapter(true), labelDot: false },
  'zh-Hans': { toc: '目录', setToc: '总目录', lof: '图目录', lot: '表目录', index: '索引', figure: '图', table: '表', continued: '（续）', chapter: zhChapter(true), labelDot: false },
  en: { toc: 'Contents', setToc: 'Complete Contents', lof: 'List of Figures', lot: 'List of Tables', index: 'Index', figure: 'Figure', table: 'Table', continued: '(continued)', chapter: latinChapter('Chapter'), labelDot: true },
  ja: { toc: '目次', setToc: '総目次', lof: '図版目次', lot: '表目次', index: '索引', figure: '図', table: '表', continued: '（続き）', chapter: zhChapter(false), labelDot: false },
  ko: { toc: '차례', setToc: '전체 차례', lof: '그림 차례', lot: '표 차례', index: '찾아보기', figure: '그림', table: '표', continued: '(계속)', chapter: (n, style) => (style === 'en' ? `Chapter ${n}` : style === 'arabic' ? `제 ${n} 장` : `제${n}장`), labelDot: false },
  de: { toc: 'Inhalt', setToc: 'Gesamtinhalt', lof: 'Abbildungsverzeichnis', lot: 'Tabellenverzeichnis', index: 'Register', figure: 'Abbildung', table: 'Tabelle', continued: '(Fortsetzung)', chapter: latinChapter('Kapitel'), labelDot: false },
  fr: { toc: 'Table des matières', setToc: 'Table générale', lof: 'Table des figures', lot: 'Liste des tableaux', index: 'Index', figure: 'Figure', table: 'Tableau', continued: '(suite)', chapter: latinChapter('Chapitre'), labelDot: false },
};

export const termsOf = (layout: Pick<InteriorLayout, 'language' | 'script'>) => TERMS[bookLanguage(layout)];

/** 某個字是不是任何語言的預設字樣（換語言時只替換沒被使用者改過的標題）。 */
export const isDefaultTerm = (key: 'toc' | 'setToc' | 'lof' | 'lot' | 'index', text: string) =>
  Object.values(TERMS).some((t) => t[key] === text.trim());

/** 中文字形：中文以外的語言沿用原字形（正文中的漢字仍依此轉換）。 */
export const scriptFor = (l: BookLanguage, fallback: ChineseScript): ChineseScript => (l === 'zh-Hant' ? 'tc' : l === 'zh-Hans' ? 'sc' : fallback);

/** 換書籍語言：中文時同步字形；目錄、總目錄、圖表目錄與索引標題只替換仍是預設字樣的。 */
export function applyBookLanguage(it: Interior, lang: BookLanguage): void {
  const from = bookLanguage(it.layout);
  const zhToZh = (from === 'zh-Hant' || from === 'zh-Hans') && (lang === 'zh-Hant' || lang === 'zh-Hans');
  it.layout.language = lang;
  if (it.layout.language2 === lang) delete it.layout.language2;
  it.layout.script = scriptFor(lang, it.layout.script);
  const t = TERMS[lang];
  const f = it.front;
  // 中文之間切換時，古籍等常用名稱（目次、總目、卷目…）換成對應字形；其餘只替換仍是預設字樣的
  const named = (key: TocNameKey, v: string) => (zhToZh ? convertTocName(key, v, lang) : undefined) ?? (isDefaultTerm(key, v) ? t[key] : v);
  f.tocTitle = named('toc', f.tocTitle);
  f.setTocTitle = named('setToc', f.setTocTitle);
  if (f.lofTitle !== undefined) f.lofTitle = named('lof', f.lofTitle);
  if (f.lotTitle !== undefined) f.lotTitle = named('lot', f.lotTitle);
  if (it.index && isDefaultTerm('index', it.index.title)) it.index.title = t.index;
}
