import { jsx as _jsx, jsxs as _jsxs, Fragment as _Fragment } from "react/jsx-runtime";
import { memo, useEffect, useRef, useState } from 'react';
import { layoutFor } from '../core/interior';
import { bookClass, bookLang, bookVars, PX_PER_MM, usesMasterOpening } from '../interior/engine';
import { openingDecoHTML } from '../interior/masters';
import { PALETTE_GROUPS, PALETTES, paletteOf, resolvedPalette } from '../interior/palettes';
import { SPECS } from '../interior/masters';
import { COLOR_LABEL, TEMPLATE_CATEGORIES, TEMPLATE_REGISTRY, templateInfo } from '../interior/registry';
import { interiorTemplate } from '../interior/templates';
/** 模板縮圖的示意內頁：章首加幾段正文，縮小後看得出版心、欄數與字面灰度（不是一片空白）。 */
const MINI_HTML = (script, deco = '') => {
    const t = script === 'tc';
    const head = `<header class="ip-chead kind-body"><p class="ip-cnum"><span class="ip-cnum-t">第一章</span><span class="ip-cnum-n">01</span></p><h1 class="ip-ctitle">${t ? '轉化鏈分析' : '转化链分析'}</h1><span class="ip-corn"></span></header>`;
    const p1 = `<p class="ip-p">${t ? '改革開放以來，中國通過五年規劃持續設定國家發展目標，並以財政、金融、土地與人才等資源加以支撐。然而目標與成效之間並非自動銜接。' : '改革开放以来，中国通过五年规划持续设定国家发展目标，并以财政、金融、土地与人才等资源加以支撑。然而目标与成效之间并非自动衔接。'}</p>`;
    const p2 = `<p class="ip-p">${t ? '本章把這一現象稱為轉化缺口，並嘗試從制度供給、組織能力與回饋機制三個維度（<span class="ip-pa">institution, capacity, feedback</span>）加以刻畫。' : '本章把这一现象称为转化缺口，并尝试从制度供给、组织能力与反馈机制三个维度（<span class="ip-pa">institution, capacity, feedback</span>）加以刻画。'}</p>`;
    const h2 = `<h3 class="ip-h ip-h2"><span class="ip-ht">${t ? '問題的提出' : '问题的提出'}</span></h3>`;
    const body = h2 + (p1 + p2).repeat(4);
    return `<div class="ip-page is-recto kind-opening${deco ? ' has-deco' : ''}">${deco}<div class="ip-body"><div class="ip-span">${head}</div><div class="ip-cols"><div class="ip-frame">${body}</div></div></div><div class="ip-folio"><span>1</span></div></div>`;
};
/** 量測元素的內容寬度（容器變寬變窄時跟著更新）。 */
function useContentWidth() {
    const ref = useRef(null);
    const [w, setW] = useState(0);
    useEffect(() => {
        const el = ref.current;
        if (!el)
            return;
        const ro = new ResizeObserver(([e]) => setW(Math.floor(e.contentRect.width)));
        ro.observe(el);
        return () => ro.disconnect();
    }, []);
    return [ref, w];
}
/** 模板縮圖：用模板真正的欄數與目前分冊的開本，縮放比例由可用寬度與開本比例決定。 */
const TemplateThumb = memo(function TemplateThumb({ id, script, size, maxH }) {
    const l = layoutFor(id, script);
    const [slot, slotW] = useContentWidth();
    const pageW = size.width * PX_PER_MM;
    const pageH = size.height * PX_PER_MM;
    const scale = slotW > 0 ? Math.min(slotW / pageW, maxH / pageH) : 0;
    return (_jsx("span", { ref: slot, className: "ip-tpl-slot", style: { aspectRatio: `${size.width} / ${size.height}`, maxHeight: maxH }, children: scale > 0 && (_jsx("span", { className: "ip-tpl-thumb", style: { width: pageW * scale, height: pageH * scale }, children: _jsx("span", { className: bookClass(l), lang: bookLang(l), style: { ...bookVars(l, size), transform: `scale(${scale})` }, dangerouslySetInnerHTML: { __html: MINI_HTML(script, usesMasterOpening(l) ? openingDecoHTML(l.template, 1) : '') } }) })) }));
}, (a, b) => a.id === b.id && a.script === b.script && a.size.width === b.size.width && a.size.height === b.size.height && a.maxH === b.maxH);
export function TemplateCard({ id, script, size, current, onPick, maxH = 180 }) {
    const t = interiorTemplate(id);
    return (_jsxs("button", { type: "button", role: "radio", "aria-checked": current, className: "gallery-item ip-tpl", onClick: onPick, title: t.note, children: [_jsx(TemplateThumb, { id: id, script: script, size: size, maxH: maxH }), _jsx("span", { className: "gallery-name", children: t.name })] }));
}
const catName = (t) => TEMPLATE_CATEGORIES.find((c) => c.id === t.category).name;
/** 配色：每款模板保留版式，只換主色、淺色底與色塊；可選預設色、漸變，或自訂顏色。 */
function PaletteRow({ layout, onColors }) {
    const custom = !!layout.accentColor;
    const cur = custom ? undefined : paletteOf(layout.palette) ?? PALETTES[0];
    const original = SPECS[layout.template]?.accent ?? '#888888';
    const resolved = resolvedPalette(layout);
    const a1 = resolved.accent ?? original;
    const [a2, setA2] = useState(resolved.accent2 ?? '#d08a1e');
    const gradient = custom && !!layout.accentColor2;
    return (_jsxs("div", { className: "tpl-palette", role: "group", "aria-label": "\u6B63\u6587\u914D\u8272", children: [_jsxs("p", { className: "tpl-palette-head", children: [_jsx("span", { className: "tpl-palette-label", children: "\u914D\u8272" }), _jsx("span", { className: "muted", children: custom ? (gradient ? '自訂漸變' : '自訂顏色') : cur.name })] }), PALETTE_GROUPS.map((g) => (_jsxs("div", { className: "tpl-palette-group", role: "radiogroup", "aria-label": g.name, children: [_jsx("span", { className: "tpl-palette-gname", children: g.name }), PALETTES.filter((p) => p.group === g.id).map((p) => (_jsx("button", { type: "button", role: "radio", "aria-checked": !custom && p.id === cur.id, "aria-label": p.name, title: p.note ? `${p.name}：${p.note}` : p.name, className: `tpl-palette-dot${p.id === 'mono' ? ' is-mono' : ''}`, style: { '--dot': p.accent2 ? `linear-gradient(135deg, ${p.accent}, ${p.accent2})` : (p.accent ?? original) }, onClick: () => onColors({ palette: p.id === 'default' ? undefined : p.id }) }, p.id)))] }, g.id))), _jsxs("div", { className: "tpl-palette-group tpl-palette-custom", children: [_jsx("span", { className: "tpl-palette-gname", children: "\u81EA\u8A02" }), _jsxs("label", { className: "tpl-palette-pick", title: "\u81EA\u8A02\u4E3B\u8272", children: [_jsx("input", { type: "color", className: "swatch", "aria-label": "\u81EA\u8A02\u4E3B\u8272", value: a1, onChange: (e) => onColors({ palette: layout.palette, accentColor: e.target.value, ...(gradient ? { accentColor2: layout.accentColor2 } : {}) }) }), "\u4E3B\u8272"] }), _jsxs("label", { className: "tpl-palette-pick", children: [_jsx("input", { type: "checkbox", checked: gradient, onChange: (e) => onColors({ palette: layout.palette, accentColor: a1, ...(e.target.checked ? { accentColor2: a2 } : {}) }) }), "\u6F38\u8B8A\u5230"] }), _jsx("input", { type: "color", className: "swatch", "aria-label": "\u6F38\u8B8A\u7D42\u8272", value: layout.accentColor2 ?? a2, disabled: !gradient, onChange: (e) => { setA2(e.target.value); onColors({ palette: layout.palette, accentColor: a1, accentColor2: e.target.value }); } }), custom && _jsx("button", { type: "button", className: "btn btn-quiet btn-sm", onClick: () => onColors({ palette: layout.palette }), children: "\u53D6\u6D88\u81EA\u8A02" })] }), _jsx("p", { className: "note", children: "\u6587\u5B57\u7528\u4E3B\u8272\uFF1B\u6F38\u8B8A\u7528\u5728\u7AE0\u865F\u5E95\u3001\u8C4E\u689D\u3001\u5713\u9EDE\u3001\u81A0\u56CA\u6A19\u7C64\u8207\u7AE0\u984C\u7DDA\u7B49\u8272\u584A\u3002\u6CD5\u5F0F\u7D14\u6392\u3001\u82F1\u502B\u53E4\u5178\u9019\u985E\u6C92\u6709\u8272\u584A\u7684\u6A21\u677F\u53EA\u770B\u5F97\u5230\u4E3B\u8272\u3002" })] }));
}
/**
 * 正文版式模板：上方是目前模板與配色，下方依系列直接列出全部 10 款（十國版式），按一下就換。
 */
export function TemplatePicker({ layout, size, onPick, onReset, onColors, onTrim, differs }) {
    const cur = templateInfo(interiorTemplate(layout.template));
    const trim = cur.trims[0];
    const trimDiffers = !!trim && (trim[0] !== size.width || trim[1] !== size.height);
    return (_jsxs(_Fragment, { children: [_jsxs("div", { className: "tpl-current", children: [_jsx(TemplateCard, { id: cur.id, script: layout.script, size: size, current: true, onPick: () => undefined, maxH: 150 }), _jsxs("div", { className: "tpl-current-info", children: [_jsx("p", { className: "tpl-current-name", children: _jsx("span", { children: cur.name }) }), _jsxs("p", { className: "muted tpl-meta", children: [String(cur.no).padStart(2, '0'), "\u30FB", cur.sub, "\u30FB", catName(cur), "\u30FB", cur.columns === 2 ? '雙欄' : '單欄', "\u30FB", COLOR_LABEL[cur.color], layout.direction === 'vertical' ? '・直排' : ''] }), _jsx("p", { className: "note", children: cur.note }), trim && (_jsxs("p", { className: "note tpl-trim", children: ["\u539F\u8A2D\u8A08\u958B\u672C ", _jsxs("span", { className: "num", children: [trim[0], " \u00D7 ", trim[1], " mm"] }), trimDiffers ? _jsxs(_Fragment, { children: ["\uFF0C\u9019\u672C\u66F8\u662F ", _jsxs("span", { className: "num", children: [size.width, " \u00D7 ", size.height, " mm"] }), "\u3002"] }) : '，和這本書相同。', trimDiffers && onTrim && _jsx("button", { type: "button", className: "btn btn-quiet btn-sm", onClick: () => onTrim(trim[0], trim[1]), children: "\u6539\u7528\u539F\u8A2D\u8A08\u958B\u672C" })] })), onColors && _jsx(PaletteRow, { layout: layout, onColors: onColors }), differs && (_jsx("div", { className: "tpl-current-actions", children: _jsx("button", { type: "button", className: "btn btn-quiet btn-sm", onClick: onReset, children: "\u6062\u5FA9\u6A21\u677F\u9810\u8A2D\u503C" }) }))] })] }), TEMPLATE_CATEGORIES.map((c) => (_jsxs("div", { className: "ip-gallery-group", children: [_jsx("p", { className: "ip-gallery-label", children: c.name }), _jsx("div", { className: "gallery ip-gallery", role: "radiogroup", "aria-label": `${c.name}的版式模板`, children: TEMPLATE_REGISTRY.filter((t) => t.category === c.id).map((t) => (_jsx(TemplateCard, { id: t.id, script: layout.script, size: size, current: t.id === layout.template, onPick: () => onPick(t.id), maxH: 120 }, t.id))) })] }, c.id))), _jsx("p", { className: "note", children: "\u63DB\u6A21\u677F\u6703\u628A\u4E0B\u65B9\u8A2D\u5B9A\u63DB\u6210\u8A72\u6A21\u677F\u7684\u9810\u8A2D\u503C\uFF08\u914D\u8272\u4FDD\u7559\uFF09\uFF0C\u53EF\u4EE5\u5FA9\u539F\u3002" })] }));
}
