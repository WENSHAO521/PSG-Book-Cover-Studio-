/** 把各章排好的頁面組成一冊：扉頁、版權頁、目錄、書前章節、正文與書後，配上頁碼與書眉。 */
import { colophonBlockHTML } from '../core/colophonPage';
import { authorNames, bookOf, fullTitle, volumeName } from '../core/project';
import { indexOf } from '../core/interior';
import { flowAtoms, isVertical } from './engine';
import { buildIndex, indexAtoms, marksIn } from './indexer';
import { esc, roman, textHTML } from './render';
export function titlePageHTML(project, volume, vertical = false) {
    const esc = (t) => textHTML(t, vertical);
    const c = project.content;
    const book = bookOf(project, volume);
    const line2 = c.titleLine2.trim() ? `<span class="ip-t-l2">${c.titleConnector.trim() ? `${esc(c.titleConnector.trim())}` : ''}${esc(c.titleLine2.trim())}</span>` : '';
    const title = c.titleLine1.trim() || c.titleLine2.trim() ? `<span class="ip-t-l1">${esc(c.titleLine1.trim())}</span>${line2}` : esc(project.name);
    const names = authorNames(c);
    return `<div class="ip-title">
<h1 class="ip-t-main">${title}</h1>
${c.subtitle.trim() ? `<p class="ip-t-sub">${esc(c.subtitle.trim())}</p>` : ''}
${book.volumeLabel ? `<p class="ip-t-vol">${esc(book.volumeLabel)}</p>` : ''}
<p class="ip-t-authors">${names.map(esc).join('\u3000')}${names.length ? `<span class="ip-t-role">${esc(c.authorRole.trim())}</span>` : ''}</p>
<p class="ip-t-pub">${esc(c.publisherZh.trim())}</p>
</div>`;
}
/** 版權頁與封面工作區用同一套排法（src/core/colophonPage.ts）。 */
export const colophonPageHTML = (project, volume) => colophonBlockHTML(project, volume);
/**
 * 目錄層級：編之後的正文章節（含編首頁本身的小節）歸在該編之下，目錄裡縮排一級；
 * 書前書後資料、不編章號的緒論與結論和編同級，也結束前一編。
 */
export function chaptersInParts(chapters) {
    const out = new Set();
    let inPart = false;
    for (const c of chapters) {
        if (c.part)
            inPart = true;
        else if (c.kind !== 'body' || c.number === 0)
            inPart = false;
        if (inPart)
            out.add(c.id);
    }
    return out;
}
const tocHTML = (e, vertical) => `<p class="ip-toc l${e.level}${e.part ? ' is-part' : e.inPart ? ' in-part' : ''}">${e.num ? `<span class="ip-toc-n">${textHTML(e.num, vertical)}</span>` : ''}<span class="ip-toc-t">${textHTML(e.text, vertical)}</span><span class="ip-toc-d"></span><span class="ip-toc-p">${textHTML(e.folio, vertical)}</span></p>`;
const setTocVolHTML = (label, current, vertical) => `<p class="ip-toc ip-toc-vol${current ? ' is-current' : ''}"><span class="ip-toc-t">${textHTML(label, vertical)}</span></p>`;
export function composeVolume({ project, interior, volume, chapters, layouts, startPage, measurer, index: ixIn, setToc: setIn }) {
    const { layout, front } = interior;
    const ix = indexOf(interior);
    const vertical = isVertical(layout);
    const en = layout.template === 'western';
    const bookTitle = fullTitle(project.content) || project.name;
    const fronts = chapters.filter((c) => c.kind === 'front');
    const mains = chapters.filter((c) => c.kind !== 'front');
    const warnings = chapters.flatMap((c) => layouts.get(c.id)?.warnings ?? []);
    const build = (tocPages, indexPages = [], setPages = []) => {
        const pages = [];
        const blank = () => ({ kind: 'blank', frames: [], notes: [] });
        const toRecto = () => {
            if (pages.length % 2 === 1)
                pages.push(blank());
        };
        if (front.titlePage) {
            pages.push({ kind: 'title', frames: [], notes: [], html: titlePageHTML(project, volume, vertical) });
            pages.push(front.colophon ? { kind: 'colophon', frames: [], notes: [], html: colophonPageHTML(project, volume) } : blank());
        }
        else if (front.colophon) {
            pages.push(blank());
            pages.push({ kind: 'colophon', frames: [], notes: [], html: colophonPageHTML(project, volume) });
        }
        const chapterStart = {};
        const placeChapter = (c) => {
            if (layout.chapterRecto)
                toRecto();
            chapterStart[c.id] = pages.length;
            for (const p of layouts.get(c.id)?.pages ?? [])
                pages.push({ ...p, title: c.title });
        };
        let setTocStart = -1;
        if (setPages.length) {
            toRecto();
            setTocStart = pages.length;
            for (const p of setPages)
                pages.push({ ...p, title: front.setTocTitle });
        }
        let tocStart = -1;
        if (tocPages.length) {
            toRecto();
            tocStart = pages.length;
            for (const p of tocPages)
                pages.push({ ...p, title: front.tocTitle });
        }
        fronts.forEach(placeChapter);
        toRecto();
        const bodyStart = pages.length;
        mains.forEach(placeChapter);
        let indexStart = -1;
        if (indexPages.length) {
            if (layout.chapterRecto)
                toRecto();
            indexStart = pages.length;
            for (const p of indexPages)
                pages.push({ ...p, title: ix.title });
        }
        return { pages, chapterStart, bodyStart, tocStart, indexStart, setTocStart };
    };
    const folioAt = (idx, bodyStart) => (idx < bodyStart ? roman(idx + 1) : layout.folioStyle === 'roman' ? roman(startPage + idx - bodyStart) : String(startPage + idx - bodyStart));
    const entriesFor = (r, depth = front.tocDepth) => {
        const out = [];
        const nested = chaptersInParts(chapters);
        for (const c of chapters) {
            const inPart = nested.has(c.id);
            const l = layouts.get(c.id);
            const start = r.chapterStart[c.id];
            if (!l || start === undefined)
                continue;
            for (const h of l.headings) {
                if (h.level > depth)
                    continue;
                const page = start + h.page;
                const under = inPart && !h.part;
                out.push({ level: h.level, num: h.num, text: h.text, folio: folioAt(page, r.bodyStart), page, chapter: c.id, ...(h.part ? { part: true } : {}), ...(under ? { inPart: true } : {}) });
            }
        }
        if (r.indexStart >= 0)
            out.push({ level: 1, num: '', text: ix.title, folio: folioAt(r.indexStart, r.bodyStart), page: r.indexStart, chapter: '' });
        return out;
    };
    /** 掃描各頁的索引標記（目錄與索引頁本身不算）。 */
    const hitsOf = (rr) => {
        const out = new Map();
        rr.pages.forEach((p, idx) => {
            if (p.kind === 'toc' || p.kind === 'toc-first' || p.kind === 'index' || p.kind === 'index-first' || p.html)
                return;
            const html = (p.span ?? '') + p.frames.map((f) => f.join('')).join('') + p.notes.join('');
            if (!html.includes('ip-ix'))
                return;
            for (const key of marksIn(html)) {
                const list = out.get(key) ?? [];
                list.push({ volume, page: idx, folio: folioAt(idx, rr.bodyStart) });
                out.set(key, list);
            }
        });
        return out;
    };
    const indexSpan = `<header class="ip-chead kind-index"><h1 class="ip-ctitle">${textHTML(ix.title, vertical)}</h1><span class="ip-corn" aria-hidden="true"></span></header>`;
    const wantIndex = (own) => !!ixIn?.include && ix.enabled && (own.size > 0 || (ixIn.prior?.size ?? 0) > 0 || ixIn.refs.length > 0);
    const indexGroupsFor = (own) => {
        const all = new Map();
        for (const src of [ixIn?.prior, own])
            for (const [k, v] of src ?? [])
                all.set(k, [...(all.get(k) ?? []), ...v]);
        return buildIndex(all, ixIn?.refs ?? [], ix.sort, layout.script, en, ix.strokeOrder ?? 'cns');
    };
    // 索引放在書末，不影響前面的頁碼；排目錄時先用一頁佔位，算出索引從第幾頁開始
    const placeholder = [{ kind: 'index-first', frames: [[]], notes: [] }];
    const tocSpan = `<header class="ip-chead kind-toc"><h1 class="ip-ctitle">${textHTML(front.tocTitle, vertical)}</h1><span class="ip-corn" aria-hidden="true"></span></header>`;
    const setSpan = `<header class="ip-chead kind-toc kind-settoc"><h1 class="ip-ctitle">${textHTML(front.setTocTitle, vertical)}</h1><span class="ip-corn" aria-hidden="true"></span></header>`;
    const wantToc = front.toc && chapters.length > 0;
    const wantSet = !!setIn && setIn.groups.length > 0;
    /** 總目錄條目：本冊用即時頁碼，其他冊用帶入的頁碼。 */
    const setAtoms = (rr) => {
        const own = entriesFor(rr, front.setTocDepth);
        return (setIn?.groups ?? []).flatMap((g, i) => {
            const current = i === volume;
            const list = current ? own : g.entries.filter((e) => e.level <= front.setTocDepth);
            if (!list.length)
                return [];
            // 冊名與下一行綁在一起，不留在頁末
            return [{ html: setTocVolHTML(g.label, current, vertical), keep: true }, ...list.map((e) => tocHTML(e, vertical))];
        });
    };
    let tocPages = [];
    let setPages = [];
    const withIndex = wantIndex(hitsOf(build([])));
    const slot = withIndex ? placeholder : [];
    let r = build([], slot);
    let toc = [];
    if (wantToc || wantSet) {
        // 目錄與總目錄的頁數會影響書前頁碼，排幾輪直到穩定
        for (let pass = 0; pass < 4; pass++) {
            const nextToc = wantToc ? flowAtoms(measurer, 'toc-first', 'toc', tocSpan, entriesFor(r).map((e) => tocHTML(e, vertical))) : [];
            const nextSet = wantSet ? flowAtoms(measurer, 'toc-first', 'toc', setSpan, setAtoms(r)) : [];
            const changed = nextToc.length !== tocPages.length || nextSet.length !== setPages.length;
            tocPages = nextToc;
            setPages = nextSet;
            r = build(tocPages, slot, setPages);
            if (!changed && pass > 0)
                break;
        }
        if (wantToc)
            toc = entriesFor(r);
    }
    const indexHits = hitsOf(r);
    let index = [];
    if (withIndex) {
        index = indexGroupsFor(indexHits);
        const atoms = indexAtoms(index, { en, script: layout.script, vertical, volumeLabel: ixIn?.volumeLabel });
        r = build(tocPages, flowAtoms(measurer, 'index-first', 'index', indexSpan, atoms, ix.columns), setPages);
    }
    const [versoSrc, rectoSrc] = headSources(layout);
    const partOf = new Map(chapters.filter((c) => c.part).map((c) => [c.id, c.title]));
    const sectionsOf = (id) => (layouts.get(id)?.headings ?? []).filter((h) => h.level === 2);
    const volName = project.volumes.length > 1 ? volumeName(project, volume) : bookTitle;
    let part = '';
    const folioTop = layout.folio === 'top-outer' || layout.folio === 'top-inner';
    const pages = r.pages.map((p, idx) => {
        const recto = idx % 2 === 0;
        if (p.chapter && partOf.has(p.chapter))
            part = partOf.get(p.chapter);
        const isBody = p.kind === 'body' || p.kind === 'toc' || p.kind === 'index';
        let head = '';
        if (isBody) {
            const src = recto ? rectoSrc : versoSrc;
            const own = p.title ?? '';
            const inChapter = !!p.chapter && p.kind === 'body';
            const section = () => {
                if (!inChapter)
                    return own;
                const start = r.chapterStart[p.chapter] ?? idx;
                const hs = sectionsOf(p.chapter).filter((h) => start + h.page <= idx);
                return hs.length ? hs[hs.length - 1].text : own;
            };
            head = src === 'none' ? '' : src === 'book' ? bookTitle : src === 'volume' ? volName : src === 'custom' ? layout.headCustom?.trim() || bookTitle : src === 'part' ? (inChapter && part) || own : src === 'section' ? section() : own;
        }
        const special = p.kind === 'title' || p.kind === 'colophon' || p.kind === 'blank';
        const opening = p.kind === 'opening' || p.kind === 'toc-first' || p.kind === 'index-first';
        const folio = folioAt(idx, r.bodyStart);
        const mark = layout.folioPrefix || layout.folioSuffix ? `${layout.folioPrefix ?? ''}${folio}${layout.folioSuffix ?? ''}` : undefined;
        return {
            ...p,
            recto,
            folio,
            ...(mark ? { folioMark: mark } : {}),
            head,
            showHead: !!head,
            showFolio: !special && !(opening && folioTop) && !(p.kind === 'opening' && !!p.chapter && partOf.has(p.chapter) && !layout.partFolio),
        };
    });
    const bodyCount = pages.length - r.bodyStart;
    return {
        pages,
        bodyFirst: startPage,
        bodyLast: startPage + bodyCount - 1,
        frontCount: r.bodyStart,
        toc,
        chapterStart: r.chapterStart,
        warnings,
        indexHits,
        index,
        indexStart: r.indexStart,
        contents: entriesFor(r, 3),
        setTocStart: r.setTocStart,
    };
}
/**
 * 偶數頁（左）與奇數頁（右）的書眉內容。沒有分開設定時沿用舊選項：
 * 左書名右章名、都用章名、不要書眉，舊書稿的書眉不變。
 */
export function headSources(layout) {
    if (layout.headVerso || layout.headRecto)
        return [layout.headVerso ?? 'book', layout.headRecto ?? 'chapter'];
    if (layout.runningHead === 'none')
        return ['none', 'none'];
    return layout.runningHead === 'both' ? ['book', 'chapter'] : ['chapter', 'chapter'];
}
/** 一頁的最終 HTML（預覽與列印共用）。 */
export function pageHTML(p, index) {
    const cls = `ip-page ${p.recto ? 'is-recto' : 'is-verso'} kind-${p.kind}${p.overflow ? ' is-overflow' : ''}`;
    const head = p.showHead ? `<div class="ip-rh"><span class="ip-rh-t">${esc(p.head)}</span></div>` : '';
    const folio = p.showFolio ? `<div class="ip-folio"><span>${esc(p.folioMark ?? p.folio)}</span></div>` : '';
    const body = p.html
        ? `<div class="ip-body ip-special">${p.html}</div>`
        : p.kind === 'blank'
            ? ''
            : `<div class="ip-body"><div class="ip-span">${p.span ?? ''}</div><div class="ip-cols">${p.frames.map((f) => `<div class="ip-frame">${f.join('')}</div>`).join('')}</div><div class="ip-notes">${p.notes.join('')}</div></div>`;
    return `<div class="${cls}" data-index="${index}"${p.chapter ? ` data-chapter="${esc(p.chapter)}"` : ''}>${head}${body}${folio}</div>`;
}
/** 依輸入的頁碼找頁：先比對頁面上印的頁碼（12、iii），找不到再當成第幾張（#12 或純數字超出頁碼範圍時）。 */
export function findPageIndex(pages, query) {
    const q = query.trim().toLowerCase().replace(/^(第|p\.?\s*)/, '').replace(/頁$|页$/, '').trim();
    if (!q)
        return -1;
    if (q.startsWith('#')) {
        const n = Number(q.slice(1));
        return Number.isInteger(n) && n >= 1 && n <= pages.length ? n - 1 : -1;
    }
    const exact = pages.findIndex((p) => p.folio.toLowerCase() === q);
    if (exact >= 0)
        return exact;
    const n = Number(q);
    return Number.isInteger(n) && n >= 1 && n <= pages.length ? n - 1 : -1;
}
