import { jsx as _jsx, jsxs as _jsxs } from "react/jsx-runtime";
import { bibCsv, onix } from '../core/metadata';
import { bookOf, fullTitle, volumeName } from '../core/project';
import { download } from './download';
import { downloadProject } from './SaveStatus';
import { navigate, projectRoute, requestAction } from './route';
import { ProjectHeader } from './Shell';
import { LEVEL_LABEL, levelOf, useQuality } from './Quality';
import { routeHref } from './route';
import { useTypesetPages } from './usePreflight';
import { useEditor } from './store';
import { writeVolumePages } from './pageSync';
import { PrintPackage } from './PrintPackage';
import { BookPreview } from './BookPreview';
import { useState } from 'react';
/** 交付物各自的輸出流程沒有改動，這裡把入口集中，並列出每冊的印刷規格。 */
const OUTPUTS = [
    {
        areas: ['cover-'],
        name: '封面',
        what: '封面印刷 PDF（含出血與裁切標記）、校樣、電子版、精裝書殼與護封、燙金／燙銀／UV／擊凸等特殊工藝版、CMYK 轉換、預覽圖片、印製規格單',
        open: { ws: 'cover', action: 'cover-export', label: '開啟封面輸出' },
    },
    {
        areas: ['interior-', 'interior-pages-'],
        name: '正文',
        what: '正文印刷 PDF、校樣、電子版 PDF（含書籤）、EPUB 3',
        open: { ws: 'layout', panel: 'design', action: 'interior-print', label: '開啟正文輸出' },
    },
    {
        areas: [],
        name: '版權頁',
        what: '單獨列印的版權頁 PDF（與封面、正文共用同一份資料）',
        open: { ws: 'info', panel: 'colophon', action: 'colophon-print', label: '列印版權頁' },
    },
];
const BINDING_LABEL = { flapped: '平裝帶勒口', paperback: '平裝' };
export function DeliverWorkspace({ project }) {
    const title = (fullTitle(project.content) || project.name).replace(/[\\/:*?"<>|]/g, '_');
    const q = useQuality(project);
    const typeset = useTypesetPages(project.id);
    const edit = useEditor((s) => s.edit);
    const [previewing, setPreviewing] = useState(false);
    const [previewVolume, setPreviewVolume] = useState(0);
    const status = (o) => {
        const hit = q.areas.filter((a) => o.areas.some((p) => a.id.startsWith(p)));
        if (!hit.length)
            return null;
        const e = hit.reduce((n, a) => n + a.errors, 0);
        const w = hit.reduce((n, a) => n + a.warnings, 0);
        return e || w ? levelOf(e, w) : hit.some((a) => a.level === 'not-run') ? 'not-run' : levelOf(e, w);
    };
    const go = (o) => {
        requestAction(o.action);
        navigate(projectRoute(project.id, o.ws, o.panel));
    };
    return (_jsxs("div", { className: "setpage", children: [_jsx(ProjectHeader, { project: project, title: "\u51FA\u7248\u4EA4\u4ED8" }), _jsxs("main", { className: "set-main deliver", children: [_jsxs("header", { className: "set-head", children: [_jsx("h1", { children: "\u51FA\u7248\u4EA4\u4ED8" }), _jsx("p", { className: "note", children: "\u4EA4\u7D66\u5370\u5EE0\u3001\u767C\u884C\u901A\u8DEF\u8207\u96FB\u5B50\u66F8\u5E73\u53F0\u7684\u6A94\u6848\u90FD\u5F9E\u9019\u88E1\u958B\u59CB\u3002\u5404\u9805\u8F38\u51FA\u524D\u4ECD\u6703\u986F\u793A\u8A72\u9805\u7684\u6AA2\u67E5\u7D50\u679C\u8207\u8272\u5F69\u9650\u5236\uFF1B\u4E00\u822C PDF \u70BA RGB\uFF1B\u5C01\u9762\u53E6\u652F\u63F4 ICC CMYK \u9EDE\u9663 PDF/X-1a \u7D50\u69CB\u8F38\u51FA\u3002\u6B63\u5F0F\u4EA4\u5370\u524D\u8ACB\u4F9D\u5370\u5EE0\u898F\u683C\u5B8C\u6210\u5C08\u696D\u9810\u6AA2\u3002" })] }), _jsxs("section", { className: `q-banner q-${q.errors || q.warnings ? levelOf(q.errors, q.warnings) : q.notRun ? 'not-run' : 'pass'}`, "aria-label": "\u4EA4\u4ED8\u524D\u6AA2\u67E5", children: [_jsxs("p", { children: [_jsx("strong", { children: "\u4EA4\u4ED8\u524D\u6AA2\u67E5\uFF1A" }), q.errors ? `${q.errors} 項需修正，輸出前要先處理` : q.warnings ? `沒有需修正的項目，${q.warnings} 項提醒` : '沒有需修正或提醒的項目', q.notRun ? `；${q.notRun} 項還沒檢查（正文要先排版）` : '', "\u3002"] }), _jsx("a", { className: "btn btn-outline btn-sm", href: routeHref(projectRoute(project.id, 'check', 'overview')), children: "\u958B\u555F\u54C1\u8CEA\u6AA2\u67E5" })] }), _jsxs("section", { className: "deliver-group", "aria-labelledby": "dl-spec", children: [_jsx("h2", { id: "dl-spec", className: "group-title", children: "\u5370\u5237\u898F\u683C" }), _jsx("div", { className: "table-scroll", children: _jsxs("table", { className: "deliver-table", children: [_jsx("thead", { children: _jsxs("tr", { children: [_jsx("th", { scope: "col", children: "\u5206\u518A" }), _jsx("th", { scope: "col", children: "\u6210\u54C1\u5C3A\u5BF8" }), _jsx("th", { scope: "col", children: "\u88DD\u5E40" }), _jsx("th", { scope: "col", children: "\u9801\u6578" }), _jsx("th", { scope: "col", children: "\u66F8\u810A" }), _jsx("th", { scope: "col", children: "ISBN" }), _jsx("th", { scope: "col", children: "\u5B9A\u50F9" })] }) }), _jsx("tbody", { children: project.volumes.map((v, i) => {
                                                const b = bookOf(project, i);
                                                return (_jsxs("tr", { children: [_jsx("th", { scope: "row", children: project.volumes.length > 1 ? volumeName(project, i) : '本書' }), _jsxs("td", { className: "num", children: [b.block.trimWidth, " \u00D7 ", b.block.trimHeight, " mm"] }), _jsx("td", { children: b.block.hardcover?.enabled ? '精裝' : BINDING_LABEL[b.block.binding] ?? b.block.binding }), _jsxs("td", { className: "num", children: [b.block.pages || _jsx("span", { className: "muted", children: "\u672A\u586B" }), (() => {
                                                                    const t = typeset[v.id];
                                                                    const even = t ? t + (t % 2) : 0;
                                                                    if (!even || even === v.spec.pages)
                                                                        return null;
                                                                    return (_jsxs("span", { className: "deliver-sync", children: [_jsxs("span", { className: "q-warn-text", children: [v.spec.pagesManual ? '手動填寫，' : '', "\u6B63\u6587\u6392\u51FA ", even, " \u9801"] }), _jsx("button", { type: "button", className: "btn btn-quiet btn-sm", onClick: () => writeVolumePages(edit, i, even), children: "\u6539\u7528\u6392\u7248\u9801\u6578" })] }));
                                                                })()] }), _jsxs("td", { className: "num", children: [b.block.spine, " mm"] }), _jsx("td", { className: "num", children: b.isbn || _jsx("span", { className: "muted", children: "\u672A\u586B" }) }), _jsx("td", { className: "num", children: b.price || _jsx("span", { className: "muted", children: "\u672A\u586B" }) })] }, v.id));
                                            }) })] }) })] }), _jsxs("section", { className: "deliver-group", "aria-labelledby": "dl-print", children: [_jsx("h2", { id: "dl-print", className: "group-title", children: "\u5370\u5237\u8207\u96FB\u5B50\u51FA\u7248" }), _jsx("ul", { className: "deliver-list", children: OUTPUTS.map((o) => (_jsxs("li", { className: "deliver-row", children: [_jsxs("div", { children: [_jsxs("h3", { children: [o.name, (() => { const s = status(o); return s && _jsx("span", { className: `check-badge q-${s}`, children: LEVEL_LABEL[s] }); })()] }), _jsx("p", { className: "note", children: o.what })] }), _jsx("button", { type: "button", className: "btn btn-outline", onClick: () => go(o.open), children: o.open.label })] }, o.name))) })] }), _jsxs("section", { className: "deliver-group", "aria-labelledby": "dl-preview", children: [_jsx("h2", { id: "dl-preview", className: "group-title", children: "\u6574\u66F8\u9810\u89BD" }), _jsxs("div", { className: "deliver-row", children: [_jsx("p", { className: "note", children: "\u5F9E\u5C01\u9762\u3001\u6249\u9801\u3001\u7248\u6B0A\u9801\u3001\u76EE\u9304\u4E00\u8DEF\u7FFB\u5230\u6B63\u6587\u8207\u5C01\u5E95\uFF0C\u78BA\u8A8D\u5C01\u9762\u6BCD\u7248\u548C\u6B63\u6587\u6A21\u677F\u642D\u4E0D\u642D\u3002" }), _jsxs("div", { className: "btn-row", children: [project.volumes.length > 1 && (_jsx("select", { className: "input", "aria-label": "\u9810\u89BD\u54EA\u4E00\u518A", value: previewVolume, onChange: (e) => setPreviewVolume(Number(e.target.value)), children: project.volumes.map((v, i) => _jsx("option", { value: i, children: volumeName(project, i) }, v.id)) })), _jsx("button", { type: "button", className: "btn btn-outline", onClick: () => setPreviewing(true), children: "\u958B\u555F\u6574\u66F8\u9810\u89BD" })] })] }), previewing && _jsx(BookPreview, { project: project, volume: previewVolume, onClose: () => setPreviewing(false) })] }), _jsxs("section", { className: "deliver-group", "aria-labelledby": "dl-package", children: [_jsx("h2", { id: "dl-package", className: "group-title", children: "\u4E00\u9375\u4EA4\u5370\u5305" }), _jsx(PrintPackage, { project: project })] }), _jsxs("section", { className: "deliver-group", "aria-labelledby": "dl-bib", children: [_jsx("h2", { id: "dl-bib", className: "group-title", children: "\u66F8\u76EE\u8CC7\u6599" }), _jsxs("ul", { className: "deliver-list", children: [_jsxs("li", { className: "deliver-row", children: [_jsxs("div", { children: [_jsx("h3", { children: "\u66F8\u76EE CSV" }), _jsx("p", { className: "note", children: "\u6BCF\u518A\u4E00\u884C\uFF0CExcel \u53EF\u76F4\u63A5\u958B\u555F\u3002" })] }), _jsx("button", { type: "button", className: "btn btn-outline", onClick: () => download(`${title}_書目.csv`, bibCsv([project]), 'text/csv'), children: "\u4E0B\u8F09" })] }), _jsxs("li", { className: "deliver-row", children: [_jsxs("div", { children: [_jsx("h3", { children: "ONIX 3.0" }), _jsx("p", { className: "note", children: "\u7D66\u767C\u884C\u901A\u8DEF\u8207\u96FB\u5546\uFF1B\u53EA\u542B\u5DF2\u586B ISBN \u7684\u5206\u518A\u3002" })] }), _jsx("button", { type: "button", className: "btn btn-outline", onClick: () => download(`${title}.onix.xml`, onix([project], project.content.publisherZh), 'application/xml'), children: "\u4E0B\u8F09" })] })] })] }), _jsxs("section", { className: "deliver-group deliver-backup", "aria-labelledby": "dl-backup", children: [_jsx("h2", { id: "dl-backup", className: "group-title", children: "\u5C08\u6848\u5099\u4EFD" }), _jsx("p", { className: "note", children: "\u5099\u4EFD\u4E0D\u662F\u4EA4\u4ED8\u7269\uFF1A\u5C08\u6848\u6A94\u53EA\u7528\u4F86\u5728\u53E6\u4E00\u53F0\u96FB\u8166\u6216\u700F\u89BD\u5668\u9084\u539F\u9019\u672C\u66F8\uFF0C\u542B\u5C01\u9762\u3001\u5167\u6587\u3001\u5716\u7247\u8207\u7248\u672C\u5FEB\u7167\u3002\u5168\u90E8\u66F8\u7A3F\u4E00\u6B21\u5099\u4EFD\u5728\u66F8\u5EAB\u9801\u3002" }), _jsx("button", { type: "button", className: "btn btn-quiet", onClick: () => downloadProject(project), children: "\u4E0B\u8F09\u9019\u672C\u66F8\u7684\u5C08\u6848\u6A94\uFF08.qjyw.json\uFF09" })] }), q.probe] })] }));
}
