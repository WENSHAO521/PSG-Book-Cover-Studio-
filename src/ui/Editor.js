import { jsx as _jsx, jsxs as _jsxs, Fragment as _Fragment } from "react/jsx-runtime";
import { settleFontLoads } from '../core/fontLoader';
import { DialogHeader } from './DialogHeader';
import { memo, useEffect, useMemo, useRef, useState } from 'react';
import { createPortal, flushSync } from 'react-dom';
import { flushContinuousInputs } from './continuousInputs';
import { flaps, geometry } from '../core/geometry';
import { authorNames, bookOf, fullTitle, volumeName } from '../core/project';
import { Sheet } from '../template/Sheet';
import { fileTitle, MODE_LABEL, pageRules } from '../template/output';
import { Canvas } from './Canvas';
import { sameThumbBook } from './Thumbs';
import { COVER_SECTIONS, fieldRoute, navigate, projectRoute, routeHref, takeAction } from './route';
import { ProjectHeader } from './Shell';
import { PanelResizer } from './PanelResizer';
import { SECTION_LABEL, SectionPanel, sectionOf } from './Sections';
import { ImageExport } from './ImageExport';
import { ColophonSheet } from './ColophonStudio';
import { specSheet } from '../core/specsheet';
import { download } from './download';
import { PdfFinish } from './PdfFinish';
import { Fold } from './Fold';
import { CmykExport } from './CmykExport';
import { hardcoverOf } from '../core/hardcover';
import { plateLabel, usedProcesses } from '../template/finishes';
import { downloadProject } from './SaveStatus';
import { useEditor } from './store';
import { useLayoutPrefs } from './layoutPrefs';
import { usePreflight, useVolumeSummaries } from './usePreflight';
export function CoverWorkbench({ project, section }) {
    const select = useEditor((s) => s.select);
    const outputMode = useEditor((s) => s.outputMode);
    const volume = useEditor((s) => s.volume);
    const book = bookOf(project, volume);
    const pre = usePreflight(project, outputMode, book.volumeIndex);
    const summaries = useVolumeSummaries(project, outputMode);
    const [exporting, setExporting] = useState(false);
    const checkOpen = useLayoutPrefs((s) => s.coverCheckOpen);
    const toggleCheck = useLayoutPrefs((s) => s.toggleCoverCheck);
    // 瀏覽器直接列印與交付按鈕皆必須先提交尚在預覽的最後值。
    useEffect(() => {
        const before = () => flushSync(() => flushContinuousInputs());
        window.addEventListener('beforeprint', before);
        return () => window.removeEventListener('beforeprint', before);
    }, []);
    const openExport = () => {
        flushContinuousInputs();
        // 上次選了「全部分冊」且冊數沒變就沿用，否則預設只輸出目前這一冊
        const { printVolumes, setPrintVolumes } = useEditor.getState();
        const all = project.volumes.length > 1 && printVolumes.length === project.volumes.length;
        if (!all)
            setPrintVolumes([book.volumeIndex]);
        setExporting(true);
    };
    const go = (s) => navigate(projectRoute(project.id, 'cover', s), true);
    // 從出版交付中心過來時直接打開輸出視窗
    useEffect(() => {
        if (takeAction('cover-export'))
            openExport();
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, []);
    const pick = (field) => {
        select(field);
        // 分冊、開本、版權頁與全套書號在出版資訊
        const target = field.startsWith('set.') ? 'set' : sectionOf(field, flaps(book.spec).back > 0);
        if (target === section)
            return;
        if (COVER_SECTIONS.includes(target))
            go(target);
        else
            navigate(fieldRoute(project.id, target));
    };
    // 專業編輯的「編輯文字內容」：跳到對應的書稿欄位
    const pickRef = useRef(pick);
    pickRef.current = pick;
    useEffect(() => {
        const f = (e) => pickRef.current(e.detail);
        addEventListener('cover:pick-field', f);
        return () => removeEventListener('cover:pick-field', f);
    }, []);
    return (_jsxs("div", { className: `workbench cover-bench${checkOpen ? '' : ' is-check-collapsed'}`, children: [_jsx(TopBar, { project: project, errors: pre.errors, warnings: pre.warnings, onExport: openExport, checkOpen: checkOpen, onToggleCheck: toggleCheck }), _jsxs("aside", { className: "panel panel-edit", "aria-label": "\u7DE8\u8F2F", children: [_jsx(PanelResizer, {}), _jsx("nav", { className: "tabs", "aria-label": "\u7DE8\u8F2F\u5206\u9801", children: COVER_SECTIONS.map((s) => (_jsx("a", { className: "tab", href: routeHref(projectRoute(project.id, 'cover', s)), "aria-current": s === section ? 'page' : undefined, onClick: (e) => { e.preventDefault(); go(s); }, children: SECTION_LABEL[s] }, s))) }), _jsx("div", { className: "panel-scroll", children: _jsx(SectionPanel, { project: project, book: book, section: section }) })] }), _jsx(Canvas, { book: book, onPick: pick, onPickElement: () => { if (section !== 'style')
                    go('style'); } }), _jsx("aside", { id: "cover-preflight-panel", className: "panel panel-check", "aria-label": "\u5370\u524D\u6AA2\u67E5", hidden: !checkOpen, children: _jsx(Preflight, { project: project, book: book, findings: pre.findings, errors: pre.errors, warnings: pre.warnings, summaries: summaries, onPick: pick }) }), exporting && _jsx(ExportDialog, { project: project, onClose: () => setExporting(false) }), _jsx(PrintRoot, { project: project, mode: outputMode })] }));
}
function TopBar({ project, errors, warnings, onExport, checkOpen, onToggleCheck }) {
    const focus = useLayoutPrefs((s) => s.focus);
    return (_jsxs(ProjectHeader, { project: project, title: "\u5C01\u9762\u8A2D\u8A08", children: [_jsxs("button", { type: "button", className: `check-chip check-toggle${errors ? ' is-error' : warnings ? ' is-warn' : ''}`, "aria-expanded": checkOpen && !focus, disabled: focus, "aria-controls": "cover-preflight-panel", "aria-label": "\u5207\u63DB\u5370\u524D\u6AA2\u67E5\u9762\u677F", title: checkOpen ? '收起印前檢查' : '展開印前檢查', onClick: onToggleCheck, children: [errors ? `${errors} 項需修正` : warnings ? `${warnings} 項提醒` : '印前檢查通過', _jsx("span", { "aria-hidden": "true", children: checkOpen ? '▴' : '▾' })] }), _jsx("button", { type: "button", className: "btn btn-primary", onClick: onExport, children: "\u8F38\u51FA" })] }));
}
const SEVERITY_LABEL = { error: '需修正', warning: '提醒', pass: '通過' };
function Preflight({ project, book, findings, errors, warnings, summaries, onPick }) {
    const setVolume = useEditor((s) => s.setVolume);
    const open = findings.filter((f) => f.severity !== 'pass');
    const passed = findings.filter((f) => f.severity === 'pass');
    const multi = project.volumes.length > 1;
    return (_jsxs(_Fragment, { children: [_jsxs("div", { className: "check-head", children: [_jsx("h2", { children: "\u5370\u524D\u6AA2\u67E5" }), _jsxs("p", { className: "check-sum", children: [multi ? `${volumeName(project, book.volumeIndex)}：` : '', errors || warnings ? _jsxs("span", { className: "num", children: [errors, " \u9805\u9700\u4FEE\u6B63\uFF0C", warnings, " \u9805\u63D0\u9192"] }) : '沒有待處理的項目'] })] }), open.length > 0 && (_jsx("ul", { className: "check-list", children: open.map((f) => _jsx(CheckItem, { f: f, onPick: onPick }, f.id)) })), passed.length > 0 && (_jsxs("details", { className: "check-passed", children: [_jsxs("summary", { children: ["\u5DF2\u901A\u904E ", _jsx("span", { className: "num", children: passed.length }), " \u9805"] }), _jsx("ul", { className: "check-list", children: passed.map((f) => _jsx(CheckItem, { f: f, onPick: onPick }, f.id)) })] })), multi && (_jsxs("section", { className: "vol-summary", "aria-labelledby": "vol-summary-title", children: [_jsx("h3", { id: "vol-summary-title", children: "\u5404\u5206\u518A" }), _jsx("ul", { children: project.volumes.map((v, i) => {
                            const s = summaries[i] ?? { errors: 0, warnings: 0 };
                            const current = i === book.volumeIndex;
                            return (_jsx("li", { children: _jsxs("button", { type: "button", className: "vol-row", "aria-current": current ? 'true' : undefined, onClick: () => setVolume(i), children: [_jsx("span", { className: "vol-row-name", children: volumeName(project, i) }), _jsx("span", { className: `vol-row-state${s.errors ? ' is-error' : s.warnings ? ' is-warn' : ''}`, children: s.errors ? `${s.errors} 項需修正` : s.warnings ? `${s.warnings} 項提醒` : '通過' })] }) }, v.id));
                        }) }), _jsx("p", { className: "note", children: "\u5176\u4ED6\u5206\u518A\u53EA\u5217\u51FA\u8CC7\u6599\u6AA2\u67E5\uFF1B\u6587\u5B57\u662F\u5426\u6392\u5F97\u4E0B\uFF0C\u5207\u63DB\u5230\u8A72\u518A\u5F8C\u624D\u6703\u6AA2\u67E5\u3002" })] })), _jsx("p", { className: "note check-foot", children: "\u4E00\u822C\u8F38\u51FA\u70BA RGB \u5411\u91CF PDF\uFF0C\u53EF\u52A0\u5165\u88C1\u5207\u6846\u8207\u51FA\u8840\u6846\uFF1B\u53E6\u6709 ICC CMYK \u9EDE\u9663 PDF/X-1a \u7D50\u69CB\u8F38\u51FA\u3002\u8ACB\u4F9D\u5370\u5EE0\u8981\u6C42\u9032\u884C\u5C08\u696D\u9810\u6AA2\u3002" })] }));
}
function CheckItem({ f, onPick }) {
    return (_jsxs("li", { className: `check check-${f.severity}`, children: [_jsx("span", { className: "check-badge", children: SEVERITY_LABEL[f.severity] }), _jsxs("div", { className: "check-body", children: [f.field ? (_jsx("button", { type: "button", className: "check-title link-btn", onClick: () => onPick(f.field), children: f.title })) : (_jsx("p", { className: "check-title", children: f.title })), _jsx("p", { className: "check-detail", children: f.detail })] })] }));
}
const MODE_DETAIL = {
    print: '含出血，交印刷廠製版',
    proof: '含出血、裁切線、折線與安全區，給作者與編輯核對',
    digital: '淨尺寸，不含出血，給網站或電子書',
};
function ExportDialog({ project, onClose }) {
    const ref = useRef(null);
    const mode = useEditor((s) => s.outputMode);
    const setMode = useEditor((s) => s.setOutputMode);
    const volume = useEditor((s) => s.volume);
    const printVolumes = useEditor((s) => s.printVolumes);
    const setPrintVolumes = useEditor((s) => s.setPrintVolumes);
    const printPart = useEditor((s) => s.printPart);
    const setPrintPart = useEditor((s) => s.setPrintPart);
    const printPlate = useEditor((s) => s.printPlate);
    const setPrintPlate = useEditor((s) => s.setPrintPlate);
    const processes = usedProcesses(project.style);
    const plate = mode !== 'digital' && printPlate && (printPlate === 'dieline' || processes.includes(printPlate)) ? printPlate : null;
    const pre = usePreflight(project, mode, volume);
    const summaries = useVolumeSummaries(project, mode);
    const multi = project.volumes.length > 1;
    const all = project.volumes.map((_, i) => i);
    const scope = multi && printVolumes.length === project.volumes.length ? 'all' : 'one';
    const targets = scope === 'all' ? all : [volume];
    const errors = targets.reduce((n, i) => n + (i === volume ? pre.errors : (summaries[i]?.errors ?? 0)), 0);
    const warnings = targets.reduce((n, i) => n + (i === volume ? pre.warnings : (summaries[i]?.warnings ?? 0)), 0);
    const checking = mode !== 'digital' && pre.pending;
    const blocked = mode !== 'digital' && errors > 0;
    // 精裝：有勒口的是護封，另可輸出書殼；無勒口精裝只有書殼
    const hardcover = targets.some((i) => hardcoverOf(project.volumes[i].spec));
    const withJacket = targets.some((i) => hardcoverOf(project.volumes[i].spec) && project.volumes[i].spec.binding === 'flapped');
    const part = withJacket ? printPart : undefined;
    const sizes = [...new Set(targets.map((i) => { const g = geometry(bookOf(project, i, part).spec, mode); return `${g.page.width} × ${g.page.height}`; }))];
    useEffect(() => {
        const d = ref.current;
        if (d && !d.open)
            d.showModal();
    }, []);
    const print = () => {
        setPrintVolumes(targets);
        const title = document.title;
        document.title = fileTitle(project, mode, targets, part, plate);
        const restore = () => {
            document.title = title;
            window.removeEventListener('afterprint', restore);
        };
        window.addEventListener('afterprint', restore);
        ref.current?.close();
        // 等所有字型切片下載完再列印，避免 PDF 裡出現代替字型
        requestAnimationFrame(() => requestAnimationFrame(() => { void settleFontLoads().then(() => document.fonts?.ready).then(() => window.print()); }));
    };
    return (_jsx("dialog", { ref: ref, className: "dialog", "aria-labelledby": "export-title", onClose: onClose, children: _jsxs("form", { method: "dialog", className: "dialog-body", onSubmit: (e) => e.preventDefault(), children: [_jsx(DialogHeader, { id: "export-title", title: "\u8F38\u51FA", closeLabel: "\u95DC\u9589\u8F38\u51FA", onClose: () => ref.current?.close() }), _jsx("h3", { className: "group-title export-step", children: mode === 'digital' ? '選版本，列印為 PDF' : '第一步：選版本，列印為 PDF' }), _jsx("div", { className: "mode-list", role: "radiogroup", "aria-label": "\u8F38\u51FA\u7248\u672C", children: Object.keys(MODE_LABEL).map((m) => (_jsxs("button", { type: "button", role: "radio", "aria-checked": mode === m, className: "mode", onClick: () => setMode(m), children: [_jsx("span", { className: "mode-name", children: MODE_LABEL[m] }), _jsx("span", { className: "mode-detail", children: MODE_DETAIL[m] })] }, m))) }), withJacket && (_jsxs("div", { className: "segmented", role: "radiogroup", "aria-label": "\u7CBE\u88DD\u8F38\u51FA", children: [_jsx("button", { type: "button", role: "radio", "aria-checked": printPart === 'jacket', className: "segment", onClick: () => setPrintPart('jacket'), children: "\u8B77\u5C01\uFF08\u5E36\u52D2\u53E3\uFF09" }), _jsx("button", { type: "button", role: "radio", "aria-checked": printPart === 'case', className: "segment", onClick: () => setPrintPart('case'), children: "\u66F8\u6BBC\uFF08\u5305\u908A\u3001\u66F8\u69FD\uFF09" })] })), mode !== 'digital' && (_jsxs("div", { className: "segmented segmented-wrap", role: "radiogroup", "aria-label": "\u5370\u5237\u5167\u5BB9", children: [_jsx("button", { type: "button", role: "radio", "aria-checked": !plate, className: "segment", onClick: () => setPrintPlate(null), children: "\u5F69\u8272\u5370\u5237" }), processes.map((p) => (_jsx("button", { type: "button", role: "radio", "aria-checked": plate === p, className: "segment", onClick: () => setPrintPlate(p), children: plateLabel(p) }, p))), _jsx("button", { type: "button", role: "radio", "aria-checked": plate === 'dieline', className: "segment", onClick: () => setPrintPlate('dieline'), children: "\u5200\u6A21\u7248" })] })), plate && mode !== 'digital' && (_jsx("p", { className: "note", children: plate === 'dieline' ? '刀模與加工參考版：只有裁切線、出血線、折線（精裝另有書槽），與封面同尺寸，給印廠核對。' : `${plateLabel(plate)}：要加工的元素印成 100% 黑，其餘留白，尺寸與位置和彩色版完全相同。CMYK 輸出時只用黑版。` })), hardcover && !withJacket && _jsx("p", { className: "note", children: "\u7CBE\u88DD\u7121\u8B77\u5C01\uFF1A\u8F38\u51FA\u7684\u662F\u66F8\u6BBC\uFF0C\u56DB\u5468\u51FA\u8840\u70BA\u5305\u908A\u5BEC\uFF0C\u6821\u6A23\u7248\u53E6\u6A19\u51FA\u66F8\u69FD\u3002" }), multi && (_jsxs("div", { className: "segmented", role: "radiogroup", "aria-label": "\u8F38\u51FA\u7BC4\u570D", children: [_jsxs("button", { type: "button", role: "radio", "aria-checked": scope === 'one', className: "segment", onClick: () => setPrintVolumes([volume]), children: ["\u53EA\u8F38\u51FA", volumeName(project, volume)] }), _jsxs("button", { type: "button", role: "radio", "aria-checked": scope === 'all', className: "segment", onClick: () => setPrintVolumes(all), children: ["\u5168\u90E8 ", project.volumes.length, " \u518A\uFF0C\u5408\u6210\u4E00\u500B PDF"] })] })), _jsxs("dl", { className: "readout", children: [_jsx("dt", { children: "\u9801\u9762\u5C3A\u5BF8" }), _jsxs("dd", { className: "num", children: [sizes.join('、'), " mm\uFF0C", targets.length > 1 ? `共 ${targets.length} 頁，每冊一頁` : '單頁'] }), _jsx("dt", { children: "\u5370\u524D\u6AA2\u67E5" }), _jsxs("dd", { children: [errors ? `${errors} 項需修正` : '沒有需修正的項目', warnings ? `，${warnings} 項提醒` : ''] })] }), blocked && _jsxs("p", { className: "dialog-alert", role: "alert", children: ["\u5370\u5237\u7248\u8207\u6821\u6A23\u7248\u9700\u8981\u5148\u4FEE\u6B63\u5370\u524D\u6AA2\u67E5\u7684\u554F\u984C", scope === 'all' ? '（看右側「各分冊」）' : '', "\u3002\u96FB\u5B50\u7248\u4E0D\u53D7\u9650\u5236\u3002"] }), _jsxs("p", { className: "note", children: ["\u5217\u5370\u8996\u7A97\u8ACB\u9078\u300C\u53E6\u5B58\u70BA PDF\u300D\uFF0C\u7E2E\u653E 100%\uFF0C\u95DC\u9589\u9801\u9996\u9801\u5C3E\u4E26\u958B\u555F\u80CC\u666F\u5716\u5F62\u3002\u9801\u9762\u5C3A\u5BF8\u5DF2\u7531\u6A94\u6848\u6307\u5B9A", targets.length > 1 ? '，各冊開本不同時每頁尺寸也會不同' : '', "\u3002"] }), _jsxs("div", { className: "dialog-actions", children: [_jsx("button", { type: "button", className: "btn btn-quiet", onClick: () => ref.current?.close(), children: "\u53D6\u6D88" }), _jsx("button", { type: "button", className: "btn btn-primary", disabled: blocked || checking, onClick: print, children: checking ? '檢查中' : '列印為 PDF' })] }), mode !== 'digital' && (_jsx(PdfFinish, { filename: `${fileTitle(project, mode, targets, part, plate)}_交印.pdf`, options: {
                        targets: targets.map((i) => { const g = geometry(bookOf(project, i, part).spec, mode); return { trimWidth: g.trim.width, trimHeight: g.trim.height, bleed: g.bleed, insets: [g.offset], label: `${volumeName(project, i)}${part === 'case' ? '書殼' : '封面'}` }; }),
                        title: `${fullTitle(project.content) || project.name}（封面）`,
                        author: authorNames(project.content).join('、'),
                        subject: project.content.subtitle,
                        keywords: project.content.keywords,
                    } })), mode === 'print' && (_jsx(Fold, { id: "export.cmyk", title: "\u9032\u968E\uFF1A\u9EDE\u9663 CMYK \u4EA4\u5370 PDF", children: _jsx(CmykExport, { project: project, volumes: targets, part: part, plate: plate, blocked: blocked || checking }) })), _jsxs(Fold, { id: "export.more", title: "\u5176\u4ED6\u6A94\u6848\uFF1A\u9810\u89BD\u5716\u7247\u3001\u5370\u88FD\u898F\u683C\u55AE\u3001\u5C08\u6848\u6A94", children: [_jsxs("div", { className: "btn-row", children: [_jsx("button", { type: "button", className: "btn btn-outline btn-sm", onClick: () => download(`${fullTitle(project.content) || project.name}_印製規格單.txt`, specSheet(project), 'text/plain'), children: "\u5370\u88FD\u898F\u683C\u55AE" }), _jsx("button", { type: "button", className: "btn btn-outline btn-sm", onClick: () => downloadProject(project), children: "\u4E0B\u8F09\u5C08\u6848\u6A94" })] }), _jsx(ImageExport, { project: project, volume: volume })] })] }) }));
}
/** 列印時輸出選定分冊的印張，每冊一頁；螢幕上隱藏。 */
// 保留原生列印與自動 PDF 取證路徑，不延遲真正的輸出資料。
const PrintSheet = memo(Sheet, (a, b) => a.mode === b.mode && a.page === b.page && a.plate === b.plate && sameThumbBook(a.book, b.book));
function PrintRoot({ project, mode }) {
    const host = document.getElementById('print-root');
    const volume = useEditor((s) => s.volume);
    const chosen = useEditor((s) => s.printVolumes);
    const count = project.volumes.length;
    const volumes = useMemo(() => (chosen.length > 1 ? chosen.filter((i) => i < count) : [volume]), [chosen, count, volume]);
    const kind = useEditor((s) => s.printKind);
    const printPart = useEditor((s) => s.printPart);
    const printPlate = useEditor((s) => s.printPlate);
    useEffect(() => {
        const style = document.getElementById('page-rule');
        if (!style)
            return;
        if (kind === 'colophon') {
            const spec = bookOf(project, volume).block;
            style.textContent = `@page colophon{size:${spec.trimWidth}mm ${spec.trimHeight}mm;margin:0}`;
        }
        else {
            const rules = pageRules(project, mode, volumes, printPart);
            if (style.textContent !== rules)
                style.textContent = rules;
        }
    }, [project, mode, volumes, kind, volume, printPart]);
    if (!host)
        return null;
    if (kind === 'colophon')
        return createPortal(_jsx(ColophonSheet, { project: project, volume: volume }), host);
    return createPortal(volumes.map((i) => _jsx(PrintSheet, { book: bookOf(project, i, printPart), mode: mode, page: `vol${i}`, plate: mode !== 'digital' && printPlate && (printPlate === 'dieline' || usedProcesses(project.style).includes(printPlate)) ? printPlate : undefined }, i)), host);
}
