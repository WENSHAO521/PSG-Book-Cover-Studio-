import { jsx as _jsx, jsxs as _jsxs, Fragment as _Fragment } from "react/jsx-runtime";
import { formalOutputErrors } from '../core/compliance';
import { settleFontLoads } from '../core/fontLoader';
import { DialogHeader } from './DialogHeader';
import { memo, useCallback, useDeferredValue, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { linkedRightsErrors } from '../core/publishingRules';
import { volumePrintSpec } from '../core/colophon';
import { colophonOverflows, loadColophonFonts } from '../core/colophonPage';
import { useColophonOverflow } from './ColophonStudio';
import { printPages, syncTypesetPages, writeVolumePages } from './pageSync';
import { bibOf, CHAPTER_SIZE, chapterTitle, countMatches, DEFAULT_OPENING_ART, createChapter, effectiveChapterKind, guessKind, ensureInterior, findPattern, indexOf, interiorOf, LAYOUT_RANGE, layoutFor, matchContext, replaceMatches, thousandWords, wordCount } from '../core/interior';
import { authorNames, fullTitle, volumeName } from '../core/project';
import { CITE_CREDIT, CSL_STYLES, cslMeta, findCitations, mergeEntries, parseReferences, styleInfo } from '../interior/cite';
import { findPageIndex, headSources, pageHTML } from '../interior/compose';
import { bookClass, bookLang, bookVars, isEnglishLayout, isVertical, PX_PER_MM, usesMasterOpening } from '../interior/engine';
import { applyBookLanguage, BOOK_LANGUAGES, bookLanguage, termsOf } from '../interior/language';
import { FONT_FACES } from '../interior/fontFaces';
import { isCustomFontId, libraryFont, libraryFontByFamily } from '../core/fontLibrary';
import { customFontMeta } from '../core/customFonts';
import { missingCustomFonts } from '../core/fontChecks';
import { customScripts, SlotFontField } from './FontLibrary';
import { renderLayout, switchMasterStyles } from '../interior/styles';
import { FIGURE_LAYOUTS, FIGURE_SIZES, readFigure, sizeOf, writeFigure } from '../interior/figureAttrs';
import { ARTS, artPPI, masterColumnGap, masterHeadSizes, openingArtFrame, openingOf } from '../interior/masters';
import { folioList, parseTerms } from '../interior/indexer';
import { addSampleChapters } from './sampleInterior';
import { esc } from '../interior/render';
import { pageListMatcher } from '../interior/overlays';
import { interiorTemplate } from '../interior/templates';
import { bookIndexIn, continuousPaging, useTypeset, volumeChapters } from '../interior/useTypeset';
import { download } from './download';
import { Field, Icon, NumberInput, RangeInput, TextInput } from './fields';
import { droppedFiles, importFiles, readInteriorImage } from './interiorFiles';
import { interiorTabRoute, navigate, projectRoute, routeHref, takeAction, WORKSPACE_PANELS } from './route';
import { checkInterior, glyphFindings, pageFindings, withGlyphs } from '../interior/check';
import { locateInPages, locateInSource } from '../interior/sourceMap';
import { fontFaces, useFontCssLoaded } from './fontCss';
import { proofread } from '../interior/proof';
import { signatureFill } from '../core/specsheet';
import { saveTypesetCheck, saveTypesetPages } from '../core/storage';
import { typesetSignature } from '../interior/signature';
import { extendToBleed } from '../interior/bleed';
import { splitVolumesPdf } from './splitVolumes';
import { ScriptConvert } from './ScriptConvert';
import { PdfFinish } from './PdfFinish';
import { EpubExport } from './EpubExport';
import { useEditor } from './store';
import { useFrameInput } from './useFrameInput';
import { ProjectHeader } from './Shell';
import { PanelResizer } from './PanelResizer';
import { Fold } from './Fold';
import { TemplatePicker } from './StyleCenter';
import { chapterRole } from '../core/structure';
import { MissingImages, StructureTree } from './manuscript/Structure';
import { chapterStyleDedicated } from '../interior/chapterStyle';
import { PageOverlayPanel } from './PageOverlays';
import { ChapterStyleSettings } from './ChapterStyleSettings';
import { EditorialStylePicker, NumberingFold, StyleLibraryFold } from './EditorialStylePicker';
import { startOverlayDrag, useEditingOverlay } from './overlayEdit';
const TAB_LABEL = { text: '稿件', images: '圖片', design: '版式', chapters: '章節', pages: '書前與頁碼', refs: '文獻', index: '索引', check: '檢查' };
const KIND_LABEL = { front: '書前', body: '正文', back: '書後' };
function useEditInterior() {
    const edit = useEditor((s) => s.edit);
    return (key, recipe) => edit(`interior.${key}`, (p) => recipe(ensureInterior(p), p));
}
const WS_TITLE = { manuscript: '稿件管理', layout: '正文排版', check: '品質檢查' };
/** 稿件管理、正文排版與品質檢查共用的內文工作台；各工作區只顯示自己的分頁。 */
export function InteriorWorkbench({ project, ws, tab }) {
    const rawVolume = useEditor((s) => s.volume);
    const volume = Math.min(rawVolume, project.volumes.length - 1);
    // eslint-disable-next-line react-hooks/exhaustive-deps
    const interior = useMemo(() => interiorOf(project), [project.interior, project.style.script]);
    const ts = useTypeset(project, volume);
    const volumeId = project.volumes[volume]?.id;
    const typesetPages = ts.fresh ? ts.result?.pages.length : undefined;
    useEffect(() => {
        if (!volumeId || !typesetPages)
            return;
        void saveTypesetPages(project.id, volumeId, typesetPages);
        syncTypesetPages({ [volumeId]: typesetPages });
    }, [project.id, volumeId, typesetPages]);
    // 接續編頁碼時會一併排好前面各冊，那些冊的頁數也一起同步
    const totals = ts.fresh ? ts.totals : undefined;
    useEffect(() => {
        if (!totals)
            return;
        const byId = {};
        for (const [i, t] of Object.entries(totals)) {
            const id = project.volumes[Number(i)]?.id;
            if (id && t.pages)
                byId[id] = t.pages;
        }
        syncTypesetPages(byId);
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [totals]);
    // 分頁檢查的摘要存起來，品質檢查總覽與出版交付不必重排也能顯示上次的結果
    const pageCheck = useMemo(() => {
        if (!ts.fresh || !ts.result)
            return null;
        const f = pageFindings(ts.result);
        return { pages: ts.result.pages.length, errors: f.filter((x) => x.severity === 'error').length, warnings: f.filter((x) => x.severity === 'warning').length };
    }, [ts.fresh, ts.result]);
    useEffect(() => {
        // 記下排版當下的內容指紋，之後稿件改了品質檢查就能提示「結果已過期」
        const current = useEditor.getState().project;
        const sig = current?.id === project.id ? typesetSignature(current, volume) : null;
        if (volumeId && pageCheck)
            void saveTypesetCheck(project.id, volumeId, sig ? { ...pageCheck, sig } : pageCheck);
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [project.id, volumeId, pageCheck]);
    const [chapterId, setChapterId] = useState(null);
    const [printing, setPrinting] = useState(false);
    const [notice, setNotice] = useState(null);
    const [dragging, setDragging] = useState(false);
    const editInterior = useEditInterior();
    useEffect(() => setChapterId(null), [volume]);
    useEffect(() => {
        if (!notice)
            return;
        const t = setTimeout(() => setNotice(null), 6000);
        return () => clearTimeout(t);
    }, [notice]);
    const go = (t) => {
        const r = interiorTabRoute(project.id, t);
        navigate(r, r.view === 'project' && r.ws === ws);
    };
    const tabs = ws === 'check' ? ['check'] : WORKSPACE_PANELS[ws];
    // 從出版交付中心過來時，排版完成就打開輸出視窗
    const ready = !!ts.result && ts.fresh && (ts.result?.pages.length ?? 0) > 0;
    useEffect(() => {
        if (ready && takeAction('interior-print'))
            setPrinting(true);
    }, [ready]);
    const runImport = async (files) => {
        if (!files.length)
            return;
        setNotice('正在匯入…');
        const r = await importFiles(files);
        if (!r.chapters.length && !r.images.length) {
            setNotice(r.errors[0] ?? '沒有可以匯入的 Markdown 或圖片檔案。');
            return;
        }
        let firstNew = null;
        editInterior('import', (it) => {
            for (const img of r.images) {
                const i = it.images.findIndex((x) => x.name.toLowerCase() === img.name.toLowerCase());
                if (i >= 0)
                    it.images[i] = { ...img, id: it.images[i].id };
                else
                    it.images.push(img);
            }
            for (const md of r.chapters) {
                const c = createChapter(md, volume);
                firstNew ??= c.id;
                it.chapters.push(c);
            }
        });
        const parts = [r.chapters.length ? `${r.chapters.length} 章` : '', r.images.length ? `${r.images.length} 張圖片` : ''].filter(Boolean).join('、');
        setNotice(`已匯入 ${parts}${r.skipped.length ? `；略過 ${r.skipped.length} 個不支援的檔案` : ''}${r.errors.length ? `；${r.errors[0]}${r.errors.length > 1 ? ` 等 ${r.errors.length} 項` : ''}` : ''}`);
        if (r.chapters.length && tab !== 'text')
            go('text');
        if (firstNew && r.chapters.length === 1)
            setChapterId(firstNew);
    };
    const pickChapter = (id, hit) => {
        if (hit) {
            const md = interior.chapters.find((c) => c.id === id)?.md;
            const at = md ? locateInSource(md, hit.after, hit.before) : null;
            if (at)
                caretRequest = { chapter: id, offset: at.offset, length: at.length };
        }
        setChapterId(id);
        if (tab !== 'text')
            go('text');
        if (hit)
            window.dispatchEvent(new Event(CARET_EVENT));
    };
    return (_jsxs("div", { className: `interior${dragging ? ' is-dragging' : ''}`, onDragOver: (e) => {
            if (![...e.dataTransfer.types].includes('Files'))
                return;
            e.preventDefault();
            setDragging(true);
        }, onDragLeave: (e) => {
            if (e.currentTarget === e.target || !e.currentTarget.contains(e.relatedTarget))
                setDragging(false);
        }, onDrop: (e) => {
            if (![...e.dataTransfer.types].includes('Files'))
                return;
            e.preventDefault();
            setDragging(false);
            void droppedFiles(e.dataTransfer).then(runImport);
        }, children: [_jsx(InteriorTopBar, { project: project, volume: volume, title: WS_TITLE[ws], ts: ts, onPrint: () => setPrinting(true) }), _jsxs("aside", { className: "panel panel-edit ip-panel", "aria-label": "\u5167\u6587\u7DE8\u8F2F", children: [_jsx(PanelResizer, {}), _jsxs("nav", { className: "tabs", "aria-label": `${WS_TITLE[ws]}分頁`, children: [ws === 'check' && _jsx("a", { className: "tab", href: routeHref(projectRoute(project.id, 'check', 'overview')), children: "\u7E3D\u89BD" }), tabs.map((t) => (_jsxs("a", { className: "tab", href: routeHref(interiorTabRoute(project.id, t)), "aria-current": t === tab ? 'page' : undefined, onClick: (e) => { e.preventDefault(); go(t); }, children: [t === 'check' ? '正文' : TAB_LABEL[t], t === 'text' && interior.chapters.length > 0 && _jsx("span", { className: "tab-count num", children: volumeChapters(interior, volume).length }), t === 'images' && interior.images.length > 0 && _jsx("span", { className: "tab-count num", children: interior.images.length }), t === 'refs' && (interior.bib?.entries.length ?? 0) > 0 && _jsx("span", { className: "tab-count num", children: interior.bib.entries.length })] }, t))), ws === 'check' && _jsx("a", { className: "tab", href: routeHref(projectRoute(project.id, 'check', 'cover')), children: "\u5C01\u9762" })] }), _jsxs("div", { className: `panel-scroll${tab === 'text' && chapterId ? ' is-editor' : ''}`, children: [tab === 'text' && _jsx(TextPanel, { project: project, interior: interior, volume: volume, ts: ts, chapterId: chapterId, setChapterId: setChapterId, onImport: runImport }), tab === 'images' && _jsx(ImagesPanel, { project: project, interior: interior, volume: volume, onImport: runImport, onOpen: pickChapter }), tab === 'design' && _jsx(DesignPanel, { project: project, interior: interior, volume: volume, ts: ts }), tab === 'chapters' && _jsx(ChaptersPanel, { project: project, interior: interior, volume: volume }), tab === 'pages' && _jsx(PagesPanel, { project: project, interior: interior, volume: volume, ts: ts }), tab === 'refs' && _jsx(RefsPanel, { project: project, interior: interior, ts: ts }), tab === 'index' && _jsx(IndexPanel, { project: project, interior: interior, volume: volume, ts: ts }), tab === 'check' && _jsx(CheckPanel, { project: project, interior: interior, volume: volume, ts: ts, onOpen: (id, offset, length) => { if (offset !== undefined)
                                    caretRequest = { chapter: id, offset, length: length ?? 1 }; pickChapter(id); } })] })] }), _jsx(Preview, { ts: ts, layout: renderLayout(interior), selected: chapterId, onPick: pickChapter, empty: interior.chapters.filter((c) => c.volume === volume).length === 0, onLoadSample: ws === 'manuscript' ? undefined : () => editInterior('sample', addSampleChapters(interior.layout.script, volume)), manuscriptHref: routeHref(projectRoute(project.id, 'manuscript', 'text')) }), printing && ts.result && _jsx(PrintDialog, { project: project, volume: volume, ts: ts, layout: renderLayout(interior), onClose: () => setPrinting(false) }), dragging && _jsx("div", { className: "drop-hint", "aria-hidden": "true", children: _jsx("p", { children: "\u653E\u958B\u6ED1\u9F20\u5373\u53EF\u532F\u5165 Markdown \u8207\u5716\u7247" }) }), notice && _jsx("div", { className: "toast", role: "status", children: _jsx("span", { children: notice }) })] }));
}
/**
 * 頁數平常會自動寫入開本；只有在開本手動填過頁數、又和排版結果不同時，才在頂列提醒並可一鍵改回自動。
 */
function PageSyncChip({ project, volume, ts }) {
    const edit = useEditor((s) => s.edit);
    const total = ts.fresh ? ts.result?.pages.length ?? 0 : 0;
    const spec = project.volumes[volume]?.spec;
    if (!total || !spec?.pagesManual)
        return null;
    const even = printPages(total);
    if (even === spec.pages)
        return null;
    return (_jsxs("button", { type: "button", className: "check-chip is-warn", title: "\u958B\u672C\u9801\u6578\u662F\u624B\u52D5\u586B\u7684\u3002\u6309\u4E00\u4E0B\u6539\u7528\u6392\u7248\u9801\u6578\uFF0C\u4E26\u6062\u5FA9\u81EA\u52D5\u540C\u6B65\uFF1B\u66F8\u810A\u5BEC\u5EA6\u8207\u7248\u6B0A\u9801\u5370\u5F35\u4F9D\u958B\u672C\u9801\u6578\u8A08\u7B97", onClick: () => writeVolumePages(edit, volume, even), children: ["\u958B\u672C\u624B\u52D5\u586B ", _jsx("span", { className: "num", children: spec.pages || 0 }), " \u9801 \u00B7 \u6539\u7528 ", _jsx("span", { className: "num", children: even }), " \u9801"] }));
}
function InteriorTopBar({ project, volume, title, ts, onPrint }) {
    const pages = ts.result?.pages.length ?? 0;
    return (_jsxs(ProjectHeader, { project: project, title: title, children: [_jsx(PageSyncChip, { project: project, volume: volume, ts: ts }), _jsx("span", { className: `ts-chip${ts.running ? ' is-running' : ''}`, role: "status", children: ts.running ? _jsxs(_Fragment, { children: ["\u6392\u7248\u4E2D ", _jsxs("span", { className: "num", children: [Math.round(ts.progress * 100), "%"] })] }) : _jsxs(_Fragment, { children: ["\u5171 ", _jsx("span", { className: "num", children: pages }), " \u9801", pages % 2 ? _jsxs("span", { className: "muted", children: ["\uFF08\u5370\u5237 ", _jsx("span", { className: "num", children: pages + 1 }), "\uFF09"] }) : null] }) }), _jsx("button", { type: "button", className: "btn btn-primary", disabled: !ts.result || pages === 0 || !ts.fresh, title: ts.fresh ? undefined : '排版完成後才能輸出', onClick: onPrint, children: "\u8F38\u51FA\u6B63\u6587" })] }));
}
// ---------- 稿件 ----------
function TextPanel({ project, interior, volume, ts, chapterId, setChapterId, onImport }) {
    const chapter = chapterId ? interior.chapters.find((c) => c.id === chapterId) : undefined;
    useEffect(() => {
        if (chapterId && !chapter)
            setChapterId(null);
    }, [chapterId, chapter, setChapterId]);
    if (chapter)
        return _jsx(ChapterEditor, { project: project, interior: interior, chapter: chapter, onBack: () => setChapterId(null) }, chapter.id);
    return (_jsxs(_Fragment, { children: [_jsx(ChapterList, { project: project, interior: interior, volume: volume, ts: ts, onOpen: setChapterId, onImport: onImport }), interior.chapters.length > 0 && _jsx(StructureTree, { project: project, interior: interior, volume: volume, onOpen: setChapterId })] }));
}
function ImportButtons({ onImport, images, onExport }) {
    const files = useRef(null);
    const folder = useRef(null);
    useEffect(() => {
        folder.current?.setAttribute('webkitdirectory', '');
    }, []);
    const take = (e) => {
        const list = [...(e.target.files ?? [])];
        e.target.value = '';
        onImport(list);
    };
    return (_jsxs("div", { className: "btn-row ip-import", children: [_jsx("button", { type: "button", className: "btn btn-outline btn-sm", onClick: () => files.current?.click(), children: images ? '上傳圖片' : '匯入 Markdown、Word 與圖片' }), _jsx("button", { type: "button", className: "btn btn-quiet btn-sm", onClick: () => folder.current?.click(), children: "\u532F\u5165\u8CC7\u6599\u593E" }), onExport && _jsx("button", { type: "button", className: "btn btn-quiet btn-sm", onClick: onExport, children: "\u4E0B\u8F09 Markdown" }), _jsx("input", { ref: files, type: "file", multiple: true, hidden: true, accept: images ? 'image/*' : '.md,.markdown,.mdown,.txt,.docx,text/markdown,text/plain,application/vnd.openxmlformats-officedocument.wordprocessingml.document,image/*', onChange: take }), _jsx("input", { ref: folder, type: "file", multiple: true, hidden: true, onChange: take })] }));
}
function pageRanges(result) {
    const out = new Map();
    if (!result)
        return out;
    result.pages.forEach((p) => {
        if (!p.chapter)
            return;
        const r = out.get(p.chapter);
        if (r)
            r[1] = p.folio;
        else
            out.set(p.chapter, [p.folio, p.folio]);
    });
    return out;
}
function ChapterList({ project, interior, volume, ts, onOpen, onImport }) {
    const editInterior = useEditInterior();
    const list = volumeChapters(interior, volume);
    const ranges = pageRanges(ts.result);
    const multi = project.volumes.length > 1;
    const words = list.reduce((n, c) => n + wordCount(c.md), 0);
    const addChapter = () => {
        const c = createChapter(`# ${project.style.script === 'tc' ? '新章節' : '新章节'}\n\n`, volume, 'body');
        editInterior('add', (it) => { it.chapters.push(c); });
        onOpen(c.id);
    };
    const loadSample = () => editInterior('sample', addSampleChapters(interior.layout.script, volume));
    /** 把章節移到同一冊、同一類（書前、正文、書後各自分組）裡另一章的前面或後面，只記一次修改、只重排一次 */
    const placeChapter = (id, targetId, after) => {
        if (id === targetId)
            return;
        editInterior('move', (it) => {
            const from = it.chapters.findIndex((x) => x.id === id);
            if (from < 0)
                return;
            const [moved] = it.chapters.splice(from, 1);
            const to = it.chapters.findIndex((x) => x.id === targetId);
            if (to < 0 || !moved) {
                if (moved)
                    it.chapters.splice(from, 0, moved);
                return;
            }
            it.chapters.splice(after ? to + 1 : to, 0, moved);
        });
    };
    /** 鍵盤：在拖曳把手上按 ↑／↓ 移一格 */
    const stepChapter = (c, dir) => {
        const peers = list.filter((x) => x.kind === c.kind);
        const other = peers[peers.findIndex((x) => x.id === c.id) + dir];
        if (other)
            placeChapter(c.id, other.id, dir > 0);
    };
    const [drag, setDrag] = useState(null);
    const [over, setOver] = useState(null);
    const endDrag = () => { setDrag(null); setOver(null); };
    return (_jsxs(_Fragment, { children: [_jsxs("section", { className: "group", children: [_jsx("h2", { className: "group-title", children: multi ? `${volumeName(project, volume)}的稿件` : '稿件' }), _jsx(ImportButtons, { onImport: onImport, onExport: list.length ? () => {
                            const md = list.map((c) => c.md.trim()).join('\n\n<!-- pagebreak -->\n\n');
                            download(`${project.name || 'book'}${multi ? `-${volumeName(project, volume)}` : ''}.md`, md, 'text/markdown');
                        } : undefined }), _jsxs("p", { className: "note", children: ["\u4E5F\u53EF\u4EE5\u628A .md\u3001.docx\u3001\u5716\u7247\u6216\u6574\u500B\u8CC7\u6599\u593E\u62D6\u9032\u8996\u7A97\u3002Word \u6703\u4FDD\u7559\u6A19\u984C\u3001\u7C97\u659C\u9AD4\u3001\u6E05\u55AE\u3001\u8868\u683C\u3001\u5716\u7247\u8207\u6CE8\u91CB\u3002\u4E00\u500B\u6A94\u6848\u6709\u591A\u500B\u300C# \u6A19\u984C\u300D\u6703\u81EA\u52D5\u5207\u6210\u591A\u7AE0\uFF0C\u5716\u7247\u4F9D\u6A94\u540D\u5C0D\u61C9\u5230 ", _jsx("code", { children: "![\u5716\u8AAA](\u6A94\u540D.png)" }), "\u3002"] })] }), list.length === 0 ? (_jsxs("div", { className: "callout ip-empty", children: [_jsxs("p", { children: [_jsxs("b", { children: ["\u9019", multi ? '一冊' : '本書', "\u9084\u6C92\u6709\u5167\u6587\u3002"] }), "\u532F\u5165 Markdown \u5F8C\u6703\u81EA\u52D5\u6392\u6210\u66F8\u9801\uFF1A\u6249\u9801\u3001\u7248\u6B0A\u9801\u3001\u76EE\u9304\u3001\u7AE0\u9996\u3001\u66F8\u7709\u3001\u9801\u78BC\u3001\u9801\u4E0B\u6CE8\u8207\u5716\u8868\u7DE8\u865F\u90FD\u6703\u81EA\u52D5\u7522\u751F\u3002"] }), _jsxs("div", { className: "btn-row", children: [_jsx("button", { type: "button", className: "btn btn-primary btn-sm", onClick: loadSample, children: "\u8F09\u5165\u7BC4\u4F8B\u5167\u6587" }), _jsxs("button", { type: "button", className: "btn btn-quiet btn-sm", onClick: addChapter, children: [_jsx(Icon, { name: "plus" }), " \u65B0\u589E\u7A7A\u767D\u7AE0\u7BC0"] })] })] })) : (_jsxs("section", { className: "group", children: [_jsxs("div", { className: "ch-head", children: [_jsx("h2", { className: "group-title", children: "\u7AE0\u7BC0" }), _jsxs("span", { className: "muted num ch-sum", children: [list.length, " \u7AE0 \u00B7 ", words.toLocaleString('zh-Hant'), " \u5B57"] })] }), _jsx("ol", { className: "ch-list", children: list.map((c, i) => {
                            const peers = list.filter((x) => x.kind === c.kind);
                            const r = ranges.get(c.id);
                            const title = chapterTitle(c.md) || '（沒有章名）';
                            const prevKind = list[i - 1]?.kind;
                            return (_jsxs("li", { className: `ch-item kind-${c.kind}${drag?.id === c.id ? ' is-dragging' : ''}${over?.id === c.id ? (over.after ? ' drop-after' : ' drop-before') : ''}`, onDragOver: (e) => {
                                    if (!drag || drag.kind !== c.kind || drag.id === c.id)
                                        return;
                                    e.preventDefault();
                                    e.dataTransfer.dropEffect = 'move';
                                    const box = e.currentTarget.getBoundingClientRect();
                                    const after = e.clientY > box.top + box.height / 2;
                                    if (over?.id !== c.id || over.after !== after)
                                        setOver({ id: c.id, after });
                                }, onDragLeave: (e) => { if (over?.id === c.id && !e.currentTarget.contains(e.relatedTarget))
                                    setOver(null); }, onDrop: (e) => {
                                    if (!drag || drag.kind !== c.kind)
                                        return;
                                    e.preventDefault();
                                    if (over?.id === c.id)
                                        placeChapter(drag.id, c.id, over.after);
                                    endDrag();
                                }, children: [c.kind !== prevKind && _jsx("p", { className: "ch-group", children: KIND_LABEL[c.kind] }), _jsxs("div", { className: "ch-row", draggable: peers.length > 1, onDragStart: (e) => {
                                            e.dataTransfer.effectAllowed = 'move';
                                            e.dataTransfer.setData('text/plain', title);
                                            setDrag({ id: c.id, kind: c.kind });
                                        }, onDragEnd: endDrag, children: [_jsx("button", { type: "button", className: "ch-grip", "aria-label": `${title}：拖曳排序，或按上下方向鍵移動`, title: "\u62D6\u66F3\u8ABF\u6574\u9806\u5E8F", disabled: peers.length < 2, onKeyDown: (e) => {
                                                    if (e.key !== 'ArrowUp' && e.key !== 'ArrowDown')
                                                        return;
                                                    e.preventDefault();
                                                    stepChapter(c, e.key === 'ArrowUp' ? -1 : 1);
                                                }, children: _jsx(Icon, { name: "grip" }) }), _jsxs("button", { type: "button", className: "ch-open", onClick: () => onOpen(c.id), children: [_jsx("span", { className: "ch-title", children: title }), _jsxs("span", { className: "ch-meta num", children: [wordCount(c.md).toLocaleString('zh-Hant'), " \u5B57", r ? ` · 第 ${r[0]}${r[1] !== r[0] ? `–${r[1]}` : ''} 頁` : ''] })] }), _jsx("button", { type: "button", className: "icon-btn", "aria-label": `刪除${title}`, onClick: () => editInterior('remove', (it) => { it.chapters = it.chapters.filter((x) => x.id !== c.id); }), children: _jsx(Icon, { name: "remove" }) })] })] }, c.id));
                        }) }), _jsx("div", { className: "btn-row", children: _jsxs("button", { type: "button", className: "btn btn-quiet btn-sm", onClick: addChapter, children: [_jsx(Icon, { name: "plus" }), " \u65B0\u589E\u7AE0\u7BC0"] }) })] })), interior.chapters.length > 0 && _jsx(ScriptConvert, { project: project }), interior.chapters.length > 0 && _jsx(FindReplace, { project: project, interior: interior, volume: volume, onOpen: onOpen }), _jsx(MarkdownHelp, {})] }));
}
/** 全書查找與替換：可限本冊或全書，列出每章的匹配數與前後文，點章名打開該章。 */
function FindReplace({ project, interior, volume, onOpen }) {
    const editInterior = useEditInterior();
    const multi = project.volumes.length > 1;
    const [query, setQuery] = useState('');
    const [repl, setRepl] = useState('');
    const [matchCase, setMatchCase] = useState(false);
    const [regex, setRegex] = useState(false);
    const [whole, setWhole] = useState(false);
    const [done, setDone] = useState(null);
    const re = findPattern(query, { matchCase, regex });
    const bad = !!query && !re;
    const scope = multi && whole ? interior.chapters : volumeChapters(interior, volume);
    const hits = re ? scope.map((c) => ({ c, n: countMatches(c.md, re) })).filter((h) => h.n > 0) : [];
    const total = hits.reduce((n, h) => n + h.n, 0);
    const replace = (ids) => {
        if (!re)
            return;
        const set = new Set(ids);
        const n = hits.filter((h) => set.has(h.c.id)).reduce((k, h) => k + h.n, 0);
        editInterior('replace', (it) => {
            for (const c of it.chapters)
                if (set.has(c.id))
                    c.md = replaceMatches(c.md, re, repl, regex);
        });
        setDone(`已替換 ${n} 處，可按 ⌘Z／Ctrl+Z 復原`);
    };
    return (_jsxs("details", { className: "md-help ip-find", onToggle: () => setDone(null), children: [_jsx("summary", { children: "\u67E5\u627E\u8207\u66FF\u63DB" }), _jsxs("div", { className: "ip-find-body", children: [_jsx(TextInput, { name: "ip-find", label: "\u67E5\u627E", value: query, onChange: (v) => { setQuery(v); setDone(null); }, placeholder: regex ? '正則表達式，例如 (\\d+)年' : '要找的文字' }), _jsx(TextInput, { name: "ip-replace", label: "\u66FF\u63DB\u70BA", value: repl, onChange: setRepl, placeholder: regex ? '可用 $1 引用分組' : '留空表示刪除' }), _jsxs("div", { className: "ip-find-opts", children: [_jsxs("label", { children: [_jsx("input", { type: "checkbox", checked: matchCase, onChange: (e) => setMatchCase(e.target.checked) }), " \u5340\u5206\u5927\u5C0F\u5BEB"] }), _jsxs("label", { children: [_jsx("input", { type: "checkbox", checked: regex, onChange: (e) => setRegex(e.target.checked) }), " \u6B63\u5247\u8868\u9054\u5F0F"] }), multi && _jsxs("label", { children: [_jsx("input", { type: "checkbox", checked: whole, onChange: (e) => setWhole(e.target.checked) }), " \u641C\u5C0B\u5168\u66F8\u5404\u518A"] })] }), bad && _jsx("p", { className: "note is-warn", children: "\u6B63\u5247\u8868\u9054\u5F0F\u5BEB\u6CD5\u6709\u8AA4\uFF0C\u6216\u6703\u5339\u914D\u7A7A\u5B57\u4E32\u3002" }), re && (_jsx("p", { className: "note num", children: total ? `${hits.length} 章共 ${total} 處` : '沒有找到' })), hits.length > 0 && (_jsx("ul", { className: "ip-find-list", role: "list", children: hits.map(({ c, n }) => (_jsxs("li", { children: [_jsxs("div", { className: "ip-find-row", children: [_jsxs("button", { type: "button", className: "ip-find-title", onClick: () => onOpen(c.id), children: [multi && whole && _jsxs("span", { className: "muted", children: [volumeName(project, c.volume), " \u00B7 "] }), chapterTitle(c.md) || '（沒有章名）'] }), _jsxs("span", { className: "num muted", children: [n, " \u8655"] }), _jsx("button", { type: "button", className: "btn btn-quiet btn-sm", onClick: () => replace([c.id]), children: "\u66FF\u63DB\u672C\u7AE0" })] }), matchContext(c.md, re).map((m, k) => (_jsxs("p", { className: "ip-find-ctx", children: ["\u2026", m.before, _jsx("mark", { children: m.match }), m.after, "\u2026"] }, k)))] }, c.id))) })), _jsx("div", { className: "btn-row", children: _jsxs("button", { type: "button", className: "btn btn-outline btn-sm", disabled: !total, onClick: () => replace(hits.map((h) => h.c.id)), children: ["\u5168\u90E8\u66FF\u63DB", total ? `（${total} 處）` : ''] }) }), done && _jsx("p", { className: "note", role: "status", children: done })] })] }));
}
function MarkdownHelp() {
    return (_jsxs("details", { className: "md-help", children: [_jsx("summary", { children: "Markdown \u5BEB\u6CD5" }), _jsxs("dl", { children: [_jsx("dt", { children: _jsx("code", { children: "# \u7AE0\u540D" }) }), _jsx("dd", { children: "\u6BCF\u7AE0\u7B2C\u4E00\u884C\uFF0C\u4E00\u500B\u6A94\u6848\u591A\u500B # \u6703\u5207\u6210\u591A\u7AE0" }), _jsxs("dt", { children: [_jsx("code", { children: "## \u7BC0" }), " ", _jsx("code", { children: "### \u5C0F\u7BC0" })] }), _jsx("dd", { children: "\u6B63\u6587\u6A19\u984C\uFF0C\u6703\u9032\u76EE\u9304\uFF08\u76EE\u9304\u6DF1\u5EA6\u5728\u300C\u66F8\u524D\u8207\u9801\u78BC\u300D\uFF09" }), _jsx("dt", { children: "\u56DE\u8ECA\u3001\u7A7A\u884C" }), _jsx("dd", { children: "\u6309\u4E00\u6B21\u56DE\u8ECA\u5C31\u662F\u63DB\u884C\uFF1B\u7A7A\u4E00\u884C\u53E6\u8D77\u4E00\u6BB5\uFF1B\u518D\u591A\u7A7A\u7684\u6BCF\u4E00\u884C\uFF0C\u6392\u51FA\u4F86\u90FD\u7559\u4E00\u884C\u7A7A\u767D\uFF08\u7F72\u540D\u8207\u65E5\u671F\u4E4B\u9593\u7B49\uFF09" }), _jsxs("dt", { children: [_jsx("code", { children: "**\u7C97\u9AD4**" }), " ", _jsx("code", { children: "*\u5F37\u8ABF*" })] }), _jsx("dd", { children: "\u4E2D\u6587\u7684\u5F37\u8ABF\u7528\u6977\u9AD4\u8868\u793A" }), _jsxs("dt", { children: [_jsx("code", { children: "\u6B63\u6587[^1]" }), " \u8207 ", _jsx("code", { children: "[^1]: \u6CE8\u91CB" })] }), _jsxs("dd", { children: ["\u9801\u4E0B\u6CE8\uFF0C\u81EA\u52D5\u7DE8\u865F\uFF1B\u4E5F\u53EF\u5BEB ", _jsx("code", { children: "^[\u884C\u5167\u6CE8]" })] }), _jsx("dt", { children: _jsx("code", { children: "![\u5716\u8AAA](fig.png)" }) }), _jsxs("dd", { children: ["\u7368\u7ACB\u4E00\u884C\u7684\u5716\u7247\uFF0C\u81EA\u52D5\u7DE8\u865F\u300C\u5716 1-1\u300D\uFF1B", _jsx("code", { children: '{width=60%}' }), " \u53EF\u8A2D\u5BEC\u5EA6\uFF1B", _jsx("code", { children: '{wrap=left}' }), "\uFF08\u5716\u5DE6\u6587\u53F3\uFF09\u3001", _jsx("code", { children: '{wrap=right}' }), "\uFF08\u5716\u53F3\u6587\u5DE6\uFF09\u8B93\u6587\u5B57\u5F9E\u5716\u65C1\u6392\u8D77\uFF1B", _jsx("code", { children: '{place=page}' }), "\uFF08\u6216 ", _jsx("code", { children: '{單獨成頁}' }), "\uFF09\u8B93\u9019\u5F35\u5716\u55AE\u7368\u4E00\u9801\uFF1B\u4E5F\u53EF\u4EE5\u7528\u4E0A\u65B9\u5DE5\u5177\u5217\u7684\u300C\u4F48\u5C40\u300D\u300C\u5927\u5C0F\u300D\u76F4\u63A5\u6539\uFF1B\u96D9\u6B04\u6642 ", _jsx("code", { children: '{place=span}' }), "\uFF08\u6216 ", _jsx("code", { children: '{跨欄}' }), "\uFF09\u653E\u5728\u4E0B\u4E00\u9801\u9801\u9802\u3001\u6A6B\u8DE8\u5169\u6B04\u3002", _jsx("code", { children: "![\u66FF\u4EE3\u6587\u5B57](fig.png \"\u5716\u8AAA\")" }), " \u53EF\u53E6\u5BEB\u7D66\u8B80\u5C4F\u8EDF\u9AD4\u7684\u63CF\u8FF0"] }), _jsxs("dt", { children: [_jsx("code", { children: '{#名稱}' }), " \u8207 ", _jsx("code", { children: "[@\u540D\u7A31]" })] }), _jsxs("dd", { children: ["\u4EA4\u53C9\u5F15\u7528\uFF1A\u5728\u5716\u7684\u5C6C\u6027\uFF08", _jsx("code", { children: '{#地圖 width=60%}' }), "\uFF09\u3001\u8868\u984C\u6216\u6A19\u984C\u884C\u5C3E\u52A0\u9328\u9EDE\uFF0C\u6B63\u6587\u5BEB ", _jsx("code", { children: "\u898B[@\u5730\u5716]" }), " \u6703\u6392\u6210\u300C\u898B\u5716 2-1\u300D\uFF0C\u6539\u7A3F\u5F8C\u7DE8\u865F\u81EA\u52D5\u66F4\u65B0\uFF1B\u5BEB ", _jsx("code", { children: "\u898B\u7B2C [@\u5730\u5716:\u9801] \u9801" }), " \u6703\u6392\u6210\u90A3\u5F35\u5716\u6240\u5728\u7684\u9801\u78BC"] }), _jsx("dt", { children: _jsx("code", { children: "| \u8868\u982D | \u8868\u982D |" }) }), _jsx("dd", { children: "\u8868\u683C\u6392\u6210\u4E09\u7DDA\u8868\uFF1B\u524D\u4E00\u884C\u5BEB\u300C\u8868 1-1 \u6A19\u984C\u300D\u7576\u8868\u984C\uFF0C\u8DE8\u9801\u81EA\u52D5\u52A0\u300C\u7E8C\u8868\u300D" }), _jsx("dt", { children: _jsx("code", { children: "> \u5F15\u6587" }) }), _jsx("dd", { children: "\u6977\u9AD4\u7E2E\u6392\uFF1B\u7AE0\u540D\u4E0B\u7B2C\u4E00\u6BB5\u5F15\u6587\u662F\u984C\u8A5E" }), _jsxs("dt", { children: [_jsx("code", { children: "- \u9805\u76EE" }), " ", _jsx("code", { children: "1. \u9805\u76EE" })] }), _jsx("dd", { children: "\u6E05\u55AE\uFF0C\u53EF\u7E2E\u6392\u6210\u591A\u5C64" }), _jsxs("dt", { children: [_jsx("code", { children: "[[\u8A5E]]" }), " ", _jsx("code", { children: "[[\u986F\u793A|\u7D22\u5F15\u8A5E]]" })] }), _jsx("dd", { children: "\u7D22\u5F15\u6A19\u8A18\uFF0C\u66F8\u672B\u81EA\u52D5\u6392\u51FA\u7D22\u5F15\u8207\u9801\u78BC\uFF08\u8A73\u898B\u300C\u7D22\u5F15\u300D\u5206\u9801\uFF09" }), _jsxs("dt", { children: [_jsx("code", { children: "::: right" }), " \u2026 ", _jsx("code", { children: ":::" })] }), _jsxs("dd", { children: ["\u4E2D\u9593\u7684\u6BB5\u843D\u9760\u53F3\u3001\u4E0D\u7E2E\u6392\uFF0C\u7528\u65BC\u7F72\u540D\u8207\u65E5\u671F\u843D\u6B3E\uFF1B", _jsx("code", { children: "::: center" }), " \u7F6E\u4E2D"] }), _jsxs("dt", { children: [_jsx("code", { children: "$E=mc^2$" }), "\u3001", _jsxs("code", { children: ["$$ \u2026 $$ ", '{#eq:名稱}'] })] }), _jsxs("dd", { children: ["LaTeX \u516C\u5F0F\uFF08KaTeX\uFF09\uFF1A\u884C\u5167\u8207\u7368\u7ACB\u516C\u5F0F\uFF1B\u7368\u7ACB\u516C\u5F0F\u52A0 ", _jsx("code", { children: '{#eq:名稱}' }), " \u4F9D\u7AE0\u7DE8\u865F\uFF08\u5F0F 2.1\uFF09\uFF0C\u7528 ", _jsx("code", { children: "[@eq:\u540D\u7A31]" }), " \u5F15\u7528\u3002\u91D1\u984D $100 \u4E0D\u6703\u88AB\u7576\u6210\u516C\u5F0F\uFF1B\u8981\u5370 $ \u672C\u8EAB\u5BEB ", _jsx("code", { children: "\\$" }), "\u3002\u76F4\u6392\u6642\u516C\u5F0F\u4EE5\u6A6B\u6392\u5D4C\u5165"] }), _jsx("dt", { children: _jsx("code", { children: '{漢字|かんじ}' }) }), _jsxs("dd", { children: ["\u6CE8\u97F3\uFF1A\u5C0F\u5B57\u6392\u5728\u5B57\u7684\u4E0A\u65B9\uFF08\u76F4\u6392\u5728\u53F3\u5074\uFF09\uFF0C\u4E0D\u6490\u9AD8\u884C\u8DDD\uFF1B\u6CE8\u97F3\u7528\u7A7A\u767D\u5206\u6210\u548C\u5B57\u6578\u4E00\u6A23\u591A\u6BB5\u6642\u9010\u5B57\u5C0D\u9F4A\uFF0C\u4F8B\u5982 ", _jsx("code", { children: '{東京|とう きょう}' })] }), _jsx("dt", { children: _jsx("code", { children: '{{夾注:注文}}' }) }), _jsx("dd", { children: "\u96D9\u884C\u593E\u6CE8\uFF1A\u77ED\u6CE8\uFF0824 \u5B57\u4EE5\u5167\uFF09\u6392\u6210\u4E00\u500B\u5B57\u9AD8\u7684\u5169\u884C\u5C0F\u5B57\uFF0C\u76F4\u6392\u6CE8\u758F\u5E38\u7528\uFF1B\u9577\u6CE8\u6539\u6392\u6210\u5C0F\u4E00\u865F\u5B57" }), _jsxs("dt", { children: [_jsx("code", { children: "::: \u5B9A\u7406 \u6A19\u984C" }), " \u2026 ", _jsx("code", { children: ":::" })] }), _jsx("dd", { children: "\u5B78\u8853\u5340\u584A\uFF1A\u5B9A\u7FA9\u3001\u5B9A\u7406\u3001\u547D\u984C\u3001\u7814\u7A76\u5047\u8A2D\u4F9D\u7AE0\u7DE8\u865F\uFF08\u5B9A\u7406 2.1\uFF09\uFF1B\u53E6\u6709\u8B49\u660E\u3001\u6848\u4F8B\uFF08\u653F\u7B56\u6848\u4F8B\u3001\u7814\u7A76\u6848\u4F8B\u3001\u81E8\u5E8A\u6848\u4F8B\uFF09\u3001\u7DE8\u8005\u6309\u3001\u8AAA\u660E\u3001\u8CC7\u6599\u4F86\u6E90\u3001\u8AB2\u5F8C\u7DF4\u7FD2\u3001\u672C\u7AE0\u5C0F\u7D50\u3002\u6A19\u984C\u53EF\u7701\u7565\uFF0C\u8DE8\u9801\u6642\u7167\u5E38\u5206\u9801" }), _jsx("dt", { children: _jsx("code", { children: "***" }) }), _jsx("dd", { children: "\u5206\u9694\u7B26\u865F" }), _jsx("dt", { children: _jsx("code", { children: '<!-- pagebreak -->' }) }), _jsx("dd", { children: "\u5F37\u5236\u63DB\u9801" })] })] }));
}
const SNIPPETS = [
    { label: 'B', title: '粗體', make: (s) => ({ text: `**${s || '粗體'}**` }) },
    { label: '強調', title: '強調（中文用楷體）', make: (s) => ({ text: `*${s || '強調'}*` }) },
    { label: '節', title: '二級標題', make: (s) => ({ text: `## ${s || '節標題'}`, line: true }) },
    { label: '小節', title: '三級標題', make: (s) => ({ text: `### ${s || '小節標題'}`, line: true }) },
    { label: '引文', title: '引文', make: (s) => ({ text: `> ${s || '引文'}`, line: true }) },
    { label: '清單', title: '項目清單', make: (s) => ({ text: (s || '項目').split('\n').map((l) => `- ${l}`).join('\n'), line: true }) },
    { label: '注', title: '頁下注', make: (_s, n) => ({ text: `[^${n}]`, note: `[^${n}]: 注釋內容` }) },
    { label: '索引', title: '把選取的詞標記為索引詞條', make: (s) => ({ text: `[[${s || '詞條'}]]` }) },
    { label: '文獻', title: '引用參考文獻（[@鍵]，鍵見「文獻」分頁）', make: (s) => ({ text: `[@${s || '鍵'}]` }) },
    { label: '表', title: '表格', make: () => ({ text: '表 1 表格標題\n\n| 項目 | 數值 | 說明 |\n| :--- | ---: | :--- |\n| 甲 | 1 | 說明 |\n| 乙 | 2 | 說明 |', line: true }) },
    { label: '分隔', title: '分隔符號', make: () => ({ text: '***', line: true }) },
    { label: '換頁', title: '強制換頁', make: () => ({ text: '<!-- pagebreak -->', line: true }) },
];
/** 從「檢查」跳到稿件某個位置：打開章節後選取這段文字。 */
let caretRequest = null;
/** 預覽點選後要稿件選取某處；稿件游標移動後要預覽捲到某頁。 */
const CARET_EVENT = 'qjyw:interior-caret';
const REVEAL_EVENT = 'qjyw:interior-reveal';
function CheckPanel({ project, interior, volume, ts, onOpen }) {
    const chapters = useMemo(() => volumeChapters(interior, volume), [interior, volume]);
    const fontsReady = useFontCssLoaded();
    const findings = useMemo(() => withGlyphs(checkInterior({ chapters, allChapters: interior.chapters, images: interior.images, layout: renderLayout({ layout: interior.layout, styles: interior.styles }), size: ts.size, result: ts.fresh ? ts.result : null, overlays: interior.overlays }), glyphFindings(chapters, interior.layout, fontFaces(fontsReady))), [chapters, interior.chapters, interior.images, interior.layout, interior.styles, interior.overlays, ts.size, ts.fresh, ts.result, fontsReady]);
    const hits = useMemo(() => proofread(chapters.map((c) => ({ id: c.id, md: c.md, title: chapterTitle(c.md) })), interior.layout.script), [chapters, interior.layout.script]);
    const titleOf = (id) => (id ? chapterTitle(chapters.find((c) => c.id === id)?.md ?? '') || '未命名章節' : '');
    const KIND = { script: '簡繁', variant: '異體', pair: '標點', repeat: '重複' };
    return (_jsxs(_Fragment, { children: [_jsxs("fieldset", { className: "group", children: [_jsxs("legend", { className: "group-title", children: ["\u5370\u524D\u6AA2\u67E5", project.volumes.length > 1 ? `（${volumeName(project, volume)}）` : ''] }), !ts.fresh && _jsx("p", { className: "muted", children: "\u6392\u7248\u4E2D\uFF0C\u5B8C\u6210\u5F8C\u6703\u66F4\u65B0\u9801\u9762\u76F8\u95DC\u7684\u9805\u76EE\u2026" }), _jsx("ul", { className: "check-list", role: "list", children: findings.map((f) => (_jsxs("li", { className: `check check-${f.severity}`, children: [_jsx("span", { className: "check-badge", children: f.severity === 'error' ? '需修正' : f.severity === 'warning' ? '提醒' : '通過' }), _jsxs("div", { className: "check-body", children: [f.chapter ? _jsx("button", { type: "button", className: "check-title link-btn", onClick: () => onOpen(f.chapter, f.offset, f.length), children: f.title }) : _jsx("p", { className: "check-title", children: f.title }), _jsx("p", { className: "check-detail", children: f.detail })] })] }, f.id))) })] }), _jsxs("fieldset", { className: "group", children: [_jsxs("legend", { className: "group-title", children: ["\u6821\u5C0D\uFF08", hits.length ? `${hits.length} 處可疑` : '沒有發現問題', "\uFF09"] }), _jsxs("p", { className: "note", children: ["\u53EA\u5217\u51FA\u53EF\u7591\u4E4B\u8655\uFF0C\u4E0D\u6703\u81EA\u52D5\u6539\u7A3F\u3002\u6AA2\u67E5", interior.layout.script === 'tc' ? '繁體稿裡的簡體字、異體字混用' : '簡體稿裡的繁體字', "\u3001\u6210\u5C0D\u6A19\u9EDE\u8207\u8AA4\u758A\u5B57\u3002\u9EDE\u9078\u53EF\u8DF3\u5230\u7A3F\u4EF6\u4E2D\u7684\u4F4D\u7F6E\u3002"] }), hits.length > 0 && (_jsx("ul", { className: "proof-list", role: "list", children: hits.slice(0, 300).map((h, i) => (_jsx("li", { children: _jsxs("button", { type: "button", className: "proof-hit", onClick: () => onOpen(h.chapter, h.offset, h.length), children: [_jsx("span", { className: "proof-kind", children: KIND[h.kind] }), _jsxs("span", { className: "proof-title", children: [h.title, _jsxs("span", { className: "muted", children: ['\u3000', h.detail] })] }), _jsxs("span", { className: "proof-excerpt", children: [titleOf(h.chapter), "\uFF1A", h.excerpt] })] }) }, i))) })), hits.length > 300 && _jsx("p", { className: "note", children: "\u53EA\u5217\u51FA\u524D 300 \u8655\u3002" })] })] }));
}
function ChapterEditor({ project, interior, chapter, onBack }) {
    const editInterior = useEditInterior();
    const area = useRef(null);
    const multi = project.volumes.length > 1;
    useEffect(() => {
        const apply = () => {
            const req = caretRequest;
            if (!req || req.chapter !== chapter.id)
                return;
            caretRequest = null;
            requestAnimationFrame(() => {
                const el = area.current;
                if (!el)
                    return;
                el.focus({ preventScroll: true });
                el.setSelectionRange(req.offset, req.offset + req.length);
                // 把選取的位置捲到可見範圍：先跳到開頭，再讓瀏覽器捲到游標
                const line = el.value.slice(0, req.offset).split('\n').length;
                el.scrollTop = Math.max(0, (line - 3) * parseFloat(getComputedStyle(el).lineHeight || '20'));
            });
        };
        apply();
        // 章節已開著時，預覽上再點同一章的別處
        window.addEventListener(CARET_EVENT, apply);
        return () => window.removeEventListener(CARET_EVENT, apply);
    }, [chapter.id]);
    // 在稿件裡點選或用方向鍵移動游標時，預覽捲到那段文字所在的頁
    const reveal = () => {
        const el = area.current;
        if (!el)
            return;
        window.dispatchEvent(new CustomEvent(REVEAL_EVENT, { detail: { chapter: chapter.id, md: el.value, caret: el.selectionStart } }));
    };
    const setMd = (md) => editInterior(`md.${chapter.id}`, (it) => {
        const c = it.chapters.find((x) => x.id === chapter.id);
        if (c) {
            c.md = md;
            c.kind = effectiveChapterKind(c);
        }
    });
    const input = useFrameInput(chapter.md, setMd, undefined, 180);
    // 游標所在那一行是圖片時，「大小」「佈局」改這張圖；不是圖片時，設定下一張插入的圖
    const [caret, setCaret] = useState(0);
    const [figDefault, setFigDefault] = useState({ layout: 'center', size: 'full' });
    const figAt = (() => {
        const v = input.value, s = v.lastIndexOf('\n', Math.max(0, caret - 1)) + 1, e0 = v.indexOf('\n', caret), e = e0 < 0 ? v.length : e0;
        const fig = readFigure(v.slice(s, e));
        return fig ? { s, e, text: v.slice(s, e), layout: fig.layout, size: sizeOf(fig.layout, fig.width) } : undefined;
    })();
    const figValue = figAt ? { layout: figAt.layout, size: figAt.size } : figDefault;
    const setFigure = (next) => {
        if (!figAt) {
            setFigDefault(next);
            return;
        }
        const v = input.value;
        input.update(v.slice(0, figAt.s) + writeFigure(figAt.text, next.layout, next.size) + v.slice(figAt.e));
    };
    const insert = (text, line = false, note) => {
        const el = area.current;
        const md = el?.value ?? input.value;
        input.flush();
        const a = el?.selectionStart ?? md.length;
        const b = el?.selectionEnd ?? md.length;
        let before = md.slice(0, a);
        let after = md.slice(b);
        let t = text;
        if (line) {
            if (before && !before.endsWith('\n\n'))
                t = (before.endsWith('\n') ? '\n' : '\n\n') + t;
            if (!after.startsWith('\n\n'))
                t += after.startsWith('\n') ? '\n' : '\n\n';
        }
        if (note)
            after = `${after.replace(/\s*$/, '')}\n\n${note}\n`;
        const next = before + t + after;
        before = '';
        setMd(next);
        const caret = a + t.length;
        requestAnimationFrame(() => {
            el?.focus();
            el?.setSelectionRange(caret, caret);
        });
    };
    const nextNote = () => {
        const used = [...(area.current?.value ?? input.value).matchAll(/\[\^(\d+)\]/g)].map((m) => Number(m[1]));
        return used.length ? Math.max(...used) + 1 : 1;
    };
    const deferredMd = useDeferredValue(input.value);
    const words = useMemo(() => wordCount(deferredMd), [deferredMd]);
    const title = chapterTitle(chapter.md) || '（沒有章名）';
    return (_jsxs("div", { className: "ce", children: [_jsxs("div", { className: "ce-head", children: [_jsxs("button", { type: "button", className: "btn btn-quiet btn-sm ce-back", onClick: onBack, children: [_jsx(Icon, { name: "back" }), " \u5168\u90E8\u7AE0\u7BC0"] }), _jsx("span", { className: "ce-title", title: title, children: title })] }), _jsxs("div", { className: "ce-options", children: [_jsx("div", { className: "segmented", role: "radiogroup", "aria-label": "\u7AE0\u7BC0\u7A2E\u985E", children: Object.keys(KIND_LABEL).map((k) => (_jsx("button", { type: "button", role: "radio", "aria-checked": chapter.kind === k, className: "segment", onClick: () => editInterior('kind', (it) => { const c = it.chapters.find((x) => x.id === chapter.id); if (c) {
                                c.kind = k;
                                c.kindManual = true;
                            } }), children: KIND_LABEL[k] }, k))) }), _jsx("button", { type: "button", className: "btn btn-quiet btn-sm", title: "\u4F9D\u7AE0\u540D\u91CD\u65B0\u5224\u5B9A\u66F8\u524D\u3001\u6B63\u6587\u6216\u66F8\u5F8C", onClick: () => editInterior('kind', (it) => { const c = it.chapters.find((x) => x.id === chapter.id); if (c) {
                            delete c.kindManual;
                            c.kind = guessKind(chapterTitle(c.md));
                        } }), children: "\u81EA\u52D5\u5224\u5B9A" }), multi && (_jsxs("label", { className: "ce-vol", children: [_jsx("span", { className: "visually-hidden", children: "\u6240\u5C6C\u5206\u518A" }), _jsx("select", { className: "vol-select", value: chapter.volume, onChange: (e) => editInterior('volume', (it) => { const c = it.chapters.find((x) => x.id === chapter.id); if (c)
                                    c.volume = Number(e.target.value); }), children: project.volumes.map((v, i) => _jsx("option", { value: i, children: volumeName(project, i) }, v.id)) })] }))] }), _jsx(ChapterOverrides, { interior: interior, chapter: chapter }), _jsxs("div", { className: "ce-tools", role: "toolbar", "aria-label": "\u63D2\u5165", children: [SNIPPETS.map((s) => (_jsx("button", { type: "button", className: "chip", title: s.title, onClick: () => {
                            const el = area.current;
                            const sel = el ? el.value.slice(el.selectionStart, el.selectionEnd) : '';
                            const r = s.make(sel, nextNote());
                            insert(r.text, r.line, r.note);
                        }, children: s.label }, s.label))), interior.images.length > 0 && (_jsxs("select", { className: "chip ce-img", value: "", "aria-label": "\u63D2\u5165\u5716\u7247", onChange: (e) => {
                            const img = interior.images.find((i) => i.id === e.target.value);
                            if (img)
                                insert(writeFigure(`![圖說](${img.name})`, figValue.layout, figValue.size), true);
                        }, children: [_jsx("option", { value: "", children: "\u63D2\u5165\u5716\u7247\u2026" }), interior.images.map((i) => _jsx("option", { value: i.id, children: i.name }, i.id))] })), _jsxs("span", { className: "ce-fig", title: figAt ? '改游標所在這張圖' : '下一張插入的圖；游標放在圖片那一行可改那張圖', children: [_jsx("span", { className: "ce-fig-label", children: figAt ? '這張圖' : '插圖' }), _jsx("select", { className: "chip", "aria-label": "\u5716\u7247\u4F48\u5C40", value: figValue.layout, onChange: (e) => setFigure({ ...figValue, layout: e.target.value }), children: FIGURE_LAYOUTS.map((f) => _jsx("option", { value: f.id, title: f.hint, children: f.name }, f.id)) }), _jsx("select", { className: "chip", "aria-label": "\u5716\u7247\u5927\u5C0F", value: figValue.size, onChange: (e) => setFigure({ ...figValue, size: e.target.value }), children: FIGURE_SIZES.map((f) => _jsx("option", { value: f.id, children: f.name }, f.id)) })] })] }), _jsx("label", { className: "visually-hidden", htmlFor: "ce-text", children: "\u7AE0\u7BC0\u5167\u5BB9\uFF08Markdown\uFF09" }), _jsx("textarea", { id: "ce-text", ref: area, className: "input ce-text", spellCheck: false, value: input.value, onSelect: (e) => setCaret(e.currentTarget.selectionStart), onChange: (e) => input.update(e.target.value), onBlur: input.flush, onClick: reveal, onKeyUp: (e) => { if (/^(Arrow|Page|Home|End)/.test(e.key))
                    reveal(); } }), _jsxs("p", { className: "note ce-foot num", children: [words.toLocaleString('zh-Hant'), " \u5B57 \u00B7 \u6539\u52D5\u5F8C\u81EA\u52D5\u91CD\u6392\u53F3\u5074\u7248\u9762"] })] }));
}
/** 本章例外設定：欄數、書眉、起排頁；不設就沿用全書版式。 */
function ChapterOverrides({ interior, chapter }) {
    const editInterior = useEditInterior();
    const o = chapter.opts ?? {};
    const set = (fn) => editInterior(`opts.${chapter.id}`, (it) => {
        const c = it.chapters.find((x) => x.id === chapter.id);
        if (!c)
            return;
        const next = { ...(c.opts ?? {}) };
        fn(next);
        if (Object.keys(next).length)
            c.opts = next;
        else
            delete c.opts;
    });
    const count = Object.keys(o).length;
    const l = interior.layout;
    return (_jsxs("details", { className: "ce-overrides", children: [_jsxs("summary", { children: ["\u672C\u7AE0\u4F8B\u5916\u8A2D\u5B9A", count ? `（${count} 項）` : ''] }), _jsxs("div", { className: "ce-overrides-grid", children: [_jsxs("label", { children: ["\u6B04\u6578", _jsxs("select", { className: "input", value: o.columns ?? '', onChange: (e) => set((x) => { if (e.target.value)
                                    x.columns = Number(e.target.value);
                                else
                                    delete x.columns; }), children: [_jsxs("option", { value: "", children: ["\u6CBF\u7528\u5168\u66F8\uFF08", l.columns === 2 ? '雙欄' : '單欄', "\uFF09"] }), _jsx("option", { value: "1", children: "\u55AE\u6B04" }), _jsx("option", { value: "2", children: "\u96D9\u6B04" })] })] }), _jsxs("label", { children: ["\u66F8\u7709", _jsxs("select", { className: "input", value: o.noHead ? 'none' : '', onChange: (e) => set((x) => { if (e.target.value)
                                    x.noHead = true;
                                else
                                    delete x.noHead; }), children: [_jsx("option", { value: "", children: "\u6CBF\u7528\u5168\u66F8" }), _jsx("option", { value: "none", children: "\u672C\u7AE0\u4E0D\u5370\u66F8\u7709" })] })] }), _jsxs("label", { children: ["\u8D77\u6392", _jsxs("select", { className: "input", value: o.recto === undefined ? '' : o.recto ? 'recto' : 'flow', onChange: (e) => set((x) => { if (e.target.value)
                                    x.recto = e.target.value === 'recto';
                                else
                                    delete x.recto; }), children: [_jsxs("option", { value: "", children: ["\u6CBF\u7528\u5168\u66F8\uFF08", l.chapterRecto ? '奇數頁' : '接續前頁', "\uFF09"] }), _jsx("option", { value: "recto", children: "\u5F9E\u5947\u6578\u9801\u958B\u59CB" }), _jsx("option", { value: "flow", children: "\u63A5\u7E8C\u524D\u9801" })] })] }), (usesMasterOpening(l) || (l.chapterStyle && l.direction !== 'vertical')) && (_jsxs("label", { children: ["\u7AE0\u9996\u5716", _jsxs("select", { className: "input", value: o.art ?? '', onChange: (e) => set((x) => { if (e.target.value)
                                    x.art = e.target.value;
                                else
                                    delete x.art; }), children: [_jsx("option", { value: "", children: "\u6CBF\u7528\u5168\u66F8" }), interior.images.map((i) => _jsx("option", { value: i.id, children: i.name }, i.id))] })] }))] }), _jsx("p", { className: "note", children: "\u53EA\u5F71\u97FF\u9019\u4E00\u7AE0\uFF1B\u7AE0\u9996\u5716\u5F9E\u5716\u7247\u5EAB\u9078\uFF08\u5148\u5728\u7A3F\u4EF6\u7BA1\u7406\u7684\u300C\u5716\u7247\u300D\u4E0A\u50B3\uFF09\u3002\u6B04\u6578\u4F8B\u5916\u4E0D\u9069\u7528\u65BC\u76F4\u6392\u66F8\u8207\u4F7F\u7528\u7279\u6B8A\u7DB2\u683C\u7684\u6A21\u677F\uFF0C\u6392\u7248\u63D0\u793A\u6703\u8AAA\u660E\u3002" })] }));
}
// ---------- 圖片 ----------
function ImagesPanel({ project, interior, volume, onImport, onOpen }) {
    const editInterior = useEditInterior();
    const [copied, setCopied] = useState(null);
    const spec = project.volumes[volume].spec;
    const l = interior.layout;
    const textW = (spec.trimWidth - l.marginInner - l.marginOuter - (l.columns === 2 ? 6 : 0)) / l.columns;
    const lowerChapters = useMemo(() => interior.chapters.map(c => c.md.toLowerCase()), [interior.chapters]);
    const referenceCounts = useMemo(() => new Map(interior.images.map(img => {
        const name = img.name.toLowerCase();
        return [img.id, name ? lowerChapters.reduce((n, md) => n + md.split(name).length - 1, 0) : 0];
    })), [interior.images, lowerChapters]);
    const replace = async (id, f) => {
        const img = await readInteriorImage(f);
        editInterior('image.replace', (it) => {
            const i = it.images.findIndex((x) => x.id === id);
            if (i >= 0)
                it.images[i] = { ...img, id, name: it.images[i].name };
        });
    };
    return (_jsxs(_Fragment, { children: [_jsxs("section", { className: "group", children: [_jsx("h2", { className: "group-title", children: "\u63D2\u5716" }), _jsx(ImportButtons, { onImport: onImport, images: true }), _jsxs("p", { className: "note", children: ["Markdown \u4EE5\u6A94\u540D\u5F15\u7528\u5716\u7247\uFF0C\u4F8B\u5982 ", _jsx("code", { children: "![\u5716\u8AAA](fig-1.png)" }), "\uFF0C\u5927\u5C0F\u5BEB\u8207\u8CC7\u6599\u593E\u8DEF\u5F91\u4E0D\u5F71\u97FF\u5C0D\u61C9\u3002\u5716\u7247\u5728\u66F8\u7A3F\u88E1\u58D3\u7E2E\u4FDD\u5B58\uFF0C\u9577\u908A\u6700\u591A 4000 \u50CF\u7D20\u3002"] })] }), _jsx(MissingImages, { interior: interior, onOpen: onOpen }), interior.images.length === 0 ? (_jsx("p", { className: "muted", children: "\u9084\u6C92\u6709\u5716\u7247\u3002" })) : (_jsx("ul", { className: "img-list", children: interior.images.map((img) => {
                    const ppi = Math.round(img.width / (textW / 25.4));
                    const n = referenceCounts.get(img.id) ?? 0;
                    return (_jsxs("li", { className: "img-item", children: [_jsx("img", { src: img.src, alt: "", className: "img-thumb", loading: "lazy", decoding: "async" }), _jsxs("div", { className: "img-info", children: [_jsx("input", { className: "input img-name", "aria-label": "\u5716\u7247\u6A94\u540D", value: img.name, onChange: (e) => editInterior(`image.name.${img.id}`, (it) => { const x = it.images.find((y) => y.id === img.id); if (x)
                                            x.name = e.target.value; }) }), _jsxs("p", { className: "img-meta num", children: [img.width, " \u00D7 ", img.height, " px \u00B7 \u6EFF\u7248\u7D04 ", _jsxs("span", { className: ppi < 300 ? 'is-warn' : '', children: [ppi, " ppi"] }), " \u00B7 ", [n ? `引用 ${n} 次` : '', interior.overlays?.some((o) => o.imageId === img.id) ? '頁面圖片' : '', interior.layout.chapterStyle?.imageId === img.id ? '章首樣式' : '', interior.chapters.some((c) => c.opts?.art === img.id) ? '本章章首圖' : ''].filter(Boolean).join(' · ') || '未使用'] }), _jsxs("div", { className: "img-actions", children: [_jsx("button", { type: "button", className: "btn btn-quiet btn-sm", onClick: () => {
                                                    void navigator.clipboard?.writeText(`![圖說](${img.name})`).then(() => { setCopied(img.id); setTimeout(() => setCopied(null), 1500); });
                                                }, children: copied === img.id ? '已複製' : '複製引用' }), _jsxs("label", { className: "btn btn-quiet btn-sm", children: ["\u66FF\u63DB", _jsx("input", { type: "file", accept: "image/*", hidden: true, onChange: (e) => { const f = e.target.files?.[0]; e.target.value = ''; if (f)
                                                            void replace(img.id, f); } })] }), _jsx("button", { type: "button", className: "btn btn-quiet btn-sm", onClick: () => editInterior('image.remove', (it) => { it.images = it.images.filter((x) => x.id !== img.id); }), children: "\u522A\u9664" })] })] })] }, img.id));
                }) })), _jsxs("p", { className: "note", children: ["\u5370\u5237\u5EFA\u8B70 300 ppi \u4EE5\u4E0A\uFF1B\u300C\u6EFF\u7248\u300D\u6307\u5716\u7247\u5BEC\u5EA6\u7B49\u65BC\u7248\u5FC3\u5BEC\u5EA6\uFF08", textW.toFixed(0), " mm\uFF09\uFF0C\u5716\u7247\u8A2D\u6210 ", _jsx("code", { children: '{width=60%}' }), " \u6642\u5BE6\u969B\u89E3\u6790\u5EA6\u6703\u66F4\u9AD8\u3002"] })] }));
}
// ---------- 版式 ----------
const FONT_LABEL = { serif: '宋體', sans: '黑體', kai: '楷體' };
/**
 * 出版字體（字體庫）：正文、扉頁、版權頁各自從字體庫或自訂字體選字。
 * 正文寫進正文字體角色的字族（中日韓字體寫左欄、西文字體寫右欄），扉頁與版權頁存在 layout.fontSlots。
 */
function PublishingFonts({ layout: l, edit }) {
    const project = useEditor((s) => s.project);
    const editProject = useEditor((s) => s.edit);
    const sample = project ? (project.content.titleLine1 + project.content.titleLine2).trim() || '正文字體預覽' : '正文字體預覽';
    const missing = project ? missingCustomFonts(project) : [];
    const record = (id) => {
        const m = customFontMeta(id);
        if (m && project)
            editProject('style.fontRefs', (p) => { p.style.fontRefs = { ...p.style.fontRefs, [id]: { name: m.name, family: m.family, ...(m.version ? { version: m.version } : {}) } }; });
    };
    const role = l.bodyFont;
    const cur = l.fontFaces?.[role] ?? l.fontFaces?.[`${role}Latin`];
    const bodyValue = cur ? (isCustomFontId(cur) ? cur : libraryFontByFamily(cur)?.id) : undefined;
    const setBody = (v) => edit('layout.fontFaces.body', (it) => {
        const next = { ...it.layout.fontFaces };
        delete next[role];
        delete next[`${role}Latin`];
        if (v) {
            const lib = libraryFont(v.font);
            const m = lib ? undefined : customFontMeta(v.font);
            const cjk = lib ? lib.scripts.some((x) => x === 'hant' || x === 'hans' || x === 'ja' || x === 'ko') : !!m && customScripts(m).some((x) => x === 'hant' || x === 'ja' || x === 'ko');
            next[cjk ? role : `${role}Latin`] = lib ? lib.family : v.font;
        }
        if (Object.keys(next).length)
            it.layout.fontFaces = next;
        else
            delete it.layout.fontFaces;
    });
    const setSlot = (k, v) => edit(`layout.fontSlots.${k}`, (it) => {
        const next = { ...it.layout.fontSlots };
        if (v)
            next[k] = v;
        else
            delete next[k];
        if (Object.keys(next).length)
            it.layout.fontSlots = next;
        else
            delete it.layout.fontSlots;
    });
    const pick = (f) => (v) => { f(v); if (v && isCustomFontId(v.font))
        record(v.font); };
    return (_jsxs("div", { className: "fl-interior", children: [missing.length > 0 && _jsxs("p", { className: "dialog-alert", role: "alert", children: ["\u7F3A\u5C11\u81EA\u8A02\u5B57\u9AD4\uFF1A", missing.map((m) => m.name).join('、'), "\u3002\u6210\u54C1\u6703\u6539\u7528\u5F8C\u5099\u5B57\u9AD4\uFF0C\u8ACB\u91CD\u65B0\u532F\u5165\u6216\u66FF\u63DB\u3002"] }), _jsx(SlotFontField, { label: "\u6B63\u6587", use: "body", plain: true, value: bodyValue ? { font: bodyValue } : undefined, sample: sample, missingName: bodyValue ? project?.style.fontRefs?.[bodyValue]?.name : undefined, onChange: pick(setBody) }), _jsx(SlotFontField, { label: "\u6249\u9801", use: "titlePage", value: l.fontSlots?.titlePage, sample: sample, missingName: project?.style.fontRefs?.[l.fontSlots?.titlePage?.font ?? '']?.name, onChange: pick((v) => setSlot('titlePage', v)) }), _jsx(SlotFontField, { label: "\u7248\u6B0A\u9801", use: "colophon", value: l.fontSlots?.colophon, sample: "\u7248\u6B0A\u6240\u6709\u3000\u7FFB\u5370\u5FC5\u7A76", missingName: project?.style.fontRefs?.[l.fontSlots?.colophon?.font ?? '']?.name, onChange: pick((v) => setSlot('colophon', v)) })] }));
}
/** 字體選擇：三個字體角色各自指定中日韓字族與西文字族；只列本站內建的開源字型。 */
function FontFacesFold({ layout: l, edit }) {
    const lang = bookLanguage(l);
    const setFace = (key, v) => edit(`layout.fontFaces.${key}`, (it) => {
        const next = { ...it.layout.fontFaces };
        if (v)
            next[key] = v;
        else
            delete next[key];
        if (Object.keys(next).length)
            it.layout.fontFaces = next;
        else
            delete it.layout.fontFaces;
    });
    const opts = (role, group) => [
        ['', '依書籍語言預設'],
        ...FONT_FACES.filter((f) => f.group === group && f.roles.includes(role))
            .sort((a, b) => Number(b.langs.includes(lang)) - Number(a.langs.includes(lang)))
            .map((f) => [f.family, f.name]),
    ];
    return (_jsxs(Fold, { id: "layout.fontFaces", title: "\u5B57\u9AD4\u9078\u64C7", children: [_jsx(PublishingFonts, { layout: l, edit: edit }), _jsx("p", { className: "field-hint", children: "\u300C\u6B63\u6587\u5B57\u9AD4\u300D\u300C\u6A19\u984C\u5B57\u9AD4\u300D\u9078\u7684\u662F\u5B8B\u3001\u9ED1\u3001\u6977\u54EA\u4E00\u500B\u89D2\u8272\uFF1B\u9019\u88E1\u6C7A\u5B9A\u6BCF\u500B\u89D2\u8272\u5BE6\u969B\u7528\u54EA\u5957\u5B57\u3002\u6F22\u5B57\u3001\u5047\u540D\u3001\u8AFA\u6587\u7528\u5DE6\u6B04\uFF0C\u897F\u6587\u5B57\u6BCD\u8207\u6578\u5B57\u7528\u53F3\u6B04\u3002" }), ['serif', 'sans', 'kai'].map((role) => (_jsxs("div", { className: "field-pair", children: [_jsx(SelectField, { name: `layout.fontFaces.${role}`, label: `${FONT_LABEL[role]}（中日韓）`, value: l.fontFaces?.[role] ?? '', options: opts(role, 'cjk'), onChange: (v) => setFace(role, v) }), _jsx(SelectField, { name: `layout.fontFaces.${role}Latin`, label: `${FONT_LABEL[role]}（西文）`, value: l.fontFaces?.[`${role}Latin`] ?? '', options: opts(role, 'latin'), onChange: (v) => setFace(`${role}Latin`, v) })] }, role)))] }));
}
/**
 * 模板章首：章號與章名字號、章首插畫（預設、關閉或換成自己的圖，透明度、大小、位置），
 * 自訂圖片依插畫框的印刷尺寸算出有效解析度，低於 300 ppi 提醒。
 */
function OpeningSettings({ interior, size, target = 'chapter' }) {
    const editInterior = useEditInterior();
    const l = interior.layout;
    const [busy, setBusy] = useState(false);
    if (!usesMasterOpening(l))
        return null;
    const sizes = masterHeadSizes(l.template);
    const part = target === 'part';
    const key = part ? 'partArt' : 'art';
    if (part)
        return null;
    const art = l[key] ?? DEFAULT_OPENING_ART;
    const activeMode = art.mode;
    const hasArt = !!openingOf(l.template)?.art;
    const setArt = (patch) => editInterior(`layout.${key}`, (it) => { it.layout[key] = { ...(it.layout[key] ?? DEFAULT_OPENING_ART), ...patch }; });
    const img = art.imageId ? interior.images.find((i) => i.id === art.imageId) : undefined;
    const frame = openingArtFrame(l.template, size, art.scale);
    const ppi = img && frame ? artPPI(img, frame, art.fit) : null;
    const upload = async (f) => {
        if (!f)
            return;
        setBusy(true);
        try {
            const im = await readInteriorImage(f);
            editInterior(`layout.${key}`, (it) => {
                it.images.push(im);
                it.layout[key] = { ...(it.layout[key] ?? DEFAULT_OPENING_ART), mode: 'custom', imageId: im.id };
            });
        }
        finally {
            setBusy(false);
        }
    };
    const artName = openingOf(l.template)?.art ?? '';
    return (_jsxs(_Fragment, { children: [!part && _jsxs(_Fragment, { children: [hasArt && _jsx(Segmented, { label: "\u7AE0\u9996\u8D77\u6392", value: l.chapterOpening ?? 'dedicated', options: [['dedicated', '獨立章首頁'], ['inline', '章題與正文同頁']], onChange: (v) => editInterior('layout.chapterOpening', (it) => { if (v === 'dedicated')
                            delete it.layout.chapterOpening;
                        else
                            it.layout.chapterOpening = v; }) }), hasArt && l.chapterOpening === 'inline' && _jsx("p", { className: "field-hint", children: "\u540C\u9801\u8D77\u6392\u4E0D\u4F7F\u7528\u7368\u7ACB\u5716\u7248\uFF1B\u4FDD\u7559\u6A21\u677F\u6587\u5B57\u6392\u5370\u898F\u5247\u3002" }), _jsxs("div", { className: "field-pair", children: [_jsx(NumberInput, { name: "layout.chapterLabelSize", label: "\u7AE0\u865F\u5B57\u865F", unit: "pt", value: l.chapterLabelSize ?? sizes.label, step: 0.5, min: CHAPTER_SIZE.label.min, max: CHAPTER_SIZE.label.max, onChange: (v) => editInterior('layout.chapterLabelSize', (it) => { it.layout.chapterLabelSize = v; }), hint: `「第一章」；模板預設 ${sizes.label} pt` }), _jsx(NumberInput, { name: "layout.chapterTitleSize", label: "\u7AE0\u540D\u5B57\u865F", unit: "pt", value: l.chapterTitleSize ?? sizes.title, step: 0.5, min: CHAPTER_SIZE.title.min, max: CHAPTER_SIZE.title.max, onChange: (v) => editInterior('layout.chapterTitleSize', (it) => { it.layout.chapterTitleSize = v; }), hint: `模板預設 ${sizes.title} pt` })] }), (l.chapterLabelSize !== undefined || l.chapterTitleSize !== undefined) && (_jsx("button", { type: "button", className: "btn btn-quiet btn-sm", onClick: () => editInterior('layout.chapterSize', (it) => { delete it.layout.chapterLabelSize; delete it.layout.chapterTitleSize; }), children: "\u5B57\u865F\u6062\u5FA9\u6A21\u677F\u9810\u8A2D" }))] }), hasArt && (part ? l.partIntro !== 'same' : l.chapterOpening !== 'inline') && (_jsxs(_Fragment, { children: [_jsx(Segmented, { label: part ? '編首插畫' : '章首插畫', value: activeMode, options: [['default', '模板圖版'], ['custom', '自訂圖片'], ['off', '不用插畫']], onChange: (v) => setArt({ mode: v }) }), art.mode === 'default' && _jsxs("p", { className: "note", children: ["\u6A21\u677F\u9810\u8A2D\u5716\u7248\uFF1A", ARTS[artName]?.name ?? artName, "\uFF0C\u6BCF\u7AE0\u7AE0\u9996\u9801\u76F8\u540C\u3002"] }), art.mode === 'custom' && (_jsxs(_Fragment, { children: [_jsx(Field, { name: `layout.${key}.image`, label: "\u5716\u7247", hint: "PNG\u3001JPG \u6216 SVG\uFF1BSVG \u6703\u8F49\u6210\u9AD8\u89E3\u6790\u5EA6\u9EDE\u9663\u5716\u3002\u4E5F\u53EF\u4EE5\u9078\u5716\u7247\u5EAB\u88E1\u5DF2\u6709\u7684\u5716\u3002", children: (id) => (_jsxs("div", { className: "btn-row", children: [_jsxs("select", { id: id, className: "input", value: art.imageId ?? '', onChange: (e) => setArt({ imageId: e.target.value || undefined }), children: [_jsx("option", { value: "", children: "\uFF08\u672A\u9078\uFF09" }), interior.images.map((i) => _jsx("option", { value: i.id, children: i.name }, i.id))] }), _jsxs("label", { className: "btn btn-outline btn-sm", children: [busy ? '讀取中…' : '上傳圖片', _jsx("input", { type: "file", accept: "image/png,image/jpeg,image/svg+xml,image/webp", hidden: true, onChange: (e) => { void upload(e.target.files?.[0]); e.target.value = ''; } })] })] })) }), !img && _jsx("p", { className: "note is-warn", children: "\u9084\u6C92\u9078\u5716\u7247\uFF0C\u7AE0\u9996\u9801\u66AB\u6642\u7528\u6A21\u677F\u5716\u7248\u3002" }), img && frame && ppi !== null && (_jsxs("p", { className: `note${ppi < 300 ? ' is-warn' : ''}`, children: [img.width, " \u00D7 ", img.height, " \u50CF\u7D20\u5370\u6210\u7D04 ", Math.round(frame.w), " \u00D7 ", Math.round(frame.h), " mm\uFF0C\u7D04 ", ppi, " ppi", ppi < 300 ? `。印刷建議 300 ppi 以上，請換至少 ${Math.ceil((frame.w / 25.4) * 300)} 像素寬的圖。` : '，足夠印刷。'] })), _jsx(Segmented, { label: "\u653E\u6CD5", value: art.fit, options: [['cover', '填滿裁切'], ['contain', '完整顯示']], onChange: (v) => setArt({ fit: v }) })] })), activeMode !== 'off' && (_jsxs(_Fragment, { children: [_jsx(RangeInput, { name: `layout.${key}.opacity`, label: "\u4E0D\u900F\u660E\u5EA6", value: art.opacity, min: 10, max: 100, onChange: (v) => setArt({ opacity: v }) }), _jsx(RangeInput, { name: `layout.${key}.scale`, label: "\u5927\u5C0F", value: art.scale, min: 50, max: 150, onChange: (v) => setArt({ scale: v }) }), _jsx(RangeInput, { name: `layout.${key}.x`, label: "\u5DE6\u53F3\u4F4D\u7F6E", value: art.x, min: -50, max: 50, onChange: (v) => setArt({ x: v }) }), _jsx(RangeInput, { name: `layout.${key}.y`, label: "\u4E0A\u4E0B\u4F4D\u7F6E", value: art.y, min: -50, max: 50, onChange: (v) => setArt({ y: v }) })] })), l[key] && _jsx("button", { type: "button", className: "btn btn-quiet btn-sm", onClick: () => editInterior(`layout.${key}`, (it) => { delete it.layout[key]; }), children: "\u63D2\u756B\u6062\u5FA9\u6A21\u677F\u9810\u8A2D" })] }))] }));
}
function Segmented({ label, value, options, onChange }) {
    return (_jsx(Field, { name: `layout.${label}`, label: label, children: () => (_jsx("div", { className: "segmented segmented-wrap", role: "radiogroup", "aria-label": label, children: options.map(([v, text]) => (_jsx("button", { type: "button", role: "radio", "aria-checked": value === v, className: "segment", onClick: () => onChange(v), children: text }, String(v)))) })) }));
}
const HEAD_OPTIONS = [['book', '書名'], ['volume', '冊名'], ['part', '編名'], ['chapter', '章名'], ['section', '節名'], ['custom', '自訂文字'], ['none', '不要書眉']];
const FOLIO_MARKS = [['|', '只有數字'], ['— | —', '— 12 —'], ['- | -', '- 12 -'], ['〔|〕', '〔12〕'], ['第 | 頁', '第 12 頁']];
function SelectField({ name, label, value, options, onChange }) {
    return (_jsx(Field, { name: name, label: label, children: (id) => (_jsx("select", { id: id, className: "input", value: value, onChange: (e) => onChange(e.target.value), children: options.map(([v, t]) => _jsx("option", { value: v, children: t }, v)) })) }));
}
function Toggle({ label, checked, onChange, hint }) {
    return (_jsxs("div", { className: "toggle-field", children: [_jsxs("label", { className: "toggle", children: [_jsx("input", { type: "checkbox", checked: checked, onChange: (e) => onChange(e.target.checked) }), label] }), hint && _jsx("p", { className: "field-hint", children: hint })] }));
}
const SWITCH_HINT = {
    inherit: '換模板後，你選過的章首、目錄等樣式照舊；沒選過的跟著新模板。',
    keep: '換模板後，目前生效的編首、章首等樣式（包括舊設定帶來的）一律固定；仍用「母版設計」的部分換成新模板的設計。',
    reset: '換模板後，清除全書、分冊與單章的樣式設定，全部用新模板預設（樣式庫保留）。',
};
function DesignPanel({ project, interior, volume, ts }) {
    const editInterior = useEditInterior();
    const edit = useEditor((s) => s.edit);
    const l = interior.layout;
    const [switchMode, setSwitchMode] = useState('inherit');
    const spec = project.volumes[volume].spec;
    const set = (k, v) => editInterior(`layout.${k}`, (it) => { it.layout[k] = v; });
    const size = { width: spec.trimWidth, height: spec.trimHeight };
    const textW = spec.trimWidth - l.marginInner - l.marginOuter;
    const textH = spec.trimHeight - l.marginTop - l.marginBottom;
    const vertical = isVertical(l);
    const charMm = (l.fontSize * 25.4) / 72;
    // 直排：行長是版心高（分兩欄時上下各一半），行數由版心寬決定
    const lineLen = vertical ? textH : textW;
    const colW = l.columns === 2 ? (lineLen - masterColumnGap(l)) / 2 : lineLen;
    const perLine = Math.floor(colW / charMm);
    const lines = Math.floor((vertical ? textW : textH) / (charMm * l.leading));
    const tpl = interiorTemplate(l.template);
    const differs = Object.keys(tpl.defaults).some((k) => k !== 'direction' && tpl.defaults[k] !== l[k]);
    return (_jsxs(_Fragment, { children: [_jsxs("fieldset", { className: "group", children: [_jsx("legend", { className: "group-title", children: "\u7248\u5F0F\u6A21\u677F" }), _jsx(TemplatePicker, { layout: l, size: size, differs: differs, onPick: (id) => editInterior('template', (it) => {
                            // 固定目前樣式要在換版式之前解析（舊母版的編首、章首設定會隨版式重建而消失）
                            if (switchMode === 'keep')
                                switchMasterStyles(it, 'keep');
                            const cs = switchMode === 'reset' ? undefined : it.layout.chapterStyle, { palette, accentColor, accentColor2 } = it.layout;
                            it.layout = { ...layoutFor(id, it.layout.script), direction: it.layout.direction, ...(cs ? { chapterStyle: cs } : {}), ...(palette ? { palette } : {}), ...(accentColor ? { accentColor } : {}), ...(accentColor2 ? { accentColor2 } : {}) };
                            if (switchMode === 'reset')
                                switchMasterStyles(it, 'reset');
                        }), onReset: () => editInterior('template', (it) => { it.layout = { ...layoutFor(l.template, l.script), direction: l.direction }; }), onTrim: (W, H) => edit('spec.trim', (p) => { p.volumes.forEach((v) => { v.spec.trimWidth = W; v.spec.trimHeight = H; }); }), onColors: (c) => editInterior('layout.palette', (it) => { delete it.layout.palette; delete it.layout.accentColor; delete it.layout.accentColor2; Object.assign(it.layout, Object.fromEntries(Object.entries(c).filter(([, v]) => v))); }) }), _jsx(Segmented, { label: "\u63DB\u6A21\u677F\u6642\u7684\u6B63\u6587\u6A23\u5F0F", value: switchMode, options: [['inherit', '保留自訂'], ['keep', '固定目前樣式'], ['reset', '全部重設']], onChange: setSwitchMode }), _jsx("p", { className: "field-hint", children: SWITCH_HINT[switchMode] })] }), _jsxs("fieldset", { className: "group", children: [_jsx("legend", { className: "group-title", children: "\u6587\u5B57" }), _jsx(Segmented, { label: "\u6392\u5217\u65B9\u5411", value: l.direction, options: [['horizontal', '橫排'], ['vertical', '直排']], onChange: (v) => set('direction', v) }), vertical && _jsx("p", { className: "field-hint ip-dir-hint", children: "\u76F4\u6392\u7531\u4E0A\u800C\u4E0B\u3001\u7531\u53F3\u800C\u5DE6\uFF0C\u66F8\u53E3\u5728\u5DE6\u3001\u5411\u53F3\u7FFB\uFF0C\u5947\u6578\u9801\u5728\u5DE6\u624B\u908A\u3002\u201C\u5F4E\u5F15\u865F\u201D\u81EA\u52D5\u6539\u70BA\u300C\u76F4\u89D2\u5F15\u865F\u300D\uFF0C\u4E00\u5169\u4F4D\u6578\u5B57\u76F4\u7ACB\u5408\u5B57\uFF0C\u5716\u7247\u4E0D\u65CB\u8F49\u3002" }), _jsx(Segmented, { label: "\u6B63\u6587\u5B57\u9AD4", value: l.bodyFont, options: ['serif', 'sans', 'kai'].map((f) => [f, FONT_LABEL[f]]), onChange: (v) => set('bodyFont', v) }), _jsx(Segmented, { label: "\u6A19\u984C\u5B57\u9AD4", value: l.headFont, options: ['serif', 'sans', 'kai'].map((f) => [f, FONT_LABEL[f]]), onChange: (v) => set('headFont', v) }), _jsx(SelectField, { name: "layout.language", label: "\u66F8\u7C4D\u8A9E\u8A00", value: bookLanguage(l), options: BOOK_LANGUAGES.map((x) => [x.id, x.name]), onChange: (v) => editInterior('layout.language', (it) => applyBookLanguage(it, v)) }), _jsx(SelectField, { name: "layout.language2", label: "\u526F\u8A9E\u8A00\uFF08\u96D9\u8A9E\u6A19\u984C\u3001\u96D9\u8A9E\u76EE\u9304\uFF09", value: l.language2 ?? '', options: [['', '無'], ...BOOK_LANGUAGES.filter((x) => x.id !== bookLanguage(l)).map((x) => [x.id, x.name])], onChange: (v) => editInterior('layout.language2', (it) => { if (v)
                            it.layout.language2 = v;
                        else
                            delete it.layout.language2; }) }), _jsx("p", { className: "field-hint", children: "\u66F8\u7C4D\u8A9E\u8A00\u6C7A\u5B9A\u65B7\u884C\u8207\u9023\u5B57\u898F\u5247\u3001\u76EE\u9304\u8207\u5716\u8868\u7684\u9810\u8A2D\u5B57\u6A23\u548C\u9810\u8A2D\u5B57\u9AD4\u3002\u539F\u7A3F\u6587\u5B57\u4E0D\u6703\u88AB\u7FFB\u8B6F\uFF0C\u526F\u8A9E\u8A00\u53EA\u986F\u793A\u4F60\u586B\u5BEB\u7684\u5167\u5BB9\u3002" }), !bookLanguage(l).startsWith('zh') && _jsx(Segmented, { label: "\u6B63\u6587\u6F22\u5B57\u5B57\u5F62", value: l.script, options: [['sc', '簡體'], ['tc', '繁體']], onChange: (v) => editInterior('script', (it) => { it.layout.script = v; }) }), _jsxs("div", { className: "field-pair", children: [_jsx(NumberInput, { name: "layout.fontSize", label: "\u5B57\u865F", unit: "pt", value: l.fontSize, step: 0.5, min: LAYOUT_RANGE.fontSize.min, max: LAYOUT_RANGE.fontSize.max, onChange: (v) => set('fontSize', v) }), _jsx(NumberInput, { name: "layout.leading", label: "\u884C\u8DDD", unit: "\u500D", value: l.leading, step: 0.05, min: LAYOUT_RANGE.leading.min, max: LAYOUT_RANGE.leading.max, onChange: (v) => set('leading', Math.round(v * 100) / 100) })] }), _jsx(Toggle, { label: "\u5169\u7AEF\u5C0D\u9F4A", checked: l.justify, onChange: (v) => set('justify', v) }), _jsx(Toggle, { label: "\u6BB5\u9996\u7E2E\u6392\u5169\u5B57", checked: l.indent, onChange: (v) => set('indent', v) })] }), _jsx(FontFacesFold, { layout: l, edit: editInterior }), _jsxs(Fold, { id: "layout.punct", title: "\u6A19\u9EDE\u8207\u4E2D\u82F1\u6DF7\u6392", children: [_jsx(Toggle, { label: "\u81EA\u52D5\u6574\u7406\u6A19\u9EDE", checked: l.punct, onChange: (v) => set('punct', v), hint: _jsxs(_Fragment, { children: ["\u4E2D\u6587\u88E1\u7684\u534A\u5F62 , . : ; ? ! ( ) \u6539\u5168\u5F62\uFF0C\u82F1\u6587\u8A5E\u4E4B\u9593\u7684\u5168\u5F62\u6A19\u9EDE\u6539\u534A\u5F62\uFF1B\u5F15\u865F\u91CD\u65B0\u914D\u5C0D\uFF1B... \u548C \u2014 \u6539\u6210\u300C\u2026\u2026\u300D\u300C\u2014\u2014\u300D\uFF1B\u5168\u5F62\u82F1\u6578\u6539\u534A\u5F62\uFF1B\u522A\u6389\u6A19\u9EDE\u65C1\u8207\u6BB5\u9996\u591A\u9918\u7684\u7A7A\u767D\u3002\u53EA\u5F71\u97FF\u6392\u7248\u7D50\u679C\uFF0C\u4E0D\u6539\u7A3F\u4EF6\u3002", l.punct && ts.fresh && ts.fixes > 0 && _jsxs("strong", { className: "num", children: [project.volumes.length > 1 ? volumeName(project, volume) : '本書', "\u5171\u6574\u7406 ", ts.fixes, " \u8655\u3002"] })] }) }), l.punct && (_jsx(Segmented, { label: "\u5F15\u865F", value: l.quotes, options: [['auto', l.script === 'tc' ? '依字形（「」）' : '依字形（“”）'], ['corner', '「直角」'], ['curly', '“彎引號”'], ['keep', '不改']], onChange: (v) => set('quotes', v) })), _jsx(Toggle, { label: "\u4E2D\u82F1\u6587\u4E4B\u9593\u81EA\u52D5\u52A0\u9593\u8DDD", checked: l.autospace, onChange: (v) => set('autospace', v), hint: "\u6F22\u5B57\u8207\u82F1\u6587\u3001\u6578\u5B57\u4E4B\u9593\u81EA\u52D5\u7559\u7D04\u516B\u5206\u4E4B\u4E00\u5B57\u5BEC\uFF1B\u7A3F\u4EF6\u88E1\u624B\u6253\u7684\u7A7A\u683C\u6703\u6539\u6210\u9019\u500B\u9593\u8DDD\uFF0C\u907F\u514D\u5169\u7AEF\u5C0D\u9F4A\u6642\u88AB\u62C9\u5F97\u5F88\u5BEC\u3002" }), _jsx(Toggle, { label: "\u82F1\u6587\u9577\u8A5E\u884C\u5C3E\u65B7\u5B57", checked: l.hyphenate !== false, onChange: (v) => editInterior('layout.hyphenate', (it) => { if (v)
                            delete it.layout.hyphenate;
                        else
                            it.layout.hyphenate = false; }), hint: "\u4E03\u500B\u5B57\u6BCD\u4EE5\u4E0A\u7684\u82F1\u6587\u8A5E\u5728\u884C\u5C3E\u53EF\u52A0\u9023\u5B57\u865F\u65B7\u958B\uFF0C\u5169\u7AEF\u5C0D\u9F4A\u6642\u4E0D\u6703\u628A\u6574\u884C\u5B57\u8DDD\u6490\u958B\uFF1B\u76F4\u6392\u4E0D\u9069\u7528\u3002" }), _jsx(Segmented, { label: "\u6B63\u6587\u82F1\u6587\u5B57\u9AD4", value: l.latinFont, options: [['match', l.bodyFont === 'sans' ? 'Noto Sans' : 'Noto Serif'], ['cjk', '用中文字體自帶的']], onChange: (v) => set('latinFont', v) }), _jsx(Segmented, { label: "\u62EC\u865F\u5167\u6587\u5B57", value: l.parenFont, options: [['none', '不換字體'], ...['kai', 'serif', 'sans'].map((f) => [f, FONT_LABEL[f]])], onChange: (v) => set('parenFont', v) }), l.parenFont !== 'none' && (_jsx(NumberInput, { name: "layout.parenScale", label: "\u62EC\u865F\u5167\u5B57\u865F", unit: "\u500D", value: l.parenScale, step: 0.05, min: 0.7, max: 1.2, onChange: (v) => set('parenScale', Math.round(v * 100) / 100), hint: "\u5168\u5F62\u62EC\u865F\uFF08\uFF09\u88E1\u7684\u6587\u5B57\u63DB\u6210\u4E0A\u9762\u9078\u7684\u5B57\u9AD4\u8207\u5927\u5C0F\uFF0C\u62EC\u865F\u672C\u8EAB\u7167\u6B63\u6587\u5B57\u9AD4" }))] }), _jsxs("fieldset", { className: "group", children: [_jsx("legend", { className: "group-title", children: "\u7248\u5FC3" }), _jsx(Segmented, { label: "\u6B04\u6578", value: l.columns, options: [[1, '單欄'], [2, vertical ? '上下兩欄' : '雙欄']], onChange: (v) => editInterior('layout.columns', it => { it.layout.columns = v; }) }), l.columns === 2 && _jsx(Toggle, { label: "\u6B04\u9593\u5206\u9694\u7DDA", checked: l.columnRule === true, onChange: (v) => set('columnRule', v), hint: "\u9810\u8A2D\u95DC\u9589\uFF1B\u958B\u555F\u6642\u50C5\u5728\u5169\u6B04\u7686\u6709\u5167\u5BB9\u6642\u986F\u793A\uFF0C\u8DE8\u6B04\u5716\u8868\u53CA\u7A7A\u6B04\u4E0D\u756B\u7DDA\u3002" }), l.columns === 2 && !vertical && _jsx(Toggle, { label: "\u7AE0\u672B\u96D9\u6B04\u5E73\u8861", checked: l.balanceLastColumns === true, onChange: (v) => set('balanceLastColumns', v), hint: `預設關閉；僅平衡符合條件的普通正文末頁，保留注釋、圖表、側欄及特殊頁的原排版。` }), _jsxs("div", { className: "field-pair", children: [_jsx(NumberInput, { name: "layout.marginTop", label: "\u5929\u982D", value: l.marginTop, min: LAYOUT_RANGE.margin.min, max: LAYOUT_RANGE.margin.max, onChange: (v) => set('marginTop', v) }), _jsx(NumberInput, { name: "layout.marginBottom", label: "\u5730\u8173", value: l.marginBottom, min: LAYOUT_RANGE.margin.min, max: LAYOUT_RANGE.margin.max, onChange: (v) => set('marginBottom', v) }), _jsx(NumberInput, { name: "layout.marginInner", label: "\u8A02\u53E3", value: l.marginInner, min: LAYOUT_RANGE.margin.min, max: LAYOUT_RANGE.margin.max, onChange: (v) => set('marginInner', v), hint: "\u9760\u66F8\u810A\u4E00\u5074" }), _jsx(NumberInput, { name: "layout.marginOuter", label: "\u5207\u53E3", value: l.marginOuter, min: LAYOUT_RANGE.margin.min, max: LAYOUT_RANGE.margin.max, onChange: (v) => set('marginOuter', v) })] }), _jsxs("dl", { className: "readout", children: [_jsx("dt", { children: "\u958B\u672C" }), _jsxs("dd", { className: "num", children: [spec.trimWidth, " \u00D7 ", spec.trimHeight, " mm\uFF08", _jsxs("a", { href: routeHref(projectRoute(project.id, 'info', 'spec')), children: ["\u5728\u51FA\u7248\u8CC7\u8A0A\u4FEE\u6539", project.volumes.length > 1 ? `${volumeName(project, volume)}的` : '', "\u958B\u672C"] }), "\uFF09"] }), _jsx("dt", { children: "\u7248\u5FC3" }), _jsxs("dd", { className: "num", children: [textW.toFixed(1), " \u00D7 ", textH.toFixed(1), " mm"] }), _jsx("dt", { children: "\u5B57\u6578" }), _jsxs("dd", { className: "num", children: ["\u6BCF\u884C\u7D04 ", perLine, " \u5B57", l.columns === 2 ? '（每欄）' : '', " \u00D7 \u6BCF\u9801\u7D04 ", lines, " \u884C", vertical ? '（直行）' : ''] })] })] })] }));
}
// ---------- 章節 ----------
function ChaptersPanel({ project, interior, volume }) {
    const editInterior = useEditInterior();
    const l = interior.layout;
    const spec = project.volumes[volume].spec;
    const set = (k, v) => editInterior(`layout.${k}`, (it) => { it.layout[k] = v; });
    const size = { width: spec.trimWidth, height: spec.trimHeight };
    const vertical = isVertical(l);
    const hasParts = interior.chapters.some((c) => chapterRole(c) === 'part');
    return (_jsxs(_Fragment, { children: [_jsx(EditorialStylePicker, { project: project, interior: interior, kind: "chapter", size: size, edit: editInterior, title: "\u7AE0\u9996\u8A2D\u8A08", hint: "12 \u6B3E\u7AE0\u9996\uFF0C\u7E2E\u5716\u662F\u7528\u76EE\u524D\u6BCD\u7248\u3001\u958B\u672C\u8207\u8A9E\u8A00\u771F\u7684\u6392\u51FA\u4F86\u7684\u3002\u53EF\u4EE5\u5168\u66F8\u5957\u7528\uFF0C\u4E5F\u53EF\u4EE5\u53EA\u6539\u4E00\u518A\u6216\u4E00\u7AE0\u3002" }), _jsx(ChapterStyleSettings, { interior: interior, size: size, edit: editInterior, hidePicker: true, children: _jsx(OpeningSettings, { interior: interior, size: size }) }), _jsxs(Fold, { id: "layout.chapters", title: "\u7AE0\u7BC0\u8207\u6CE8\u91CB", defaultOpen: true, children: [_jsx(Segmented, { label: "\u7AE0\u865F", value: l.chapterNumbering, options: [['cn', '第一章'], ['arabic', '第 1 章'], ['en', 'Chapter 1'], ['none', '不編號']], onChange: (v) => set('chapterNumbering', v) }), _jsx(Toggle, { label: "\u5C0F\u6A19\u81EA\u52D5\u7DE8\u865F", checked: l.headingNumbers, onChange: (v) => set('headingNumbers', v), hint: l.chapterNumbering === 'cn' ? '第一節、一、（一）' : '1.1、1.1.1' }), _jsx(Toggle, { label: `每章從奇數頁（${vertical ? '左頁' : '右頁'}）開始`, checked: l.chapterRecto, onChange: (v) => set('chapterRecto', v), hint: "\u524D\u4E00\u7AE0\u7D50\u675F\u5728\u5947\u6578\u9801\u6642\uFF0C\u81EA\u52D5\u63D2\u5165\u7A7A\u767D\u9801" }), ((usesMasterOpening(l) && l.chapterOpening !== 'inline') || (l.chapterStyle && l.direction !== 'vertical' && chapterStyleDedicated(l.chapterStyle))) && _jsx(Toggle, { label: "\u7368\u7ACB\u7AE0\u9996\u9801\u5F8C\u7684\u6B63\u6587\u5F9E\u5947\u6578\u9801\u958B\u59CB", checked: !!l.chapterTextRecto, onChange: (v) => editInterior('layout.chapterTextRecto', (it) => { if (v)
                            it.layout.chapterTextRecto = true;
                        else
                            delete it.layout.chapterTextRecto; }), hint: "\u9700\u8981\u6642\u63D2\u5165\u7A7A\u767D\u9801\uFF1B\u5C0D\u9801\u5716\u6587\u4ECD\u4F9D\u539F\u6709\u7269\u7406\u9801\u5E8F" }), _jsx(Segmented, { label: "\u6CE8\u91CB", value: l.noteNumbering, options: [['page', '頁下 ①②'], ['chapter', '頁下 1 2 3'], ['endnote', '章末尾注']], onChange: (v) => set('noteNumbering', v) }), _jsx(Toggle, { label: "\u653E\u4E0D\u4E0B\u7684\u5716\u79FB\u5230\u4E0B\u4E00\u6B04\uFF0C\u6587\u5B57\u5148\u88DC\u4F4D", checked: l.floatFigures, onChange: (v) => set('floatFigures', v) })] }), _jsxs(Fold, { id: "layout.parts", title: "\u7DE8\u9996\u9801", children: [_jsx("p", { className: "field-hint", children: hasParts ? '書裡有編（第一編、Part I 等），編首頁照下面的設定排。' : '書裡還沒有編。一級標題寫「第一編」「第一篇」「Part I」會自動當成編，也可在稿件管理的書籍結構手動指定。' }), _jsx(SelectField, { name: "layout.partRecto", label: "\u7DE8\u9996\u9801\u8D77\u6392", value: l.partRecto === undefined ? 'inherit' : l.partRecto ? 'recto' : 'flow', options: [["inherit", "沿用章首頁設定"], ["recto", "從奇數頁開始"], ["flow", "接續前頁"]], onChange: (v) => editInterior('layout.partRecto', (it) => { if (v === 'inherit')
                            delete it.layout.partRecto;
                        else
                            it.layout.partRecto = v === 'recto'; }) }), _jsx(Segmented, { label: "\u7DE8\u9996\u8A9E\uFF08\u7DE8\u540D\u5F8C\u7684\u6587\u5B57\uFF09", value: l.partIntro ?? 'next', options: [['next', '另起一頁'], ['same', '與編名同頁']], onChange: (v) => editInterior('layout.partIntro', (it) => { it.layout.partIntro = v; }) }), _jsx(Toggle, { label: "\u7DE8\u9996\u9801\u5370\u9801\u78BC", checked: !!l.partFolio, hint: "\u4E0D\u5370\u6642\u7167\u6A23\u8A08\u5165\u9801\u78BC\uFF1B\u7DE8\u9996\u9801\u4E0D\u5370\u66F8\u7709", onChange: (v) => editInterior('layout.partFolio', (it) => { if (v)
                            it.layout.partFolio = true;
                        else
                            delete it.layout.partFolio; }) })] }), _jsx(EditorialStylePicker, { project: project, interior: interior, kind: "part", size: size, edit: editInterior, title: "\u7DE8\u9996\u8A2D\u8A08" }), _jsx(EditorialStylePicker, { project: project, interior: interior, kind: "section", size: size, edit: editInterior, title: "\u7BC0\u6A19\u984C\u6A23\u5F0F", hint: "\u4E8C\u7D1A\u6A19\u984C\uFF08##\uFF09\u3002\u9078\u300C\u6BCD\u7248\u8A2D\u8A08\u300D\u6CBF\u7528\u6BCD\u7248\u81EA\u5DF1\u7684\u7BC0\u6A19\u984C\u3002" }), _jsx(EditorialStylePicker, { project: project, interior: interior, kind: "subhead", size: size, edit: editInterior, title: "\u6B21\u7D1A\u6A19\u984C\u6A23\u5F0F", hint: "\u4E09\u3001\u56DB\u7D1A\u6A19\u984C\uFF08###\u3001####\uFF09\u3002" }), _jsx(EditorialStylePicker, { project: project, interior: interior, kind: "paragraph", size: size, edit: editInterior, title: "\u5F15\u6587\u6A23\u5F0F", hint: "\u4EE5\u300C>\u300D\u958B\u982D\u7684\u5F15\u6587\u6BB5\u843D\u3002" }), _jsx(EditorialStylePicker, { project: project, interior: interior, kind: "character", size: size, edit: editInterior, title: "\u5F37\u8ABF\u6A23\u5F0F", hint: "\u4EE5 *\u661F\u865F* \u6A19\u8D77\u4F86\u7684\u5F37\u8ABF\u6587\u5B57\u3002" }), _jsx(EditorialStylePicker, { project: project, interior: interior, kind: "object", size: size, edit: editInterior, title: "\u8868\u683C\u6A23\u5F0F" }), _jsx(NumberingFold, { project: project, interior: interior, edit: editInterior }), _jsx(StyleLibraryFold, { interior: interior, edit: editInterior }), _jsx(PageOverlayPanel, { interior: interior, volume: volume, trimWidth: spec.trimWidth, trimHeight: spec.trimHeight, edit: editInterior })] }));
}
// ---------- 書前與頁碼 ----------
function PagesPanel({ project, interior, volume, ts }) {
    const editInterior = useEditInterior();
    const edit = useEditor((s) => s.edit);
    const f = interior.front;
    const l = interior.layout;
    const set = (k, v) => editInterior(`layout.${k}`, (it) => { it.layout[k] = v; });
    const r = ts.result;
    const multi = project.volumes.length > 1;
    const spec = project.volumes[volume].spec;
    const total = r?.pages.length ?? 0;
    const even = total + (total % 2);
    // 字數要掃過全書原文，只在稿件改動時重算
    const perVolume = useMemo(() => project.volumes.map((_, i) => volumeChapters(interior, i).reduce((n, c) => n + wordCount(c.md), 0)), [interior, project.volumes]);
    const words = perVolume.reduce((n, w) => n + w, 0);
    const volWords = perVolume[volume] ?? 0;
    const script = interior.layout.script;
    const allTyped = project.volumes.every((_, i) => ts.totals[i]);
    const writeWords = () => edit('content.colophon.wordCount', (p) => {
        p.content.colophon.wordCount = thousandWords(words, script);
        const current = p.volumes[volume];
        // 曾經分冊的書稿仍優先讀本冊字數，寫入時同步更新。
        if (multi || current.wordCount !== undefined)
            current.wordCount = thousandWords(volWords, script);
    });
    /** 各冊字數寫入版權頁（頁數已由排版自動寫入開本）。 */
    const writeAll = () => edit('volumes.stats', (p) => {
        p.content.colophon.wordCount = thousandWords(words, script);
        p.volumes.forEach((v, i) => { v.wordCount = thousandWords(perVolume[i] ?? 0, script); });
    });
    const written = multi && project.volumes.every((v, i) => v.wordCount === thousandWords(perVolume[i] ?? 0, script));
    const setFront = (k, v) => editInterior(`front.${k}`, (it) => { it.front[k] = v; });
    return (_jsxs(_Fragment, { children: [_jsxs("fieldset", { className: "group", children: [_jsx("legend", { className: "group-title", children: "\u66F8\u524D\u9801" }), _jsx(Toggle, { label: "\u534A\u6249\u9801", checked: f.halfTitle === true, onChange: (v) => setFront('halfTitle', v), hint: "\u50C5\u5217\u4E3B\u66F8\u540D\uFF1B\u7368\u7ACB\u5947\u6578\u9801\uFF0C\u80CC\u9762\u7559\u767D" }), _jsx(TextInput, { name: "front.seriesTitle", label: "\u53E2\u66F8\u6249\u9801\u540D\u7A31\uFF08\u9078\u586B\uFF09", value: f.seriesTitle ?? '', onChange: (v) => setFront('seriesTitle', v), placeholder: project.content.seriesName?.trim() || '留空則用出版資訊的叢書名' }), multi && _jsx(Toggle, { label: "\u7368\u7ACB\u5206\u518A\u6249\u9801", checked: f.volumeTitlePage === true, onChange: (v) => setFront('volumeTitlePage', v), hint: "\u4F7F\u7528\u73FE\u6709\u5206\u518A\u540D\u7A31\uFF1B\u6C92\u6709\u5206\u518A\u540D\u7A31\u6642\u4E0D\u65B0\u589E\u9801\u9762" }), _jsx(Toggle, { label: "\u6B63\u6249\u9801", checked: f.titlePage, onChange: (v) => setFront('titlePage', v), hint: "\u66F8\u540D\u3001\u4F5C\u8005\u8207\u51FA\u7248\u793E\u53D6\u81EA\u51FA\u7248\u8CC7\u8A0A" }), _jsx(Toggle, { label: "\u7248\u6B0A\u9801", checked: f.colophon, onChange: (v) => setFront('colophon', v), hint: "\u8207\u5C01\u9762\u5171\u7528\u540C\u4E00\u5F35\u7248\u6B0A\u9801\uFF0C\u5167\u5BB9\u5728\u51FA\u7248\u8CC7\u8A0A\u7684\u300C\u7248\u6B0A\u9801\u300D\u586B\u5BEB" }), _jsx(Toggle, { label: "\u76EE\u9304", checked: f.toc, onChange: (v) => setFront('toc', v) }), f.toc && (_jsxs(_Fragment, { children: [_jsx(TextInput, { name: "front.tocTitle", label: "\u76EE\u9304\u6A19\u984C", value: f.tocTitle, onChange: (v) => setFront('tocTitle', v) }), _jsx(Segmented, { label: "\u76EE\u9304\u6536\u9304\u5230", value: f.tocDepth, options: [[1, '只有章名'], [2, '到節（##）'], [3, '到小節（###）']], onChange: (v) => setFront('tocDepth', v) }), _jsx(Toggle, { label: "\u76EE\u9304\u986F\u793A\u7DE8\u9996\u8A9E", checked: f.tocPartIntro === true, onChange: (v) => setFront('tocPartIntro', v), hint: "\u7DE8\u9996\u8A9E\u4E0D\u4F54\u7BC0\u865F\uFF1B\u7368\u7ACB\u65BC\u6536\u9304\u6DF1\u5EA6\u3002" }), _jsx(Toggle, { label: "\u76EE\u9304\u7AE0\u540D\u52A0\u7C97", checked: f.tocChapterBold !== false, onChange: (v) => setFront('tocChapterBold', v) }), _jsx(Toggle, { label: "\u76EE\u9304\u986F\u793A\u7DE8\u9801\u78BC", checked: f.tocPartFolio !== false, onChange: (v) => setFront('tocPartFolio', v), hint: "\u95DC\u9589\u6642\u4FDD\u7559\u7DE8\u540D\uFF0C\u79FB\u9664\u7DE8\u7684\u9801\u78BC\u8207\u5F15\u7DDA\uFF1B\u7AE0\u3001\u7BC0\u9801\u78BC\u4E0D\u53D7\u5F71\u97FF\u3002" })] })), _jsx(Toggle, { label: "\u5716\u76EE\u9304", checked: f.lof === true, onChange: (v) => setFront('lof', v), hint: "\u5217\u51FA\u6709\u5716\u8AAA\u7684\u5716\u8207\u9801\u78BC\uFF0C\u6392\u5728\u76EE\u9304\u4E4B\u5F8C\uFF1B\u6C92\u6709\u5716\u6642\u4E0D\u6392\u3002" }), f.lof && _jsx(TextInput, { name: "front.lofTitle", label: "\u5716\u76EE\u9304\u6A19\u984C", value: f.lofTitle ?? termsOf(interior.layout).lof, onChange: (v) => setFront('lofTitle', v) }), _jsx(Toggle, { label: "\u8868\u76EE\u9304", checked: f.lot === true, onChange: (v) => setFront('lot', v), hint: "\u5217\u51FA\u6709\u8868\u984C\u7684\u8868\u683C\u8207\u9801\u78BC\uFF0C\u6392\u5728\u76EE\u9304\u4E4B\u5F8C\uFF1B\u6C92\u6709\u8868\u6642\u4E0D\u6392\u3002" }), f.lot && _jsx(TextInput, { name: "front.lotTitle", label: "\u8868\u76EE\u9304\u6A19\u984C", value: f.lotTitle ?? termsOf(interior.layout).lot, onChange: (v) => setFront('lotTitle', v) }), multi && (_jsxs(_Fragment, { children: [_jsx(Segmented, { label: "\u7E3D\u76EE\u9304", value: f.setToc, options: [['off', '不排'], ['first', `只排在${volumeName(project, 0)}`], ['every', '每冊都排']], onChange: (v) => setFront('setToc', v) }), f.setToc !== 'off' && (_jsxs(_Fragment, { children: [_jsx(TextInput, { name: "front.setTocTitle", label: "\u7E3D\u76EE\u9304\u6A19\u984C", value: f.setTocTitle, onChange: (v) => setFront('setTocTitle', v) }), _jsx(Segmented, { label: "\u7E3D\u76EE\u9304\u6536\u9304\u5230", value: f.setTocDepth, options: [[1, '只有章名'], [2, '到節（##）'], [3, '到小節（###）']], onChange: (v) => setFront('setTocDepth', v) }), _jsx(Toggle, { label: "\u7E3D\u76EE\u9304\u986F\u793A\u7DE8\u9996\u8A9E", checked: f.setTocPartIntro === true, onChange: (v) => setFront('setTocPartIntro', v) }), _jsx(Toggle, { label: "\u7E3D\u76EE\u9304\u7AE0\u540D\u52A0\u7C97", checked: f.setTocChapterBold !== false, onChange: (v) => setFront('setTocChapterBold', v) }), _jsx(Toggle, { label: "\u7E3D\u76EE\u9304\u986F\u793A\u7DE8\u9801\u78BC", checked: f.setTocPartFolio !== false, onChange: (v) => setFront('setTocPartFolio', v), hint: "\u7368\u7ACB\u65BC\u5206\u518A\u76EE\u9304\u8A2D\u5B9A\uFF0C\u9069\u7528\u65BC\u7E3D\u76EE\u9304\u4E2D\u7684\u6240\u6709\u518A\u3002" }), _jsx("p", { className: "note", children: "\u7E3D\u76EE\u9304\u4F9D\u518A\u5206\u7D44\uFF0C\u5217\u51FA\u5168\u5957\u5404\u518A\u7684\u7AE0\u7BC0\u8207\u9801\u78BC\uFF0C\u653E\u5728\u672C\u518A\u76EE\u9304\u4E4B\u524D\u3002\u6392\u6709\u7E3D\u76EE\u9304\u7684\u90A3\u4E00\u518A\u6642\uFF0C\u6703\u5148\u6392\u5B8C\u5168\u5957\u5404\u518A\u3002" })] }))] })), _jsxs("p", { className: "note", children: ["\u9801\u78BC\uFF1A\u6249\u9801\u3001\u7248\u6B0A\u9801\u3001\u76EE\u9304\u8207\u66F8\u524D\u7AE0\u7BC0\uFF08\u5E8F\u3001\u524D\u8A00\uFF09\u7528\u7F85\u99AC\u6578\u5B57 i\u3001ii\u3001iii\uFF1B\u6B63\u6587\u8207\u66F8\u5F8C\u5F9E\u4E0B\u9762\u8A2D\u5B9A\u7684\u9801\u78BC\u8D77\u7B97\uFF0C\u6B63\u6587\u7B2C\u4E00\u9801\u4E00\u5B9A\u5728\u5947\u6578\u9801\uFF08", isVertical(interior.layout) ? '直排右翻書在左手邊' : '右手邊', "\uFF09\u3002"] })] }), f.toc || (multi && f.setToc !== 'off') ? (_jsx(EditorialStylePicker, { project: project, interior: interior, kind: "toc", size: { width: spec.trimWidth, height: spec.trimHeight }, edit: editInterior, title: "\u76EE\u9304\u6A23\u5F0F", hint: "12 \u6B3E\u76EE\u9304\uFF0C\u7E2E\u5716\u7528\u76EE\u524D\u6BCD\u7248\u8207\u958B\u672C\u771F\u7684\u6392\u51FA\u4F86\u3002\u5206\u518A\u76EE\u9304\u8207\u7E3D\u76EE\u9304\u53EF\u4EE5\u5404\u7528\u4E00\u6B3E\uFF1B\u4E5F\u53EF\u4EE5\u53EA\u6539\u5F15\u5C0E\u7DDA\u3001\u9801\u78BC\u4F4D\u7F6E\u3001\u6B04\u6578\u6216\u958B\u555F\u96D9\u8A9E\u76EE\u9304\u3002" })) : null, _jsx(EditorialStylePicker, { project: project, interior: interior, kind: "matter", size: { width: spec.trimWidth, height: spec.trimHeight }, edit: editInterior, title: "\u66F8\u524D\u66F8\u5F8C\u9801\u6A23\u5F0F", hint: "\u5E8F\u3001\u524D\u8A00\u3001\u5F8C\u8A18\u3001\u53C3\u8003\u6587\u737B\u3001\u9644\u9304\u7B49\u9801\u7684\u6A19\u984C\u6A23\u5F0F\u3002\u7AE0\u9996\u8A2D\u8A08\u5DF2\u52FE\u9078\u300C\u4E5F\u5957\u7528\u5230\u66F8\u524D\u66F8\u5F8C\u300D\u6642\uFF0C\u4EE5\u7AE0\u9996\u8A2D\u8A08\u70BA\u6E96\u3002" }), _jsx(EditorialStylePicker, { project: project, interior: interior, kind: "running", size: { width: spec.trimWidth, height: spec.trimHeight }, edit: editInterior, title: "\u9801\u7709\u9801\u8173\u6A23\u5F0F", hint: "\u66F8\u7709\u7684\u7DDA\u689D\u3001\u5B57\u9AD4\u8207\u9801\u78BC\u7684\u6A23\u5B50\uFF1B\u66F8\u7709\u5167\u5BB9\u8207\u9801\u78BC\u4F4D\u7F6E\u7167\u4E0A\u9762\u7684\u8A2D\u5B9A\u3002" }), _jsxs(Fold, { id: "layout.folio", title: "\u66F8\u7709\u8207\u9801\u78BC", defaultOpen: true, children: [_jsx(Toggle, { label: "\u5947\u5076\u9801\u66F8\u7709\u5206\u958B\u8A2D\u5B9A", checked: !!(l.headVerso || l.headRecto), hint: "\u53EF\u9078\u66F8\u540D\u3001\u518A\u540D\u3001\u7DE8\u540D\u3001\u7AE0\u540D\u3001\u7BC0\u540D\u6216\u81EA\u8A02\u6587\u5B57", onChange: (on) => editInterior('layout.heads', (it) => {
                            const [v, r] = headSources(it.layout);
                            if (on) {
                                it.layout.headVerso = v === 'none' ? 'book' : v;
                                it.layout.headRecto = r === 'none' ? 'chapter' : r;
                            }
                            else {
                                delete it.layout.headVerso;
                                delete it.layout.headRecto;
                            }
                        }) }), l.headVerso || l.headRecto ? (_jsxs(_Fragment, { children: [_jsxs("div", { className: "field-pair", children: [_jsx(SelectField, { name: "layout.headVerso", label: "\u5076\u6578\u9801\uFF08\u5DE6\uFF09\u66F8\u7709", value: l.headVerso ?? 'book', options: HEAD_OPTIONS, onChange: (v) => set('headVerso', v) }), _jsx(SelectField, { name: "layout.headRecto", label: "\u5947\u6578\u9801\uFF08\u53F3\uFF09\u66F8\u7709", value: l.headRecto ?? 'chapter', options: HEAD_OPTIONS, onChange: (v) => set('headRecto', v) })] }), (l.headVerso === 'custom' || l.headRecto === 'custom') && _jsx(TextInput, { name: "layout.headCustom", label: "\u81EA\u8A02\u66F8\u7709\u6587\u5B57", value: l.headCustom ?? '', onChange: (v) => set('headCustom', v), placeholder: "\u4F8B\u5982\uFF1A\u53E2\u66F8\u540D" })] })) : (_jsx(Segmented, { label: "\u66F8\u7709", value: l.runningHead, options: [['both', '左書名右章名'], ['chapter', '都用章名'], ['none', '不要書眉']], onChange: (v) => set('runningHead', v) })), _jsx(SelectField, { name: "layout.folio", label: "\u9801\u78BC\u4F4D\u7F6E", value: l.folio, options: [['bottom-outer', '下方外側'], ['bottom-center', '下方置中'], ['bottom-inner', '下方內側'], ['top-outer', '上方外側'], ['top-inner', '上方內側']], onChange: (v) => set('folio', v) }), _jsxs("div", { className: "field-pair", children: [_jsx(SelectField, { name: "layout.folioStyle", label: "\u6B63\u6587\u9801\u78BC", value: l.folioStyle ?? 'arabic', options: [['arabic', '阿拉伯數字 1 2 3'], ['roman', '羅馬數字 i ii iii']], onChange: (v) => editInterior('layout.folioStyle', (it) => { if (v === 'arabic')
                                    delete it.layout.folioStyle;
                                else
                                    it.layout.folioStyle = v; }) }), _jsx(SelectField, { name: "layout.folioMark", label: "\u9801\u78BC\u7B26\u865F", value: `${l.folioPrefix ?? ''}|${l.folioSuffix ?? ''}`, options: FOLIO_MARKS, onChange: (v) => editInterior('layout.folioMark', (it) => { const [a, b] = v.split('|'); if (a)
                                    it.layout.folioPrefix = a;
                                else
                                    delete it.layout.folioPrefix; if (b)
                                    it.layout.folioSuffix = b;
                                else
                                    delete it.layout.folioSuffix; }) })] }), _jsx("p", { className: "field-hint", children: "\u9801\u78BC\u7B26\u865F\u53EA\u52A0\u5728\u9801\u9762\u4E0A\uFF0C\u76EE\u9304\u8207\u7D22\u5F15\u7167\u6A23\u53EA\u5BEB\u6578\u5B57\u3002\u7AE0\u9996\u9801\u8207\u76EE\u9304\u9996\u9801\u5728\u9801\u78BC\u653E\u4E0A\u65B9\u6642\u4E0D\u5370\u9801\u78BC\uFF0C\u4F46\u7167\u6A23\u8A08\u6578\u3002" })] }), _jsxs("fieldset", { className: "group", children: [_jsx("legend", { className: "group-title", children: multi ? '各冊正文起始頁碼' : '正文起始頁碼' }), project.volumes.map((v, i) => {
                        const paging = interior.paging[v.id];
                        const mode = paging?.startPage === null && i > 0 ? 'continue' : paging && paging.startPage !== 1 ? 'custom' : 'one';
                        const setPaging = (startPage) => editInterior(`paging.${v.id}`, (it) => { it.paging[v.id] = { startPage }; });
                        const t = ts.totals[i];
                        return (_jsxs("div", { className: `paging-row${i === volume ? ' is-current' : ''}`, children: [multi && _jsxs("p", { className: "paging-name", children: [volumeName(project, i), t ? _jsxs("span", { className: "muted num", children: ['\u3000', t.pages, " \u9801\uFF0C\u6B63\u6587 ", t.first, "\u2013", t.last] }) : null] }), _jsxs("div", { className: "segmented segmented-wrap", role: "radiogroup", "aria-label": `${volumeName(project, i)}的起始頁碼`, children: [_jsx("button", { type: "button", role: "radio", "aria-checked": mode === 'one', className: "segment", onClick: () => setPaging(1), children: "\u5F9E 1 \u8D77" }), i > 0 && _jsx("button", { type: "button", role: "radio", "aria-checked": mode === 'continue', className: "segment", onClick: () => setPaging(null), children: "\u63A5\u7E8C\u4E0A\u4E00\u518A" }), _jsx("button", { type: "button", role: "radio", "aria-checked": mode === 'custom', className: "segment", onClick: () => setPaging(paging?.startPage && paging.startPage !== 1 ? paging.startPage : 2), children: "\u81EA\u8A02" })] }), mode === 'custom' && (_jsx(NumberInput, { name: `paging.${v.id}`, label: "\u6B63\u6587\u7B2C\u4E00\u9801\u7684\u9801\u78BC", unit: "", step: 1, min: 1, max: 9999, value: paging?.startPage ?? 1, onChange: (n) => setPaging(Math.round(n)) }))] }, v.id));
                    }), multi && _jsx("p", { className: "note", children: "\u9078\u300C\u63A5\u7E8C\u4E0A\u4E00\u518A\u300D\u6642\uFF0C\u6703\u5148\u6392\u597D\u524D\u9762\u5404\u518A\u518D\u63A5\u8457\u7DE8\u9801\u78BC\uFF1B\u5207\u63DB\u5230\u67D0\u4E00\u518A\u624D\u6703\u6392\u90A3\u4E00\u518A\u3002" })] }), _jsxs("fieldset", { className: "group", children: [_jsx("legend", { className: "group-title", children: multi ? `${volumeName(project, volume)}統計` : '統計' }), r ? (_jsxs("dl", { className: "readout", children: [_jsx("dt", { children: "\u66F8\u524D" }), _jsxs("dd", { className: "num", children: [r.frontCount, " \u9801", r.frontCount ? `（i–${r.pages[r.frontCount - 1]?.folio ?? ''}）` : ''] }), _jsx("dt", { children: "\u6B63\u6587\u8207\u66F8\u5F8C" }), _jsxs("dd", { className: "num", children: [total - r.frontCount, " \u9801", total > r.frontCount ? `（${r.bodyFirst}–${r.bodyLast}）` : ''] }), _jsx("dt", { children: "\u5171\u8A08" }), _jsxs("dd", { className: "num", children: [total, " \u9801", total % 2 ? `，印刷時補成 ${even} 頁` : '', even % 16 ? `；湊滿 16 頁一帖需 ${Math.ceil(even / 16) * 16} 頁` : ''] }), _jsx("dt", { children: "\u5B57\u6578" }), _jsxs("dd", { className: "num", children: [volWords.toLocaleString('zh-Hant'), multi ? `（全書 ${words.toLocaleString('zh-Hant')}）` : ''] })] })) : _jsx("p", { className: "muted", children: "\u6392\u7248\u4E2D\u2026" }), !multi && (_jsx("div", { className: "btn-row", children: _jsx("button", { type: "button", className: "btn btn-quiet btn-sm", disabled: !words, onClick: writeWords, children: "\u5B57\u6578\u5BEB\u5165\u7248\u6B0A\u9801" }) })), multi && (_jsxs(_Fragment, { children: [_jsx("p", { className: "field-label vol-stats-title", children: "\u5404\u518A\u4E00\u89BD" }), _jsxs("table", { className: "vol-stats num", children: [_jsx("thead", { children: _jsxs("tr", { children: [_jsx("th", { children: "\u518A\u6B21" }), _jsx("th", { children: "\u9801\u6578" }), _jsx("th", { children: "\u5B57\u6578" })] }) }), _jsx("tbody", { children: project.volumes.map((v, i) => (_jsxs("tr", { className: i === volume ? 'is-current' : undefined, children: [_jsx("td", { children: volumeName(project, i) }), _jsx("td", { children: ts.totals[i] ? ts.totals[i].pages : '—' }), _jsx("td", { children: (perVolume[i] ?? 0).toLocaleString('zh-Hant') })] }, v.id))) }), _jsx("tfoot", { children: _jsxs("tr", { children: [_jsx("td", { children: "\u5168\u5957" }), _jsx("td", { children: allTyped ? project.volumes.reduce((n, _, i) => n + ts.totals[i].pages, 0) : '—' }), _jsx("td", { children: words.toLocaleString('zh-Hant') })] }) })] }), _jsx("div", { className: "btn-row", children: _jsx("button", { type: "button", className: "btn btn-outline btn-sm", disabled: !words || written, onClick: writeAll, children: written ? '各冊字數已寫入版權頁' : '各冊字數寫入版權頁' }) })] })), _jsx("p", { className: "note", children: spec.pagesManual ? _jsxs(_Fragment, { children: ["\u958B\u672C\u9801\u6578\u662F\u624B\u52D5\u586B\u7684\uFF08", _jsx("span", { className: "num", children: spec.pages || 0 }), " \u9801\uFF09\uFF0C\u4E0D\u8DDF\u8457\u6392\u7248\u8B8A\uFF1B\u6309\u9802\u5217\u7684\u63D0\u9192\u53EF\u6539\u56DE\u81EA\u52D5\u3002"] }) : '頁數排完自動寫入開本，書脊與版權頁印張跟著算。' })] })] }));
}
// ---------- 索引 ----------
function TermsEditor({ value, onCommit }) {
    // 詞表一改就要全書重排，先存在本地，停手 0.8 秒或離開欄位才寫入
    const [text, setText] = useState(value);
    const latest = useRef(value);
    useEffect(() => {
        if (value !== latest.current) {
            latest.current = value;
            setText(value);
        }
    }, [value]);
    useEffect(() => {
        if (text === latest.current)
            return;
        const t = setTimeout(() => { latest.current = text; onCommit(text); }, 800);
        return () => clearTimeout(t);
    }, [text, onCommit]);
    return (_jsxs(_Fragment, { children: [_jsx("label", { className: "field-label", htmlFor: "ix-terms", children: "\u81EA\u52D5\u6A19\u8A18\u7684\u8A5E\u8868" }), _jsx("textarea", { id: "ix-terms", className: "input ix-terms", spellCheck: false, rows: 8, value: text, placeholder: '一行一個詞，例如：\n五年規劃\n孔丘、仲尼 = 孔子\n改革!農村改革\n改革!農村改革!土地制度\n陶淵明 → 陶潛\n改革 ⇒ 治理', onChange: (e) => setText(e.target.value), onBlur: () => { if (text !== latest.current) {
                    latest.current = text;
                    onCommit(text);
                } } })] }));
}
function IndexPanel({ project, interior, volume, ts }) {
    const editInterior = useEditInterior();
    const ix = indexOf(interior);
    const multi = project.volumes.length > 1;
    const vertical = isVertical(interior.layout);
    const set = (k, v) => editInterior(`index.${k}`, (it) => { it.index[k] = v; });
    const commitTerms = useRef((v) => set('terms', v));
    commitTerms.current = (v) => set('terms', v);
    const onCommit = useMemo(() => (v) => commitTerms.current(v), []);
    const r = ts.result;
    const groups = r?.index ?? [];
    const en = isEnglishLayout(interior.layout);
    const flatten = (nodes, depth = 1, parent = '') => nodes.flatMap(node => {
        const key = parent + node.term;
        return [{ node, depth, key }, ...flatten(node.subs ?? [], depth + 1, key + '!')];
    });
    const entries = groups.reduce((n, g) => n + flatten(g.entries).length, 0);
    const marks = r ? [...r.indexHits.values()].reduce((n, l) => n + l.length, 0) : 0;
    const terms = parseTerms(ix.terms);
    // 詞表裡在本冊找不到的詞
    const hitKeys = new Set(r ? [...r.indexHits.keys()] : []);
    const missing = r ? terms.rules.filter((t) => !hitKeys.has(t.key)).map((t) => t.text) : [];
    const lastVolume = project.volumes.length - 1;
    const here = !multi || ix.scope === 'volume' || bookIndexIn(project, interior, volume);
    const label = multi && ix.scope === 'book' && !continuousPaging(project, interior) ? (v) => project.volumes[v]?.label.trim() || `第 ${v + 1} 冊` : undefined;
    return (_jsxs(_Fragment, { children: [_jsxs("fieldset", { className: "group", children: [_jsx("legend", { className: "group-title", children: "\u66F8\u672B\u7D22\u5F15" }), _jsx(Toggle, { label: "\u7522\u751F\u66F8\u672B\u7D22\u5F15", checked: ix.enabled, onChange: (v) => set('enabled', v), hint: "\u6709\u6A19\u8A18\u7684\u8A5E\u624D\u6703\u5217\u5165\uFF1B\u7D22\u5F15\u6392\u5728\u66F8\u5F8C\u7AE0\u7BC0\u4E4B\u5F8C\uFF0C\u4E26\u81EA\u52D5\u52A0\u9032\u76EE\u9304" }), ix.enabled && (_jsxs(_Fragment, { children: [_jsx(TextInput, { name: "index.title", label: "\u7D22\u5F15\u6A19\u984C", value: ix.title, onChange: (v) => set('title', v) }), _jsx(Segmented, { label: "\u6392\u5E8F", value: ix.sort, options: [['stroke', '筆畫'], ['pinyin', '漢語拼音']], onChange: (v) => set('sort', v) }), ix.sort === 'stroke' && (_jsx(Segmented, { label: "\u540C\u7B46\u756B", value: ix.strokeOrder ?? 'cns', options: [['cns', '依起筆（全字庫筆順）'], ['icu', 'Unicode 筆畫字序']], onChange: (v) => set('strokeOrder', v) })), _jsx("p", { className: "field-hint", children: ix.sort === 'pinyin'
                                    ? '依拼音首字母分組（A、B、C…），同音依聲調；西文條目併入同字母。'
                                    : (ix.strokeOrder ?? 'cns') === 'cns'
                                        ? '依首字筆畫分組（一畫、二畫…）；同筆畫先比起筆（橫、豎、撇、點、折），再逐筆比。筆畫與筆順取自 CNS11643 全字庫（臺灣標準字形，政府資料開放授權）；簡體書的部分字形筆順和大陸規範不同，請核對。西文條目排在最後。'
                                        : '依首字筆畫分組（一畫、二畫…），同筆畫依瀏覽器內建的 Unicode 筆畫字序；西文條目排在最後。' }), _jsx(Segmented, { label: "\u6B04\u6578", value: ix.columns, options: [[1, '單欄'], [2, vertical ? '上下兩欄' : '雙欄']], onChange: (v) => set('columns', v) }), multi && (_jsx(Segmented, { label: "\u5206\u518A", value: ix.scope, options: [['book', '全書索引放在最後一冊'], ['volume', '每冊各附本冊索引']], onChange: (v) => set('scope', v) }))] }))] }), ix.enabled && (_jsxs(_Fragment, { children: [_jsxs("section", { className: "group", children: [_jsx("h2", { className: "group-title", children: "\u6A19\u8A18\u8A5E\u689D" }), _jsx(TermsEditor, { value: ix.terms, onCommit: onCommit }), _jsx("p", { className: "note", children: "\u8A5E\u8868\u88E1\u7684\u8A5E\u6703\u5728\u5168\u66F8\u6B63\u6587\u3001\u6A19\u984C\u3001\u5716\u8868\u8AAA\u660E\u8207\u6CE8\u91CB\u4E2D\u81EA\u52D5\u6A19\u8A18\uFF0C\u4E0D\u6539\u52D5\u7A3F\u4EF6\u3002\u300C\u5225\u540D = \u7D22\u5F15\u8A5E\u300D\u628A\u5225\u540D\u6B78\u5230\u540C\u4E00\u689D\uFF1B\u300C\u4E3B\u8A5E!\u5B50\u8A5E!\u7D30\u76EE\u300D\u6392\u6210\u591A\u7D1A\u689D\u76EE\uFF1B\u300C\u7532 \u2192 \u4E59\u300D\u70BA\u53C3\u898B\uFF1B\u300C\u7532 \u21D2 \u4E59\u300D\u70BA\u53E6\u898B\uFF0C\u4FDD\u7559\u9801\u78BC\uFF1B# \u958B\u982D\u70BA\u5099\u8A3B\u3002" }), _jsxs("details", { className: "md-help", children: [_jsx("summary", { children: "\u5728\u7A3F\u4EF6\u88E1\u624B\u52D5\u6A19\u8A18" }), _jsxs("dl", { children: [_jsx("dt", { children: _jsx("code", { children: "[[\u5B54\u5B50]]" }) }), _jsx("dd", { children: "\u986F\u793A\u300C\u5B54\u5B50\u300D\uFF0C\u4E26\u5217\u5165\u7D22\u5F15" }), _jsx("dt", { children: _jsx("code", { children: "[[\u592B\u5B50|\u5B54\u5B50]]" }) }), _jsx("dd", { children: "\u986F\u793A\u300C\u592B\u5B50\u300D\uFF0C\u9801\u78BC\u8A18\u5728\u300C\u5B54\u5B50\u300D\u689D\u4E0B" }), _jsx("dt", { children: _jsx("code", { children: "[[|\u5B54\u5B50]]" }) }), _jsx("dd", { children: "\u4E0D\u986F\u793A\u6587\u5B57\uFF0C\u53EA\u5728\u9019\u4E00\u9801\u8A18\u4E00\u7B46\uFF08\u9069\u5408\u6574\u6BB5\u5728\u8B1B\u67D0\u4EBA\u6642\uFF09" }), _jsx("dt", { children: _jsx("code", { children: "[[|\u6539\u9769!\u8FB2\u6751\u6539\u9769]]" }) }), _jsx("dd", { children: "\u5B50\u689D\u76EE\uFF1A\u6392\u5728\u300C\u6539\u9769\u300D\u4E4B\u4E0B" })] }), _jsxs("p", { className: "note", children: ["\u7AE0\u7BC0\u7DE8\u8F2F\u5668\u7684\u300C\u7D22\u5F15\u300D\u6309\u9215\u6703\u628A\u9078\u53D6\u7684\u6587\u5B57\u5305\u6210 ", _jsx("code", { children: "[[ ]]" }), "\u3002"] })] })] }), _jsxs("section", { className: "group", children: [_jsxs("div", { className: "ch-head", children: [_jsx("h2", { className: "group-title", children: here ? '索引預覽' : '本冊標記' }), r && _jsxs("span", { className: "muted num ch-sum", children: [here ? `${entries} 條 · ` : '', "\u672C\u518A ", marks, " \u8655\u6A19\u8A18"] })] }), !r ? _jsx("p", { className: "muted", children: "\u6392\u7248\u4E2D\u2026" }) : !here ? (_jsxs("p", { className: "note", children: ["\u5168\u66F8\u7D22\u5F15\u6392\u5728", project.volumes[lastVolume]?.label.trim() || '最後一冊', "\uFF0C\u5207\u63DB\u5230\u90A3\u4E00\u518A\u5373\u53EF\u9810\u89BD\uFF1B\u672C\u518A\u7684\u9801\u78BC\u6703\u4E00\u8D77\u6536\u5165\u3002"] })) : groups.length === 0 ? (_jsxs("p", { className: "muted", children: ["\u9084\u6C92\u6709\u6A19\u8A18\u4EFB\u4F55\u8A5E\u3002\u5728\u4E0A\u65B9\u8A5E\u8868\u8F38\u5165\u8A5E\u8A9E\uFF0C\u6216\u5728\u7A3F\u4EF6\u88E1\u7528 ", _jsx("code", { children: "[[\u8A5E]]" }), " \u6A19\u8A18\u3002"] })) : (_jsxs(_Fragment, { children: [r.indexStart >= 0 && _jsxs("p", { className: "note num", children: ["\u7D22\u5F15\u5171 ", r.pages.length - r.indexStart, " \u9801\uFF0C\u5F9E\u7B2C ", r.pages[r.indexStart]?.folio, " \u9801\u8D77\u3002"] }), _jsx("div", { className: "ix-preview", children: groups.map((g) => (_jsxs("div", { className: "ix-group", children: [_jsx("p", { className: "ix-g", children: g.label }), flatten(g.entries).map(({ node, depth, key }) => (_jsxs("p", { className: 'ix-e' + (depth > 1 ? ' is-sub' : ''), style: { paddingInlineStart: depth > 1 ? Math.min(depth - 1, 3) * 1.1 + 'em' : undefined }, children: [_jsx("span", { children: node.term }), node.hits.length > 0 && _jsx("span", { className: "num muted", dangerouslySetInnerHTML: { __html: folioList(node.hits, { en, volumeLabel: label }) } }), node.see && _jsxs("span", { className: "muted", children: [en ? 'see ' : interior.layout.script === 'tc' ? '參見' : '参见', node.see.replaceAll('!', '／')] }), node.seeAlso?.length && _jsxs("span", { className: "muted", children: [en ? 'see also ' : '另見', node.seeAlso.map(t => t.replaceAll('!', '／')).join('；')] })] }, key)))] }, g.label))) })] })), missing.length > 0 && (_jsxs("p", { className: "note is-warn", children: ["\u8A5E\u8868\u4E2D\u6709 ", missing.length, " \u500B\u8A5E\u5728", multi ? '本冊' : '書中', "\u6C92\u6709\u51FA\u73FE\uFF1A", missing.slice(0, 12).join('、'), missing.length > 12 ? ' 等' : ''] }))] })] }))] }));
}
// ---------- 預覽 ----------
// ---------- 參考文獻 ----------
const entryLine = (e) => {
    const names = (e.author ?? []).map((a) => a.literal ?? [a.family, a.given].filter(Boolean).join(HAN_RE.test(a.family ?? '') ? '' : ', ')).filter(Boolean);
    const year = e.issued?.['date-parts']?.[0]?.[0];
    return [names.slice(0, 3).join('、') + (names.length > 3 ? ' 等' : ''), year, e.title].filter(Boolean).join('．');
};
const HAN_RE = /\p{Script=Han}/u;
function RefsPanel({ project, interior, ts }) {
    const editInterior = useEditInterior();
    const bib = bibOf(interior);
    const script = interior.layout.script;
    const set = (k, v) => editInterior(`bib.${k}`, (it) => { it.bib = { ...bibOf(it), [k]: v }; });
    const [paste, setPaste] = useState('');
    const [msg, setMsg] = useState(null);
    const [busy, setBusy] = useState(false);
    const [filter, setFilter] = useState('');
    const fileInput = useRef(null);
    const cslInput = useRef(null);
    const info = styleInfo(bib);
    const cited = useMemo(() => {
        const ids = new Set(bib.entries.map((e) => e.id));
        const out = new Map();
        for (const c of interior.chapters)
            for (const f of findCitations(c.md, (id) => ids.has(id)))
                for (const it of f.items)
                    out.set(it.id, (out.get(it.id) ?? 0) + 1);
        return out;
    }, [interior.chapters, bib.entries]);
    void project;
    const add = async (text, from) => {
        setBusy(true);
        setMsg(null);
        try {
            const items = await parseReferences(text, script);
            if (!items.length)
                throw new Error('empty');
            let r = { added: 0, replaced: 0 };
            editInterior('bib.entries', (it) => {
                const b = bibOf(it);
                const m = mergeEntries(b.entries, items);
                r = m;
                it.bib = { ...b, entries: m.entries };
            });
            setMsg({ text: `${from}：新增 ${r.added} 條${r.replaced ? `，更新 ${r.replaced} 條同鍵條目` : ''}。` });
            return true;
        }
        catch (e) {
            const net = e instanceof Error && /fetch|network|Failed/i.test(e.message);
            setMsg({ text: net ? '查不到 DOI：需要連上 doi.org，請確認網路後再試。' : `讀不懂${from}的內容。支援 BibTeX、BibLaTeX、RIS、CSL-JSON，或一行一個 DOI。`, warn: true });
            return false;
        }
        finally {
            setBusy(false);
        }
    };
    const importFiles = async (files) => {
        if (!files?.length)
            return;
        for (const f of [...files])
            await add(await f.text(), f.name);
    };
    const importCsl = async (files) => {
        const f = files?.[0];
        if (!f)
            return;
        const xml = await f.text();
        const meta = cslMeta(xml);
        if (!meta)
            return setMsg({ text: `${f.name} 不是 CSL 樣式檔（.csl）。`, warn: true });
        const id = `custom-${Date.now().toString(36)}`;
        editInterior('bib.style', (it) => {
            const b = bibOf(it);
            it.bib = { ...b, customStyles: [...b.customStyles, { id, name: meta.title || f.name, xml }], style: id };
        });
        setMsg({ text: `已加入樣式「${meta.title || f.name}」並套用。` });
    };
    const q = filter.trim().toLowerCase();
    const shown = bib.entries.filter((e) => !q || e.id.toLowerCase().includes(q) || entryLine(e).toLowerCase().includes(q));
    const missing = ts.result?.warnings?.filter((w) => w.includes('引用文獻要先')) ?? [];
    return (_jsxs(_Fragment, { children: [_jsxs("fieldset", { className: "group", children: [_jsx("legend", { className: "group-title", children: "\u5F15\u6587\u8207\u53C3\u8003\u6587\u737B" }), _jsx(Field, { name: "bib.style", label: "\u6A23\u5F0F", children: (id) => (_jsxs("select", { id: id, className: "input", value: bib.style, onChange: (e) => set('style', e.target.value), children: [_jsx("optgroup", { label: "\u4E2D\u6587", children: CSL_STYLES.filter((s) => s.lang === 'zh').map((s) => _jsx("option", { value: s.id, children: s.label }, s.id)) }), _jsx("optgroup", { label: "\u897F\u6587", children: CSL_STYLES.filter((s) => s.lang === 'en').map((s) => _jsx("option", { value: s.id, children: s.label }, s.id)) }), bib.customStyles.length > 0 && (_jsx("optgroup", { label: "\u532F\u5165\u7684\u6A23\u5F0F", children: bib.customStyles.map((s) => _jsx("option", { value: s.id, children: s.name }, s.id)) }))] })) }), _jsx("p", { className: "field-hint", children: info.kind === 'numeric' ? '順序編碼：依第一次引用的先後編號，正文排成上標［1］。' : info.kind === 'note' ? '腳注：每次引用排成一條頁下注（依「版式」的注釋編號方式）。' : '著者-出版年：正文排成（作者，年份）。' }), _jsx(Segmented, { label: "\u8A9E\u7CFB", value: bib.locale, options: [['auto', '依樣式'], ['zh-CN', '簡體中文'], ['zh-TW', '繁體中文'], ['en-US', 'English']], onChange: (v) => set('locale', v) }), _jsx(Segmented, { label: "\u5217\u51FA", value: bib.include, options: [['cited', '只列有引用的'], ['all', '全部條目']], onChange: (v) => set('include', v) }), _jsx(Segmented, { label: "\u4F4D\u7F6E", value: bib.placement, options: [['auto', '最後一冊書末自動加一章'], ['manual', '只放在 {{參考文獻}} 那一行']], onChange: (v) => set('placement', v) }), bib.placement === 'auto' && _jsx(TextInput, { name: "bib.title", label: "\u7AE0\u540D", value: bib.title, onChange: (v) => set('title', v) }), _jsxs("div", { className: "row-actions-inline", children: [_jsx("button", { type: "button", className: "btn btn-quiet btn-sm", onClick: () => cslInput.current?.click(), children: "\u532F\u5165 .csl \u6A23\u5F0F" }), bib.customStyles.some((s) => s.id === bib.style) && (_jsx("button", { type: "button", className: "btn btn-quiet btn-sm", onClick: () => editInterior('bib.style', (it) => { const b = bibOf(it); it.bib = { ...b, customStyles: b.customStyles.filter((s) => s.id !== b.style), style: 'gb2025-numeric' }; }), children: "\u79FB\u9664\u9019\u500B\u6A23\u5F0F" }))] }), _jsx("input", { ref: cslInput, type: "file", accept: ".csl,.xml", hidden: true, onChange: (e) => { void importCsl(e.target.files); e.target.value = ''; } })] }), _jsxs("section", { className: "group", children: [_jsx("h2", { className: "group-title", children: "\u66F8\u76EE\u8CC7\u6599" }), _jsx("p", { className: "note", children: "\u5F9E Zotero\u3001EndNote\u3001\u77E5\u7DB2\u6216 Google \u5B78\u8853\u532F\u51FA BibTeX\u3001RIS \u6216 CSL-JSON\uFF1B\u4E5F\u53EF\u4EE5\u8CBC\u4E0A DOI\uFF08\u4E00\u884C\u4E00\u500B\uFF0C\u9700\u9023\u4E0A doi.org \u67E5\u8A62\uFF09\u3002" }), _jsx("div", { className: "row-actions-inline", children: _jsx("button", { type: "button", className: "btn btn-outline btn-sm", disabled: busy, onClick: () => fileInput.current?.click(), children: "\u532F\u5165\u6A94\u6848" }) }), _jsx("input", { ref: fileInput, type: "file", accept: ".bib,.bibtex,.ris,.json,.txt,.nbib,.enw", multiple: true, hidden: true, onChange: (e) => { void importFiles(e.target.files); e.target.value = ''; } }), _jsx("label", { className: "field-label", htmlFor: "bib-paste", children: "\u6216\u8CBC\u4E0A" }), _jsx("textarea", { id: "bib-paste", className: "input ix-terms", rows: 5, spellCheck: false, value: paste, placeholder: '@book{zhang2020,\n  author = {张三},\n  title = {书名},\n  year = {2020}\n}\n\n或 10.1000/xyz123', onChange: (e) => setPaste(e.target.value) }), _jsx("div", { className: "row-actions-inline", children: _jsx("button", { type: "button", className: "btn btn-outline btn-sm", disabled: busy || !paste.trim(), onClick: async () => { if (await add(paste, '貼上的內容'))
                                setPaste(''); }, children: busy ? '處理中' : '加入' }) }), msg && _jsx("p", { className: `note${msg.warn ? ' is-warn' : ''}`, role: "status", children: msg.text })] }), _jsxs("section", { className: "group", children: [_jsxs("div", { className: "ch-head", children: [_jsxs("h2", { className: "group-title", children: ["\u689D\u76EE ", _jsx("span", { className: "num", children: bib.entries.length })] }), bib.entries.length > 0 && (_jsx("button", { type: "button", className: "btn btn-quiet btn-sm", onClick: () => download(`${(fullTitle(project.content) || project.name).replace(/[\\/:*?"<>|]/g, '_')}_書目.json`, JSON.stringify(bib.entries, null, 2), 'application/json'), children: "\u4E0B\u8F09 CSL-JSON" }))] }), bib.entries.length > 6 && _jsx(TextInput, { name: "bib-filter", label: "\u7BE9\u9078", value: filter, onChange: setFilter, placeholder: "\u9375\u3001\u4F5C\u8005\u6216\u6A19\u984C" }), bib.entries.length === 0 ? (_jsxs("p", { className: "note", children: ["\u9084\u6C92\u6709\u689D\u76EE\u3002\u532F\u5165\u5F8C\uFF0C\u5728\u7A3F\u4EF6\u88E1\u5BEB ", _jsx("code", { children: "[@\u9375]" }), " \u5F15\u7528\u3002"] })) : (_jsx("ul", { className: "bib-list", children: shown.map((e) => (_jsxs("li", { children: [_jsxs("div", { children: [_jsx("code", { className: "bib-key", children: e.id }), _jsx("span", { className: `bib-count${cited.get(e.id) ? '' : ' is-zero'}`, children: cited.get(e.id) ? `引用 ${cited.get(e.id)} 次` : '未引用' })] }), _jsx("p", { className: "bib-line", children: entryLine(e) }), _jsx("button", { type: "button", className: "btn btn-quiet btn-sm", "aria-label": `刪除 ${e.id}`, onClick: () => editInterior('bib.entries', (it) => { const b = bibOf(it); it.bib = { ...b, entries: b.entries.filter((x) => x.id !== e.id) }; }), children: "\u522A\u9664" })] }, e.id))) })), missing.length > 0 && _jsxs("p", { className: "note is-warn", children: [missing.length, " \u8655\u5F15\u7528\u627E\u4E0D\u5230\u689D\u76EE\uFF0C\u8A73\u898B\u300C\u6AA2\u67E5\u300D\u3002"] })] }), _jsxs("details", { className: "md-help", children: [_jsx("summary", { children: "\u5728\u7A3F\u4EF6\u88E1\u5F15\u7528" }), _jsxs("dl", { children: [_jsx("dt", { children: _jsx("code", { children: "[@zhang2020]" }) }), _jsx("dd", { children: "\u5F15\u7528\u4E00\u7B46" }), _jsx("dt", { children: _jsx("code", { children: "[@zhang2020, \u7B2C45\u9875]" }) }), _jsxs("dd", { children: ["\u52A0\u9801\u78BC\uFF08\u4E5F\u53EF\u5BEB ", _jsx("code", { children: "p. 45" }), "\u3001", _jsx("code", { children: "pp. 45-47" }), "\uFF09"] }), _jsx("dt", { children: _jsx("code", { children: "[@zhang2020; @smith2019]" }) }), _jsx("dd", { children: "\u540C\u4E00\u8655\u5F15\u7528\u591A\u7B46" }), _jsx("dt", { children: _jsx("code", { children: "[-@zhang2020]" }) }), _jsx("dd", { children: "\u6B63\u6587\u5DF2\u5BEB\u4F5C\u8005\u6642\u7701\u7565\u4F5C\u8005" }), _jsx("dt", { children: _jsx("code", { children: '{{参考文献}}' }) }), _jsx("dd", { children: "\u55AE\u7368\u4E00\u884C\uFF1A\u66F8\u76EE\u6392\u5728\u9019\u88E1\uFF08\u4F8B\u5982\u67D0\u7AE0\u672B\u5C3E\uFF09" })] }), _jsx("p", { className: "note", children: "\u9375\u548C\u5716\u8868\u9328\u9EDE\u540C\u540D\u6642\uFF0C\u7576\u4F5C\u5716\u8868\u7684\u4EA4\u53C9\u5F15\u7528\u3002" })] }), _jsx("p", { className: "note", children: CITE_CREDIT })] }));
}
// 長書保留全部實際頁碼與輕量占位，只建立視窗附近的完整書頁 DOM。
// 正式輸出仍以完整 ComposedVolume 為資料來源，不使用此預覽。
const LAZY_PREVIEW_LIMIT = 100;
const PreviewLeaf = memo(function PreviewLeaf({ page, index }) {
    const html = useMemo(() => pageHTML(page, index), [page, index]);
    return _jsx("div", { dangerouslySetInnerHTML: { __html: html } });
});
// 滾動視窗變動只重繪進出可視範圍的對頁，不反覆建立所有書頁子樹。
const PreviewGroup = memo(function PreviewGroup({ group, groupIndex, pages, show, selected, width, height }) {
    return (_jsx("div", { "data-preview-group": groupIndex, className: "pv-spread", style: { containIntrinsicSize: `${width * group.length}px ${height + 40}px` }, children: group.map((i, k) => i === null
            ? _jsx("div", { className: "pv-page is-void", style: { width, height } }, `e${k}`)
            : _jsxs("div", { "data-preview-index": i, className: `pv-page${pages[i].chapter && pages[i].chapter === selected ? ' is-selected' : ''}`, children: [show ? _jsx(PreviewLeaf, { page: pages[i], index: i }) : _jsx("div", { className: "pv-placeholder", "aria-hidden": "true", style: { width, height } }), _jsxs("span", { className: "pv-label num", children: [pages[i].folio, pages[i].kind === 'blank' ? '（空白頁）' : ''] })] }, i)) }));
});
function Preview({ ts, layout, selected, onPick, empty, onLoadSample, manuscriptHref }) {
    const scroller = useRef(null);
    const editInterior = useEditInterior();
    const overlayEditing = useEditingOverlay();
    // 從預覽點進來選章時，預覽留在原處，不捲回章首
    const pickedHere = useRef(null);
    const [spread, setSpread] = useState(() => {
        try {
            return localStorage.getItem('qjyw.preview-view') !== 'single';
        }
        catch {
            return true;
        }
    });
    useEffect(() => {
        try {
            localStorage.setItem('qjyw.preview-view', spread ? 'spread' : 'single');
        }
        catch { /* 僅影響偏好。 */ }
    }, [spread]);
    const [zoom, setZoom] = useState('fit');
    const [fit, setFit] = useState(0.6);
    // 輔助線只畫在預覽上，不進 PDF；記在本機偏好
    const [guides, setGuides] = useState(() => {
        try {
            return localStorage.getItem('qjyw.preview-guides') === '1';
        }
        catch {
            return false;
        }
    });
    useEffect(() => {
        try {
            localStorage.setItem('qjyw.preview-guides', guides ? '1' : '0');
        }
        catch { /* 僅影響偏好。 */ }
    }, [guides]);
    const [showWarn, setShowWarn] = useState(false);
    const r = ts.result;
    const pw = ts.size.width * PX_PER_MM;
    const ph = ts.size.height * PX_PER_MM;
    useEffect(() => {
        const el = scroller.current;
        if (!el)
            return;
        const ro = new ResizeObserver(() => {
            const w = el.clientWidth - 64;
            setFit(Math.max(0.2, Math.min(1.4, w / ((spread ? 2 : 1) * pw + (spread ? 0 : 0)))));
        });
        ro.observe(el);
        return () => ro.disconnect();
    }, [pw, spread]);
    const z = zoom === 'fit' ? fit : zoom;
    const pageCount = r?.pages.length ?? 0;
    const lazy = pageCount > LAZY_PREVIEW_LIMIT && typeof IntersectionObserver !== 'undefined';
    const groups = useMemo(() => {
        const idx = Array.from({ length: pageCount }, (_, i) => i);
        if (!spread)
            return idx.map((i) => [i]);
        const out = [[null, 0]];
        for (let i = 1; i < idx.length; i += 2)
            out.push([i, i + 1 < idx.length ? i + 1 : null]);
        return idx.length ? out : [];
    }, [pageCount, spread]);
    const [visible, setVisible] = useState(() => new Set([0, 1, 2, 3]));
    useEffect(() => {
        const root = scroller.current;
        if (!lazy || !root)
            return;
        const observer = new IntersectionObserver((entries) => {
            setVisible(previous => {
                const next = new Set(previous);
                for (const entry of entries) {
                    const index = Number(entry.target.dataset.previewGroup);
                    if (entry.isIntersecting)
                        next.add(index);
                    else
                        next.delete(index);
                }
                return next.size === previous.size && [...next].every(i => previous.has(i)) ? previous : next;
            });
        }, { root, rootMargin: '1000px 0px' });
        root.querySelectorAll('[data-preview-group]').forEach(el => observer.observe(el));
        return () => observer.disconnect();
    }, [lazy, groups]);
    // 選取章節時捲到該章第一頁
    useEffect(() => {
        if (!selected || !r)
            return;
        if (pickedHere.current === selected) {
            pickedHere.current = null;
            return;
        }
        const start = r.chapterStart[selected];
        if (start === undefined)
            return;
        scroller.current?.querySelector(`[data-preview-index="${start}"]`)?.scrollIntoView({ block: 'start', behavior: window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' });
    }, [selected, r]);
    const [jump, setJump] = useState('');
    const [jumpMiss, setJumpMiss] = useState(false);
    const scrollToPage = (i) => {
        const el = scroller.current?.querySelector(`[data-preview-index="${i}"]`);
        if (!el)
            return;
        el.scrollIntoView({ block: 'start', behavior: window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' });
        el.classList.remove('is-flash');
        void el.offsetWidth;
        el.classList.add('is-flash');
    };
    useEffect(() => {
        const onReveal = (e) => {
            const d = e.detail;
            if (!r || !d)
                return;
            const pages = r.pages.flatMap((p, i) => (p.chapter === d.chapter ? [{ index: i, html: pageHTML(p, i) }] : []));
            const i = locateInPages(pages, d.md, d.caret);
            if (i < 0)
                return;
            const el = scroller.current?.querySelector(`[data-preview-index="${i}"]`);
            const box = scroller.current?.getBoundingClientRect();
            const rect = el?.getBoundingClientRect();
            // 已經在畫面上就只閃一下，不捲動
            if (el && box && rect && rect.top >= box.top - 4 && rect.bottom <= box.bottom + 4) {
                el.classList.remove('is-flash');
                void el.offsetWidth;
                el.classList.add('is-flash');
            }
            else
                scrollToPage(i);
        };
        window.addEventListener(REVEAL_EVENT, onReveal);
        return () => window.removeEventListener(REVEAL_EVENT, onReveal);
    });
    const goPage = () => {
        if (!r)
            return;
        const i = findPageIndex(r.pages, jump);
        setJumpMiss(i < 0);
        if (i >= 0)
            scrollToPage(i);
    };
    const warnings = [...new Set(r?.warnings ?? [])];
    const step = (d) => setZoom(Math.min(2, Math.max(0.2, Math.round((z + d) * 10) / 10)));
    return (_jsxs("section", { className: "ip-preview", "aria-label": "\u7248\u9762\u9810\u89BD", children: [_jsxs("div", { className: "pv-bar", children: [_jsxs("div", { className: "pv-status", children: [ts.running && _jsx("span", { className: "pv-progress", style: { '--p': ts.progress }, "aria-hidden": "true" }), r && _jsxs("span", { className: "readout-inline num", children: [ts.size.width, " \u00D7 ", ts.size.height, " mm"] }), warnings.length > 0 && (_jsxs("button", { type: "button", className: "check-chip is-warn pv-warn", "aria-expanded": showWarn, onClick: () => setShowWarn(!showWarn), children: [warnings.length, " \u9805\u63D0\u9192"] }))] }), _jsxs("div", { className: "canvas-tools", children: [r && r.pages.length > 1 && (_jsxs("form", { className: `pv-jump${jumpMiss ? ' is-miss' : ''}`, onSubmit: (e) => { e.preventDefault(); goPage(); }, children: [_jsx("label", { htmlFor: "pv-jump", children: "\u8DF3\u5230" }), _jsx("input", { id: "pv-jump", className: "num", value: jump, placeholder: "\u9801\u78BC", inputMode: "text", autoComplete: "off", title: "\u8F38\u5165\u9801\u9762\u4E0A\u5370\u7684\u9801\u78BC\uFF0C\u5982 12 \u6216 iii\uFF1B#12 \u8868\u793A\u7B2C 12 \u5F35", onChange: (e) => { setJump(e.target.value); setJumpMiss(false); } }), _jsx("button", { type: "submit", className: "btn btn-outline btn-sm", "aria-label": "\u524D\u5F80\u6307\u5B9A\u9801\u78BC", children: "\u524D\u5F80" }), jumpMiss && _jsx("span", { className: "pv-jump-miss", role: "status", children: "\u6C92\u6709\u9019\u4E00\u9801" })] })), r && r.pages.length > 1 && _jsxs("div", { className: "pv-edge-nav", role: "group", "aria-label": "\u66F8\u9801\u5FEB\u901F\u5B9A\u4F4D", children: [_jsx("button", { type: "button", className: "btn btn-outline btn-sm", onClick: () => scrollToPage(0), children: "\u9996\u9801" }), _jsx("button", { type: "button", className: "btn btn-outline btn-sm", onClick: () => scrollToPage(r.pages.length - 1), children: "\u672B\u9801" })] }), _jsxs("label", { className: "pv-guides", title: "\u7248\u5FC3\uFF08\u85CD\uFF09\u3001\u6B04\uFF08\u7D2B\uFF09\u3001\u66F8\u7709\u8207\u9801\u78BC\u5340\uFF08\u6A59\uFF09\u3001\u5716\u8868\uFF08\u7DA0\uFF09\u3001\u884C\u683C\uFF1B\u53EA\u986F\u793A\u5728\u9810\u89BD\uFF0C\u4E0D\u6703\u8F38\u51FA", children: [_jsx("input", { type: "checkbox", checked: guides, onChange: (e) => setGuides(e.target.checked) }), " \u8F14\u52A9\u7DDA"] }), _jsxs("div", { className: "segmented pv-view", role: "radiogroup", "aria-label": "\u6AA2\u8996", children: [_jsx("button", { type: "button", role: "radio", "aria-checked": spread, className: "segment", onClick: () => setSpread(true), children: "\u5C0D\u9801" }), _jsx("button", { type: "button", role: "radio", "aria-checked": !spread, className: "segment", onClick: () => setSpread(false), children: "\u55AE\u9801" })] }), _jsxs("div", { className: "zoom", children: [_jsx("button", { type: "button", className: "icon-btn", "aria-label": "\u7E2E\u5C0F", onClick: () => step(-0.1), children: _jsx(Icon, { name: "minus" }) }), _jsxs("output", { className: "num", children: [Math.round(z * 100), "%"] }), _jsx("button", { type: "button", className: "icon-btn", "aria-label": "\u653E\u5927", onClick: () => step(0.1), children: _jsx(Icon, { name: "plus" }) }), _jsx("button", { type: "button", className: "btn btn-quiet btn-sm", "aria-pressed": zoom === 'fit', onClick: () => setZoom('fit'), children: "\u7B26\u5408\u5BEC\u5EA6" })] })] })] }), showWarn && warnings.length > 0 && (_jsx("ul", { className: "pv-warnings", role: "list", children: warnings.map((w) => _jsx("li", { children: w }, w)) })), _jsxs("div", { className: "pv-scroll", ref: scroller, tabIndex: 0, role: "region", "aria-label": "\u66F8\u9801\u9810\u89BD", children: [empty && onLoadSample && (_jsxs("div", { className: "callout pv-empty-hint", role: "note", children: [_jsxs("p", { children: [_jsx("b", { children: "\u6B63\u6587\u9084\u6C92\u6709\u5167\u5BB9" }), "\uFF0C\u76EE\u524D\u53EA\u6392\u51FA\u66F8\u524D\u9801\u3002\u8F09\u5165\u7BC4\u4F8B\u5167\u6587\u6216\u5230\u7A3F\u4EF6\u7BA1\u7406\u532F\u5165 Markdown\u3001Word \u5F8C\uFF0C\u7AE0\u7BC0\u6703\u6392\u5728\u9019\u88E1\u3002"] }), _jsxs("div", { className: "btn-row", children: [_jsx("button", { type: "button", className: "btn btn-primary btn-sm", onClick: onLoadSample, children: "\u8F09\u5165\u7BC4\u4F8B\u5167\u6587" }), _jsx("a", { className: "btn btn-quiet btn-sm", href: manuscriptHref, children: "\u5230\u7A3F\u4EF6\u7BA1\u7406\u532F\u5165" })] })] })), empty && !r?.pages.length ? (null) : (_jsx("div", { className: bookClass(layout), lang: bookLang(layout), style: bookVars(layout, ts.size), children: _jsxs("div", { className: `pv-stage${guides ? ' show-guides' : ''}${spread ? ' is-spread' : ''}${isVertical(layout) ? ' is-rtl' : ''}${lazy ? ' is-windowed' : ''}${overlayEditing ? ' ov-edit' : ''}`, style: { zoom: z }, onPointerDown: overlayEditing ? (e) => {
                                startOverlayDrag(e, (d) => editInterior(`overlays.${d.id}`, (it) => {
                                    const o = it.overlays?.find((x) => x.id === d.id);
                                    if (o) {
                                        o.x = d.x;
                                        o.y = d.y;
                                        o.width = d.width;
                                    }
                                }));
                            } : undefined, onClick: (e) => {
                                if (overlayEditing && e.target.closest('.ip-ov'))
                                    return;
                                const id = e.target.closest('[data-chapter]')?.dataset.chapter;
                                if (!id)
                                    return;
                                pickedHere.current = id;
                                onPick(id, previewHit(e.clientX, e.clientY, e.target));
                            }, children: [overlayEditing && _jsx("style", { children: `.pv-stage.ov-edit .ip-ov[data-ov="${CSS.escape(overlayEditing)}"]{outline:2px solid #2563eb}` }), groups.map((g, gi) => (_jsx(PreviewGroup, { group: g, groupIndex: gi, pages: r.pages, show: !lazy || visible.has(gi), selected: selected, width: pw, height: ph }, gi)))] }) }))] })] }));
}
/** 點選處所在的段落（標題、清單項目、表格儲存格）裡，點選處前後的文字；注碼不算。 */
function previewHit(x, y, target) {
    const block = target.closest('p, li, h1, h2, h3, h4, h5, h6, td, th, figcaption, blockquote, dd, dt') ?? target;
    const doc = document;
    let node = null;
    let offset = 0;
    if (doc.caretPositionFromPoint) {
        const pos = doc.caretPositionFromPoint(x, y);
        if (pos) {
            node = pos.offsetNode;
            offset = pos.offset;
        }
    }
    else if (document.caretRangeFromPoint) {
        const range = document.caretRangeFromPoint(x, y);
        if (range) {
            node = range.startContainer;
            offset = range.startOffset;
        }
    }
    let after = '';
    let before = '';
    let seen = !node || !block.contains(node);
    const walker = document.createTreeWalker(block, NodeFilter.SHOW_TEXT);
    for (let t = walker.nextNode(); t; t = walker.nextNode()) {
        if (t.parentElement?.closest('.ip-fnref'))
            continue;
        const text = t.textContent ?? '';
        if (seen)
            after += text;
        else if (t === node) {
            before += text.slice(0, offset);
            after += text.slice(offset);
            seen = true;
        }
        else
            before += text;
    }
    return after || before ? { after, before } : undefined;
}
// ---------- 輸出 ----------
const SLUG = 12;
function PrintDialog({ project, volume, ts, layout, onClose }) {
    const ref = useRef(null);
    const [crop, setCrop] = useState(false);
    const [bleed, setBleed] = useState(0);
    const [go, setGo] = useState(false);
    // 校樣：加「校樣・日期・第幾校」標記，可只印部分頁碼
    const [proof, setProof] = useState(false);
    const [round, setRound] = useState('一校');
    const [range, setRange] = useState('');
    const r = ts.result;
    const size = ts.size;
    // 全套一次輸出：各冊開本相同時才能放進同一個列印工作（瀏覽器一次只能有一種頁面尺寸）
    const sameTrim = project.volumes.every((v) => v.spec.trimWidth === size.width && v.spec.trimHeight === size.height);
    const canAll = project.volumes.length > 1 && sameTrim;
    const [all, setAll] = useState(false);
    const [others, setOthers] = useState({});
    const results = all && !proof ? project.volumes.map((_, i) => (i === volume ? r : others[i])) : [r];
    const proofMatch = proof && range.trim() ? pageListMatcher(range) : null;
    const proofCount = proofMatch ? r.pages.filter((p, i) => proofMatch({ index: i, folio: p.folio })).length : r.pages.length;
    const allReady = results.every(Boolean);
    const ready = results.filter(Boolean);
    const onVolume = useCallback((i, res) => setOthers((o) => (o[i] === res ? o : { ...o, [i]: res })), []);
    const overflow = r.pages.filter((p) => p.overflow).length;
    const hasColophon = r.pages.some((page) => page.kind === 'colophon');
    const colophonOverflow = useColophonOverflow(project, volume, hasColophon);
    const colophon = project.content.colophon;
    // 全套一次輸出時，每一冊的權利聲明都要檢查，不能只看目前這冊
    const checkVolumes = all ? project.volumes.map((_, i) => i) : [volume];
    const colophonErrors = [...new Set([
            ...(hasColophon || (all && ready.some((res) => res.pages.some((page) => page.kind === 'colophon'))) ? formalOutputErrors(project, 'print', all ? undefined : volume) : []),
            ...checkVolumes.flatMap((v) => linkedRightsErrors(colophon, interiorOf(project), 'print', v)),
        ])];
    const fill = signatureFill(r.pages.length, volumePrintSpec(project, volume).format, project.volumes[volume]?.pagesPerSheet);
    useEffect(() => {
        const d = ref.current;
        if (d && !d.open)
            d.showModal();
    }, []);
    useEffect(() => {
        if (!go)
            return;
        const style = document.getElementById('page-rule');
        const pad = crop ? SLUG : bleed;
        const w = size.width + pad * 2;
        const h = size.height + pad * 2;
        const before = style?.textContent ?? '';
        if (style)
            style.textContent = `@page{size:${w}mm ${h}mm;margin:0}`;
        const title = document.title;
        document.title = `${project.name || 'book'}-內文${all && !proof ? '-全套' : project.volumes.length > 1 ? `-${volumeName(project, volume)}` : ''}${proof ? `-校樣-${round}` : ''}`;
        let done = false;
        const restore = () => {
            if (done)
                return;
            done = true;
            document.title = title;
            if (style)
                style.textContent = before;
            window.removeEventListener('afterprint', restore);
            setGo(false);
            onClose();
        };
        window.addEventListener('afterprint', restore);
        ref.current?.close();
        requestAnimationFrame(() => requestAnimationFrame(() => {
            void settleFontLoads().then(() => document.fonts?.ready).then(() => window.print());
        }));
        return () => window.removeEventListener('afterprint', restore);
    }, [go, crop, bleed, size, project, volume, onClose, all, proof, round]);
    return (_jsxs(_Fragment, { children: [_jsx("dialog", { ref: ref, className: "dialog", "aria-labelledby": "ip-print-title", onClose: () => { if (!go)
                    onClose(); }, children: _jsxs("form", { method: "dialog", className: "dialog-body", onSubmit: (e) => e.preventDefault(), children: [_jsx(DialogHeader, { id: "ip-print-title", title: "\u8F38\u51FA\u6B63\u6587", closeLabel: "\u95DC\u9589\u8F38\u51FA\u6B63\u6587", onClose: () => ref.current?.close() }), _jsxs("div", { className: "mode-list", role: "radiogroup", "aria-label": "\u8F38\u51FA\u7248\u672C", children: [_jsxs("button", { type: "button", role: "radio", "aria-checked": !crop, className: "mode", onClick: () => setCrop(false), children: [_jsx("span", { className: "mode-name", children: "\u6210\u54C1\u5C3A\u5BF8" }), _jsxs("span", { className: "mode-detail", children: [size.width, " \u00D7 ", size.height, " mm\uFF0C\u6BCF\u9801\u4E00\u5F35\uFF0C\u4EA4\u5370\u5EE0\u6216\u505A\u96FB\u5B50\u66F8"] })] }), _jsxs("button", { type: "button", role: "radio", "aria-checked": crop, className: "mode", onClick: () => setCrop(true), children: [_jsx("span", { className: "mode-name", children: "\u52A0\u88C1\u5207\u7DDA" }), _jsxs("span", { className: "mode-detail", children: ["\u56DB\u5468\u5404\u7559 ", SLUG, " mm \u4E26\u756B\u4E0A\u88C1\u5207\u7DDA\uFF0C\u65B9\u4FBF\u6838\u5C0D\u8207\u624B\u5DE5\u88C1\u5207"] })] })] }), _jsxs("label", { className: "toggle", children: [_jsx("input", { type: "checkbox", name: "interiorProof", checked: proof, onChange: (e) => setProof(e.target.checked) }), _jsx("span", { children: "\u6821\u6A23\uFF08\u6BCF\u9801\u52A0\u300C\u6821\u6A23\u30FB\u65E5\u671F\u30FB\u6821\u6B21\u300D\uFF0C\u53EF\u53EA\u5370\u90E8\u5206\u9801\uFF09" })] }), proof && (_jsxs("div", { className: "field-pair", children: [_jsx(SelectField, { name: "proofRound", label: "\u6821\u6B21", value: round, options: ['一校', '二校', '三校', '付印前'].map((x) => [x, x]), onChange: setRound }), _jsx(TextInput, { name: "proofRange", label: "\u9801\u78BC\u7BC4\u570D\uFF08\u7559\u7A7A\uFF1D\u5168\u90E8\uFF09", value: range, onChange: setRange, placeholder: "\u4F8B\u5982 1-20, iii, #5" })] })), proof && range.trim() !== '' && _jsxs("p", { className: "note field-hint", children: ["\u7B26\u5408\u7684\u9801\uFF1A", _jsx("span", { className: "num", children: proofCount }), " \u9801", proofCount === 0 ? '，請檢查頁碼範圍' : '', "\u3002\u9801\u78BC\u7167\u9801\u9762\u4E0A\u5370\u7684\u5BEB\uFF1B#5 \u8868\u793A\u7B2C 5 \u5F35\u3002"] }), canAll && !proof && (_jsxs(_Fragment, { children: [_jsxs("label", { className: "toggle", children: [_jsx("input", { type: "checkbox", name: "interiorAll", checked: all, onChange: (e) => setAll(e.target.checked) }), _jsxs("span", { children: ["\u5168\u90E8 ", project.volumes.length, " \u518A\u4E00\u6B21\u8F38\u51FA"] })] }), _jsx("p", { className: "note field-hint", children: all ? (allReady ? `${project.volumes.length} 冊都排好了，共 ${ready.reduce((n, x) => n + x.pages.length, 0)} 頁，存成一個 PDF；第二步再拖回來切成每冊一個檔案。` : `正在排其他分冊（${ready.length} / ${project.volumes.length}）…`) : '一個列印工作印完全套，不必逐冊切換。' })] })), _jsxs("label", { className: "toggle", children: [_jsx("input", { type: "checkbox", name: "interiorBleed", checked: bleed > 0, onChange: (e) => setBleed(e.target.checked ? 3 : 0) }), _jsx("span", { children: "\u56DB\u5468\u52A0 3 mm \u51FA\u8840" })] }), _jsxs("p", { className: "note field-hint", children: ["\u6709\u6EFF\u7248\u5716\u3001\u7AE0\u9996\u8272\u5E36\u6216\u9801\u9762\u5E95\u5716\u6642\u6253\u958B\uFF1A\u8CBC\u9F4A\u6210\u54C1\u908A\u7684\u5716\u8207\u8272\u584A\u6703\u5EF6\u4F38\u5230\u51FA\u8840\u7DDA\uFF0C\u88C1\u5207\u5F8C\u4E0D\u7559\u767D\u908A\u3002", crop ? '' : `頁面尺寸變成 ${size.width + 6} × ${size.height + 6} mm。`] }), _jsxs("dl", { className: "readout", children: [_jsx("dt", { children: "\u7BC4\u570D" }), _jsxs("dd", { children: [project.volumes.length > 1 ? volumeName(project, volume) : '全書', "\uFF0C", proofMatch ? _jsxs(_Fragment, { children: ["\u6821\u6A23\u5370 ", _jsx("span", { className: "num", children: proofCount }), " / ", r.pages.length, " \u9801"] }) : _jsxs(_Fragment, { children: ["\u5171 ", _jsx("span", { className: "num", children: r.pages.length }), " \u9801"] })] }), _jsx("dt", { children: "\u9801\u78BC" }), _jsxs("dd", { className: "num", children: ["\u66F8\u524D ", r.frontCount, " \u9801\uFF0C\u6B63\u6587 ", r.bodyFirst, "\u2013", r.bodyLast] }), _jsx("dt", { children: "\u5370\u5237\u5E16\u6578" }), _jsx("dd", { children: fill.blanks ? `每帖 ${fill.signature} 頁，${fill.signatures} 帖還差 ${fill.blanks} 頁，印廠會補空白頁；可加內封、廣告頁或微調版心湊齊` : `每帖 ${fill.signature} 頁，剛好 ${fill.signatures} 帖` })] }), colophonErrors.map((error) => _jsx("p", { className: "dialog-alert", role: "alert", children: error }, error)), colophonOverflow && _jsx("p", { className: "dialog-alert", role: "alert", children: "\u7248\u6B0A\u9801\u8D85\u51FA\u7248\u5FC3\u3002\u8ACB\u5728\u51FA\u7248\u8CC7\u8A0A\u7684\u300C\u7248\u6B0A\u9801\u300D\u8ABF\u6574\u5167\u5BB9\u6216\u7248\u5F0F\u3002" }), overflow > 0 && _jsxs("p", { className: "dialog-alert", role: "alert", children: ["\u6709 ", overflow, " \u9801\u5167\u5BB9\u8D85\u51FA\u7248\u5FC3\uFF08\u9810\u89BD\u4E2D\u4EE5\u7D05\u6846\u6A19\u793A\uFF09\uFF0C\u5EFA\u8B70\u5148\u8ABF\u6574\u5716\u7247\u5BEC\u5EA6\u6216\u62C6\u958B\u8868\u683C\u3002"] }), _jsx("p", { className: "note", children: "\u5217\u5370\u8996\u7A97\u8ACB\u9078\u300C\u53E6\u5B58\u70BA PDF\u300D\uFF0C\u7E2E\u653E 100%\uFF0C\u95DC\u9589\u9801\u9996\u9801\u5C3E\u4E26\u958B\u555F\u80CC\u666F\u5716\u5F62\u3002\u9801\u9762\u5C3A\u5BF8\u5DF2\u7531\u6A94\u6848\u6307\u5B9A\u3002" }), _jsxs("div", { className: "dialog-actions", children: [_jsx("button", { type: "button", className: "btn btn-quiet", onClick: () => ref.current?.close(), children: "\u53D6\u6D88" }), _jsx("button", { type: "button", className: "btn btn-primary", disabled: !ts.fresh || !allReady || colophonOverflow || colophonErrors.length > 0 || proofCount === 0, onClick: async () => {
                                        if (hasColophon) {
                                            await loadColophonFonts(project, volume).catch(() => undefined);
                                            if (colophonOverflows(project, volume))
                                                return;
                                        }
                                        setGo(true);
                                    }, children: ts.fresh && allReady ? '列印為 PDF' : '排版中…' })] }), proof ? _jsx("p", { className: "note", children: "\u6821\u6A23\u53EA\u4F9B\u6821\u5C0D\uFF0C\u4E0D\u505A\u4EA4\u5370\u7684\u88C1\u5207\u6846\u8207\u66F8\u7C64\uFF1B\u5B9A\u7A3F\u5F8C\u53D6\u6D88\u52FE\u9078\u300C\u6821\u6A23\u300D\u518D\u8F38\u51FA\u4EA4\u5370 PDF\u3002" }) : all ? _jsx(SplitFinish, { project: project, results: ready, target: { trimWidth: size.width, trimHeight: size.height, bleed, insets: [bleed, SLUG], label: '內文' } }) : _jsx(PdfFinish, { filename: `${project.name || 'book'}-內文${project.volumes.length > 1 ? `-${volumeName(project, volume)}` : ''}_交印.pdf`, options: {
                                targets: [{ trimWidth: size.width, trimHeight: size.height, bleed, insets: [bleed, SLUG], label: '內文' }],
                                title: fullTitle(project.content) || project.name,
                                author: authorNames(project.content).join('、'),
                                subject: project.content.subtitle,
                                keywords: project.content.keywords,
                                outline: r.toc.filter((e) => e.level <= 2).map((e) => ({ title: `${e.num ? `${e.num}\u3000` : ''}${e.text}`, page: e.page, level: e.level })),
                            } }), _jsx(EpubExport, { project: project, volume: volume })] }) }), all && project.volumes.map((_, i) => i === volume ? null : _jsx(VolumeTypesetProbe, { project: project, volume: i, onDone: onVolume }, i)), go && _jsx(InteriorPrint, { results: ready, layout: layout, size: size, crop: crop, bleed: bleed, proof: proof ? { word: layout.script === 'tc' ? '校樣' : '校样', label: `${layout.script === 'tc' ? '校樣' : '校样'}・${new Date().toLocaleDateString('sv-SE')}・${round}`, match: proofMatch } : undefined })] }));
}
/** 全套一次輸出時在背景排其他分冊，排好就回報。 */
function VolumeTypesetProbe({ project, volume, onDone }) {
    const ts = useTypeset(project, volume);
    useEffect(() => { if (ts.fresh && ts.result)
        onDone(volume, ts.result); }, [ts.fresh, ts.result, volume, onDone]);
    return null;
}
/** 全套一次輸出的第二步：把存好的 PDF 拖回來，依各冊頁數切成每冊一個交印 PDF，打包成 ZIP。 */
function SplitFinish({ project, results, target }) {
    const input = useRef(null);
    const [state, setState] = useState({ kind: 'idle' });
    const title = fullTitle(project.content) || project.name;
    const run = async (file) => {
        setState({ kind: 'busy' });
        try {
            const parts = results.map((res, i) => ({
                name: `${project.name || 'book'}-內文-${volumeName(project, i)}`,
                pages: res.pages.length,
                title: `${title}・${volumeName(project, i)}`,
                outline: res.toc.filter((e) => e.level <= 2).map((e) => ({ title: `${e.num ? `${e.num}\u3000` : ''}${e.text}`, page: e.page, level: e.level })),
            }));
            const out = await splitVolumesPdf(await file.arrayBuffer(), parts, { targets: [target], author: authorNames(project.content).join('、'), subject: project.content.subtitle, keywords: project.content.keywords });
            const url = URL.createObjectURL(new Blob([out.zip], { type: 'application/zip' }));
            const a = document.createElement('a');
            a.href = url;
            a.download = `${(project.name || 'book').replace(/[\\/:*?"<>|]/g, '_')}-內文-全套_交印.zip`;
            document.body.append(a);
            a.click();
            a.remove();
            setTimeout(() => URL.revokeObjectURL(url), 2000);
            setState({ kind: 'done', text: `已下載，切成 ${out.files.length} 個檔案：${out.files.map((f) => `${f.name}（${f.pages} 頁${f.matched < f.pages ? `，${f.pages - f.matched} 頁對不上開本` : ''}）`).join('、')}。` });
        }
        catch (e) {
            const m = e instanceof Error ? /^pages:(\d+):(\d+)$/.exec(e.message) : null;
            setState({ kind: 'error', text: m ? `這個 PDF 有 ${m[1]} 頁，全套應該是 ${m[2]} 頁。請確認存的是剛才全套一次輸出的檔案，且列印時沒有選頁碼範圍。` : '讀不了這個 PDF，請確認是剛從列印視窗存下的檔案。' });
        }
    };
    return (_jsxs("section", { className: "pdf-finish", "aria-labelledby": "split-finish-title", children: [_jsx("h3", { id: "split-finish-title", className: "group-title", children: "\u7B2C\u4E8C\u6B65\uFF1A\u5207\u6210\u6BCF\u518A\u4E00\u500B\u4EA4\u5370 PDF" }), _jsx("p", { className: "note", children: "\u628A\u525B\u5B58\u597D\u7684\u5168\u5957 PDF \u62D6\u9032\u4F86\uFF0C\u6703\u4F9D\u5404\u518A\u9801\u6578\u5207\u958B\uFF0C\u6BCF\u518A\u52A0\u4E0A\u88C1\u5207\u6846\u3001\u51FA\u8840\u6846\u3001\u66F8\u540D\u8207\u7AE0\u7BC0\u66F8\u7C64\uFF0C\u6253\u5305\u6210\u4E00\u500B ZIP\u3002" }), _jsx("button", { type: "button", className: "drop-zone", disabled: state.kind === 'busy', onClick: () => input.current?.click(), onDragOver: (e) => e.preventDefault(), onDrop: (e) => { e.preventDefault(); const f = e.dataTransfer.files[0]; if (f)
                    void run(f); }, children: state.kind === 'busy' ? '處理中…' : '選擇或拖入全套 PDF' }), _jsx("input", { ref: input, type: "file", accept: "application/pdf,.pdf", hidden: true, "aria-label": "\u9078\u64C7\u5168\u5957 PDF", onChange: (e) => { const f = e.target.files?.[0]; if (f)
                    void run(f); e.target.value = ''; } }), state.kind === 'done' && _jsx("p", { className: "note", role: "status", children: state.text }), state.kind === 'error' && _jsx("p", { className: "note is-warn", role: "alert", children: state.text })] }));
}
/**
 * 交印 PDF 的可點擊目錄：每頁加錨點，目錄條目加一個蓋滿整行的透明連結指向目標頁。
 * 只在列印用的 DOM 裡加（預覽不加，免得點了改掉網址的路由）；瀏覽器存 PDF 時寫成內部連結。
 */
export function printLinks(html, volume, index) {
    return html
        .replace(` data-index="${index}"`, ` id="pdfp-${volume}-${index}" data-index="${index}"`)
        .replace(/ data-toc-page="(\d+)">/g, (_, n) => ` data-toc-page="${n}"><a class="ip-toc-link" href="#pdfp-${volume}-${n}" tabindex="-1" aria-hidden="true"></a>`);
}
function InteriorPrint({ results, layout, size, crop, bleed, proof }) {
    const host = document.getElementById('print-root');
    const root = useRef(null);
    // 出血：列印前把貼邊的圖與色塊往外延伸（列印用 DOM 每次重新產生，延伸不會累加）
    // 螢幕模式下 #print-root 是 display:none，量不到尺寸；量測時暫時在畫面外排版，量完還原
    useLayoutEffect(() => {
        const el = root.current;
        const box = document.getElementById('print-root');
        if (!el || !box || bleed <= 0)
            return;
        const prev = box.getAttribute('style');
        box.style.cssText = 'display:block;position:absolute;left:-100000px;top:0;visibility:hidden';
        el.dataset.bleedExtended = String(extendToBleed(el, size.width, bleed));
        el.dataset.bleedMeasured = el.querySelector('.ip-page')?.getBoundingClientRect().width ? 'yes' : 'no';
        if (prev === null)
            box.removeAttribute('style');
        else
            box.setAttribute('style', prev);
    }, [bleed, size.width, results]);
    if (!host)
        return null;
    const mark = proof ? `<div class="ip-proofmark" aria-hidden="true"><span>${esc(proof.label)}</span><b>${esc(proof.word)}</b></div>` : '';
    const pages = results.flatMap((result, v) => result.pages.flatMap((p, i) => {
        if (proof?.match && !proof.match({ index: i, folio: p.folio }))
            return [];
        const h = proof ? pageHTML(p, i) : printLinks(pageHTML(p, i), v, i);
        return [mark ? h.replace(/<\/div>$/, `${mark}</div>`) : h];
    }));
    const marks = (() => {
        // 裁切線：離成品邊 3 mm 起畫 6 mm
        const o = SLUG;
        const W = size.width;
        const H = size.height;
        const s = 'position:absolute;background:#000;';
        const hz = (x, y) => `<i style="${s}left:${x}mm;top:${y}mm;width:6mm;height:0.25pt"></i>`;
        const vt = (x, y) => `<i style="${s}left:${x}mm;top:${y}mm;width:0.25pt;height:6mm"></i>`;
        return [
            hz(o - 9, o), hz(o + W + 3, o), hz(o - 9, o + H), hz(o + W + 3, o + H),
            vt(o, o - 9), vt(o + W, o - 9), vt(o, o + H + 3), vt(o + W, o + H + 3),
        ].join('');
    })();
    const body = crop
        ? pages.map((h) => `<div class="ip-sheet" style="width:${size.width + SLUG * 2}mm;height:${size.height + SLUG * 2}mm;padding:${SLUG}mm">${h}<div class="ip-crop">${marks}</div></div>`).join('')
        : bleed > 0
            ? pages.map((h) => `<div class="ip-sheet" style="width:${size.width + bleed * 2}mm;height:${size.height + bleed * 2}mm;padding:${bleed}mm;overflow:hidden">${h}</div>`).join('')
            : pages.join('');
    return createPortal(_jsx("div", { ref: root, className: `${bookClass(layout)}${bleed > 0 ? ' ip-bleed' : ''}`, lang: bookLang(layout), style: bookVars(layout, size), dangerouslySetInnerHTML: { __html: body } }), host);
}
