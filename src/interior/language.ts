import type { ChineseScript, Interior, InteriorLayout } from '../core/types';

/**
 * 書籍語言：決定頁面 lang（瀏覽器依此套用斷行禁則與西文連字號）、預設字樣（目錄、章號、圖表、續）與預設字體。
 * 舊書稿沒有這一項，依中文字形視為簡體或繁體中文。原稿文字一律不翻譯，副語言只顯示作者填寫的內容。
 */
import { convertTocName, type TocNameKey } from './tocNames';
import { isCjk, isLanguageTag, LANGUAGES, type LanguageTag } from '../core/languages';

/**
 * 書籍語言＝統一語言登錄（src/core/languages.ts）的全部語言。
 * 第一批七種（中、英、日、韓、德、法）為正式支持；其餘為實驗性：字體、文字方向、斷行與排印規則已接上
 * （src/interior/scriptTypography.ts），固定用語（目錄、圖、表、章…）未經母語審校。
 */
export type BookLanguage = LanguageTag;

/** 書籍語言選單：依文字系統分組，實驗性語言加註。 */
export const BOOK_LANGUAGE_GROUPS: { title: string; langs: BookLanguage[] }[] = [
  { title: '中日韓', langs: ['zh-Hant', 'zh-Hans', 'ja', 'ko'] },
  { title: '拉丁字母', langs: ['en', 'de', 'fr', 'es', 'it', 'pt', 'tr', 'vi', 'id', 'ms'] },
  { title: '西里爾字母、希臘字母', langs: ['ru', 'uk', 'mn', 'el'] },
  { title: '由右至左', langs: ['ar', 'fa', 'he'] },
  { title: '南亞、東南亞與藏文', langs: ['hi', 'sa', 'th', 'my', 'km', 'bo'] },
];

export const BOOK_LANGUAGES: { id: BookLanguage; name: string }[] = BOOK_LANGUAGE_GROUPS.flatMap((g) =>
  g.langs.map((id) => ({ id, name: `${LANGUAGES[id].native}\u3000${LANGUAGES[id].name}${LANGUAGES[id].support.interior === 'full' ? '' : '（實驗性）'}` })));

export const isBookLanguage = (v: unknown): v is BookLanguage => isLanguageTag(v);

export const bookLanguage = (layout: Pick<InteriorLayout, 'language' | 'script'>): BookLanguage =>
  layout.language ?? (layout.script === 'tc' ? 'zh-Hant' : 'zh-Hans');

/** 拉丁、西里爾、希臘字母的書（西文排法：西文字族在前、詞間斷行、可斷字）。 */
export const isLatinLanguage = (l: BookLanguage) => ['Latn', 'Cyrl', 'Grek'].includes(LANGUAGES[l].script);
/** 中日韓書：漢字排法（全形標點、中西間距、首行縮兩字、可直排）。 */
export const isCjkLanguage = (l: BookLanguage) => isCjk(l);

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
const T = (toc: string, setToc: string, lof: string, lot: string, index: string, figure: string, table: string, continued: string, chapterWord: string, labelDot = false): BookTerms =>
  ({ toc, setToc, lof, lot, index, figure, table, continued, chapter: latinChapter(chapterWord), labelDot });

export const TERMS: Record<BookLanguage, BookTerms> = {
  'zh-Hant': { toc: '目錄', setToc: '總目錄', lof: '圖目錄', lot: '表目錄', index: '索引', figure: '圖', table: '表', continued: '（續）', chapter: zhChapter(true), labelDot: false },
  'zh-Hans': { toc: '目录', setToc: '总目录', lof: '图目录', lot: '表目录', index: '索引', figure: '图', table: '表', continued: '（续）', chapter: zhChapter(true), labelDot: false },
  en: { toc: 'Contents', setToc: 'Complete Contents', lof: 'List of Figures', lot: 'List of Tables', index: 'Index', figure: 'Figure', table: 'Table', continued: '(continued)', chapter: latinChapter('Chapter'), labelDot: true },
  ja: { toc: '目次', setToc: '総目次', lof: '図版目次', lot: '表目次', index: '索引', figure: '図', table: '表', continued: '（続き）', chapter: zhChapter(false), labelDot: false },
  ko: { toc: '차례', setToc: '전체 차례', lof: '그림 차례', lot: '표 차례', index: '찾아보기', figure: '그림', table: '표', continued: '(계속)', chapter: (n, style) => (style === 'en' ? `Chapter ${n}` : style === 'arabic' ? `제 ${n} 장` : `제${n}장`), labelDot: false },
  de: { toc: 'Inhalt', setToc: 'Gesamtinhalt', lof: 'Abbildungsverzeichnis', lot: 'Tabellenverzeichnis', index: 'Register', figure: 'Abbildung', table: 'Tabelle', continued: '(Fortsetzung)', chapter: latinChapter('Kapitel'), labelDot: false },
  fr: { toc: 'Table des matières', setToc: 'Table générale', lof: 'Table des figures', lot: 'Liste des tableaux', index: 'Index', figure: 'Figure', table: 'Tableau', continued: '(suite)', chapter: latinChapter('Chapitre'), labelDot: false },
  // 第二批（實驗性）：用語取各語言出版物的常見寫法，未經母語審校
  es: T('Índice', 'Índice general', 'Índice de figuras', 'Índice de tablas', 'Índice analítico', 'Figura', 'Tabla', '(continuación)', 'Capítulo'),
  it: T('Indice', 'Indice generale', 'Indice delle figure', 'Indice delle tabelle', 'Indice analitico', 'Figura', 'Tabella', '(continua)', 'Capitolo'),
  pt: T('Sumário', 'Sumário geral', 'Lista de figuras', 'Lista de tabelas', 'Índice remissivo', 'Figura', 'Tabela', '(continuação)', 'Capítulo'),
  tr: T('İçindekiler', 'Genel içindekiler', 'Şekiller listesi', 'Tablolar listesi', 'Dizin', 'Şekil', 'Tablo', '(devam)', 'Bölüm'),
  vi: T('Mục lục', 'Mục lục chung', 'Danh mục hình', 'Danh mục bảng', 'Chỉ mục', 'Hình', 'Bảng', '(tiếp theo)', 'Chương'),
  id: T('Daftar Isi', 'Daftar Isi Lengkap', 'Daftar Gambar', 'Daftar Tabel', 'Indeks', 'Gambar', 'Tabel', '(lanjutan)', 'Bab'),
  ms: T('Kandungan', 'Kandungan Penuh', 'Senarai Rajah', 'Senarai Jadual', 'Indeks', 'Rajah', 'Jadual', '(sambungan)', 'Bab'),
  ru: T('Содержание', 'Общее содержание', 'Список иллюстраций', 'Список таблиц', 'Указатель', 'Рисунок', 'Таблица', '(продолжение)', 'Глава'),
  uk: T('Зміст', 'Загальний зміст', 'Перелік ілюстрацій', 'Перелік таблиць', 'Покажчик', 'Рисунок', 'Таблиця', '(продовження)', 'Розділ'),
  mn: T('Агуулга', 'Ерөнхий агуулга', 'Зургийн жагсаалт', 'Хүснэгтийн жагсаалт', 'Хэллэгийн жагсаалт', 'Зураг', 'Хүснэгт', '(үргэлжлэл)', 'Бүлэг'),
  el: T('Περιεχόμενα', 'Γενικά περιεχόμενα', 'Κατάλογος εικόνων', 'Κατάλογος πινάκων', 'Ευρετήριο', 'Εικόνα', 'Πίνακας', '(συνέχεια)', 'Κεφάλαιο'),
  ar: T('المحتويات', 'المحتويات العامة', 'قائمة الأشكال', 'قائمة الجداول', 'الفهرس', 'شكل', 'جدول', '(تابع)', 'الفصل'),
  fa: T('فهرست مطالب', 'فهرست کلی', 'فهرست تصاویر', 'فهرست جدول‌ها', 'نمایه', 'شکل', 'جدول', '(ادامه)', 'فصل'),
  he: T('תוכן העניינים', 'תוכן עניינים כללי', 'רשימת איורים', 'רשימת טבלאות', 'מפתח', 'איור', 'טבלה', '(המשך)', 'פרק'),
  hi: T('विषय-सूची', 'संपूर्ण विषय-सूची', 'चित्र-सूची', 'तालिका-सूची', 'अनुक्रमणिका', 'चित्र', 'तालिका', '(जारी)', 'अध्याय'),
  sa: T('विषयसूची', 'सम्पूर्णविषयसूची', 'चित्रसूची', 'सारणीसूची', 'अनुक्रमणिका', 'चित्रम्', 'सारणी', '(अनुवर्तते)', 'अध्यायः'),
  th: T('สารบัญ', 'สารบัญรวม', 'สารบัญภาพ', 'สารบัญตาราง', 'ดัชนี', 'ภาพที่', 'ตารางที่', '(ต่อ)', 'บทที่'),
  my: T('မာတိကာ', 'မာတိကာ အပြည့်အစုံ', 'ပုံများ', 'ဇယားများ', 'အညွှန်း', 'ပုံ', 'ဇယား', '(ဆက်)', 'အခန်း'),
  km: T('មាតិកា', 'មាតិកាទូទៅ', 'បញ្ជីរូបភាព', 'បញ្ជីតារាង', 'សន្ទស្សន៍', 'រូបភាព', 'តារាង', '(ត)', 'ជំពូក'),
  bo: T('དཀར་ཆག', 'དཀར་ཆག་ཆ་ཚང་།', 'རི་མོའི་ཐོ།', 'རེའུ་མིག་གི་ཐོ།', 'འཚོལ་བྱང་།', 'རི་མོ།', 'རེའུ་མིག', '(མུ་མཐུད།)', 'ལེའུ།'),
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

/**
 * 學術區塊（定義、定理…）在非中文書裡的預設名稱。只收常用的九種與已核對的語言；
 * 沒收的語言或種類用英文名稱，作者也可以在稿件裡直接寫該語言的名稱。
 */
type BoxTermKind = 'definition' | 'theorem' | 'proposition' | 'hypothesis' | 'proof' | 'case' | 'note' | 'exercise' | 'summary';
const BOX_TERMS: Partial<Record<BookLanguage, Partial<Record<BoxTermKind, string>>>> = {
  de: { definition: 'Definition', theorem: 'Satz', proposition: 'Proposition', hypothesis: 'Hypothese', proof: 'Beweis', case: 'Fallbeispiel', note: 'Anmerkung', exercise: 'Übungen', summary: 'Zusammenfassung' },
  fr: { definition: 'Définition', theorem: 'Théorème', proposition: 'Proposition', hypothesis: 'Hypothèse', proof: 'Démonstration', case: 'Étude de cas', note: 'Remarque', exercise: 'Exercices', summary: 'Résumé' },
  es: { definition: 'Definición', theorem: 'Teorema', proposition: 'Proposición', hypothesis: 'Hipótesis', proof: 'Demostración', case: 'Caso', note: 'Nota', exercise: 'Ejercicios', summary: 'Resumen' },
  it: { definition: 'Definizione', theorem: 'Teorema', proposition: 'Proposizione', hypothesis: 'Ipotesi', proof: 'Dimostrazione', case: 'Caso', note: 'Nota', exercise: 'Esercizi', summary: 'Sintesi' },
  pt: { definition: 'Definição', theorem: 'Teorema', proposition: 'Proposição', hypothesis: 'Hipótese', proof: 'Demonstração', case: 'Caso', note: 'Nota', exercise: 'Exercícios', summary: 'Resumo' },
  ru: { definition: 'Определение', theorem: 'Теорема', proposition: 'Утверждение', hypothesis: 'Гипотеза', proof: 'Доказательство', case: 'Пример', note: 'Примечание', exercise: 'Упражнения', summary: 'Резюме' },
  uk: { definition: 'Визначення', theorem: 'Теорема', proposition: 'Твердження', hypothesis: 'Гіпотеза', proof: 'Доведення', case: 'Приклад', note: 'Примітка', exercise: 'Вправи', summary: 'Підсумки' },
  el: { definition: 'Ορισμός', theorem: 'Θεώρημα', proposition: 'Πρόταση', hypothesis: 'Υπόθεση', proof: 'Απόδειξη', note: 'Σημείωση', exercise: 'Ασκήσεις', summary: 'Σύνοψη' },
  ar: { definition: 'تعريف', theorem: 'مبرهنة', proposition: 'قضية', hypothesis: 'فرضية', proof: 'برهان', case: 'دراسة حالة', note: 'ملاحظة', exercise: 'تمارين', summary: 'خلاصة' },
  fa: { definition: 'تعریف', theorem: 'قضیه', hypothesis: 'فرضیه', proof: 'اثبات', note: 'یادداشت', exercise: 'تمرین‌ها', summary: 'خلاصه' },
  he: { definition: 'הגדרה', theorem: 'משפט', hypothesis: 'השערה', proof: 'הוכחה', note: 'הערה', exercise: 'תרגילים', summary: 'סיכום' },
  hi: { definition: 'परिभाषा', theorem: 'प्रमेय', hypothesis: 'परिकल्पना', proof: 'उपपत्ति', note: 'टिप्पणी', exercise: 'अभ्यास', summary: 'सारांश' },
  th: { definition: 'นิยาม', theorem: 'ทฤษฎีบท', hypothesis: 'สมมติฐาน', proof: 'บทพิสูจน์', note: 'หมายเหตุ', exercise: 'แบบฝึกหัด', summary: 'สรุป' },
  vi: { definition: 'Định nghĩa', theorem: 'Định lý', proposition: 'Mệnh đề', hypothesis: 'Giả thuyết', proof: 'Chứng minh', note: 'Ghi chú', exercise: 'Bài tập', summary: 'Tóm tắt' },
};
/** 非中文書的區塊名稱；回傳 undefined 表示沿用原本的預設（中文或英文）。 */
export function boxTerm(lang: BookLanguage, kind: string): string | undefined {
  return (BOX_TERMS[lang] as Record<string, string> | undefined)?.[kind];
}
