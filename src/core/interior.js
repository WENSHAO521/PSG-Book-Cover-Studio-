import { DEFAULT_INTERIOR_TEMPLATE, INTERIOR_TEMPLATES, interiorTemplate } from '../interior/templates';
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
    return { template: t.id, script, ...t.defaults };
}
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
export function chapterTitle(md) {
    for (const line of md.split('\n')) {
        const m = H1.exec(line.trim());
        // 行尾的 {#錨點} 是交叉引用用的，不算章名
        if (m)
            return m[1].replace(/\s*\{#[^\s{}#]+\}\s*$/, '').replace(/[*_`]/g, '').trim();
    }
    return '';
}
const FRONT = /^(序|序言|自序|代序|總序|总序|前言|引言|緒言|绪言|導言|导言|凡例|致謝|致谢|編者的話|编者的话|preface|foreword|acknowledg)/i;
const BACK = /^(後記|后记|跋|參考文獻|参考文献|參考書目|参考书目|附錄|附录|索引|注釋|注释|名詞對照|名词对照|bibliography|references|appendix|index|afterword)/i;
/** 不編章號的正文章節：緒論、導論、結語等。 */
const UNNUMBERED = /^(緒論|绪论|導論|导论|引論|引论|結語|结语|結論|结论|餘論|余论|總論|总论|introduction|conclusion)\s*$/i;
export const isUnnumbered = (title) => UNNUMBERED.test(title.trim().replace(/^[\s\u3000]+/, ''));
/** 作者自己寫在章名裡的章號，例如「第一章 文獻概述」「Chapter 3: Methods」。 */
const OWN_NUMBER = /^((?:第\s*[一二三四五六七八九十百零〇两兩\d]+\s*(?:[章篇編编卷講讲課课]|部(?!分)))|(?:chapter|part)\s+[\divxlc]+)[\s\u3000:：.．、—-]*/i;
export function splitOwnNumber(title) {
    const m = OWN_NUMBER.exec(title.trim());
    if (!m || m[0].trim().length >= title.trim().length)
        return null;
    return { label: m[1].replace(/\s+/g, m[1].startsWith('第') ? '' : ' '), title: title.trim().slice(m[0].length).trim() };
}
/** 依章名猜測章節種類。 */
export function guessKind(title) {
    const t = title.replace(/^[\s\u3000]+/, '');
    if (FRONT.test(t))
        return 'front';
    if (BACK.test(t))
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
export function createChapter(md, volume = 0, kind) {
    return { id: uid(), kind: kind ?? guessKind(chapterTitle(md)), volume, md };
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
/** 字數：中日韓字元每字算一字，西文每個單字算一字。Markdown 標記不算。 */
export function wordCount(md) {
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
    if (['center', 'top', 'half', 'left', 'number'].includes(l.partStyle))
        out.partStyle = l.partStyle;
    if (l.partIntro === 'same' || l.partIntro === 'next')
        out.partIntro = l.partIntro;
    if (typeof l.partFolio === 'boolean')
        out.partFolio = l.partFolio;
    return out;
}
export function parseInterior(raw, script, volumeCount) {
    if (!isObj(raw))
        return undefined;
    const l = isObj(raw.layout) ? raw.layout : {};
    const template = INTERIOR_TEMPLATES.some((t) => t.id === l.template) ? String(l.template) : DEFAULT_INTERIOR_TEMPLATE;
    const d = layoutFor(template, script);
    const fonts = ['serif', 'sans', 'kai'];
    const layout = {
        template,
        bodyFont: pick(l.bodyFont, fonts, d.bodyFont),
        headFont: pick(l.headFont, fonts, d.headFont),
        fontSize: num(l.fontSize, d.fontSize, LAYOUT_RANGE.fontSize.min, LAYOUT_RANGE.fontSize.max),
        leading: num(l.leading, d.leading, LAYOUT_RANGE.leading.min, LAYOUT_RANGE.leading.max),
        marginTop: num(l.marginTop, d.marginTop, LAYOUT_RANGE.margin.min, LAYOUT_RANGE.margin.max),
        marginBottom: num(l.marginBottom, d.marginBottom, LAYOUT_RANGE.margin.min, LAYOUT_RANGE.margin.max),
        marginInner: num(l.marginInner, d.marginInner, LAYOUT_RANGE.margin.min, LAYOUT_RANGE.margin.max),
        marginOuter: num(l.marginOuter, d.marginOuter, LAYOUT_RANGE.margin.min, LAYOUT_RANGE.margin.max),
        columns: l.columns === 2 ? 2 : l.columns === 1 ? 1 : d.columns,
        chapterRecto: typeof l.chapterRecto === 'boolean' ? l.chapterRecto : d.chapterRecto,
        chapterNumbering: pick(l.chapterNumbering, ['cn', 'arabic', 'en', 'none'], d.chapterNumbering),
        headingNumbers: typeof l.headingNumbers === 'boolean' ? l.headingNumbers : d.headingNumbers,
        noteNumbering: pick(l.noteNumbering, ['page', 'chapter', 'endnote'], d.noteNumbering),
        runningHead: pick(l.runningHead, ['both', 'chapter', 'none'], d.runningHead),
        folio: pick(l.folio, ['bottom-center', 'bottom-outer', 'top-outer', 'bottom-inner', 'top-inner'], d.folio),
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
    };
    const f = isObj(raw.front) ? raw.front : {};
    const df = defaultFront(layout.script);
    const front = {
        titlePage: typeof f.titlePage === 'boolean' ? f.titlePage : df.titlePage,
        colophon: typeof f.colophon === 'boolean' ? f.colophon : df.colophon,
        toc: typeof f.toc === 'boolean' ? f.toc : df.toc,
        tocDepth: f.tocDepth === 1 || f.tocDepth === 3 ? f.tocDepth : 2,
        tocTitle: str(f.tocTitle, df.tocTitle),
        setToc: pick(f.setToc, ['off', 'first', 'every'], df.setToc),
        setTocTitle: str(f.setTocTitle, df.setTocTitle),
        setTocDepth: f.setTocDepth === 2 || f.setTocDepth === 3 ? f.setTocDepth : 1,
    };
    const chapters = (Array.isArray(raw.chapters) ? raw.chapters : []).filter(isObj).map((c) => ({
        id: str(c.id) || uid(),
        kind: pick(c.kind, ['front', 'body', 'back'], 'body'),
        volume: Math.min(Math.max(0, Math.round(num(c.volume, 0, 0, 999))), Math.max(0, volumeCount - 1)),
        md: str(c.md),
        ...(c.role === 'part' || c.role === 'chapter' ? { role: c.role } : {}),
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
    return { chapters, images, layout, front, paging, index, ...(bib ? { bib } : {}) };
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
