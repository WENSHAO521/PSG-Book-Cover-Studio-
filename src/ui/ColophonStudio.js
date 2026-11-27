import { jsx as _jsx, jsxs as _jsxs, Fragment as _Fragment } from "react/jsx-runtime";
import { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { colophonPlain, colophonText } from '../core/colophon';
import { colophonBlockHTML } from '../core/colophonPage';
import { bookOf, volumeName } from '../core/project';
import { InfoTabs, ProjectHeader } from './Shell';
import { takeAction } from './route';
import { Icon, ListInput, NumberInput, TextArea, TextInput } from './fields';
import { Group } from './Sections';
import { useEditor } from './store';
/** 版權頁內容。封面、內文、全套與「版權頁」頁面都用這一份 HTML，排法只在 colophon.css。 */
export function ColophonBlock({ project, volume }) {
    return _jsx("div", { className: "cp-host", dangerouslySetInnerHTML: { __html: colophonBlockHTML(project, volume) } });
}
/** 成品尺寸的版權頁（列印與「版權頁」頁面的預覽）。 */
export function ColophonSheet({ project, volume }) {
    const spec = bookOf(project, volume).block;
    return (_jsx("div", { className: "cp-page", style: { width: `${spec.trimWidth}mm`, height: `${spec.trimHeight}mm` }, dangerouslySetInnerHTML: { __html: colophonBlockHTML(project, volume) } }));
}
/** 小預覽卡：封面「版權頁」分頁與「全套」頁用，字級與正式版權頁相同，只是不畫整頁。 */
export function ColophonCard({ project, volume }) {
    return (_jsx("div", { className: "cp-card", "aria-label": "\u7248\u6B0A\u9801\u9810\u89BD", children: _jsx(ColophonBlock, { project: project, volume: volume }) }));
}
/** 複製文字與列印 PDF。列印時把成品尺寸的版權頁放進 #print-root。 */
export function useColophonActions(project, volume) {
    const setPrintKind = useEditor((s) => s.setPrintKind);
    const [copied, setCopied] = useState(false);
    const text = colophonText(project, volume);
    const copy = async () => {
        try {
            await navigator.clipboard.writeText(colophonPlain(text));
            setCopied(true);
            setTimeout(() => setCopied(false), 2000);
        }
        catch {
            setCopied(false);
        }
    };
    const print = () => {
        setPrintKind('colophon');
        const reset = () => {
            setPrintKind('jacket');
            window.removeEventListener('afterprint', reset);
        };
        window.addEventListener('afterprint', reset);
        // 版權頁的文字可能還沒顯示過，先按內容把宋體切片下載完再列印
        const loads = document.fonts
            ? Promise.all(['400', '700'].flatMap((w) => ['Noto Serif SC', 'QJ Latin Serif'].map((f) => document.fonts.load(`${w} 12px "${f}"`, colophonPlain(text)))))
            : Promise.resolve();
        requestAnimationFrame(() => requestAnimationFrame(() => { void loads.catch(() => null).then(() => window.print()); }));
    };
    return { copied, copy, print };
}
/** 列印用：成品尺寸的 @page 與版權頁。 */
export function ColophonPrintRoot({ project, volume }) {
    const host = document.getElementById('print-root');
    const kind = useEditor((s) => s.printKind);
    const spec = bookOf(project, volume).block;
    useEffect(() => {
        const style = document.getElementById('page-rule');
        if (style && kind === 'colophon')
            style.textContent = `@page colophon{size:${spec.trimWidth}mm ${spec.trimHeight}mm;margin:0}`;
    }, [kind, spec.trimWidth, spec.trimHeight]);
    if (!host || kind !== 'colophon')
        return null;
    return createPortal(_jsx(ColophonSheet, { project: project, volume: volume }), host);
}
function ColophonButtons({ project, volume }) {
    const { copied, copy, print } = useColophonActions(project, volume);
    return (_jsxs("div", { className: "btn-row", children: [_jsxs("button", { type: "button", className: "btn btn-outline btn-sm", onClick: copy, children: [_jsx(Icon, { name: copied ? 'check' : 'copy' }), " ", copied ? '已複製' : '複製文字'] }), _jsx("button", { type: "button", className: "btn btn-outline btn-sm", onClick: print, children: "\u5217\u5370\u7248\u6B0A\u9801 PDF" })] }));
}
/** 封面工作區「版權頁」分頁：預覽，欄位在「版權頁」頁面填寫。 */
export function ColophonSummary({ project, volume }) {
    const href = `#/p/${encodeURIComponent(project.id)}/info/colophon`;
    return (_jsxs("div", { className: "cp-summary", children: [_jsx("p", { className: "note", children: "\u5C01\u9762\u8207\u5167\u6587\u5171\u7528\u540C\u4E00\u5F35\u7248\u6B0A\u9801\uFF1A\u5728\u300C\u7248\u6B0A\u9801\u300D\u9801\u9762\u586B\u5BEB\u4E00\u6B21\uFF0C\u9019\u88E1\u3001\u5167\u6587\u6392\u7248\u7684\u66F8\u9801\u548C\u5217\u5370 PDF \u90FD\u6703\u4E00\u8D77\u66F4\u65B0\u3002" }), _jsx("a", { className: "btn btn-primary btn-sm", href: href, children: "\u5230\u300C\u7248\u6B0A\u9801\u300D\u9801\u9762\u7DE8\u8F2F" }), _jsx(ColophonCard, { project: project, volume: volume }), _jsx(ColophonButtons, { project: project, volume: volume })] }));
}
/** 「版權頁」頁面：封面與內文共用的版權頁，左邊填寫，右邊是成品尺寸的頁面。 */
export function ColophonStudio({ project }) {
    const rawVolume = useEditor((s) => s.volume);
    const volume = Math.min(rawVolume, project.volumes.length - 1);
    const { print } = useColophonActions(project, volume);
    // 從出版交付中心過來時直接列印
    useEffect(() => {
        if (takeAction('colophon-print'))
            print();
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, []);
    const id = encodeURIComponent(project.id);
    const multi = project.volumes.length > 1;
    const interiorOn = project.interior?.front.colophon ?? true;
    return (_jsxs("div", { className: "setpage", children: [_jsx(ProjectHeader, { project: project, title: "\u51FA\u7248\u8CC7\u8A0A" }), _jsxs("main", { className: "set-main", children: [_jsx(InfoTabs, { project: project, current: "colophon" }), _jsxs("header", { className: "set-head", children: [_jsx("h1", { children: "\u7248\u6B0A\u9801" }), _jsxs("p", { className: "note", children: ["\u5C01\u9762\u5DE5\u4F5C\u5340\u8207\u5167\u6587\u6392\u7248\u5171\u7528\u9019\u4E00\u5F35\u7248\u6B0A\u9801\uFF1A\u540C\u4E00\u4EFD\u8CC7\u6599\u3001\u540C\u4E00\u7A2E\u6392\u6CD5\u3002\u66F8\u540D\u3001\u4F5C\u8005\u3001\u51FA\u7248\u793E\u3001ISBN\u3001\u5B9A\u50F9\u3001\u958B\u672C\u8207\u9801\u6578\u76F4\u63A5\u53D6\u81EA\u66F8\u7A3F", multi ? `，目前顯示「${volumeName(project, volume)}」` : '', "\uFF1BCIP \u8CC7\u6599\u4EE5\u570B\u5BB6\u5716\u66F8\u9928\u6838\u767C\u7684\u5167\u5BB9\u70BA\u6E96\u3002"] })] }), _jsxs("div", { className: "set-grid cp-grid", children: [_jsxs("div", { className: "set-form", children: [_jsx(ColophonFields, { project: project, volume: volume }), _jsxs("p", { className: "note cp-links", children: ["\u66F8\u540D\u3001\u4F5C\u8005\u8207\u51FA\u7248\u793E\u5728\u5C01\u9762\u7684", _jsx("a", { href: `#/book/${id}/cover`, children: "\u300C\u5C01\u9762\u300D" }), "\u3001ISBN \u8207\u5B9A\u50F9\u5728", _jsx("a", { href: `#/book/${id}/back`, children: "\u300C\u5C01\u5E95\u300D" }), multi ? _jsxs(_Fragment, { children: ["\u8207", _jsx("a", { href: `#/set/${id}`, children: "\u300C\u5168\u5957\u300D" })] }) : null, "\u3001\u958B\u672C\u8207\u9801\u6578\u5728", _jsx("a", { href: `#/book/${id}/spec`, children: "\u300C\u958B\u672C\u300D" }), "\u4FEE\u6539\u3002 \u5167\u6587\u6392\u7248", interiorOn ? '會把這一頁排在扉頁背面' : _jsxs(_Fragment, { children: ["\u76EE\u524D", _jsx("a", { href: `#/layout/${id}/pages`, children: "\u95DC\u9589\u4E86\u7248\u6B0A\u9801" })] }), "\u3002"] })] }), _jsxs("aside", { className: "cp-preview", "aria-label": "\u7248\u6B0A\u9801\u9810\u89BD", children: [_jsx("div", { className: "cp-preview-page", children: _jsx(ColophonSheet, { project: project, volume: volume }) }), _jsx(ColophonButtons, { project: project, volume: volume })] })] })] }), _jsx(ColophonPrintRoot, { project: project, volume: volume })] }));
}
/** 版權頁欄位（全書共用，只有字數可以分冊）。 */
export function ColophonFields({ project, volume = 0 }) {
    const edit = useEditor((s) => s.edit);
    const multi = project.volumes.length > 1;
    const v = Math.min(volume, project.volumes.length - 1);
    const setVolWords = (w) => edit(`volumes.${v}.wordCount`, (p) => { const vol = p.volumes[v]; if (w.trim())
        vol.wordCount = w;
    else
        delete vol.wordCount; });
    const col = project.content.colophon;
    const set = (k, v) => edit(`content.colophon.${k}`, (p) => { p.content.colophon[k] = v; });
    return (_jsxs(_Fragment, { children: [_jsxs(Group, { title: "CIP \u8CC7\u6599", children: [_jsxs("div", { className: "field-pair", children: [_jsx(TextInput, { name: "colophon.place", label: "\u51FA\u7248\u5730", value: col.place, onChange: (v) => set('place', v) }), _jsx(TextInput, { name: "colophon.date", label: "\u51FA\u7248\u5E74\u6708", value: col.date, onChange: (v) => set('date', v), placeholder: "2026.1" })] }), _jsx(ListInput, { name: "colophon.subjects", label: "\u4E3B\u984C\u8A5E", items: col.subjects, single: true, addLabel: "\u65B0\u589E\u4E3B\u984C\u8A5E", onChange: (v) => set('subjects', v), hint: "\u4F8B\u5982\uFF1A\u53D1\u5C55\u6218\u7565\u2014\u7814\u7A76\u2014\u4E2D\u56FD" }), _jsxs("div", { className: "field-pair", children: [_jsx(TextInput, { name: "colophon.clc", label: "\u4E2D\u5716\u5206\u985E\u865F", mono: true, value: col.clc, onChange: (v) => set('clc', v), placeholder: "D601" }), _jsx(TextInput, { name: "colophon.cipNumber", label: "CIP \u6838\u5B57\u865F", value: col.cipNumber, onChange: (v) => set('cipNumber', v), placeholder: "\uFF082026\uFF09\u7B2C 012345 \u53F7" })] })] }), _jsxs(Group, { title: "\u7248\u6B0A\u9801", children: [_jsxs("div", { className: "field-pair", children: [_jsx(TextInput, { name: "colophon.editor", label: "\u8CAC\u4EFB\u7DE8\u8F2F", value: col.editor, onChange: (v) => set('editor', v) }), _jsx(TextInput, { name: "colophon.designer", label: "\u5C01\u9762\u8A2D\u8A08", value: col.designer, onChange: (v) => set('designer', v) })] }), _jsx(TextInput, { name: "colophon.printer", label: "\u5370\u5237\u5EE0", value: col.printer, onChange: (v) => set('printer', v) }), _jsxs("label", { className: "toggle toggle-field", children: [_jsx("input", { type: "checkbox", name: "colophon.mark", checked: col.mark, onChange: (e) => set('mark', e.target.checked) }), _jsx("span", { children: "\u63D0\u5230\u5168\u666F\u5370\u52D9\u7684\u90A3\u4E00\u884C\u65C1\u908A\u653E\u5168\u666F\u5370\u52D9\u6A19\u8A8C" })] }), _jsxs("div", { className: "field-pair", children: [_jsx(NumberInput, { name: "colophon.sheetsPerSheet", label: "\u958B\u6578", value: col.sheetsPerSheet, min: 1, max: 128, step: 1, unit: "\u958B", onChange: (v) => set('sheetsPerSheet', v), hint: "\u7528\u4F86\u7B97\u5370\u5F35" }), !multi && _jsx(TextInput, { name: "colophon.wordCount", label: "\u5B57\u6578", value: col.wordCount, onChange: (w) => set('wordCount', w), placeholder: "320 \u5343\u5B57" })] }), multi && (_jsxs("div", { className: "field-pair", children: [_jsx(TextInput, { name: "volumes.wordCount", label: `字數（${volumeName(project, v)}）`, value: project.volumes[v].wordCount ?? '', onChange: setVolWords, placeholder: col.wordCount || '296 千字', hint: "\u672C\u518A\u5B57\u6578\uFF1B\u7559\u7A7A\u6642\u53EA\u5370\u5168\u5957\u5B57\u6578" }), _jsx(TextInput, { name: "colophon.wordCount", label: "\u5168\u5957\u5B57\u6578", value: col.wordCount, onChange: (w) => set('wordCount', w), placeholder: "394 \u5343\u5B57", hint: "\u5404\u518A\u90FD\u586B\u4E86\u672C\u518A\u5B57\u6578\u6642\uFF0C\u53E6\u5370\u4E00\u884C\u5168\u5957\u5B57\u6578" })] })), _jsxs("div", { className: "field-pair", children: [_jsx(TextInput, { name: "colophon.edition", label: "\u7248\u6B21", value: col.edition, onChange: (v) => set('edition', v) }), _jsx(TextInput, { name: "colophon.printing", label: "\u5370\u6B21", value: col.printing, onChange: (v) => set('printing', v) })] }), _jsx(TextArea, { name: "colophon.notice", label: "\u7248\u6B0A\u8072\u660E", rows: 2, value: col.notice, onChange: (v) => set('notice', v) })] })] }));
}
