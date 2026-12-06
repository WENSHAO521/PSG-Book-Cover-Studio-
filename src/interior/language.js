export const BOOK_LANGUAGES = [
    { id: 'zh-Hant', name: '繁體中文' },
    { id: 'zh-Hans', name: '简体中文' },
    { id: 'en', name: 'English' },
    { id: 'ja', name: '日本語' },
    { id: 'ko', name: '한국어' },
    { id: 'de', name: 'Deutsch' },
    { id: 'fr', name: 'Français' },
];
export const isBookLanguage = (v) => BOOK_LANGUAGES.some((l) => l.id === v);
export const bookLanguage = (layout) => layout.language ?? (layout.script === 'tc' ? 'zh-Hant' : 'zh-Hans');
/** 西文書（英、德、法）：西文字族在前、彎引號、西文章號與圖表字樣。 */
export const isLatinLanguage = (l) => l === 'en' || l === 'de' || l === 'fr';
export const isCjkLanguage = (l) => !isLatinLanguage(l);
const latinChapter = (word) => (n) => `${word} ${n}`;
const zhChapter = (spaced) => (n, style, cn) => style === 'cn' ? `第${cn}章` : style === 'arabic' ? (spaced ? `第 ${n} 章` : `第${n}章`) : `Chapter ${n}`;
export const TERMS = {
    'zh-Hant': { toc: '目錄', setToc: '總目錄', lof: '圖目錄', lot: '表目錄', index: '索引', figure: '圖', table: '表', continued: '（續）', chapter: zhChapter(true), labelDot: false },
    'zh-Hans': { toc: '目录', setToc: '总目录', lof: '图目录', lot: '表目录', index: '索引', figure: '图', table: '表', continued: '（续）', chapter: zhChapter(true), labelDot: false },
    en: { toc: 'Contents', setToc: 'Complete Contents', lof: 'List of Figures', lot: 'List of Tables', index: 'Index', figure: 'Figure', table: 'Table', continued: '(continued)', chapter: latinChapter('Chapter'), labelDot: true },
    ja: { toc: '目次', setToc: '総目次', lof: '図版目次', lot: '表目次', index: '索引', figure: '図', table: '表', continued: '（続き）', chapter: zhChapter(false), labelDot: false },
    ko: { toc: '차례', setToc: '전체 차례', lof: '그림 차례', lot: '표 차례', index: '찾아보기', figure: '그림', table: '표', continued: '(계속)', chapter: (n, style) => (style === 'en' ? `Chapter ${n}` : style === 'arabic' ? `제 ${n} 장` : `제${n}장`), labelDot: false },
    de: { toc: 'Inhalt', setToc: 'Gesamtinhalt', lof: 'Abbildungsverzeichnis', lot: 'Tabellenverzeichnis', index: 'Register', figure: 'Abbildung', table: 'Tabelle', continued: '(Fortsetzung)', chapter: latinChapter('Kapitel'), labelDot: false },
    fr: { toc: 'Table des matières', setToc: 'Table générale', lof: 'Table des figures', lot: 'Liste des tableaux', index: 'Index', figure: 'Figure', table: 'Tableau', continued: '(suite)', chapter: latinChapter('Chapitre'), labelDot: false },
};
export const termsOf = (layout) => TERMS[bookLanguage(layout)];
/** 某個字是不是任何語言的預設字樣（換語言時只替換沒被使用者改過的標題）。 */
export const isDefaultTerm = (key, text) => Object.values(TERMS).some((t) => t[key] === text.trim());
/** 中文字形：中文以外的語言沿用原字形（正文中的漢字仍依此轉換）。 */
export const scriptFor = (l, fallback) => (l === 'zh-Hant' ? 'tc' : l === 'zh-Hans' ? 'sc' : fallback);
/** 換書籍語言：中文時同步字形；目錄、總目錄、圖表目錄與索引標題只替換仍是預設字樣的。 */
export function applyBookLanguage(it, lang) {
    it.layout.language = lang;
    if (it.layout.language2 === lang)
        delete it.layout.language2;
    it.layout.script = scriptFor(lang, it.layout.script);
    const t = TERMS[lang];
    const f = it.front;
    if (isDefaultTerm('toc', f.tocTitle))
        f.tocTitle = t.toc;
    if (isDefaultTerm('setToc', f.setTocTitle))
        f.setTocTitle = t.setToc;
    if (f.lofTitle !== undefined && isDefaultTerm('lof', f.lofTitle))
        f.lofTitle = t.lof;
    if (f.lotTitle !== undefined && isDefaultTerm('lot', f.lotTitle))
        f.lotTitle = t.lot;
    if (it.index && isDefaultTerm('index', it.index.title))
        it.index.title = t.index;
}
