import { DEFAULT_INTERIOR_TEMPLATE, interiorTemplate, resolveTemplateId } from '../interior/templates';
import { isPartIntroTitle } from './structure';
import { isHexColor, isPaletteId } from '../interior/palettes';
import { isBookLanguage } from '../interior/language';
import { parseFontFaces } from '../interior/fontFaces';
import { parseInteriorSlots } from './fontLibrary';
import { parseEditorialStyles, pruneStyles } from '../interior/styles/data';
const uid = () => typeof crypto !== 'undefined' && 'randomUUID' in crypto
    ? crypto.randomUUID()
    : `id-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;
export const LAYOUT_RANGE = {
    fontSize: { min: 7, max: 16 },
    leading: { min: 1.2, max: 2.6 },
    margin: { min: 8, max: 50 },
};
export function layoutFor(template, script = 'sc') {
    const t = interiorTemplate(template);
    return { template: t.id, script, ...t.defaults, masterRevision: 2 };
}
/** 圖目錄、表目錄的預設標題 */
export const listTitle = (kind, script, en = false) => en ? (kind === 'lof' ? 'List of Figures' : 'List of Tables') : kind === 'lof' ? (script === 'tc' ? '圖目錄' : '图目录') : script === 'tc' ? '表目錄' : '表目录';
export const defaultFront = (script = 'sc') => ({ titlePage: true, colophon: true, toc: true, tocDepth: 2, tocTitle: script === 'tc' ? '目錄' : '目录', setToc: 'first', setTocTitle: script === 'tc' ? '總目錄' : '总目录', setTocDepth: 1 });
/** 索引預設：繁體依筆畫、簡體依拼音排序，雙欄，多冊時集中在最後一冊。 */
export const defaultIndex = (script = 'sc') => ({ enabled: true, title: '索引', sort: script === 'tc' ? 'stroke' : 'pinyin', strokeOrder: 'cns', columns: 2, scope: 'book', terms: '' });
/** 參考文獻的預設值：GB/T 7714—2025 順序編碼制，只列有引用的條目，自動放在書末。 */
export const defaultBib = (script = 'sc') => ({
    entries: [],
    style: 'gb2025-numeric',
    customStyles: [],
    locale: 'auto',
    title: script === 'tc' ? '參考文獻' : '参考文献',
    include: 'cited',
    placement: 'auto',
});
export const bibOf = (it) => it.bib ?? defaultBib(it.layout.script);
export function defaultInterior(script = 'sc') {
    return { chapters: [], images: [], layout: layoutFor(DEFAULT_INTERIOR_TEMPLATE, script), front: defaultFront(script), paging: {}, index: defaultIndex(script) };
}
/** 讀出書稿的內文排版設定；舊專案沒有時給預設值（不寫回）。 */
export const interiorOf = (p) => p.interior ?? defaultInterior(p.style.script);
/** 讀出索引設定（PR #4 之前存的書稿沒有這一項）。 */
export const indexOf = (it) => it.index ?? defaultIndex(it.layout.script);
/** 編輯前確保書稿有內文排版設定。 */
export function ensureInterior(p) {
    if (!p.interior)
        p.interior = defaultInterior(p.style.script);
    if (!p.interior.index)
        p.interior.index = defaultIndex(p.interior.layout.script);
    return p.interior;
}
export const pagingOf = (p, volumeIndex) => {
    const v = p.volumes[volumeIndex];
    return (v && interiorOf(p).paging[v.id]) || { startPage: 1 };
};
// ---------- 章節 ----------
const H1 = /^#\s+(.+?)\s*#*\s*$/;
/** 章名：Markdown 第一個一級標題。 */
/** 標題行尾的副語言標題 {= Title}（雙語目錄用，作者自己寫，不自動翻譯）。 */
export const ALT_TITLE_TAIL = /\s*\{=\s*([^{}]*?)\s*\}\s*$/;
export const stripAltTitle = (t) => t.replace(ALT_TITLE_TAIL, '');
export function chapterTitle(md) {
    // 找到第一個章名即停止，不為長篇稿件先分配整章的行陣列。
    for (let start = 0; start <= md.length;) {
        const next = md.indexOf('\n', start);
        const line = md.slice(start, next === -1 ? md.length : next);
        start = next === -1 ? md.length + 1 : next + 1;
        const m = H1.exec(line.trim());
        // 行尾的 {#錨點} 是交叉引用用的，不算章名
        if (m)
            return stripAltTitle(m[1].replace(/\s*\{#[^\s{}#]+\}\s*$/, '')).replace(/\s*\{#[^\s{}#]+\}\s*$/, '').replace(/[*_`]/g, '').trim();
    }
    return '';
}
const SPECIAL = [
    ['preface', /^(前言|自序|preface)(?=$|[\s:：—–-])/i],
    ['foreword', /^(序言|代序|總序|总序|序|foreword)(?=$|[\s:：—–-])/i],
    ['editor-note', /^(凡例|編者的話|编者的话|editor's note|editor’s note)(?=$|[\s:：—–-])/i],
    ['introduction', /^(緒論|绪论|導論|导论|引論|引论|引言|緒言|绪言|導言|导言|introduction)(?=$|[\s:：—–-])/i],
    ['conclusion', /^(結語|结语|結論|结论|餘論|余论|總論|总论|conclusion|epilogue)(?=$|[\s:：—–-])/i],
    ['afterword', /^(後記|后记|跋文|跋|afterword)(?=$|[\s:：—–-])/i],
    ['acknowledgements', /^(致謝|致谢|acknowledg(?:e)?ments?)(?=$|[\s:：—–-])/i],
    ['dedication', /^(獻詞|献词|dedication)(?=$|[\s:：—–-])/i],
    ['bibliography', /^(參考文獻|参考文献|參考書目|参考书目|引用文獻|引用文献|bibliography|references|works cited)(?=$|[\s:：—–-])/i],
    ['appendix', /^(?:附錄|附录)(?:\s*[A-Z]|[一二三四五六七八九十百零〇兩两\d]+)?(?=$|[\s:：—–-])|^appendix(?:\s+[A-Z0-9]+)?(?=$|[\s:：—–-])/i],
    ['index', /^(索引|index)(?=$|[\s:：—–-])/i],
    ['notes', /^(注釋|注释|notes)(?=$|[\s:：—–-])/i],
    ['glossary', /^(名詞對照|名词对照|術語表|术语表|glossary)(?=$|[\s:：—–-])/i],
];
export function specialChapterRole(title) {
    return isPartIntroTitle(title) ? 'part-intro' : SPECIAL.find(([, pattern]) => pattern.test(title.trim()))?.[0];
}
export const isUnnumbered = (title) => specialChapterRole(title) !== undefined;
/** Explicit author appendix designator; do not invent a letter for an
 * unnamed appendix or infer a sequence from its position. */
export function appendixDesignator(title) {
    if (specialChapterRole(title) !== 'appendix')
        return;
    const t = title.trim();
    const letter = /^(?:附錄|附录|appendix)\s*([A-Z])(?=$|[\s:：—–-])/i.exec(t);
    if (letter)
        return letter[1].toUpperCase();
    const number = /^(?:附錄|附录|appendix)\s*([一二三四五六七八九十百零〇兩两\d]+)(?=$|[\s:：—–-])/i.exec(t);
    if (number)
        return /^appendix/i.test(t) ? 'App ' + number[1] : t.slice(0, 2) + number[1];
}
/** 作者自己寫在章名裡的章號，例如「第一章 文獻概述」「Chapter 3: Methods」。 */
const OWN_NUMBER = /^((?:第\s*[一二三四五六七八九十百零〇两兩\d]+\s*(?:[章篇編编卷講讲課课]|部(?!分)))|(?:chapter|part|kapitel|teil|chapitre|partie)\s+[\divxlc]+|제\s*\d+\s*[장부])[\s\u3000:：.．、—-]*/i;
export function splitOwnNumber(title) {
    const m = OWN_NUMBER.exec(title.trim());
    if (!m || m[0].trim().length >= title.trim().length)
        return null;
    return { label: m[1].replace(/\s+/g, m[1].startsWith('第') ? '' : ' '), title: title.trim().slice(m[0].length).trim() };
}
/** 依章名猜測章節種類。 */
export function guessKind(title) {
    const role = specialChapterRole(title);
    if (role && ['preface', 'foreword', 'editor-note', 'acknowledgements', 'dedication'].includes(role))
        return 'front';
    if (role && ['afterword', 'bibliography', 'appendix', 'index', 'notes', 'glossary'].includes(role))
        return 'back';
    return 'body';
}
/** 去掉 YAML front matter。 */
const stripFrontMatter = (md) => md.replace(/^\uFEFF?---\r?\n[\s\S]*?\r?\n(---|\.\.\.)\s*(\r?\n|$)/, '');
/**
 * 把一份 Markdown 依一級標題切成多章。沒有一級標題時整份當成一章，以 fallbackTitle 當章名。
 * 程式碼區塊裡的 # 不算標題。
 */
export function splitMarkdown(md, fallbackTitle = '') {
    const text = stripFrontMatter(md.replace(/\r\n?/g, '\n'));
    const lines = text.split('\n');
    const parts = [[]];
    let fence = false;
    for (const line of lines) {
        if (/^\s*(```|~~~)/.test(line))
            fence = !fence;
        if (!fence && H1.test(line.trim()) && parts[parts.length - 1].some((l) => l.trim()))
            parts.push([]);
        parts[parts.length - 1].push(line);
    }
    const chunks = parts.map((p) => p.join('\n').trim()).filter(Boolean);
    if (chunks.length === 0)
        return [];
    // 第一個一級標題之前的零星文字併到第一章
    if (chunks.length > 1 && !chapterTitle(chunks[0])) {
        const head = chunks.shift();
        chunks[0] = chunks[0].replace(/^(#\s+.+\n?)/, `$1\n${head}\n\n`);
    }
    return chunks.map((c) => (chapterTitle(c) ? c : `# ${fallbackTitle || '未命名章節'}\n\n${c}`));
}
/** Correct old introduction classifications without changing explicit placement. */
export function effectiveChapterKind(chapter) {
    return !chapter.kindManual && chapter.kind === 'front' && specialChapterRole(chapterTitle(chapter.md)) === 'introduction' ? 'body' : chapter.kind;
}
export function createChapter(md, volume = 0, kind) {
    return { id: uid(), kind: kind ?? guessKind(chapterTitle(md)), ...(kind !== undefined ? { kindManual: true } : {}), volume, md };
}
export function createImage(name, src, width, height) {
    return { id: uid(), name, src, width, height };
}
/** 圖片引用的比對鍵：只看檔名（不含路徑與大小寫），網址參數不算。 */
export const imageKey = (ref) => {
    let s = ref.trim().replace(/^<|>$/g, '').split(/[?#]/)[0] ?? '';
    try {
        s = decodeURIComponent(s);
    }
    catch {
        // 保留原字串
    }
    return (s.split(/[\\/]/).pop() ?? '').toLowerCase();
};
export function findImage(images, ref) {
    const key = imageKey(ref);
    if (!key)
        return undefined;
    return images.find((i) => i.name.toLowerCase() === key) ?? images.find((i) => i.name.toLowerCase().replace(/\.[a-z0-9]+$/, '') === key.replace(/\.[a-z0-9]+$/, ''));
}
// ---------- 字數 ----------
const CJK = /[㐀-鿿豈-﫿\u{20000}-\u{3134f}]/u;
// 稿件頁每次重繪都要算各章與全書字數；長書稿每次要掃幾十萬字，所以按內容記住結果。
const wordCache = new Map();
const WORD_CACHE_MAX = 400;
/** 字數：中日韓字元每字算一字，西文每個單字算一字。Markdown 標記不算。 */
export function wordCount(md) {
    const hit = wordCache.get(md);
    if (hit !== undefined)
        return hit;
    const n = countWords(md);
    if (wordCache.size >= WORD_CACHE_MAX)
        wordCache.delete(wordCache.keys().next().value);
    wordCache.set(md, n);
    return n;
}
function countWords(md) {
    const text = md
        .replace(/```[\s\S]*?```/g, ' ')
        // 索引標記只算顯示的文字：[[詞]]、[[顯示|索引詞]]、[[|只標記]]
        .replace(/\[\[([^\]|]*)(?:\|[^\]]*)?\]\]/g, '$1')
        .replace(/!\[([^\]]*)\]\([^)]*\)(\{[^}]*\})?/g, '$1')
        .replace(/\[\^[^\]]+\]:?/g, ' ')
        .replace(/\[([^\]]*)\]\([^)]*\)/g, '$1')
        .replace(/<[^>]+>/g, ' ')
        .replace(/[#>*_`|~\-=:[\]()]/g, ' ');
    let n = 0;
    for (const ch of text)
        if (CJK.test(ch))
            n++;
    const latin = text.replace(new RegExp(CJK.source, 'gu'), ' ').match(/[A-Za-z0-9À-ɏ]+(?:['’][A-Za-z]+)*/g);
    return n + (latin?.length ?? 0);
}
/** 章首頁章號、章名字號的可調範圍（pt） */
export const CHAPTER_SIZE = { label: { min: 6, max: 24 }, title: { min: 12, max: 48 } };
/** 章首插畫的預設設定 */
export const DEFAULT_OPENING_ART = { mode: 'default', opacity: 100, scale: 100, x: 0, y: 0, fit: 'cover' };
/** 版權頁慣用的「千字」寫法。 */
export const thousandWords = (n, script) => `${Math.max(1, Math.round(n / 1000))} ${script === 'tc' ? '千字' : '千字'}`;
// ---------- 讀檔驗證 ----------
const isObj = (v) => typeof v === 'object' && v !== null && !Array.isArray(v);
const str = (v, fallback = '') => (typeof v === 'string' ? v : fallback);
const num = (v, fallback, min, max) => typeof v === 'number' && Number.isFinite(v) && v >= min && v <= max ? v : fallback;
const pick = (v, list, fallback) => (list.includes(v) ? v : fallback);
const IMAGE_URL = /^data:image\/(png|jpeg|webp);base64,[A-Za-z0-9+/=]+$/;
const HEAD_SOURCES = ['book', 'volume', 'part', 'chapter', 'section', 'custom', 'none'];
/** 書眉與頁碼的進階設定：舊書稿沒有這些欄位，就不寫進去，排版結果不變。 */
function optionalHeads(l) {
    const out = {};
    if (HEAD_SOURCES.includes(l.headVerso))
        out.headVerso = l.headVerso;
    if (HEAD_SOURCES.includes(l.headRecto))
        out.headRecto = l.headRecto;
    if (typeof l.headCustom === 'string')
        out.headCustom = l.headCustom.slice(0, 80);
    if (l.folioStyle === 'roman' || l.folioStyle === 'arabic')
        out.folioStyle = l.folioStyle;
    if (typeof l.folioPrefix === 'string')
        out.folioPrefix = l.folioPrefix.slice(0, 8);
    if (typeof l.folioSuffix === 'string')
        out.folioSuffix = l.folioSuffix.slice(0, 8);
    if (['auto', 'center', 'top', 'half', 'left', 'number'].includes(l.partStyle))
        out.partStyle = l.partStyle;
    if (l.partIntro === 'same' || l.partIntro === 'next')
        out.partIntro = l.partIntro;
    if (l.chapterOpening === 'dedicated' || l.chapterOpening === 'inline')
        out.chapterOpening = l.chapterOpening;
    if (typeof l.partFolio === 'boolean')
        out.partFolio = l.partFolio;
    if (typeof l.partRecto === 'boolean')
        out.partRecto = l.partRecto;
    if (typeof l.chapterTextRecto === 'boolean')
        out.chapterTextRecto = l.chapterTextRecto;
    if (l.hyphenate === false)
        out.hyphenate = false;
    if (typeof l.chapterLabelSize === 'number')
        out.chapterLabelSize = num(l.chapterLabelSize, 10, CHAPTER_SIZE.label.min, CHAPTER_SIZE.label.max);
    if (typeof l.chapterTitleSize === 'number')
        out.chapterTitleSize = num(l.chapterTitleSize, 22, CHAPTER_SIZE.title.min, CHAPTER_SIZE.title.max);
    if (typeof l.chapterFolio === 'boolean')
        out.chapterFolio = l.chapterFolio;
    if (isPaletteId(l.palette) && l.palette !== 'default')
        out.palette = l.palette;
    if (isHexColor(l.accentColor)) {
        out.accentColor = l.accentColor.toLowerCase();
        if (isHexColor(l.accentColor2))
            out.accentColor2 = l.accentColor2.toLowerCase();
    }
    const cs = parseChapterStyle(l.chapterStyle);
    if (cs)
        out.chapterStyle = cs;
    for (const key of ['art', 'partArt']) {
        const a = l[key];
        if (!isObj(a))
            continue;
        out[key] = {
            mode: pick(a.mode, ['default', 'off', 'custom'], 'default'),
            ...(typeof a.imageId === 'string' && a.imageId ? { imageId: a.imageId } : {}),
            opacity: num(a.opacity, 100, 10, 100),
            scale: num(a.scale, 100, 25, 150),
            x: num(a.x, 0, -50, 50),
            y: num(a.y, 0, -50, 50),
            fit: pick(a.fit, ['cover', 'contain'], 'cover'),
        };
    }
    return out;
}
export const CHAPTER_STYLE_KINDS = ['center', 'left', 'number', 'band', 'image-top', 'image-bottom', 'image-side', 'background', 'block'];
/** 各構圖的預設值；圖片構圖預設獨佔一頁。 */
export function chapterStyleDefaults(kind) {
    const base = { kind, dedicated: false, align: 'left', top: 28, rule: true, imageSize: 40, opacity: 100, fit: 'cover' };
    switch (kind) {
        case 'center': return { ...base, align: 'center', top: 30 };
        case 'left': return base;
        case 'number': return { ...base, top: 24, rule: false };
        case 'band': return { ...base, dedicated: true, top: 34, imageSize: 14 };
        case 'image-top': return { ...base, top: 50, imageSize: 42 };
        case 'image-bottom': return { ...base, dedicated: true, top: 22, imageSize: 45 };
        case 'image-side': return { ...base, dedicated: true, top: 36, imageSize: 38 };
        case 'background': return { ...base, dedicated: true, align: 'center', top: 38, opacity: 35, rule: false };
        // 大面積色塊：頁面上方整片重點色，章名反白排在色塊裡
        case 'block': return { ...base, dedicated: true, top: 14, imageSize: 46, rule: false };
    }
}
export function parseChapterStyle(raw) {
    if (!isObj(raw) || !CHAPTER_STYLE_KINDS.includes(raw.kind))
        return undefined;
    const d = chapterStyleDefaults(raw.kind);
    return {
        kind: d.kind,
        dedicated: typeof raw.dedicated === 'boolean' ? raw.dedicated : d.dedicated,
        align: pick(raw.align, ['left', 'center', 'right'], d.align),
        top: num(raw.top, d.top, 5, 85),
        rule: typeof raw.rule === 'boolean' ? raw.rule : d.rule,
        ...(typeof raw.imageId === 'string' && raw.imageId ? { imageId: raw.imageId } : {}),
        imageSize: num(raw.imageSize, d.imageSize, 5, 100),
        opacity: num(raw.opacity, d.opacity, 5, 100),
        fit: pick(raw.fit, ['cover', 'contain'], d.fit),
        ...(typeof raw.color === 'string' && /^#[0-9a-f]{6}$/i.test(raw.color) ? { color: raw.color } : {}),
        ...(raw.parts === true ? { parts: true } : {}),
        ...(raw.matter === true ? { matter: true } : {}),
    };
}
export function parseInterior(raw, script, volumeCount) {
    if (!isObj(raw))
        return undefined;
    const stored = isObj(raw.layout) ? raw.layout : {};
    const template = resolveTemplateId(stored.template) ?? DEFAULT_INTERIOR_TEMPLATE;
    // 舊模板（2026-11 以前的 40 款、2026-12-02 刪除的 48 款）一律換成對應的新模板並套用新版預設值；
    // 只保留排列方向（直排書仍直排）與字形（繁簡），其餘版式設定重設。
    const migrated = typeof stored.template === 'string' && stored.template !== template;
    const l = migrated ? { direction: stored.direction, script: stored.script } : { ...stored };
    const d = layoutFor(template, script);
    const fonts = ['serif', 'sans', 'kai'];
    const layout = {
        template,
        masterRevision: 2,
        bodyFont: pick(l.bodyFont, fonts, d.bodyFont),
        headFont: pick(l.headFont, fonts, d.headFont),
        fontSize: num(l.fontSize, d.fontSize, LAYOUT_RANGE.fontSize.min, LAYOUT_RANGE.fontSize.max),
        leading: num(l.leading, d.leading, LAYOUT_RANGE.leading.min, LAYOUT_RANGE.leading.max),
        marginTop: num(l.marginTop, d.marginTop, LAYOUT_RANGE.margin.min, LAYOUT_RANGE.margin.max),
        marginBottom: num(l.marginBottom, d.marginBottom, LAYOUT_RANGE.margin.min, LAYOUT_RANGE.margin.max),
        marginInner: num(l.marginInner, d.marginInner, LAYOUT_RANGE.margin.min, LAYOUT_RANGE.margin.max),
        marginOuter: num(l.marginOuter, d.marginOuter, LAYOUT_RANGE.margin.min, LAYOUT_RANGE.margin.max),
        columns: l.columns === 2 ? 2 : l.columns === 1 ? 1 : d.columns,
        ...(typeof l.columnRule === 'boolean' ? { columnRule: l.columnRule } : {}),
        ...(typeof l.balanceLastColumns === 'boolean' ? { balanceLastColumns: l.balanceLastColumns } : d.balanceLastColumns !== undefined ? { balanceLastColumns: d.balanceLastColumns } : {}),
        chapterRecto: typeof l.chapterRecto === 'boolean' ? l.chapterRecto : d.chapterRecto,
        chapterNumbering: pick(l.chapterNumbering, ['cn', 'arabic', 'en', 'none'], d.chapterNumbering),
        headingNumbers: typeof l.headingNumbers === 'boolean' ? l.headingNumbers : d.headingNumbers,
        noteNumbering: pick(l.noteNumbering, ['page', 'chapter', 'endnote'], d.noteNumbering),
        runningHead: pick(l.runningHead, ['both', 'chapter', 'none'], d.runningHead),
        folio: pick(l.folio, ['bottom-center', 'bottom-outer', 'top-outer', 'bottom-inner', 'top-inner'], d.folio),
        // 模板預設的章首起排方式（例如素簡、叢書是章題與正文同頁）：舊書換模板或尚未自訂時沿用
        ...(l.chapterOpening === undefined && d.chapterOpening ? { chapterOpening: d.chapterOpening } : {}),
        ...optionalHeads(l),
        justify: typeof l.justify === 'boolean' ? l.justify : d.justify,
        indent: typeof l.indent === 'boolean' ? l.indent : d.indent,
        floatFigures: typeof l.floatFigures === 'boolean' ? l.floatFigures : d.floatFigures,
        direction: pick(l.direction, ['horizontal', 'vertical'], d.direction),
        punct: typeof l.punct === 'boolean' ? l.punct : d.punct,
        quotes: pick(l.quotes, ['auto', 'corner', 'curly', 'keep'], d.quotes),
        autospace: typeof l.autospace === 'boolean' ? l.autospace : d.autospace,
        latinFont: pick(l.latinFont, ['match', 'cjk'], d.latinFont),
        parenFont: pick(l.parenFont, ['none', 'serif', 'sans', 'kai'], d.parenFont),
        parenScale: num(l.parenScale, d.parenScale, 0.7, 1.2),
        script: l.script === 'tc' ? 'tc' : l.script === 'sc' ? 'sc' : script,
        ...(isBookLanguage(stored.language) ? { language: stored.language } : {}),
        ...(isBookLanguage(stored.language2) && stored.language2 !== stored.language ? { language2: stored.language2 } : {}),
        ...(parseFontFaces(stored.fontFaces) ? { fontFaces: parseFontFaces(stored.fontFaces) } : {}),
        ...(parseInteriorSlots(stored.fontSlots) ? { fontSlots: parseInteriorSlots(stored.fontSlots) } : {}),
    };
    const f = isObj(raw.front) ? raw.front : {};
    const df = defaultFront(layout.script);
    const front = {
        titlePage: typeof f.titlePage === 'boolean' ? f.titlePage : df.titlePage,
        ...(typeof f.halfTitle === 'boolean' ? { halfTitle: f.halfTitle } : {}),
        ...(typeof f.seriesTitle === 'string' ? { seriesTitle: f.seriesTitle } : {}),
        ...(typeof f.volumeTitlePage === 'boolean' ? { volumeTitlePage: f.volumeTitlePage } : {}),
        colophon: typeof f.colophon === 'boolean' ? f.colophon : df.colophon,
        toc: typeof f.toc === 'boolean' ? f.toc : df.toc,
        tocDepth: f.tocDepth === 1 || f.tocDepth === 3 ? f.tocDepth : 2,
        tocTitle: str(f.tocTitle, df.tocTitle),
        ...(f.lof === true ? { lof: true } : {}),
        ...(typeof f.lofTitle === 'string' ? { lofTitle: f.lofTitle } : {}),
        ...(f.lot === true ? { lot: true } : {}),
        ...(typeof f.lotTitle === 'string' ? { lotTitle: f.lotTitle } : {}),
        ...(typeof f.tocPartFolio === 'boolean' ? { tocPartFolio: f.tocPartFolio } : {}),
        ...(typeof f.setTocPartFolio === 'boolean' ? { setTocPartFolio: f.setTocPartFolio } : {}),
        ...(typeof f.tocPartIntro === 'boolean' ? { tocPartIntro: f.tocPartIntro } : {}),
        ...(typeof f.setTocPartIntro === 'boolean' ? { setTocPartIntro: f.setTocPartIntro } : {}),
        ...(typeof f.tocChapterBold === 'boolean' ? { tocChapterBold: f.tocChapterBold } : {}),
        ...(typeof f.setTocChapterBold === 'boolean' ? { setTocChapterBold: f.setTocChapterBold } : {}),
        setToc: pick(f.setToc, ['off', 'first', 'every'], df.setToc),
        setTocTitle: str(f.setTocTitle, df.setTocTitle),
        setTocDepth: f.setTocDepth === 2 || f.setTocDepth === 3 ? f.setTocDepth : 1,
    };
    const chapters = (Array.isArray(raw.chapters) ? raw.chapters : []).filter(isObj).map((c) => ({
        id: str(c.id) || uid(),
        kind: effectiveChapterKind({ kind: pick(c.kind, ['front', 'body', 'back'], guessKind(chapterTitle(str(c.md)))), kindManual: c.kindManual === true, md: str(c.md) }),
        ...(c.kindManual === true ? { kindManual: true } : {}),
        volume: Math.min(Math.max(0, Math.round(num(c.volume, 0, 0, 999))), Math.max(0, volumeCount - 1)),
        md: str(c.md),
        ...(c.role === 'part' || c.role === 'chapter' ? { role: c.role } : {}),
        ...chapterOpts(c.opts),
    }));
    const images = (Array.isArray(raw.images) ? raw.images : []).filter(isObj).flatMap((i) => typeof i.src === 'string' && IMAGE_URL.test(i.src)
        ? [{ id: str(i.id) || uid(), name: str(i.name, 'image'), src: i.src, width: num(i.width, 1000, 1, 20000), height: num(i.height, 1000, 1, 20000) }]
        : []);
    const paging = {};
    if (isObj(raw.paging)) {
        for (const [k, v] of Object.entries(raw.paging)) {
            if (!isObj(v))
                continue;
            paging[k] = { startPage: v.startPage === null ? null : num(v.startPage, 1, 1, 9999) };
        }
    }
    const x = isObj(raw.index) ? raw.index : {};
    const di = defaultIndex(layout.script);
    const index = {
        enabled: typeof x.enabled === 'boolean' ? x.enabled : di.enabled,
        title: str(x.title, di.title),
        sort: pick(x.sort, ['stroke', 'pinyin'], di.sort),
        strokeOrder: pick(x.strokeOrder, ['cns', 'icu'], di.strokeOrder),
        columns: x.columns === 1 ? 1 : x.columns === 2 ? 2 : di.columns,
        scope: pick(x.scope, ['volume', 'book'], di.scope),
        terms: str(x.terms).slice(0, 200000),
    };
    const bib = parseBib(raw.bib, layout.script);
    const overlays = parseOverlays(raw.overlays);
    // 分冊 ID 在讀檔這一層還不知道（只知道冊數），分冊設定原樣保留；指向已刪章節的設定清掉
    const styles = pruneStyles(parseEditorialStyles(raw.styles), undefined, chapters.map((c) => c.id));
    return { chapters, images, layout, front, paging, index, ...(bib ? { bib } : {}), ...(overlays.length ? { overlays } : {}), ...(styles && Object.keys(styles).length > 1 ? { styles } : {}) };
}
/** 讀回頁面圖片：數值夾在合理範圍，不認得的欄位丟掉。 */
export function parseOverlays(raw) {
    if (!Array.isArray(raw))
        return [];
    return raw.filter(isObj).slice(0, 200).flatMap((o) => {
        if (typeof o.imageId !== 'string' || !o.imageId)
            return [];
        return [{
                id: str(o.id) || uid(),
                imageId: o.imageId,
                scope: pick(o.scope, ['all', 'body', 'opening', 'part', 'front', 'title', 'toc', 'front-opening', 'back-opening', 'index', 'chapter', 'pages'], 'opening'),
                ...(typeof o.chapter === 'string' && o.chapter ? { chapter: o.chapter } : {}),
                ...(o.chapterPages === 'all' || o.chapterPages === 'opening' ? { chapterPages: o.chapterPages } : {}),
                ...(typeof o.pages === 'string' ? { pages: o.pages.slice(0, 500) } : {}),
                side: pick(o.side, ['both', 'recto', 'verso'], 'both'),
                x: num(o.x, 50, -50, 150),
                y: num(o.y, 50, -50, 150),
                width: num(o.width, 40, 5, 400),
                opacity: num(o.opacity, 100, 5, 100),
                layer: pick(o.layer, ['below', 'above'], 'below'),
                mirror: o.mirror !== false,
                ...(o.hidden === true ? { hidden: true } : {}),
            }];
    });
}
function parseBib(raw, script) {
    if (!isObj(raw))
        return undefined;
    const d = defaultBib(script);
    const entries = (Array.isArray(raw.entries) ? raw.entries : []).filter(isObj).filter((e) => typeof e.id === 'string' && e.id).slice(0, 5000);
    const customStyles = (Array.isArray(raw.customStyles) ? raw.customStyles : []).filter(isObj).flatMap((c) => typeof c.xml === 'string' && typeof c.id === 'string' ? [{ id: c.id, name: str(c.name, c.id), xml: c.xml.slice(0, 2_000_000) }] : []);
    return {
        entries,
        style: str(raw.style, d.style),
        customStyles,
        locale: pick(raw.locale, ['auto', 'zh-CN', 'zh-TW', 'en-US'], d.locale),
        title: str(raw.title, d.title),
        include: pick(raw.include, ['cited', 'all'], d.include),
        placement: pick(raw.placement, ['auto', 'manual'], d.placement),
    };
}
/** 依選項建立全域查找用的正則；正則寫錯或查找字串為空時回傳 null。 */
export function findPattern(query, opts) {
    if (!query)
        return null;
    try {
        const src = opts.regex ? query : query.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
        const re = new RegExp(src, `g${opts.matchCase ? '' : 'i'}u`);
        // 會匹配空字串的正則（如 a*）沒有意義，而且會在每個字之間替換
        if (re.test(''))
            return null;
        re.lastIndex = 0;
        return re;
    }
    catch {
        return null;
    }
}
export const countMatches = (md, re) => (md.match(new RegExp(re.source, re.flags)) ?? []).length;
/** 替換全部；正則模式下替換字串可用 $1、$2 引用分組。 */
export function replaceMatches(md, re, replacement, regex) {
    const r = new RegExp(re.source, re.flags);
    return regex ? md.replace(r, replacement) : md.replace(r, () => replacement);
}
/** 匹配處前後各取一小段，給查找結果預覽用。 */
export function matchContext(md, re, max = 3, span = 14) {
    const out = [];
    const r = new RegExp(re.source, re.flags);
    let m;
    while ((m = r.exec(md)) && out.length < max) {
        const clean = (s) => s.replace(/\s+/g, ' ');
        out.push({ before: clean(md.slice(Math.max(0, m.index - span), m.index)), match: clean(m[0]), after: clean(md.slice(m.index + m[0].length, m.index + m[0].length + span)) });
        if (m[0] === '')
            r.lastIndex++;
    }
    return out;
}
/**
 * 分冊增刪或調整順序後，依分冊 id 重新對應每章所屬的冊（章節以冊的序號記錄）。
 * 被刪掉那一冊的章節併入前一冊（沒有前一冊就併入第一冊），不會遺失。
 */
export function remapChapterVolumes(p, before) {
    if (!p.interior)
        return;
    const after = p.volumes.map((v) => v.id);
    for (const c of p.interior.chapters) {
        let j = after.indexOf(before[c.volume] ?? '');
        for (let k = c.volume - 1; j < 0 && k >= 0; k--)
            j = after.indexOf(before[k] ?? '');
        c.volume = Math.max(0, Math.min(j, after.length - 1));
    }
}
/** 讀回單章例外設定：只留認得的欄位，全部沒填就不加 opts。 */
function chapterOpts(raw) {
    if (!raw || typeof raw !== 'object')
        return {};
    const o = raw;
    const opts = {
        ...(o.columns === 1 || o.columns === 2 ? { columns: o.columns } : {}),
        ...(o.noHead === true ? { noHead: true } : {}),
        ...(typeof o.recto === 'boolean' ? { recto: o.recto } : {}),
        ...(typeof o.art === 'string' && o.art ? { art: o.art } : {}),
    };
    return Object.keys(opts).length ? { opts } : {};
}
