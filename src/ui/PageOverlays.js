import { jsx as _jsx, jsxs as _jsxs, Fragment as _Fragment } from "react/jsx-runtime";
import { useEffect, useState } from 'react';
import { chapterTitle } from '../core/interior';
import { OVERLAY_SCOPES, overlayPPI } from '../interior/overlays';
import { Field, RangeInput, TextInput } from './fields';
import { Fold } from './Fold';
import { readInteriorImage } from './interiorFiles';
import { setEditingOverlay, useEditingOverlay } from './overlayEdit';
const SIDES = [['both', '左右頁都放'], ['recto', '只放奇數頁'], ['verso', '只放偶數頁']];
function newOverlay(imageId) {
    return { id: `ov-${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`, imageId, scope: 'opening', side: 'both', x: 50, y: 50, width: 60, opacity: 100, layer: 'below', mirror: true };
}
function scopeText(o, interior) {
    const label = OVERLAY_SCOPES.find(([v]) => v === o.scope)?.[1] ?? '';
    if (o.scope === 'chapter') {
        const c = interior.chapters.find((x) => x.id === o.chapter);
        return c ? `「${chapterTitle(c.md) || '未命名'}」${o.chapterPages === 'all' ? '每一頁' : '章首頁'}` : '指定章節（未選）';
    }
    if (o.scope === 'pages')
        return o.pages?.trim() ? `第 ${o.pages.trim()} 頁` : '指定頁碼（未填）';
    return label;
}
function Choice({ name, label, value, options, onChange }) {
    return (_jsx(Field, { name: name, label: label, children: () => (_jsx("div", { className: "segmented segmented-wrap", role: "radiogroup", "aria-label": label, children: options.map(([v, t]) => _jsx("button", { type: "button", role: "radio", "aria-checked": value === v, className: "segment", onClick: () => onChange(v), children: t }, v)) })) }));
}
/**
 * 頁面圖片：獨立放在頁面上的圖，不佔版面、不推動文字。可套用到章首頁、正文頁、每一頁、編首頁、書前頁、指定章或指定頁碼，
 * 位置與大小以頁面百分比記錄；預覽上可以直接拖曳。
 */
export function PageOverlayPanel({ interior, volume, trimWidth, trimHeight, edit }) {
    const list = interior.overlays ?? [];
    const editing = useEditingOverlay();
    const [busy, setBusy] = useState(false);
    const [pick, setPick] = useState('');
    // 離開版式分頁時結束拖曳模式
    useEffect(() => () => setEditingOverlay(null), []);
    const current = list.find((o) => o.id === editing);
    const set = (id, patch) => edit(`overlays.${id}`, (it) => {
        const o = it.overlays?.find((x) => x.id === id);
        if (o)
            Object.assign(o, patch);
    });
    const add = (imageId) => {
        const o = newOverlay(imageId);
        edit('overlays.add', (it) => { (it.overlays ??= []).push(o); });
        setEditingOverlay(o.id);
    };
    const upload = async (f) => {
        if (!f)
            return;
        setBusy(true);
        try {
            const im = await readInteriorImage(f);
            const o = newOverlay(im.id);
            edit('overlays.add', (it) => { it.images.push(im); (it.overlays ??= []).push(o); });
            setEditingOverlay(o.id);
        }
        finally {
            setBusy(false);
        }
    };
    const chapters = interior.chapters.filter((c) => c.volume === volume);
    return (_jsxs(Fold, { id: "layout.overlays", title: _jsxs(_Fragment, { children: ["\u9801\u9762\u5716\u7247", list.length > 0 && _jsx("span", { className: "tab-count num", children: list.length })] }), defaultOpen: list.length > 0, children: [_jsx("p", { className: "field-hint", children: "\u7368\u7ACB\u653E\u5728\u9801\u9762\u4E0A\u7684\u5716\uFF0C\u53EF\u4EE5\u653E\u5728\u6249\u9801\u3001\u76EE\u9304\u3001\u7DE8\u9996\u9801\u3001\u7AE0\u9996\u9801\u3001\u5E8F\u8207\u5F8C\u8A18\u3001\u6B63\u6587\u6216\u6307\u5B9A\u9801\uFF0C\u4F8B\u5982\u88DD\u98FE\u5716\u3001\u9801\u89D2\u5716\u6848\u3001\u6D6E\u6C34\u5370\u3001\u6EFF\u7248\u5E95\u5716\u3002\u4E0D\u4F54\u7248\u9762\uFF0C\u6587\u5B57\u7167\u5E38\u6392\uFF1B\u7A7A\u767D\u9801\u4E0D\u653E\u3002" }), list.length > 0 && (_jsx("ul", { className: "ov-list", role: "list", children: list.map((o) => {
                    const img = interior.images.find((i) => i.id === o.imageId);
                    const open = o.id === editing;
                    return (_jsxs("li", { className: `ov-item${open ? ' is-open' : ''}${o.hidden ? ' is-hidden' : ''}`, children: [_jsxs("button", { type: "button", className: "ov-head", "aria-expanded": open, onClick: () => setEditingOverlay(open ? null : o.id), children: [img ? _jsx("img", { src: img.src, alt: "" }) : _jsx("span", { className: "ov-missing", children: "\u7F3A\u5716" }), _jsxs("span", { className: "ov-name", children: [img?.name ?? '圖片已刪除', _jsxs("small", { children: [scopeText(o, interior), o.hidden ? '（已隱藏）' : ''] })] })] }), _jsxs("div", { className: "ov-actions", children: [_jsx("button", { type: "button", className: "btn btn-quiet btn-sm", onClick: () => set(o.id, { hidden: !o.hidden }), children: o.hidden ? '顯示' : '隱藏' }), _jsx("button", { type: "button", className: "btn btn-quiet btn-sm", onClick: () => {
                                            const copy = { ...o, id: newOverlay(o.imageId).id };
                                            edit('overlays.add', (it) => { const l = (it.overlays ??= []); l.splice(l.findIndex((x) => x.id === o.id) + 1, 0, copy); });
                                            setEditingOverlay(copy.id);
                                        }, children: "\u8907\u88FD" }), _jsx("button", { type: "button", className: "btn btn-quiet btn-sm", onClick: () => {
                                            if (open)
                                                setEditingOverlay(null);
                                            edit('overlays.remove', (it) => { it.overlays = (it.overlays ?? []).filter((x) => x.id !== o.id); if (!it.overlays.length)
                                                delete it.overlays; });
                                        }, children: "\u522A\u9664" })] })] }, o.id));
                }) })), _jsx(Field, { name: "layout.overlays.add", label: "\u52A0\u4E00\u5F35\u5716", hint: "\u5F9E\u5716\u7247\u5EAB\u9078\uFF0C\u6216\u4E0A\u50B3\u65B0\u5716\uFF08PNG\u3001JPG\u3001SVG\uFF09\u3002", children: (id) => (_jsxs("div", { className: "btn-row", children: [_jsxs("select", { id: id, className: "input", value: pick, onChange: (e) => { if (e.target.value)
                                add(e.target.value); setPick(''); }, children: [_jsx("option", { value: "", children: "\u5F9E\u5716\u7247\u5EAB\u9078\u2026" }), interior.images.map((i) => _jsx("option", { value: i.id, children: i.name }, i.id))] }), _jsxs("label", { className: "btn btn-outline btn-sm", children: [busy ? '讀取中…' : '上傳圖片', _jsx("input", { type: "file", accept: "image/png,image/jpeg,image/svg+xml,image/webp", hidden: true, onChange: (e) => { void upload(e.target.files?.[0]); e.target.value = ''; } })] })] })) }), current && _jsx(OverlayEditor, { o: current, interior: interior, chapters: chapters, trimWidth: trimWidth, trimHeight: trimHeight, set: (patch) => set(current.id, patch) })] }));
}
function OverlayEditor({ o, interior, chapters, trimWidth, trimHeight, set }) {
    const img = interior.images.find((i) => i.id === o.imageId);
    // 寬度 100% 時圖片高度佔頁高的百分比
    const hAtFull = img ? (100 * trimWidth * img.height) / (img.width * trimHeight) : 100;
    const presets = [
        ['滿版', { x: 50, y: 50, width: Math.min(400, Math.ceil(Math.max(100, (100 * 100) / hAtFull))) }],
        ['上半頁', { x: 50, y: Math.min(50, hAtFull / 2), width: 100 }],
        ['下半頁', { x: 50, y: Math.max(50, 100 - hAtFull / 2), width: 100 }],
        ['置中', { x: 50, y: 50, width: 50 }],
        ['外側頁角', { x: 85, y: 12, width: 22, mirror: true }],
    ];
    const ppi = img ? overlayPPI(o, img, trimWidth) : 0;
    const mm = Math.round((trimWidth * o.width) / 100);
    return (_jsxs("div", { className: "ov-editor", children: [_jsx("p", { className: "note", children: "\u5728\u53F3\u908A\u9810\u89BD\u4E0A\u76F4\u63A5\u62D6\u66F3\u5716\u7247\u53EF\u4EE5\u79FB\u52D5\uFF0C\u62D6\u5716\u7247\u53F3\u4E0B\u89D2\u53EF\u4EE5\u8ABF\u5927\u5C0F\u3002" }), _jsx(Field, { name: "layout.overlays.image", label: "\u5716\u7247", children: (id) => (_jsxs("select", { id: id, className: "input", value: o.imageId, onChange: (e) => set({ imageId: e.target.value }), children: [!img && _jsx("option", { value: o.imageId, children: "\uFF08\u5716\u7247\u5DF2\u522A\u9664\uFF09" }), interior.images.map((i) => _jsx("option", { value: i.id, children: i.name }, i.id))] })) }), _jsx(Field, { name: "layout.overlays.scope", label: "\u653E\u5728\u54EA\u4E9B\u9801", children: (id) => (_jsx("select", { id: id, className: "input", value: o.scope, onChange: (e) => {
                        const scope = e.target.value;
                        set({ scope, ...(scope === 'chapter' && !o.chapter && chapters[0] ? { chapter: chapters[0].id } : {}) });
                    }, children: OVERLAY_SCOPES.map(([v, t]) => _jsx("option", { value: v, children: t }, v)) })) }), o.scope === 'chapter' && (_jsxs(_Fragment, { children: [_jsx(Field, { name: "layout.overlays.chapter", label: "\u7AE0\u7BC0", children: (id) => (_jsxs("select", { id: id, className: "input", value: o.chapter ?? '', onChange: (e) => set({ chapter: e.target.value || undefined }), children: [_jsx("option", { value: "", children: "\uFF08\u672A\u9078\uFF09" }), chapters.map((c) => _jsx("option", { value: c.id, children: chapterTitle(c.md) || '未命名章節' }, c.id))] })) }), _jsx(Choice, { name: "layout.overlays.chapterPages", label: "\u672C\u7AE0\u54EA\u4E9B\u9801", value: o.chapterPages ?? 'opening', options: [['opening', '只放章首頁'], ['all', '本章每一頁']], onChange: (v) => set({ chapterPages: v }) })] })), o.scope === 'pages' && (_jsx(TextInput, { name: "layout.overlays.pages", label: "\u9801\u78BC", value: o.pages ?? '', onChange: (v) => set({ pages: v }), placeholder: "\u4F8B\u5982 3, 12-15, iii", mono: true, hint: "\u586B\u9801\u9762\u4E0A\u5370\u7684\u9801\u78BC\uFF0C\u9017\u865F\u5206\u9694\uFF0C\u53EF\u5BEB\u5340\u9593\uFF1B\u7F85\u99AC\u6578\u5B57\u9801\u78BC\u4E5F\u53EF\u4EE5\u3002#5 \u8868\u793A\u672C\u518A\u7B2C 5 \u5F35\uFF08\u4E0D\u8AD6\u9801\u78BC\uFF09\u3002" })), _jsx(Choice, { name: "layout.overlays.side", label: "\u5DE6\u53F3\u9801", value: o.side, options: SIDES, onChange: (v) => set({ side: v }) }), _jsx(Choice, { name: "layout.overlays.layer", label: "\u548C\u6587\u5B57\u7684\u4E0A\u4E0B\u95DC\u4FC2", value: o.layer, options: [['below', '在文字下方'], ['above', '蓋在文字上方']], onChange: (v) => set({ layer: v }) }), _jsx(Field, { name: "layout.overlays.preset", label: "\u5FEB\u901F\u64FA\u653E", children: () => (_jsx("div", { className: "btn-row", children: presets.map(([t, patch]) => _jsx("button", { type: "button", className: "btn btn-outline btn-sm", onClick: () => set(patch), children: t }, t)) })) }), _jsx(RangeInput, { name: "layout.overlays.width", label: "\u5927\u5C0F\uFF08\u9801\u5BEC\uFF09", value: o.width, min: 5, max: Math.max(200, o.width), step: 1, onChange: (v) => set({ width: v }), hint: `寬約 ${mm} mm，高度照原圖比例` }), _jsx(RangeInput, { name: "layout.overlays.x", label: "\u5DE6\u53F3\u4F4D\u7F6E\uFF08\u4E2D\u5FC3\u9EDE\uFF09", value: o.x, min: 0, max: 100, step: 1, onChange: (v) => set({ x: v }), hint: "0 \u662F\u9801\u9762\u5DE6\u7DE3\uFF0C100 \u662F\u53F3\u7DE3" }), _jsx(RangeInput, { name: "layout.overlays.y", label: "\u4E0A\u4E0B\u4F4D\u7F6E\uFF08\u4E2D\u5FC3\u9EDE\uFF09", value: o.y, min: 0, max: 100, step: 1, onChange: (v) => set({ y: v }), hint: "0 \u662F\u9801\u9762\u4E0A\u7DE3\uFF0C100 \u662F\u4E0B\u7DE3" }), _jsx(RangeInput, { name: "layout.overlays.opacity", label: "\u4E0D\u900F\u660E\u5EA6", value: o.opacity, min: 5, max: 100, onChange: (v) => set({ opacity: v }) }), _jsxs("label", { className: "toggle", children: [_jsx("input", { type: "checkbox", checked: o.mirror, onChange: (e) => set({ mirror: e.target.checked }) }), "\u5076\u6578\u9801\u5DE6\u53F3\u5C0D\u8ABF\uFF08\u653E\u5728\u5916\u5074\u7684\u5716\uFF0C\u5DE6\u53F3\u9801\u90FD\u5728\u5916\u5074\uFF09"] }), img && (_jsxs("p", { className: `note${ppi < 300 ? ' is-warn' : ''}`, children: [img.width, " \u00D7 ", img.height, " \u50CF\u7D20\u5370\u6210\u7D04 ", mm, " mm \u5BEC\uFF0C\u7D04 ", ppi, " ppi", ppi < 300 ? `。印刷建議 300 ppi 以上，請縮小圖片或換至少 ${Math.ceil((mm / 25.4) * 300)} 像素寬的圖。` : '，足夠印刷。'] }))] }));
}
