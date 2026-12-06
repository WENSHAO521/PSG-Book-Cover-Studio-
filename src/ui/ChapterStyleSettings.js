import { jsx as _jsx, jsxs as _jsxs, Fragment as _Fragment } from "react/jsx-runtime";
import { useState } from 'react';
import { CHAPTER_SIZE, CHAPTER_STYLE_KINDS, chapterStyleDefaults } from '../core/interior';
import { chapterStyleFrame, chapterStyleForcesDedicated, IMAGE_STYLES } from '../interior/chapterStyle';
import { artPPI, isMasterId, masterHeadSizes } from '../interior/masters';
import { Field, HexInput, NumberInput, RangeInput } from './fields';
import { readInteriorImage } from './interiorFiles';
const LABEL = {
    center: '置中',
    left: '靠左長線',
    number: '大號章號',
    band: '切口色帶',
    'image-top': '頂部圖片',
    'image-bottom': '底部圖片',
    'image-side': '側邊圖片',
    background: '滿版底圖',
    block: '大面積色塊',
};
/** 樣式按鈕上的小示意圖 */
function Thumb({ kind }) {
    return (_jsxs("span", { className: `cs-thumb cs-thumb-${kind}`, "aria-hidden": "true", children: [_jsx("i", { className: "t-img" }), _jsx("i", { className: "t-no" }), _jsx("i", { className: "t-title" }), _jsx("i", { className: "t-rule" })] }));
}
/**
 * 章首樣式：用模板章首，或換成通用章首樣式（任何模板都能用），可換圖、調圖片大小與透明度、章名對齊與高度。
 */
export function ChapterStyleSettings({ interior, size, edit, children, hidePicker }) {
    const l = interior.layout;
    const cs = l.chapterStyle;
    const [busy, setBusy] = useState(false);
    if (l.direction === 'vertical')
        return null;
    const set = (patch) => edit('layout.chapterStyle', (it) => {
        if (it.layout.chapterStyle)
            Object.assign(it.layout.chapterStyle, patch);
    });
    const choose = (kind) => edit('layout.chapterStyle', (it) => {
        if (kind === 'master') {
            delete it.layout.chapterStyle;
            return;
        }
        const prev = it.layout.chapterStyle;
        // 換構圖時保留已選的圖片與顏色
        it.layout.chapterStyle = { ...chapterStyleDefaults(kind), ...(prev?.imageId ? { imageId: prev.imageId } : {}), ...(prev?.color ? { color: prev.color } : {}) };
    });
    const upload = async (f) => {
        if (!f)
            return;
        setBusy(true);
        try {
            const im = await readInteriorImage(f);
            edit('layout.chapterStyle', (it) => {
                it.images.push(im);
                if (it.layout.chapterStyle)
                    it.layout.chapterStyle.imageId = im.id;
            });
        }
        finally {
            setBusy(false);
        }
    };
    const img = cs?.imageId ? interior.images.find((i) => i.id === cs.imageId) : undefined;
    const frame = cs ? chapterStyleFrame(cs, size) : undefined;
    const ppi = img && frame ? artPPI(img, frame, cs.fit) : null;
    const sizes = isMasterId(l.template) ? masterHeadSizes(l.template) : { label: 10.5, title: 20 };
    const usesImage = cs && (IMAGE_STYLES.has(cs.kind) || cs.kind === 'band');
    return (_jsxs("fieldset", { className: "group", children: [_jsx("legend", { className: "group-title", children: "\u7AE0\u9996" }), !hidePicker && _jsxs("div", { className: "cs-picker", role: "radiogroup", "aria-label": "\u7AE0\u9996\u6A23\u5F0F", children: [_jsxs("button", { type: "button", role: "radio", "aria-checked": !cs, className: "cs-option", onClick: () => choose('master'), children: [_jsx("span", { className: "cs-thumb cs-thumb-master", "aria-hidden": "true", children: "\u6A21\u677F" }), _jsx("span", { children: "\u6A21\u677F\u7AE0\u9996" })] }), CHAPTER_STYLE_KINDS.map((k) => (_jsxs("button", { type: "button", role: "radio", "aria-checked": cs?.kind === k, className: "cs-option", onClick: () => choose(k), children: [_jsx(Thumb, { kind: k }), _jsx("span", { children: LABEL[k] })] }, k)))] }), !cs ? (_jsxs(_Fragment, { children: [_jsx("p", { className: "field-hint", children: hidePicker ? '目前用母版設計的章首。在上面的「章首設計」選任一款就換成該款，換母版時照樣保留。' : '目前用模板設計的章首。選任一樣式就換成通用章首，換模板時照樣保留；正文、書眉與其他頁仍是模板的設計。' }), children] })) : (_jsxs(_Fragment, { children: [_jsx("p", { className: "field-hint", children: "\u5957\u7528\u5230\u6B63\u6587\u5404\u7AE0\u7684\u7AE0\u9996\u9801\uFF0C\u4E5F\u53EF\u4EE5\u52FE\u9078\u5957\u7528\u5230\u7DE8\u9996\u9801\u3001\u5E8F\u8207\u5F8C\u8A18\u3002\u63DB\u6A21\u677F\u6642\u9019\u88E1\u7684\u8A2D\u5B9A\u6703\u4FDD\u7559\u3002" }), _jsxs("label", { className: "toggle", children: [_jsx("input", { type: "checkbox", checked: !!cs.parts, onChange: (e) => set({ parts: e.target.checked || undefined }) }), "\u4E5F\u5957\u7528\u5230\u7DE8\u9996\u9801"] }), _jsxs("label", { className: "toggle", children: [_jsx("input", { type: "checkbox", checked: !!cs.matter, onChange: (e) => set({ matter: e.target.checked || undefined }) }), "\u4E5F\u5957\u7528\u5230\u5E8F\u3001\u524D\u8A00\u3001\u5F8C\u8A18\u3001\u53C3\u8003\u6587\u737B\u7B49\u66F8\u524D\u66F8\u5F8C\u7AE0\u9996"] }), chapterStyleForcesDedicated(cs.kind) ? (_jsx("p", { className: "note", children: "\u9019\u500B\u6A23\u5F0F\u7684\u5716\u7247\u6703\u4F54\u5230\u6B63\u6587\u4F4D\u7F6E\uFF0C\u6240\u4EE5\u7AE0\u9996\u9801\u7368\u4F54\u4E00\u9801\uFF0C\u6B63\u6587\u5F9E\u4E0B\u4E00\u9801\u958B\u59CB\u3002" })) : (_jsxs("div", { className: "segmented segmented-wrap", role: "radiogroup", "aria-label": "\u7AE0\u9996\u8D77\u6392", children: [_jsx("button", { type: "button", role: "radio", "aria-checked": !cs.dedicated, className: "segment", onClick: () => set({ dedicated: false }), children: "\u7AE0\u540D\u4E0B\u63A5\u6B63\u6587" }), _jsx("button", { type: "button", role: "radio", "aria-checked": cs.dedicated, className: "segment", onClick: () => set({ dedicated: true }), children: "\u7AE0\u9996\u9801\u7368\u4F54\u4E00\u9801" })] })), usesImage && (_jsxs(_Fragment, { children: [_jsx(Field, { name: "layout.chapterStyle.image", label: cs.kind === 'band' ? '色帶裡的圖片（可不選）' : '圖片', hint: "\u6BCF\u7AE0\u7AE0\u9996\u9801\u7528\u540C\u4E00\u5F35\uFF1BPNG\u3001JPG \u6216 SVG\u3002", children: (id) => (_jsxs("div", { className: "btn-row", children: [_jsxs("select", { id: id, className: "input", value: cs.imageId ?? '', onChange: (e) => set({ imageId: e.target.value || undefined }), children: [_jsx("option", { value: "", children: "\uFF08\u672A\u9078\uFF09" }), interior.images.map((i) => _jsx("option", { value: i.id, children: i.name }, i.id))] }), _jsxs("label", { className: "btn btn-outline btn-sm", children: [busy ? '讀取中…' : '上傳圖片', _jsx("input", { type: "file", accept: "image/png,image/jpeg,image/svg+xml,image/webp", hidden: true, onChange: (e) => { void upload(e.target.files?.[0]); e.target.value = ''; } })] })] })) }), !img && cs.kind !== 'band' && _jsx("p", { className: "note is-warn", children: "\u9084\u6C92\u9078\u5716\u7247\uFF0C\u7AE0\u9996\u9801\u5148\u53EA\u6392\u7AE0\u540D\u3002" }), img && frame && ppi !== null && (_jsxs("p", { className: `note${ppi < 300 ? ' is-warn' : ''}`, children: [img.width, " \u00D7 ", img.height, " \u50CF\u7D20\u5370\u6210\u7D04 ", Math.round(frame.w), " \u00D7 ", Math.round(frame.h), " mm\uFF0C\u7D04 ", ppi, " ppi", ppi < 300 ? '。印刷建議 300 ppi 以上。' : '，足夠印刷。'] })), cs.kind !== 'background' && (_jsx(RangeInput, { name: "layout.chapterStyle.imageSize", label: cs.kind === 'image-side' || cs.kind === 'band' ? '寬度（頁寬）' : '高度（頁高）', value: cs.imageSize, min: 5, max: cs.kind === 'image-side' || cs.kind === 'band' ? 60 : 90, step: 1, onChange: (v) => set({ imageSize: v }) })), img && (_jsxs(_Fragment, { children: [_jsx(RangeInput, { name: "layout.chapterStyle.opacity", label: "\u5716\u7247\u4E0D\u900F\u660E\u5EA6", value: cs.opacity, min: 5, max: 100, onChange: (v) => set({ opacity: v }) }), _jsxs("div", { className: "segmented segmented-wrap", role: "radiogroup", "aria-label": "\u5716\u7247\u653E\u6CD5", children: [_jsx("button", { type: "button", role: "radio", "aria-checked": cs.fit === 'cover', className: "segment", onClick: () => set({ fit: 'cover' }), children: "\u586B\u6EFF\u88C1\u5207" }), _jsx("button", { type: "button", role: "radio", "aria-checked": cs.fit === 'contain', className: "segment", onClick: () => set({ fit: 'contain' }), children: "\u5B8C\u6574\u986F\u793A" })] })] }))] })), _jsx(Field, { name: "layout.chapterStyle.align", label: "\u7AE0\u540D\u5C0D\u9F4A", children: () => (_jsx("div", { className: "segmented", role: "radiogroup", "aria-label": "\u7AE0\u540D\u5C0D\u9F4A", children: [['left', '靠左'], ['center', '置中'], ['right', '靠右']].map(([v, t]) => (_jsx("button", { type: "button", role: "radio", "aria-checked": cs.align === v, className: "segment", onClick: () => set({ align: v }), children: t }, v))) })) }), _jsx(RangeInput, { name: "layout.chapterStyle.top", label: "\u7AE0\u540D\u9AD8\u5EA6\uFF08\u8DDD\u9801\u9802\uFF09", value: cs.top, min: 5, max: 85, step: 1, onChange: (v) => set({ top: v }), hint: cs.kind === 'image-top' ? '至少排在圖片下方' : undefined }), _jsxs("div", { className: "field-pair", children: [_jsx(NumberInput, { name: "layout.chapterLabelSize", label: "\u7AE0\u865F\u5B57\u865F", unit: "pt", value: l.chapterLabelSize ?? sizes.label, step: 0.5, min: CHAPTER_SIZE.label.min, max: CHAPTER_SIZE.label.max, onChange: (v) => edit('layout.chapterLabelSize', (it) => { it.layout.chapterLabelSize = v; }) }), _jsx(NumberInput, { name: "layout.chapterTitleSize", label: "\u7AE0\u540D\u5B57\u865F", unit: "pt", value: l.chapterTitleSize ?? sizes.title, step: 0.5, min: CHAPTER_SIZE.title.min, max: CHAPTER_SIZE.title.max, onChange: (v) => edit('layout.chapterTitleSize', (it) => { it.layout.chapterTitleSize = v; }) })] }), _jsxs("label", { className: "toggle", children: [_jsx("input", { type: "checkbox", checked: cs.rule, onChange: (e) => set({ rule: e.target.checked }) }), "\u7AE0\u540D\u4E0B\u65B9\u52A0\u7DDA"] }), _jsx(Field, { name: "layout.chapterStyle.color", label: "\u91CD\u9EDE\u8272\uFF08\u7DDA\u3001\u8272\u5E36\u3001\u5927\u865F\u7AE0\u865F\uFF09", children: (id) => (_jsxs("div", { className: "btn-row", children: [_jsx("input", { id: id, type: "color", className: "cs-color", value: cs.color ?? '#8a2b22', onChange: (e) => set({ color: e.target.value }) }), _jsx(HexInput, { label: "\u91CD\u9EDE\u8272", value: cs.color ?? '#8a2b22', onChange: (v) => set({ color: v }) }), cs.color && _jsx("button", { type: "button", className: "btn btn-quiet btn-sm", onClick: () => edit('layout.chapterStyle', (it) => { delete it.layout.chapterStyle?.color; }), children: "\u7528\u6A21\u677F\u91CD\u9EDE\u8272" })] })) })] }))] }));
}
