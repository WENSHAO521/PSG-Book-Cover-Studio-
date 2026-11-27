import { jsx as _jsx, jsxs as _jsxs, Fragment as _Fragment } from "react/jsx-runtime";
import { useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { autoSpineValue } from '../core/geometry';
import { bibOf, chapterTitle, countMatches, createChapter, ensureInterior, findPattern, indexOf, interiorOf, LAYOUT_RANGE, layoutFor, matchContext, replaceMatches, thousandWords, wordCount } from '../core/interior';
import { authorNames, fullTitle, volumeName } from '../core/project';
import { CITE_CREDIT, CSL_STYLES, cslMeta, findCitations, mergeEntries, parseReferences, styleInfo } from '../interior/cite';
import { findPageIndex, headSources, pageHTML } from '../interior/compose';
import { bookClass, bookLang, bookVars, isVertical, PX_PER_MM } from '../interior/engine';
import { folioList, parseTerms } from '../interior/indexer';
import { SAMPLE_CHAPTERS, SAMPLE_FIGURE } from '../interior/sample';
import { interiorTemplate } from '../interior/templates';
import { bookIndexIn, continuousPaging, useTypeset, volumeChapters } from '../interior/useTypeset';
import { download } from './download';
import { Field, Icon, NumberInput, TextInput } from './fields';
import { droppedFiles, importFiles, readInteriorImage, sampleChart } from './interiorFiles';
import { interiorTabRoute, navigate, projectRoute, routeHref, takeAction, WORKSPACE_PANELS } from './route';
import { checkInterior } from '../interior/check';
import { proofread } from '../interior/proof';
import { signatureFill } from '../core/specsheet';
import { saveTypesetPages } from '../core/storage';
import { PdfFinish } from './PdfFinish';
import { EpubExport } from './EpubExport';
import { useEditor } from './store';
import { ProjectHeader } from './Shell';
import { PanelResizer } from './PanelResizer';
import { Fold } from './Fold';
import { TemplatePicker } from './StyleCenter';
import { chapterRole } from '../core/structure';
import { MissingImages, StructureTree } from './manuscript/Structure';
const TAB_LABEL = { text: '稿件', images: '圖片', design: '版式', pages: '書前與頁碼', refs: '文獻', index: '索引', check: '檢查' };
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
    const interior = useMemo(() => interiorOf(project), [project]);
    const ts = useTypeset(project, volume);
    const volumeId = project.volumes[volume]?.id;
    const typesetPages = ts.fresh ? ts.result?.pages.length : undefined;
    useEffect(() => {
        if (volumeId && typesetPages)
            void saveTypesetPages(project.id, volumeId, typesetPages);
    }, [project.id, volumeId, typesetPages]);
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
    const pickChapter = (id) => {
        setChapterId(id);
        if (tab !== 'text')
            go('text');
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
        }, children: [_jsx(InteriorTopBar, { project: project, title: WS_TITLE[ws], ts: ts, onPrint: () => setPrinting(true) }), _jsxs("aside", { className: "panel panel-edit ip-panel", "aria-label": "\u5167\u6587\u7DE8\u8F2F", children: [_jsx(PanelResizer, {}), _jsxs("nav", { className: "tabs", "aria-label": `${WS_TITLE[ws]}分頁`, children: [ws === 'check' && _jsx("a", { className: "tab", href: routeHref(projectRoute(project.id, 'check', 'overview')), children: "\u7E3D\u89BD" }), tabs.map((t) => (_jsxs("a", { className: "tab", href: routeHref(interiorTabRoute(project.id, t)), "aria-current": t === tab ? 'page' : undefined, onClick: (e) => { e.preventDefault(); go(t); }, children: [t === 'check' ? '正文' : TAB_LABEL[t], t === 'text' && interior.chapters.length > 0 && _jsx("span", { className: "tab-count num", children: volumeChapters(interior, volume).length }), t === 'images' && interior.images.length > 0 && _jsx("span", { className: "tab-count num", children: interior.images.length }), t === 'refs' && (interior.bib?.entries.length ?? 0) > 0 && _jsx("span", { className: "tab-count num", children: interior.bib.entries.length })] }, t))), ws === 'check' && _jsx("a", { className: "tab", href: routeHref(projectRoute(project.id, 'check', 'cover')), children: "\u5C01\u9762" })] }), _jsxs("div", { className: `panel-scroll${tab === 'text' && chapterId ? ' is-editor' : ''}`, children: [tab === 'text' && _jsx(TextPanel, { project: project, interior: interior, volume: volume, ts: ts, chapterId: chapterId, setChapterId: setChapterId, onImport: runImport }), tab === 'images' && _jsx(ImagesPanel, { project: project, interior: interior, volume: volume, onImport: runImport, onOpen: pickChapter }), tab === 'design' && _jsx(DesignPanel, { project: project, interior: interior, volume: volume, ts: ts }), tab === 'pages' && _jsx(PagesPanel, { project: project, interior: interior, volume: volume, ts: ts }), tab === 'refs' && _jsx(RefsPanel, { project: project, interior: interior, ts: ts }), tab === 'index' && _jsx(IndexPanel, { project: project, interior: interior, volume: volume, ts: ts }), tab === 'check' && _jsx(CheckPanel, { project: project, interior: interior, volume: volume, ts: ts, onOpen: (id, offset, length) => { if (offset !== undefined)
                                    caretRequest = { chapter: id, offset, length: length ?? 1 }; pickChapter(id); } })] })] }), _jsx(Preview, { ts: ts, layout: interior.layout, selected: chapterId, onPick: pickChapter, empty: interior.chapters.filter((c) => c.volume === volume).length === 0 }), printing && ts.result && _jsx(PrintDialog, { project: project, volume: volume, ts: ts, layout: interior.layout, onClose: () => setPrinting(false) }), dragging && _jsx("div", { className: "drop-hint", "aria-hidden": "true", children: _jsx("p", { children: "\u653E\u958B\u6ED1\u9F20\u5373\u53EF\u532F\u5165 Markdown \u8207\u5716\u7247" }) }), notice && _jsx("div", { className: "toast", role: "status", children: _jsx("span", { children: notice }) })] }));
}
function InteriorTopBar({ project, title, ts, onPrint }) {
    const pages = ts.result?.pages.length ?? 0;
    return (_jsxs(ProjectHeader, { project: project, title: title, children: [_jsx("span", { className: `ts-chip${ts.running ? ' is-running' : ''}`, role: "status", children: ts.running ? _jsxs(_Fragment, { children: ["\u6392\u7248\u4E2D ", _jsxs("span", { className: "num", children: [Math.round(ts.progress * 100), "%"] })] }) : _jsxs(_Fragment, { children: ["\u5171 ", _jsx("span", { className: "num", children: pages }), " \u9801"] }) }), _jsx("button", { type: "button", className: "btn btn-primary", disabled: !ts.result || pages === 0 || !ts.fresh, title: ts.fresh ? undefined : '排版完成後才能輸出', onClick: onPrint, children: "\u8F38\u51FA PDF" })] }));
}
// ---------- 稿件 ----------
function TextPanel({ project, interior, volume, ts, chapterId, setChapterId, onImport }) {
    const chapter = chapterId ? interior.chapters.find((c) => c.id === chapterId) : undefined;
    useEffect(() => {
        if (chapterId && !chapter)
            setChapterId(null);
    }, [chapterId, chapter, setChapterId]);
    if (chapter)
        return _jsx(ChapterEditor, { project: project, interior: interior, chapter: chapter, onBack: () => setChapterId(null) });
    return (_jsxs(_Fragment, { children: [_jsx(ChapterList, { project: project, interior: interior, volume: volume, ts: ts, onOpen: setChapterId, onImport: onImport }), interior.chapters.length > 0 && _jsx(StructureTree, { project: project, interior: interior, volume: volume, onOpen: setChapterId })] }));
}
function ImportButtons({ onImport, images }) {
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
    return (_jsxs("div", { className: "btn-row ip-import", children: [_jsx("button", { type: "button", className: "btn btn-outline btn-sm", onClick: () => files.current?.click(), children: images ? '上傳圖片' : '匯入 Markdown、Word 與圖片' }), _jsx("button", { type: "button", className: "btn btn-quiet btn-sm", onClick: () => folder.current?.click(), children: "\u532F\u5165\u8CC7\u6599\u593E" }), _jsx("input", { ref: files, type: "file", multiple: true, hidden: true, accept: images ? 'image/*' : '.md,.markdown,.mdown,.txt,.docx,text/markdown,text/plain,application/vnd.openxmlformats-officedocument.wordprocessingml.document,image/*', onChange: take }), _jsx("input", { ref: folder, type: "file", multiple: true, hidden: true, onChange: take })] }));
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
    const loadSample = () => {
        const img = sampleChart(SAMPLE_FIGURE, interior.layout.script);
        editInterior('sample', (it) => {
            if (!it.images.some((i) => i.name === SAMPLE_FIGURE))
                it.images.push(img);
            for (const md of SAMPLE_CHAPTERS)
                it.chapters.push(createChapter(md, volume));
        });
    };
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
    return (_jsxs(_Fragment, { children: [_jsxs("section", { className: "group", children: [_jsx("h2", { className: "group-title", children: multi ? `${volumeName(project, volume)}的稿件` : '稿件' }), _jsx(ImportButtons, { onImport: onImport }), _jsxs("p", { className: "note", children: ["\u4E5F\u53EF\u4EE5\u628A .md\u3001.docx\u3001\u5716\u7247\u6216\u6574\u500B\u8CC7\u6599\u593E\u62D6\u9032\u8996\u7A97\u3002Word \u6703\u4FDD\u7559\u6A19\u984C\u3001\u7C97\u659C\u9AD4\u3001\u6E05\u55AE\u3001\u8868\u683C\u3001\u5716\u7247\u8207\u6CE8\u91CB\u3002\u4E00\u500B\u6A94\u6848\u6709\u591A\u500B\u300C# \u6A19\u984C\u300D\u6703\u81EA\u52D5\u5207\u6210\u591A\u7AE0\uFF0C\u5716\u7247\u4F9D\u6A94\u540D\u5C0D\u61C9\u5230 ", _jsx("code", { children: "![\u5716\u8AAA](\u6A94\u540D.png)" }), "\u3002"] })] }), list.length === 0 ? (_jsxs("div", { className: "callout ip-empty", children: [_jsxs("p", { children: [_jsxs("b", { children: ["\u9019", multi ? '一冊' : '本書', "\u9084\u6C92\u6709\u5167\u6587\u3002"] }), "\u532F\u5165 Markdown \u5F8C\u6703\u81EA\u52D5\u6392\u6210\u66F8\u9801\uFF1A\u6249\u9801\u3001\u7248\u6B0A\u9801\u3001\u76EE\u9304\u3001\u7AE0\u9996\u3001\u66F8\u7709\u3001\u9801\u78BC\u3001\u9801\u4E0B\u6CE8\u8207\u5716\u8868\u7DE8\u865F\u90FD\u6703\u81EA\u52D5\u7522\u751F\u3002"] }), _jsxs("div", { className: "btn-row", children: [_jsx("button", { type: "button", className: "btn btn-primary btn-sm", onClick: loadSample, children: "\u8F09\u5165\u7BC4\u4F8B\u5167\u6587" }), _jsxs("button", { type: "button", className: "btn btn-quiet btn-sm", onClick: addChapter, children: [_jsx(Icon, { name: "plus" }), " \u65B0\u589E\u7A7A\u767D\u7AE0\u7BC0"] })] })] })) : (_jsxs("section", { className: "group", children: [_jsxs("div", { className: "ch-head", children: [_jsx("h2", { className: "group-title", children: "\u7AE0\u7BC0" }), _jsxs("span", { className: "muted num ch-sum", children: [list.length, " \u7AE0 \u00B7 ", words.toLocaleString('zh-Hant'), " \u5B57"] })] }), _jsx("ol", { className: "ch-list", children: list.map((c, i) => {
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
                        }) }), _jsx("div", { className: "btn-row", children: _jsxs("button", { type: "button", className: "btn btn-quiet btn-sm", onClick: addChapter, children: [_jsx(Icon, { name: "plus" }), " \u65B0\u589E\u7AE0\u7BC0"] }) })] })), interior.chapters.length > 0 && _jsx(FindReplace, { project: project, interior: interior, volume: volume, onOpen: onOpen }), _jsx(MarkdownHelp, {})] }));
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
    return (_jsxs("details", { className: "md-help", children: [_jsx("summary", { children: "Markdown \u5BEB\u6CD5" }), _jsxs("dl", { children: [_jsx("dt", { children: _jsx("code", { children: "# \u7AE0\u540D" }) }), _jsx("dd", { children: "\u6BCF\u7AE0\u7B2C\u4E00\u884C\uFF0C\u4E00\u500B\u6A94\u6848\u591A\u500B # \u6703\u5207\u6210\u591A\u7AE0" }), _jsxs("dt", { children: [_jsx("code", { children: "## \u7BC0" }), " ", _jsx("code", { children: "### \u5C0F\u7BC0" })] }), _jsx("dd", { children: "\u6B63\u6587\u6A19\u984C\uFF0C\u6703\u9032\u76EE\u9304\uFF08\u76EE\u9304\u6DF1\u5EA6\u5728\u300C\u66F8\u524D\u8207\u9801\u78BC\u300D\uFF09" }), _jsxs("dt", { children: [_jsx("code", { children: "**\u7C97\u9AD4**" }), " ", _jsx("code", { children: "*\u5F37\u8ABF*" })] }), _jsx("dd", { children: "\u4E2D\u6587\u7684\u5F37\u8ABF\u7528\u6977\u9AD4\u8868\u793A" }), _jsxs("dt", { children: [_jsx("code", { children: "\u6B63\u6587[^1]" }), " \u8207 ", _jsx("code", { children: "[^1]: \u6CE8\u91CB" })] }), _jsxs("dd", { children: ["\u9801\u4E0B\u6CE8\uFF0C\u81EA\u52D5\u7DE8\u865F\uFF1B\u4E5F\u53EF\u5BEB ", _jsx("code", { children: "^[\u884C\u5167\u6CE8]" })] }), _jsx("dt", { children: _jsx("code", { children: "![\u5716\u8AAA](fig.png)" }) }), _jsxs("dd", { children: ["\u7368\u7ACB\u4E00\u884C\u7684\u5716\u7247\uFF0C\u81EA\u52D5\u7DE8\u865F\u300C\u5716 1-1\u300D\uFF1B", _jsx("code", { children: '{width=60%}' }), " \u53EF\u8A2D\u5BEC\u5EA6\u3002", _jsx("code", { children: "![\u66FF\u4EE3\u6587\u5B57](fig.png \"\u5716\u8AAA\")" }), " \u53EF\u53E6\u5BEB\u7D66\u8B80\u5C4F\u8EDF\u9AD4\u7684\u63CF\u8FF0"] }), _jsxs("dt", { children: [_jsx("code", { children: '{#名稱}' }), " \u8207 ", _jsx("code", { children: "[@\u540D\u7A31]" })] }), _jsxs("dd", { children: ["\u4EA4\u53C9\u5F15\u7528\uFF1A\u5728\u5716\u7684\u5C6C\u6027\uFF08", _jsx("code", { children: '{#地圖 width=60%}' }), "\uFF09\u3001\u8868\u984C\u6216\u6A19\u984C\u884C\u5C3E\u52A0\u9328\u9EDE\uFF0C\u6B63\u6587\u5BEB ", _jsx("code", { children: "\u898B[@\u5730\u5716]" }), " \u6703\u6392\u6210\u300C\u898B\u5716 2-1\u300D\uFF0C\u6539\u7A3F\u5F8C\u7DE8\u865F\u81EA\u52D5\u66F4\u65B0"] }), _jsx("dt", { children: _jsx("code", { children: "| \u8868\u982D | \u8868\u982D |" }) }), _jsx("dd", { children: "\u8868\u683C\u6392\u6210\u4E09\u7DDA\u8868\uFF1B\u524D\u4E00\u884C\u5BEB\u300C\u8868 1-1 \u6A19\u984C\u300D\u7576\u8868\u984C\uFF0C\u8DE8\u9801\u81EA\u52D5\u52A0\u300C\u7E8C\u8868\u300D" }), _jsx("dt", { children: _jsx("code", { children: "> \u5F15\u6587" }) }), _jsx("dd", { children: "\u6977\u9AD4\u7E2E\u6392\uFF1B\u7AE0\u540D\u4E0B\u7B2C\u4E00\u6BB5\u5F15\u6587\u662F\u984C\u8A5E" }), _jsxs("dt", { children: [_jsx("code", { children: "- \u9805\u76EE" }), " ", _jsx("code", { children: "1. \u9805\u76EE" })] }), _jsx("dd", { children: "\u6E05\u55AE\uFF0C\u53EF\u7E2E\u6392\u6210\u591A\u5C64" }), _jsxs("dt", { children: [_jsx("code", { children: "[[\u8A5E]]" }), " ", _jsx("code", { children: "[[\u986F\u793A|\u7D22\u5F15\u8A5E]]" })] }), _jsx("dd", { children: "\u7D22\u5F15\u6A19\u8A18\uFF0C\u66F8\u672B\u81EA\u52D5\u6392\u51FA\u7D22\u5F15\u8207\u9801\u78BC\uFF08\u8A73\u898B\u300C\u7D22\u5F15\u300D\u5206\u9801\uFF09" }), _jsxs("dt", { children: [_jsx("code", { children: "::: right" }), " \u2026 ", _jsx("code", { children: ":::" })] }), _jsxs("dd", { children: ["\u4E2D\u9593\u7684\u6BB5\u843D\u9760\u53F3\u3001\u4E0D\u7E2E\u6392\uFF0C\u7528\u65BC\u7F72\u540D\u8207\u65E5\u671F\u843D\u6B3E\uFF1B", _jsx("code", { children: "::: center" }), " \u7F6E\u4E2D"] }), _jsxs("dt", { children: [_jsx("code", { children: "$E=mc^2$" }), "\u3001", _jsxs("code", { children: ["$$ \u2026 $$ ", '{#eq:名稱}'] })] }), _jsxs("dd", { children: ["LaTeX \u516C\u5F0F\uFF08KaTeX\uFF09\uFF1A\u884C\u5167\u8207\u7368\u7ACB\u516C\u5F0F\uFF1B\u7368\u7ACB\u516C\u5F0F\u52A0 ", _jsx("code", { children: '{#eq:名稱}' }), " \u4F9D\u7AE0\u7DE8\u865F\uFF08\u5F0F 2.1\uFF09\uFF0C\u7528 ", _jsx("code", { children: "[@eq:\u540D\u7A31]" }), " \u5F15\u7528\u3002\u91D1\u984D $100 \u4E0D\u6703\u88AB\u7576\u6210\u516C\u5F0F\uFF1B\u8981\u5370 $ \u672C\u8EAB\u5BEB ", _jsx("code", { children: "\\$" }), "\u3002\u76F4\u6392\u6642\u516C\u5F0F\u4EE5\u6A6B\u6392\u5D4C\u5165"] }), _jsx("dt", { children: _jsx("code", { children: '{{夾注:注文}}' }) }), _jsx("dd", { children: "\u96D9\u884C\u593E\u6CE8\uFF1A\u77ED\u6CE8\uFF0824 \u5B57\u4EE5\u5167\uFF09\u6392\u6210\u4E00\u500B\u5B57\u9AD8\u7684\u5169\u884C\u5C0F\u5B57\uFF0C\u76F4\u6392\u6CE8\u758F\u5E38\u7528\uFF1B\u9577\u6CE8\u6539\u6392\u6210\u5C0F\u4E00\u865F\u5B57" }), _jsxs("dt", { children: [_jsx("code", { children: "::: \u5B9A\u7406 \u6A19\u984C" }), " \u2026 ", _jsx("code", { children: ":::" })] }), _jsx("dd", { children: "\u5B78\u8853\u5340\u584A\uFF1A\u5B9A\u7FA9\u3001\u5B9A\u7406\u3001\u547D\u984C\u3001\u7814\u7A76\u5047\u8A2D\u4F9D\u7AE0\u7DE8\u865F\uFF08\u5B9A\u7406 2.1\uFF09\uFF1B\u53E6\u6709\u8B49\u660E\u3001\u6848\u4F8B\uFF08\u653F\u7B56\u6848\u4F8B\u3001\u7814\u7A76\u6848\u4F8B\u3001\u81E8\u5E8A\u6848\u4F8B\uFF09\u3001\u7DE8\u8005\u6309\u3001\u8AAA\u660E\u3001\u8CC7\u6599\u4F86\u6E90\u3001\u8AB2\u5F8C\u7DF4\u7FD2\u3001\u672C\u7AE0\u5C0F\u7D50\u3002\u6A19\u984C\u53EF\u7701\u7565\uFF0C\u8DE8\u9801\u6642\u7167\u5E38\u5206\u9801" }), _jsx("dt", { children: _jsx("code", { children: "***" }) }), _jsx("dd", { children: "\u5206\u9694\u7B26\u865F" }), _jsx("dt", { children: _jsx("code", { children: '<!-- pagebreak -->' }) }), _jsx("dd", { children: "\u5F37\u5236\u63DB\u9801" })] })] }));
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
function CheckPanel({ project, interior, volume, ts, onOpen }) {
    const chapters = useMemo(() => volumeChapters(interior, volume), [interior, volume]);
    const findings = useMemo(() => checkInterior({ chapters, allChapters: interior.chapters, images: interior.images, layout: interior.layout, size: ts.size, result: ts.fresh ? ts.result : null }), [chapters, interior.chapters, interior.images, interior.layout, ts.size, ts.fresh, ts.result]);
    const hits = useMemo(() => proofread(chapters.map((c) => ({ id: c.id, md: c.md, title: chapterTitle(c.md) })), interior.layout.script), [chapters, interior.layout.script]);
    const titleOf = (id) => (id ? chapterTitle(chapters.find((c) => c.id === id)?.md ?? '') || '未命名章節' : '');
    const KIND = { script: '簡繁', variant: '異體', pair: '標點', repeat: '重複' };
    return (_jsxs(_Fragment, { children: [_jsxs("fieldset", { className: "group", children: [_jsxs("legend", { className: "group-title", children: ["\u5370\u524D\u6AA2\u67E5", project.volumes.length > 1 ? `（${volumeName(project, volume)}）` : ''] }), !ts.fresh && _jsx("p", { className: "muted", children: "\u6392\u7248\u4E2D\uFF0C\u5B8C\u6210\u5F8C\u6703\u66F4\u65B0\u9801\u9762\u76F8\u95DC\u7684\u9805\u76EE\u2026" }), _jsx("ul", { className: "check-list", role: "list", children: findings.map((f) => (_jsxs("li", { className: `check check-${f.severity}`, children: [_jsx("span", { className: "check-badge", children: f.severity === 'error' ? '需修正' : f.severity === 'warning' ? '提醒' : '通過' }), _jsxs("div", { className: "check-body", children: [f.chapter ? _jsx("button", { type: "button", className: "check-title link-btn", onClick: () => onOpen(f.chapter), children: f.title }) : _jsx("p", { className: "check-title", children: f.title }), _jsx("p", { className: "check-detail", children: f.detail })] })] }, f.id))) })] }), _jsxs("fieldset", { className: "group", children: [_jsxs("legend", { className: "group-title", children: ["\u6821\u5C0D\uFF08", hits.length ? `${hits.length} 處可疑` : '沒有發現問題', "\uFF09"] }), _jsxs("p", { className: "note", children: ["\u53EA\u5217\u51FA\u53EF\u7591\u4E4B\u8655\uFF0C\u4E0D\u6703\u81EA\u52D5\u6539\u7A3F\u3002\u6AA2\u67E5", interior.layout.script === 'tc' ? '繁體稿裡的簡體字、異體字混用' : '簡體稿裡的繁體字', "\u3001\u6210\u5C0D\u6A19\u9EDE\u8207\u8AA4\u758A\u5B57\u3002\u9EDE\u9078\u53EF\u8DF3\u5230\u7A3F\u4EF6\u4E2D\u7684\u4F4D\u7F6E\u3002"] }), hits.length > 0 && (_jsx("ul", { className: "proof-list", role: "list", children: hits.slice(0, 300).map((h, i) => (_jsx("li", { children: _jsxs("button", { type: "button", className: "proof-hit", onClick: () => onOpen(h.chapter, h.offset, h.length), children: [_jsx("span", { className: "proof-kind", children: KIND[h.kind] }), _jsxs("span", { className: "proof-title", children: [h.title, _jsxs("span", { className: "muted", children: ['\u3000', h.detail] })] }), _jsxs("span", { className: "proof-excerpt", children: [titleOf(h.chapter), "\uFF1A", h.excerpt] })] }) }, i))) })), hits.length > 300 && _jsx("p", { className: "note", children: "\u53EA\u5217\u51FA\u524D 300 \u8655\u3002" })] })] }));
}
function ChapterEditor({ project, interior, chapter, onBack }) {
    const editInterior = useEditInterior();
    const area = useRef(null);
    const multi = project.volumes.length > 1;
    useEffect(() => {
        const req = caretRequest;
        if (!req || req.chapter !== chapter.id)
            return;
        caretRequest = null;
        requestAnimationFrame(() => {
            const el = area.current;
            if (!el)
                return;
            el.focus();
            el.setSelectionRange(req.offset, req.offset + req.length);
            // 把選取的位置捲到可見範圍：先跳到開頭，再讓瀏覽器捲到游標
            const line = el.value.slice(0, req.offset).split('\n').length;
            el.scrollTop = Math.max(0, (line - 3) * parseFloat(getComputedStyle(el).lineHeight || '20'));
        });
    }, [chapter.id]);
    const setMd = (md) => editInterior(`md.${chapter.id}`, (it) => {
        const c = it.chapters.find((x) => x.id === chapter.id);
        if (c)
            c.md = md;
    });
    const insert = (text, line = false, note) => {
        const el = area.current;
        const md = chapter.md;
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
        const used = [...chapter.md.matchAll(/\[\^(\d+)\]/g)].map((m) => Number(m[1]));
        return used.length ? Math.max(...used) + 1 : 1;
    };
    const title = chapterTitle(chapter.md) || '（沒有章名）';
    return (_jsxs("div", { className: "ce", children: [_jsxs("div", { className: "ce-head", children: [_jsxs("button", { type: "button", className: "btn btn-quiet btn-sm ce-back", onClick: onBack, children: [_jsx(Icon, { name: "back" }), " \u5168\u90E8\u7AE0\u7BC0"] }), _jsx("span", { className: "ce-title", title: title, children: title })] }), _jsxs("div", { className: "ce-options", children: [_jsx("div", { className: "segmented", role: "radiogroup", "aria-label": "\u7AE0\u7BC0\u7A2E\u985E", children: Object.keys(KIND_LABEL).map((k) => (_jsx("button", { type: "button", role: "radio", "aria-checked": chapter.kind === k, className: "segment", onClick: () => editInterior('kind', (it) => { const c = it.chapters.find((x) => x.id === chapter.id); if (c)
                                c.kind = k; }), children: KIND_LABEL[k] }, k))) }), multi && (_jsxs("label", { className: "ce-vol", children: [_jsx("span", { className: "visually-hidden", children: "\u6240\u5C6C\u5206\u518A" }), _jsx("select", { className: "vol-select", value: chapter.volume, onChange: (e) => editInterior('volume', (it) => { const c = it.chapters.find((x) => x.id === chapter.id); if (c)
                                    c.volume = Number(e.target.value); }), children: project.volumes.map((v, i) => _jsx("option", { value: i, children: volumeName(project, i) }, v.id)) })] }))] }), _jsxs("div", { className: "ce-tools", role: "toolbar", "aria-label": "\u63D2\u5165", children: [SNIPPETS.map((s) => (_jsx("button", { type: "button", className: "chip", title: s.title, onClick: () => {
                            const el = area.current;
                            const sel = el ? chapter.md.slice(el.selectionStart, el.selectionEnd) : '';
                            const r = s.make(sel, nextNote());
                            insert(r.text, r.line, r.note);
                        }, children: s.label }, s.label))), interior.images.length > 0 && (_jsxs("select", { className: "chip ce-img", value: "", "aria-label": "\u63D2\u5165\u5716\u7247", onChange: (e) => {
                            const img = interior.images.find((i) => i.id === e.target.value);
                            if (img)
                                insert(`![圖說](${img.name})`, true);
                        }, children: [_jsx("option", { value: "", children: "\u63D2\u5165\u5716\u7247\u2026" }), interior.images.map((i) => _jsx("option", { value: i.id, children: i.name }, i.id))] }))] }), _jsx("label", { className: "visually-hidden", htmlFor: "ce-text", children: "\u7AE0\u7BC0\u5167\u5BB9\uFF08Markdown\uFF09" }), _jsx("textarea", { id: "ce-text", ref: area, className: "input ce-text", spellCheck: false, value: chapter.md, onChange: (e) => setMd(e.target.value) }), _jsxs("p", { className: "note ce-foot num", children: [wordCount(chapter.md).toLocaleString('zh-Hant'), " \u5B57 \u00B7 \u6539\u52D5\u5F8C\u7D04\u534A\u79D2\u81EA\u52D5\u91CD\u6392\u53F3\u5074\u7248\u9762"] })] }));
}
// ---------- 圖片 ----------
function ImagesPanel({ project, interior, volume, onImport, onOpen }) {
    const editInterior = useEditInterior();
    const [copied, setCopied] = useState(null);
    const spec = project.volumes[volume].spec;
    const l = interior.layout;
    const textW = (spec.trimWidth - l.marginInner - l.marginOuter - (l.columns === 2 ? 6 : 0)) / l.columns;
    const refs = (name) => interior.chapters.reduce((n, c) => n + (c.md.toLowerCase().split(name.toLowerCase()).length - 1), 0);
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
                    const n = refs(img.name);
                    return (_jsxs("li", { className: "img-item", children: [_jsx("img", { src: img.src, alt: "", className: "img-thumb", loading: "lazy" }), _jsxs("div", { className: "img-info", children: [_jsx("input", { className: "input img-name", "aria-label": "\u5716\u7247\u6A94\u540D", value: img.name, onChange: (e) => editInterior(`image.name.${img.id}`, (it) => { const x = it.images.find((y) => y.id === img.id); if (x)
                                            x.name = e.target.value; }) }), _jsxs("p", { className: "img-meta num", children: [img.width, " \u00D7 ", img.height, " px \u00B7 \u6EFF\u7248\u7D04 ", _jsxs("span", { className: ppi < 300 ? 'is-warn' : '', children: [ppi, " ppi"] }), " \u00B7 ", n ? `引用 ${n} 次` : '未使用'] }), _jsxs("div", { className: "img-actions", children: [_jsx("button", { type: "button", className: "btn btn-quiet btn-sm", onClick: () => {
                                                    void navigator.clipboard?.writeText(`![圖說](${img.name})`).then(() => { setCopied(img.id); setTimeout(() => setCopied(null), 1500); });
                                                }, children: copied === img.id ? '已複製' : '複製引用' }), _jsxs("label", { className: "btn btn-quiet btn-sm", children: ["\u66FF\u63DB", _jsx("input", { type: "file", accept: "image/*", hidden: true, onChange: (e) => { const f = e.target.files?.[0]; e.target.value = ''; if (f)
                                                            void replace(img.id, f); } })] }), _jsx("button", { type: "button", className: "btn btn-quiet btn-sm", onClick: () => editInterior('image.remove', (it) => { it.images = it.images.filter((x) => x.id !== img.id); }), children: "\u522A\u9664" })] })] })] }, img.id));
                }) })), _jsxs("p", { className: "note", children: ["\u5370\u5237\u5EFA\u8B70 300 ppi \u4EE5\u4E0A\uFF1B\u300C\u6EFF\u7248\u300D\u6307\u5716\u7247\u5BEC\u5EA6\u7B49\u65BC\u7248\u5FC3\u5BEC\u5EA6\uFF08", textW.toFixed(0), " mm\uFF09\uFF0C\u5716\u7247\u8A2D\u6210 ", _jsx("code", { children: '{width=60%}' }), " \u6642\u5BE6\u969B\u89E3\u6790\u5EA6\u6703\u66F4\u9AD8\u3002"] })] }));
}
// ---------- 版式 ----------
const FONT_LABEL = { serif: '宋體', sans: '黑體', kai: '楷體' };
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
function DesignPanel({ project, interior, volume, ts }) {
    const editInterior = useEditInterior();
    const l = interior.layout;
    const spec = project.volumes[volume].spec;
    const set = (k, v) => editInterior(`layout.${k}`, (it) => { it.layout[k] = v; });
    const size = { width: spec.trimWidth, height: spec.trimHeight };
    const textW = spec.trimWidth - l.marginInner - l.marginOuter;
    const textH = spec.trimHeight - l.marginTop - l.marginBottom;
    const vertical = isVertical(l);
    const charMm = (l.fontSize * 25.4) / 72;
    // 直排：行長是版心高（分兩欄時上下各一半），行數由版心寬決定
    const lineLen = vertical ? textH : textW;
    const colW = l.columns === 2 ? (lineLen - 6) / 2 : lineLen;
    const perLine = Math.floor(colW / charMm);
    const lines = Math.floor((vertical ? textW : textH) / (charMm * l.leading));
    const tpl = interiorTemplate(l.template);
    const hasParts = interior.chapters.some((c) => chapterRole(c) === 'part');
    const differs = Object.keys(tpl.defaults).some((k) => tpl.defaults[k] !== l[k]);
    return (_jsxs(_Fragment, { children: [_jsxs("fieldset", { className: "group", children: [_jsx("legend", { className: "group-title", children: "\u7248\u5F0F\u6A21\u677F" }), _jsx(TemplatePicker, { layout: l, size: size, differs: differs, onPick: (id) => editInterior('template', (it) => { it.layout = layoutFor(id, it.layout.script); }), onReset: () => editInterior('template', (it) => { it.layout = layoutFor(l.template, l.script); }) })] }), _jsxs("fieldset", { className: "group", children: [_jsx("legend", { className: "group-title", children: "\u6587\u5B57" }), _jsx(Segmented, { label: "\u6392\u5217\u65B9\u5411", value: l.direction, options: [['horizontal', '橫排'], ['vertical', '直排']], onChange: (v) => set('direction', v) }), vertical && _jsx("p", { className: "field-hint ip-dir-hint", children: "\u76F4\u6392\u7531\u4E0A\u800C\u4E0B\u3001\u7531\u53F3\u800C\u5DE6\uFF0C\u66F8\u53E3\u5728\u5DE6\u3001\u5411\u53F3\u7FFB\uFF0C\u5947\u6578\u9801\u5728\u5DE6\u624B\u908A\u3002\u201C\u5F4E\u5F15\u865F\u201D\u81EA\u52D5\u6539\u70BA\u300C\u76F4\u89D2\u5F15\u865F\u300D\uFF0C\u4E00\u5169\u4F4D\u6578\u5B57\u76F4\u7ACB\u5408\u5B57\uFF0C\u5716\u7247\u4E0D\u65CB\u8F49\u3002" }), _jsx(Segmented, { label: "\u6B63\u6587\u5B57\u9AD4", value: l.bodyFont, options: ['serif', 'sans', 'kai'].map((f) => [f, FONT_LABEL[f]]), onChange: (v) => set('bodyFont', v) }), _jsx(Segmented, { label: "\u6A19\u984C\u5B57\u9AD4", value: l.headFont, options: ['serif', 'sans', 'kai'].map((f) => [f, FONT_LABEL[f]]), onChange: (v) => set('headFont', v) }), _jsx(Segmented, { label: "\u4E2D\u6587\u5B57\u5F62", value: l.script, options: [['sc', '簡體'], ['tc', '繁體']], onChange: (v) => editInterior('script', (it) => { it.layout.script = v; if (it.front.tocTitle === '目录' || it.front.tocTitle === '目錄')
                            it.front.tocTitle = v === 'tc' ? '目錄' : '目录'; if (it.front.setTocTitle === '总目录' || it.front.setTocTitle === '總目錄')
                            it.front.setTocTitle = v === 'tc' ? '總目錄' : '总目录'; }) }), _jsxs("div", { className: "field-pair", children: [_jsx(NumberInput, { name: "layout.fontSize", label: "\u5B57\u865F", unit: "pt", value: l.fontSize, step: 0.5, min: LAYOUT_RANGE.fontSize.min, max: LAYOUT_RANGE.fontSize.max, onChange: (v) => set('fontSize', v) }), _jsx(NumberInput, { name: "layout.leading", label: "\u884C\u8DDD", unit: "\u500D", value: l.leading, step: 0.05, min: LAYOUT_RANGE.leading.min, max: LAYOUT_RANGE.leading.max, onChange: (v) => set('leading', Math.round(v * 100) / 100) })] }), _jsx(Toggle, { label: "\u5169\u7AEF\u5C0D\u9F4A", checked: l.justify, onChange: (v) => set('justify', v) }), _jsx(Toggle, { label: "\u6BB5\u9996\u7E2E\u6392\u5169\u5B57", checked: l.indent, onChange: (v) => set('indent', v) })] }), _jsxs(Fold, { id: "layout.punct", title: "\u6A19\u9EDE\u8207\u4E2D\u82F1\u6DF7\u6392", children: [_jsx(Toggle, { label: "\u81EA\u52D5\u6574\u7406\u6A19\u9EDE", checked: l.punct, onChange: (v) => set('punct', v), hint: _jsxs(_Fragment, { children: ["\u4E2D\u6587\u88E1\u7684\u534A\u5F62 , . : ; ? ! ( ) \u6539\u5168\u5F62\uFF0C\u82F1\u6587\u8A5E\u4E4B\u9593\u7684\u5168\u5F62\u6A19\u9EDE\u6539\u534A\u5F62\uFF1B\u5F15\u865F\u91CD\u65B0\u914D\u5C0D\uFF1B... \u548C \u2014 \u6539\u6210\u300C\u2026\u2026\u300D\u300C\u2014\u2014\u300D\uFF1B\u5168\u5F62\u82F1\u6578\u6539\u534A\u5F62\uFF1B\u522A\u6389\u6A19\u9EDE\u65C1\u8207\u6BB5\u9996\u591A\u9918\u7684\u7A7A\u767D\u3002\u53EA\u5F71\u97FF\u6392\u7248\u7D50\u679C\uFF0C\u4E0D\u6539\u7A3F\u4EF6\u3002", l.punct && ts.fresh && ts.fixes > 0 && _jsxs("strong", { className: "num", children: [project.volumes.length > 1 ? volumeName(project, volume) : '本書', "\u5171\u6574\u7406 ", ts.fixes, " \u8655\u3002"] })] }) }), l.punct && (_jsx(Segmented, { label: "\u5F15\u865F", value: l.quotes, options: [['auto', l.script === 'tc' ? '依字形（「」）' : '依字形（“”）'], ['corner', '「直角」'], ['curly', '“彎引號”'], ['keep', '不改']], onChange: (v) => set('quotes', v) })), _jsx(Toggle, { label: "\u4E2D\u82F1\u6587\u4E4B\u9593\u81EA\u52D5\u52A0\u9593\u8DDD", checked: l.autospace, onChange: (v) => set('autospace', v), hint: "\u6F22\u5B57\u8207\u82F1\u6587\u3001\u6578\u5B57\u4E4B\u9593\u81EA\u52D5\u7559\u7D04\u516B\u5206\u4E4B\u4E00\u5B57\u5BEC\uFF1B\u7A3F\u4EF6\u88E1\u624B\u6253\u7684\u7A7A\u683C\u6703\u6539\u6210\u9019\u500B\u9593\u8DDD\uFF0C\u907F\u514D\u5169\u7AEF\u5C0D\u9F4A\u6642\u88AB\u62C9\u5F97\u5F88\u5BEC\u3002" }), _jsx(Segmented, { label: "\u6B63\u6587\u82F1\u6587\u5B57\u9AD4", value: l.latinFont, options: [['match', l.bodyFont === 'sans' ? 'Noto Sans' : 'Noto Serif'], ['cjk', '用中文字體自帶的']], onChange: (v) => set('latinFont', v) }), _jsx(Segmented, { label: "\u62EC\u865F\u5167\u6587\u5B57", value: l.parenFont, options: [['none', '不換字體'], ...['kai', 'serif', 'sans'].map((f) => [f, FONT_LABEL[f]])], onChange: (v) => set('parenFont', v) }), l.parenFont !== 'none' && (_jsx(NumberInput, { name: "layout.parenScale", label: "\u62EC\u865F\u5167\u5B57\u865F", unit: "\u500D", value: l.parenScale, step: 0.05, min: 0.7, max: 1.2, onChange: (v) => set('parenScale', Math.round(v * 100) / 100), hint: "\u5168\u5F62\u62EC\u865F\uFF08\uFF09\u88E1\u7684\u6587\u5B57\u63DB\u6210\u4E0A\u9762\u9078\u7684\u5B57\u9AD4\u8207\u5927\u5C0F\uFF0C\u62EC\u865F\u672C\u8EAB\u7167\u6B63\u6587\u5B57\u9AD4" }))] }), _jsxs("fieldset", { className: "group", children: [_jsx("legend", { className: "group-title", children: "\u7248\u5FC3" }), _jsx(Segmented, { label: "\u6B04\u6578", value: l.columns, options: [[1, '單欄'], [2, vertical ? '上下兩欄' : '雙欄']], onChange: (v) => set('columns', v) }), _jsxs("div", { className: "field-pair", children: [_jsx(NumberInput, { name: "layout.marginTop", label: "\u5929\u982D", value: l.marginTop, min: LAYOUT_RANGE.margin.min, max: LAYOUT_RANGE.margin.max, onChange: (v) => set('marginTop', v) }), _jsx(NumberInput, { name: "layout.marginBottom", label: "\u5730\u8173", value: l.marginBottom, min: LAYOUT_RANGE.margin.min, max: LAYOUT_RANGE.margin.max, onChange: (v) => set('marginBottom', v) }), _jsx(NumberInput, { name: "layout.marginInner", label: "\u8A02\u53E3", value: l.marginInner, min: LAYOUT_RANGE.margin.min, max: LAYOUT_RANGE.margin.max, onChange: (v) => set('marginInner', v), hint: "\u9760\u66F8\u810A\u4E00\u5074" }), _jsx(NumberInput, { name: "layout.marginOuter", label: "\u5207\u53E3", value: l.marginOuter, min: LAYOUT_RANGE.margin.min, max: LAYOUT_RANGE.margin.max, onChange: (v) => set('marginOuter', v) })] }), _jsxs("dl", { className: "readout", children: [_jsx("dt", { children: "\u958B\u672C" }), _jsxs("dd", { className: "num", children: [spec.trimWidth, " \u00D7 ", spec.trimHeight, " mm\uFF08\u53D6\u81EA", project.volumes.length > 1 ? `${volumeName(project, volume)}的` : '', "\u5C01\u9762\u958B\u672C\uFF09"] }), _jsx("dt", { children: "\u7248\u5FC3" }), _jsxs("dd", { className: "num", children: [textW.toFixed(1), " \u00D7 ", textH.toFixed(1), " mm"] }), _jsx("dt", { children: "\u5B57\u6578" }), _jsxs("dd", { className: "num", children: ["\u6BCF\u884C\u7D04 ", perLine, " \u5B57", l.columns === 2 ? '（每欄）' : '', " \u00D7 \u6BCF\u9801\u7D04 ", lines, " \u884C", vertical ? '（直行）' : ''] })] })] }), _jsxs(Fold, { id: "layout.chapters", title: "\u7AE0\u7BC0\u8207\u6CE8\u91CB", children: [_jsx(Segmented, { label: "\u7AE0\u865F", value: l.chapterNumbering, options: [['cn', '第一章'], ['arabic', '第 1 章'], ['en', 'Chapter 1'], ['none', '不編號']], onChange: (v) => set('chapterNumbering', v) }), _jsx(Toggle, { label: "\u5C0F\u6A19\u81EA\u52D5\u7DE8\u865F", checked: l.headingNumbers, onChange: (v) => set('headingNumbers', v), hint: l.chapterNumbering === 'cn' ? '第一節、一、（一）' : '1.1、1.1.1' }), _jsx(Toggle, { label: `每章從奇數頁（${vertical ? '左頁' : '右頁'}）開始`, checked: l.chapterRecto, onChange: (v) => set('chapterRecto', v), hint: "\u524D\u4E00\u7AE0\u7D50\u675F\u5728\u5947\u6578\u9801\u6642\uFF0C\u81EA\u52D5\u63D2\u5165\u7A7A\u767D\u9801" }), _jsx(Segmented, { label: "\u6CE8\u91CB", value: l.noteNumbering, options: [['page', '頁下 ①②'], ['chapter', '頁下 1 2 3'], ['endnote', '章末尾注']], onChange: (v) => set('noteNumbering', v) }), _jsx(Toggle, { label: "\u653E\u4E0D\u4E0B\u7684\u5716\u79FB\u5230\u4E0B\u4E00\u6B04\uFF0C\u6587\u5B57\u5148\u88DC\u4F4D", checked: l.floatFigures, onChange: (v) => set('floatFigures', v) })] }), _jsxs(Fold, { id: "layout.parts", title: "\u7DE8\u9996\u9801", children: [_jsx("p", { className: "field-hint", children: hasParts ? '書裡有編（第一編、Part I 等），編首頁照下面的設定排。' : '書裡還沒有編。一級標題寫「第一編」「第一篇」「Part I」會自動當成編，也可在稿件管理的書籍結構手動指定。' }), _jsx(SelectField, { name: "layout.partStyle", label: "\u7248\u5F0F", value: l.partStyle ?? 'center', options: [['center', '置中（版心三分之一處）'], ['top', '頂部置中'], ['half', '半頁，編首語接在下方'], ['left', '靠左加長線'], ['number', '大字編號']], onChange: (v) => editInterior('layout.partStyle', (it) => { if (v === 'center')
                            delete it.layout.partStyle;
                        else
                            it.layout.partStyle = v; }) }), _jsx(Segmented, { label: "\u7DE8\u9996\u8A9E\uFF08\u7DE8\u540D\u5F8C\u7684\u6587\u5B57\uFF09", value: l.partIntro ?? 'same', options: [['same', '與編名同頁'], ['next', '另起一頁']], onChange: (v) => editInterior('layout.partIntro', (it) => { if (v === 'same')
                            delete it.layout.partIntro;
                        else
                            it.layout.partIntro = v; }) }), _jsx(Toggle, { label: "\u7DE8\u9996\u9801\u5370\u9801\u78BC", checked: !!l.partFolio, hint: "\u4E0D\u5370\u6642\u7167\u6A23\u8A08\u5165\u9801\u78BC\uFF1B\u7DE8\u9996\u9801\u4E0D\u5370\u66F8\u7709", onChange: (v) => editInterior('layout.partFolio', (it) => { if (v)
                            it.layout.partFolio = true;
                        else
                            delete it.layout.partFolio; }) })] }), _jsxs(Fold, { id: "layout.folio", title: "\u66F8\u7709\u8207\u9801\u78BC", defaultOpen: true, children: [_jsx(Toggle, { label: "\u5947\u5076\u9801\u66F8\u7709\u5206\u958B\u8A2D\u5B9A", checked: !!(l.headVerso || l.headRecto), hint: "\u53EF\u9078\u66F8\u540D\u3001\u518A\u540D\u3001\u7DE8\u540D\u3001\u7AE0\u540D\u3001\u7BC0\u540D\u6216\u81EA\u8A02\u6587\u5B57", onChange: (on) => editInterior('layout.heads', (it) => {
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
                                    delete it.layout.folioSuffix; }) })] }), _jsx("p", { className: "field-hint", children: "\u9801\u78BC\u7B26\u865F\u53EA\u52A0\u5728\u9801\u9762\u4E0A\uFF0C\u76EE\u9304\u8207\u7D22\u5F15\u7167\u6A23\u53EA\u5BEB\u6578\u5B57\u3002\u7AE0\u9996\u9801\u8207\u76EE\u9304\u9996\u9801\u5728\u9801\u78BC\u653E\u4E0A\u65B9\u6642\u4E0D\u5370\u9801\u78BC\uFF0C\u4F46\u7167\u6A23\u8A08\u6578\u3002" })] })] }));
}
// ---------- 書前與頁碼 ----------
function PagesPanel({ project, interior, volume, ts }) {
    const editInterior = useEditInterior();
    const edit = useEditor((s) => s.edit);
    const f = interior.front;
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
        if (multi)
            p.volumes[volume].wordCount = thousandWords(volWords, script);
    });
    /** 各冊頁數寫入開本、各冊字數寫入版權頁（還沒排過的冊只寫字數）。 */
    const writeAll = () => edit('volumes.stats', (p) => {
        p.content.colophon.wordCount = thousandWords(words, script);
        p.volumes.forEach((v, i) => {
            v.wordCount = thousandWords(perVolume[i] ?? 0, script);
            const t = ts.totals[i];
            if (!t)
                return;
            v.spec.pages = t.pages + (t.pages % 2);
            if (v.spec.autoSpine) {
                const w = autoSpineValue(v.spec);
                if (w !== null)
                    v.spec.spine = w;
            }
        });
    });
    const written = multi && project.volumes.every((v, i) => (!ts.totals[i] || v.spec.pages === ts.totals[i].pages + (ts.totals[i].pages % 2)) && v.wordCount === thousandWords(perVolume[i] ?? 0, script));
    const setFront = (k, v) => editInterior(`front.${k}`, (it) => { it.front[k] = v; });
    const writePages = () => edit(`volumes.${volume}.spec.pages`, (p) => {
        const s = p.volumes[volume].spec;
        s.pages = even;
        if (s.autoSpine) {
            const v = autoSpineValue(s);
            if (v !== null)
                s.spine = v;
        }
    });
    const exportMd = () => {
        const md = volumeChapters(interior, volume).map((c) => c.md.trim()).join('\n\n<!-- pagebreak -->\n\n');
        download(`${project.name || 'book'}${multi ? `-${volumeName(project, volume)}` : ''}.md`, md, 'text/markdown');
    };
    return (_jsxs(_Fragment, { children: [_jsxs("fieldset", { className: "group", children: [_jsx("legend", { className: "group-title", children: "\u66F8\u524D\u9801" }), _jsx(Toggle, { label: "\u6249\u9801", checked: f.titlePage, onChange: (v) => setFront('titlePage', v), hint: "\u66F8\u540D\u3001\u4F5C\u8005\u8207\u51FA\u7248\u793E\u53D6\u81EA\u5C01\u9762\u8CC7\u6599" }), _jsx(Toggle, { label: "\u7248\u6B0A\u9801", checked: f.colophon, onChange: (v) => setFront('colophon', v), hint: "\u8207\u5C01\u9762\u5171\u7528\u540C\u4E00\u5F35\u7248\u6B0A\u9801\uFF0C\u5167\u5BB9\u5728\u9802\u5217\u7684\u300C\u7248\u6B0A\u9801\u300D\u9801\u9762\u586B\u5BEB" }), _jsx(Toggle, { label: "\u76EE\u9304", checked: f.toc, onChange: (v) => setFront('toc', v) }), f.toc && (_jsxs(_Fragment, { children: [_jsx(TextInput, { name: "front.tocTitle", label: "\u76EE\u9304\u6A19\u984C", value: f.tocTitle, onChange: (v) => setFront('tocTitle', v) }), _jsx(Segmented, { label: "\u76EE\u9304\u6536\u9304\u5230", value: f.tocDepth, options: [[1, '只有章名'], [2, '到節（##）'], [3, '到小節（###）']], onChange: (v) => setFront('tocDepth', v) })] })), multi && (_jsxs(_Fragment, { children: [_jsx(Segmented, { label: "\u7E3D\u76EE\u9304", value: f.setToc, options: [['off', '不排'], ['first', `只排在${volumeName(project, 0)}`], ['every', '每冊都排']], onChange: (v) => setFront('setToc', v) }), f.setToc !== 'off' && (_jsxs(_Fragment, { children: [_jsx(TextInput, { name: "front.setTocTitle", label: "\u7E3D\u76EE\u9304\u6A19\u984C", value: f.setTocTitle, onChange: (v) => setFront('setTocTitle', v) }), _jsx(Segmented, { label: "\u7E3D\u76EE\u9304\u6536\u9304\u5230", value: f.setTocDepth, options: [[1, '只有章名'], [2, '到節（##）'], [3, '到小節（###）']], onChange: (v) => setFront('setTocDepth', v) }), _jsx("p", { className: "note", children: "\u7E3D\u76EE\u9304\u4F9D\u518A\u5206\u7D44\uFF0C\u5217\u51FA\u5168\u5957\u5404\u518A\u7684\u7AE0\u7BC0\u8207\u9801\u78BC\uFF0C\u653E\u5728\u672C\u518A\u76EE\u9304\u4E4B\u524D\u3002\u6392\u6709\u7E3D\u76EE\u9304\u7684\u90A3\u4E00\u518A\u6642\uFF0C\u6703\u5148\u6392\u5B8C\u5168\u5957\u5404\u518A\u3002" })] }))] })), _jsxs("p", { className: "note", children: ["\u9801\u78BC\uFF1A\u6249\u9801\u3001\u7248\u6B0A\u9801\u3001\u76EE\u9304\u8207\u66F8\u524D\u7AE0\u7BC0\uFF08\u5E8F\u3001\u524D\u8A00\uFF09\u7528\u7F85\u99AC\u6578\u5B57 i\u3001ii\u3001iii\uFF1B\u6B63\u6587\u8207\u66F8\u5F8C\u5F9E\u4E0B\u9762\u8A2D\u5B9A\u7684\u9801\u78BC\u8D77\u7B97\uFF0C\u6B63\u6587\u7B2C\u4E00\u9801\u4E00\u5B9A\u5728\u5947\u6578\u9801\uFF08", isVertical(interior.layout) ? '直排右翻書在左手邊' : '右手邊', "\uFF09\u3002"] })] }), _jsxs("fieldset", { className: "group", children: [_jsx("legend", { className: "group-title", children: multi ? '各冊正文起始頁碼' : '正文起始頁碼' }), project.volumes.map((v, i) => {
                        const paging = interior.paging[v.id];
                        const mode = paging?.startPage === null && i > 0 ? 'continue' : paging && paging.startPage !== 1 ? 'custom' : 'one';
                        const setPaging = (startPage) => editInterior(`paging.${v.id}`, (it) => { it.paging[v.id] = { startPage }; });
                        const t = ts.totals[i];
                        return (_jsxs("div", { className: `paging-row${i === volume ? ' is-current' : ''}`, children: [multi && _jsxs("p", { className: "paging-name", children: [volumeName(project, i), t ? _jsxs("span", { className: "muted num", children: ['\u3000', t.pages, " \u9801\uFF0C\u6B63\u6587 ", t.first, "\u2013", t.last] }) : null] }), _jsxs("div", { className: "segmented segmented-wrap", role: "radiogroup", "aria-label": `${volumeName(project, i)}的起始頁碼`, children: [_jsx("button", { type: "button", role: "radio", "aria-checked": mode === 'one', className: "segment", onClick: () => setPaging(1), children: "\u5F9E 1 \u8D77" }), i > 0 && _jsx("button", { type: "button", role: "radio", "aria-checked": mode === 'continue', className: "segment", onClick: () => setPaging(null), children: "\u63A5\u7E8C\u4E0A\u4E00\u518A" }), _jsx("button", { type: "button", role: "radio", "aria-checked": mode === 'custom', className: "segment", onClick: () => setPaging(paging?.startPage && paging.startPage !== 1 ? paging.startPage : 2), children: "\u81EA\u8A02" })] }), mode === 'custom' && (_jsx(NumberInput, { name: `paging.${v.id}`, label: "\u6B63\u6587\u7B2C\u4E00\u9801\u7684\u9801\u78BC", unit: "", step: 1, min: 1, max: 9999, value: paging?.startPage ?? 1, onChange: (n) => setPaging(Math.round(n)) }))] }, v.id));
                    }), multi && _jsx("p", { className: "note", children: "\u9078\u300C\u63A5\u7E8C\u4E0A\u4E00\u518A\u300D\u6642\uFF0C\u6703\u5148\u6392\u597D\u524D\u9762\u5404\u518A\u518D\u63A5\u8457\u7DE8\u9801\u78BC\uFF1B\u5207\u63DB\u5230\u67D0\u4E00\u518A\u624D\u6703\u6392\u90A3\u4E00\u518A\u3002" })] }), _jsxs("fieldset", { className: "group", children: [_jsx("legend", { className: "group-title", children: multi ? `${volumeName(project, volume)}統計` : '統計' }), r ? (_jsxs("dl", { className: "readout", children: [_jsx("dt", { children: "\u66F8\u524D" }), _jsxs("dd", { className: "num", children: [r.frontCount, " \u9801", r.frontCount ? `（i–${r.pages[r.frontCount - 1]?.folio ?? ''}）` : ''] }), _jsx("dt", { children: "\u6B63\u6587\u8207\u66F8\u5F8C" }), _jsxs("dd", { className: "num", children: [total - r.frontCount, " \u9801", total > r.frontCount ? `（${r.bodyFirst}–${r.bodyLast}）` : ''] }), _jsx("dt", { children: "\u5171\u8A08" }), _jsxs("dd", { className: "num", children: [total, " \u9801", total % 2 ? `，印刷時補成 ${even} 頁` : '', even % 16 ? `；湊滿 16 頁一帖需 ${Math.ceil(even / 16) * 16} 頁` : ''] }), _jsx("dt", { children: "\u5B57\u6578" }), _jsxs("dd", { className: "num", children: [volWords.toLocaleString('zh-Hant'), multi ? `（全書 ${words.toLocaleString('zh-Hant')}）` : ''] })] })) : _jsx("p", { className: "muted", children: "\u6392\u7248\u4E2D\u2026" }), _jsxs("div", { className: "btn-row", children: [_jsx("button", { type: "button", className: "btn btn-outline btn-sm", disabled: !r || spec.pages === even, onClick: writePages, children: spec.pages === even ? '頁數已寫入開本' : `把 ${even} 頁寫入開本` }), _jsx("button", { type: "button", className: "btn btn-quiet btn-sm", disabled: !words, onClick: writeWords, children: multi ? '本冊字數寫入版權頁' : '字數寫入版權頁' }), _jsx("button", { type: "button", className: "btn btn-quiet btn-sm", disabled: !volWords, onClick: exportMd, children: "\u4E0B\u8F09 Markdown" })] }), multi && (_jsxs(_Fragment, { children: [_jsx("p", { className: "field-label vol-stats-title", children: "\u5404\u518A\u4E00\u89BD" }), _jsxs("table", { className: "vol-stats num", children: [_jsx("thead", { children: _jsxs("tr", { children: [_jsx("th", { children: "\u518A\u6B21" }), _jsx("th", { children: "\u9801\u6578" }), _jsx("th", { children: "\u5B57\u6578" })] }) }), _jsx("tbody", { children: project.volumes.map((v, i) => (_jsxs("tr", { className: i === volume ? 'is-current' : undefined, children: [_jsx("td", { children: volumeName(project, i) }), _jsx("td", { children: ts.totals[i] ? ts.totals[i].pages : '—' }), _jsx("td", { children: (perVolume[i] ?? 0).toLocaleString('zh-Hant') })] }, v.id))) }), _jsx("tfoot", { children: _jsxs("tr", { children: [_jsx("td", { children: "\u5168\u5957" }), _jsx("td", { children: allTyped ? project.volumes.reduce((n, _, i) => n + ts.totals[i].pages, 0) : '—' }), _jsx("td", { children: words.toLocaleString('zh-Hant') })] }) })] }), _jsx("div", { className: "btn-row", children: _jsx("button", { type: "button", className: "btn btn-outline btn-sm", disabled: !words || !ts.fresh || written, onClick: writeAll, children: written ? '各冊頁數與字數已寫入' : '各冊頁數與字數全部寫入' }) }), _jsxs("p", { className: "note", children: ["\u9801\u6578\u5BEB\u5165\u5404\u518A\u958B\u672C\uFF08\u66F8\u810A\u3001\u5370\u5F35\u8DDF\u8457\u7B97\uFF09\uFF0C\u5B57\u6578\u5BEB\u5165\u5404\u518A\u7248\u6B0A\u9801\uFF0C\u5168\u66F8\u5B57\u6578\u53E6\u5B58\u4E00\u4EFD\u3002", !allTyped && '「—」是還沒排過的冊，這次只寫字數；切換到那一冊排好後再按一次。'] })] })), _jsxs("p", { className: "note", children: ["\u5BEB\u5165\u958B\u672C\u5F8C\uFF0C\u5C01\u9762\u7684\u66F8\u810A\u8A66\u7B97", spec.autoSpine ? '會自動更新書脊寬度' : '會用這個頁數；在封面「開本」開啟「自動書脊」即可自動算寬度', "\uFF0C\u7248\u6B0A\u9801\u7684\u5370\u5F35\u4E5F\u6703\u8DDF\u8457\u7B97\u3002\u76EE\u524D\u958B\u672C\u9801\u6578\uFF1A", _jsx("span", { className: "num", children: spec.pages || '未填' }), "\u3002"] })] })] }));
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
    return (_jsxs(_Fragment, { children: [_jsx("label", { className: "field-label", htmlFor: "ix-terms", children: "\u81EA\u52D5\u6A19\u8A18\u7684\u8A5E\u8868" }), _jsx("textarea", { id: "ix-terms", className: "input ix-terms", spellCheck: false, rows: 8, value: text, placeholder: '一行一個詞，例如：\n五年規劃\n孔丘、仲尼 = 孔子\n改革!農村改革\n陶淵明 → 陶潛', onChange: (e) => setText(e.target.value), onBlur: () => { if (text !== latest.current) {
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
    const en = interior.layout.template === 'western';
    const entries = groups.reduce((n, g) => n + g.entries.reduce((k, e) => k + 1 + e.subs.length, 0), 0);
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
                                        : '依首字筆畫分組（一畫、二畫…），同筆畫依瀏覽器內建的 Unicode 筆畫字序；西文條目排在最後。' }), _jsx(Segmented, { label: "\u6B04\u6578", value: ix.columns, options: [[1, '單欄'], [2, vertical ? '上下兩欄' : '雙欄']], onChange: (v) => set('columns', v) }), multi && (_jsx(Segmented, { label: "\u5206\u518A", value: ix.scope, options: [['book', '全書索引放在最後一冊'], ['volume', '每冊各附本冊索引']], onChange: (v) => set('scope', v) }))] }))] }), ix.enabled && (_jsxs(_Fragment, { children: [_jsxs("section", { className: "group", children: [_jsx("h2", { className: "group-title", children: "\u6A19\u8A18\u8A5E\u689D" }), _jsx(TermsEditor, { value: ix.terms, onCommit: onCommit }), _jsxs("p", { className: "note", children: ["\u8A5E\u8868\u88E1\u7684\u8A5E\u6703\u5728\u5168\u66F8\u6B63\u6587\u3001\u6A19\u984C\u3001\u5716\u8868\u8AAA\u660E\u8207\u6CE8\u91CB\u4E2D\u81EA\u52D5\u6A19\u8A18\uFF0C\u4E0D\u6539\u52D5\u7A3F\u4EF6\u3002\u300C\u5225\u540D = \u7D22\u5F15\u8A5E\u300D\u628A\u5225\u540D\u6B78\u5230\u540C\u4E00\u689D\uFF1B\u300C\u4E3B\u8A5E!\u5B50\u8A5E\u300D\u6392\u6210\u5B50\u689D\u76EE\uFF1B\u300C\u7532 \u2192 \u4E59\u300D\u7522\u751F\u300C\u7532", "\u3000", "\u898B\u4E59\u300D\u7684\u53C3\u898B\u689D\u76EE\uFF1B# \u958B\u982D\u70BA\u5099\u8A3B\u3002"] }), _jsxs("details", { className: "md-help", children: [_jsx("summary", { children: "\u5728\u7A3F\u4EF6\u88E1\u624B\u52D5\u6A19\u8A18" }), _jsxs("dl", { children: [_jsx("dt", { children: _jsx("code", { children: "[[\u5B54\u5B50]]" }) }), _jsx("dd", { children: "\u986F\u793A\u300C\u5B54\u5B50\u300D\uFF0C\u4E26\u5217\u5165\u7D22\u5F15" }), _jsx("dt", { children: _jsx("code", { children: "[[\u592B\u5B50|\u5B54\u5B50]]" }) }), _jsx("dd", { children: "\u986F\u793A\u300C\u592B\u5B50\u300D\uFF0C\u9801\u78BC\u8A18\u5728\u300C\u5B54\u5B50\u300D\u689D\u4E0B" }), _jsx("dt", { children: _jsx("code", { children: "[[|\u5B54\u5B50]]" }) }), _jsx("dd", { children: "\u4E0D\u986F\u793A\u6587\u5B57\uFF0C\u53EA\u5728\u9019\u4E00\u9801\u8A18\u4E00\u7B46\uFF08\u9069\u5408\u6574\u6BB5\u5728\u8B1B\u67D0\u4EBA\u6642\uFF09" }), _jsx("dt", { children: _jsx("code", { children: "[[|\u6539\u9769!\u8FB2\u6751\u6539\u9769]]" }) }), _jsx("dd", { children: "\u5B50\u689D\u76EE\uFF1A\u6392\u5728\u300C\u6539\u9769\u300D\u4E4B\u4E0B" })] }), _jsxs("p", { className: "note", children: ["\u7AE0\u7BC0\u7DE8\u8F2F\u5668\u7684\u300C\u7D22\u5F15\u300D\u6309\u9215\u6703\u628A\u9078\u53D6\u7684\u6587\u5B57\u5305\u6210 ", _jsx("code", { children: "[[ ]]" }), "\u3002"] })] })] }), _jsxs("section", { className: "group", children: [_jsxs("div", { className: "ch-head", children: [_jsx("h2", { className: "group-title", children: here ? '索引預覽' : '本冊標記' }), r && _jsxs("span", { className: "muted num ch-sum", children: [here ? `${entries} 條 · ` : '', "\u672C\u518A ", marks, " \u8655\u6A19\u8A18"] })] }), !r ? _jsx("p", { className: "muted", children: "\u6392\u7248\u4E2D\u2026" }) : !here ? (_jsxs("p", { className: "note", children: ["\u5168\u66F8\u7D22\u5F15\u6392\u5728", project.volumes[lastVolume]?.label.trim() || '最後一冊', "\uFF0C\u5207\u63DB\u5230\u90A3\u4E00\u518A\u5373\u53EF\u9810\u89BD\uFF1B\u672C\u518A\u7684\u9801\u78BC\u6703\u4E00\u8D77\u6536\u5165\u3002"] })) : groups.length === 0 ? (_jsxs("p", { className: "muted", children: ["\u9084\u6C92\u6709\u6A19\u8A18\u4EFB\u4F55\u8A5E\u3002\u5728\u4E0A\u65B9\u8A5E\u8868\u8F38\u5165\u8A5E\u8A9E\uFF0C\u6216\u5728\u7A3F\u4EF6\u88E1\u7528 ", _jsx("code", { children: "[[\u8A5E]]" }), " \u6A19\u8A18\u3002"] })) : (_jsxs(_Fragment, { children: [r.indexStart >= 0 && _jsxs("p", { className: "note num", children: ["\u7D22\u5F15\u5171 ", r.pages.length - r.indexStart, " \u9801\uFF0C\u5F9E\u7B2C ", r.pages[r.indexStart]?.folio, " \u9801\u8D77\u3002"] }), _jsx("div", { className: "ix-preview", children: groups.map((g) => (_jsxs("div", { className: "ix-group", children: [_jsx("p", { className: "ix-g", children: g.label }), g.entries.map((e) => (_jsxs("div", { children: [_jsxs("p", { className: "ix-e", children: [_jsx("span", { children: e.term }), e.hits.length > 0 && _jsx("span", { className: "num muted", dangerouslySetInnerHTML: { __html: folioList(e.hits, { en, volumeLabel: label }) } }), e.see && _jsxs("span", { className: "muted", children: [en ? 'see ' : '見', e.see] })] }), e.subs.map((sub) => (_jsxs("p", { className: "ix-e is-sub", children: [_jsx("span", { children: sub.term }), sub.hits.length > 0 && _jsx("span", { className: "num muted", dangerouslySetInnerHTML: { __html: folioList(sub.hits, { en, volumeLabel: label }) } }), sub.see && _jsxs("span", { className: "muted", children: [en ? 'see ' : '見', sub.see] })] }, sub.term)))] }, e.term)))] }, g.label))) })] })), missing.length > 0 && (_jsxs("p", { className: "note is-warn", children: ["\u8A5E\u8868\u4E2D\u6709 ", missing.length, " \u500B\u8A5E\u5728", multi ? '本冊' : '書中', "\u6C92\u6709\u51FA\u73FE\uFF1A", missing.slice(0, 12).join('、'), missing.length > 12 ? ' 等' : ''] }))] })] }))] }));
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
function Preview({ ts, layout, selected, onPick, empty }) {
    const scroller = useRef(null);
    const [spread, setSpread] = useState(true);
    const [zoom, setZoom] = useState('fit');
    const [fit, setFit] = useState(0.6);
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
    const html = useMemo(() => r?.pages.map((p, i) => pageHTML(p, i)) ?? [], [r]);
    const groups = useMemo(() => {
        const idx = html.map((_, i) => i);
        if (!spread)
            return idx.map((i) => [i]);
        const out = [[null, 0]];
        for (let i = 1; i < idx.length; i += 2)
            out.push([i, i + 1 < idx.length ? i + 1 : null]);
        return idx.length ? out : [];
    }, [html, spread]);
    // 選取章節時捲到該章第一頁
    useEffect(() => {
        if (!selected || !r)
            return;
        const start = r.chapterStart[selected];
        if (start === undefined)
            return;
        scroller.current?.querySelector(`[data-index="${start}"]`)?.closest('.pv-page')?.scrollIntoView({ block: 'start', behavior: 'smooth' });
    }, [selected, r]);
    const [jump, setJump] = useState('');
    const [jumpMiss, setJumpMiss] = useState(false);
    const goPage = () => {
        if (!r)
            return;
        const i = findPageIndex(r.pages, jump);
        setJumpMiss(i < 0);
        if (i < 0)
            return;
        const el = scroller.current?.querySelector(`[data-index="${i}"]`)?.closest('.pv-page');
        if (!el)
            return;
        el.scrollIntoView({ block: 'start', behavior: 'smooth' });
        el.classList.remove('is-flash');
        void el.offsetWidth;
        el.classList.add('is-flash');
    };
    const warnings = [...new Set(r?.warnings ?? [])];
    const step = (d) => setZoom(Math.min(2, Math.max(0.2, Math.round((z + d) * 10) / 10)));
    return (_jsxs("section", { className: "ip-preview", "aria-label": "\u7248\u9762\u9810\u89BD", children: [_jsxs("div", { className: "pv-bar", children: [_jsxs("div", { className: "pv-status", children: [ts.running && _jsx("span", { className: "pv-progress", style: { '--p': ts.progress }, "aria-hidden": "true" }), r && _jsxs("span", { className: "readout-inline num", children: [r.pages.length, " \u9801 \u00B7 ", ts.size.width, " \u00D7 ", ts.size.height, " mm"] }), warnings.length > 0 && (_jsxs("button", { type: "button", className: "check-chip is-warn pv-warn", "aria-expanded": showWarn, onClick: () => setShowWarn(!showWarn), children: [warnings.length, " \u9805\u63D0\u9192"] }))] }), _jsxs("div", { className: "canvas-tools", children: [r && r.pages.length > 1 && (_jsxs("form", { className: `pv-jump${jumpMiss ? ' is-miss' : ''}`, onSubmit: (e) => { e.preventDefault(); goPage(); }, children: [_jsx("label", { htmlFor: "pv-jump", children: "\u8DF3\u5230" }), _jsx("input", { id: "pv-jump", className: "num", value: jump, placeholder: "\u9801\u78BC", inputMode: "text", autoComplete: "off", title: "\u8F38\u5165\u9801\u9762\u4E0A\u5370\u7684\u9801\u78BC\uFF0C\u5982 12 \u6216 iii\uFF1B#12 \u8868\u793A\u7B2C 12 \u5F35", onChange: (e) => { setJump(e.target.value); setJumpMiss(false); } }), jumpMiss && _jsx("span", { className: "pv-jump-miss", role: "status", children: "\u6C92\u6709\u9019\u4E00\u9801" })] })), _jsxs("div", { className: "segmented pv-view", role: "radiogroup", "aria-label": "\u6AA2\u8996", children: [_jsx("button", { type: "button", role: "radio", "aria-checked": spread, className: "segment", onClick: () => setSpread(true), children: "\u5C0D\u9801" }), _jsx("button", { type: "button", role: "radio", "aria-checked": !spread, className: "segment", onClick: () => setSpread(false), children: "\u55AE\u9801" })] }), _jsxs("div", { className: "zoom", children: [_jsx("button", { type: "button", className: "icon-btn", "aria-label": "\u7E2E\u5C0F", onClick: () => step(-0.1), children: _jsx(Icon, { name: "minus" }) }), _jsxs("output", { className: "num", children: [Math.round(z * 100), "%"] }), _jsx("button", { type: "button", className: "icon-btn", "aria-label": "\u653E\u5927", onClick: () => step(0.1), children: _jsx(Icon, { name: "plus" }) }), _jsx("button", { type: "button", className: "btn btn-quiet btn-sm", "aria-pressed": zoom === 'fit', onClick: () => setZoom('fit'), children: "\u7B26\u5408\u5BEC\u5EA6" })] })] })] }), showWarn && warnings.length > 0 && (_jsx("ul", { className: "pv-warnings", role: "list", children: warnings.map((w) => _jsx("li", { children: w }, w)) })), _jsx("div", { className: "pv-scroll", ref: scroller, tabIndex: 0, role: "region", "aria-label": "\u66F8\u9801\u9810\u89BD", children: empty && !r?.pages.length ? (_jsx("div", { className: "pv-empty", children: _jsx("p", { children: "\u532F\u5165 Markdown \u6216\u8F09\u5165\u7BC4\u4F8B\u5167\u6587\u5F8C\uFF0C\u66F8\u9801\u6703\u6392\u5728\u9019\u88E1\u3002" }) })) : (_jsx("div", { className: bookClass(layout), lang: bookLang(layout), style: bookVars(layout, ts.size), children: _jsx("div", { className: `pv-stage${spread ? ' is-spread' : ''}${isVertical(layout) ? ' is-rtl' : ''}`, style: { zoom: z }, onClick: (e) => {
                            const id = e.target.closest('[data-chapter]')?.dataset.chapter;
                            if (id)
                                onPick(id);
                        }, children: groups.map((g, gi) => (_jsx("div", { className: "pv-spread", style: { containIntrinsicSize: `${pw * g.length}px ${ph + 40}px` }, children: g.map((i, k) => (i === null ? _jsx("div", { className: "pv-page is-void", style: { width: pw, height: ph } }, `e${k}`) : (_jsxs("div", { className: `pv-page${r.pages[i].chapter && r.pages[i].chapter === selected ? ' is-selected' : ''}`, children: [_jsx("div", { dangerouslySetInnerHTML: { __html: html[i] } }), _jsxs("span", { className: "pv-label num", children: [r.pages[i].folio, r.pages[i].kind === 'blank' ? '（空白頁）' : ''] })] }, i)))) }, gi))) }) })) })] }));
}
// ---------- 輸出 ----------
const SLUG = 12;
function PrintDialog({ project, volume, ts, layout, onClose }) {
    const ref = useRef(null);
    const [crop, setCrop] = useState(false);
    const [go, setGo] = useState(false);
    const r = ts.result;
    const size = ts.size;
    const overflow = r.pages.filter((p) => p.overflow).length;
    const fill = signatureFill(r.pages.length, project.content.colophon.sheetsPerSheet);
    useEffect(() => {
        const d = ref.current;
        if (d && !d.open)
            d.showModal();
    }, []);
    useEffect(() => {
        if (!go)
            return;
        const style = document.getElementById('page-rule');
        const w = size.width + (crop ? SLUG * 2 : 0);
        const h = size.height + (crop ? SLUG * 2 : 0);
        const before = style?.textContent ?? '';
        if (style)
            style.textContent = `@page{size:${w}mm ${h}mm;margin:0}`;
        const title = document.title;
        document.title = `${project.name || 'book'}-內文${project.volumes.length > 1 ? `-${volumeName(project, volume)}` : ''}`;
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
            void (document.fonts?.ready ?? Promise.resolve()).then(() => window.print());
        }));
        return () => window.removeEventListener('afterprint', restore);
    }, [go, crop, size, project, volume, onClose]);
    return (_jsxs(_Fragment, { children: [_jsx("dialog", { ref: ref, className: "dialog", "aria-labelledby": "ip-print-title", onClose: () => { if (!go)
                    onClose(); }, children: _jsxs("form", { method: "dialog", className: "dialog-body", onSubmit: (e) => e.preventDefault(), children: [_jsx("h2", { id: "ip-print-title", children: "\u8F38\u51FA\u5167\u6587 PDF" }), _jsxs("div", { className: "mode-list", role: "radiogroup", "aria-label": "\u8F38\u51FA\u7248\u672C", children: [_jsxs("button", { type: "button", role: "radio", "aria-checked": !crop, className: "mode", onClick: () => setCrop(false), children: [_jsx("span", { className: "mode-name", children: "\u6210\u54C1\u5C3A\u5BF8" }), _jsxs("span", { className: "mode-detail", children: [size.width, " \u00D7 ", size.height, " mm\uFF0C\u6BCF\u9801\u4E00\u5F35\uFF0C\u4EA4\u5370\u5EE0\u6216\u505A\u96FB\u5B50\u66F8"] })] }), _jsxs("button", { type: "button", role: "radio", "aria-checked": crop, className: "mode", onClick: () => setCrop(true), children: [_jsx("span", { className: "mode-name", children: "\u52A0\u88C1\u5207\u7DDA" }), _jsxs("span", { className: "mode-detail", children: ["\u56DB\u5468\u5404\u7559 ", SLUG, " mm \u4E26\u756B\u4E0A\u88C1\u5207\u7DDA\uFF0C\u65B9\u4FBF\u6838\u5C0D\u8207\u624B\u5DE5\u88C1\u5207"] })] })] }), _jsxs("dl", { className: "readout", children: [_jsx("dt", { children: "\u7BC4\u570D" }), _jsxs("dd", { children: [project.volumes.length > 1 ? volumeName(project, volume) : '全書', "\uFF0C\u5171 ", _jsx("span", { className: "num", children: r.pages.length }), " \u9801"] }), _jsx("dt", { children: "\u9801\u78BC" }), _jsxs("dd", { className: "num", children: ["\u66F8\u524D ", r.frontCount, " \u9801\uFF0C\u6B63\u6587 ", r.bodyFirst, "\u2013", r.bodyLast] }), _jsx("dt", { children: "\u5370\u5237\u5E16\u6578" }), _jsx("dd", { children: fill.blanks ? `每帖 ${fill.signature} 頁，${fill.signatures} 帖還差 ${fill.blanks} 頁，印廠會補空白頁；可加內封、廣告頁或微調版心湊齊` : `每帖 ${fill.signature} 頁，剛好 ${fill.signatures} 帖` })] }), overflow > 0 && _jsxs("p", { className: "dialog-alert", role: "alert", children: ["\u6709 ", overflow, " \u9801\u5167\u5BB9\u8D85\u51FA\u7248\u5FC3\uFF08\u9810\u89BD\u4E2D\u4EE5\u7D05\u6846\u6A19\u793A\uFF09\uFF0C\u5EFA\u8B70\u5148\u8ABF\u6574\u5716\u7247\u5BEC\u5EA6\u6216\u62C6\u958B\u8868\u683C\u3002"] }), _jsx("p", { className: "note", children: "\u5217\u5370\u8996\u7A97\u8ACB\u9078\u300C\u53E6\u5B58\u70BA PDF\u300D\uFF0C\u7E2E\u653E 100%\uFF0C\u95DC\u9589\u9801\u9996\u9801\u5C3E\u4E26\u958B\u555F\u80CC\u666F\u5716\u5F62\u3002\u9801\u9762\u5C3A\u5BF8\u5DF2\u7531\u6A94\u6848\u6307\u5B9A\u3002" }), _jsxs("div", { className: "dialog-actions", children: [_jsx("button", { type: "button", className: "btn btn-quiet", onClick: () => ref.current?.close(), children: "\u53D6\u6D88" }), _jsx("button", { type: "button", className: "btn btn-primary", disabled: !ts.fresh, onClick: () => setGo(true), children: ts.fresh ? '列印為 PDF' : '排版中…' })] }), _jsx(PdfFinish, { filename: `${project.name || 'book'}-內文${project.volumes.length > 1 ? `-${volumeName(project, volume)}` : ''}_交印.pdf`, options: {
                                targets: [{ trimWidth: size.width, trimHeight: size.height, bleed: 0, insets: [0, SLUG], label: '內文' }],
                                title: fullTitle(project.content) || project.name,
                                author: authorNames(project.content).join('、'),
                                subject: project.content.subtitle,
                                keywords: project.content.keywords,
                                outline: r.toc.filter((e) => e.level <= 2).map((e) => ({ title: `${e.num ? `${e.num}\u3000` : ''}${e.text}`, page: e.page, level: e.level })),
                            } }), _jsx(EpubExport, { project: project, volume: volume })] }) }), go && _jsx(InteriorPrint, { result: r, layout: layout, size: size, crop: crop })] }));
}
function InteriorPrint({ result, layout, size, crop }) {
    const host = document.getElementById('print-root');
    if (!host)
        return null;
    const pages = result.pages.map((p, i) => pageHTML(p, i));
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
        : pages.join('');
    return createPortal(_jsx("div", { className: bookClass(layout), lang: bookLang(layout), style: bookVars(layout, size), dangerouslySetInnerHTML: { __html: body } }), host);
}
