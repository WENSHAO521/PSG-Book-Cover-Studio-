import { jsx as _jsx, jsxs as _jsxs, Fragment as _Fragment } from "react/jsx-runtime";
import { useEffect, useMemo, useRef, useState } from 'react';
import { layoutFor } from '../core/interior';
import { bookClass, bookLang, bookVars, PX_PER_MM } from '../interior/engine';
import { COLOR_LABEL, filterTemplates, TEMPLATE_CATEGORIES, TEMPLATE_REGISTRY, templateInfo } from '../interior/registry';
import { interiorTemplate } from '../interior/templates';
import { Icon } from './fields';
import { COMMON_TEMPLATES, useTemplatePrefs } from './templatePrefs';
const MINI_HTML = (script) => {
    const t = script === 'tc';
    return `<div class="ip-page is-recto kind-opening"><div class="ip-body"><div class="ip-span"><header class="ip-chead kind-body"><p class="ip-cnum"><span class="ip-cnum-t">第一章</span><span class="ip-cnum-n">01</span></p><h1 class="ip-ctitle">${t ? '轉化鏈分析' : '转化链分析'}</h1><span class="ip-corn"></span></header></div><div class="ip-cols"><div class="ip-frame"><h3 class="ip-h ip-h2"><span class="ip-ht">${t ? '問題的提出' : '问题的提出'}</span></h3><p class="ip-p">${t ? '改革開放以來，中國通過五年規劃持續設定國家發展目標，並以財政、金融、土地與人才等資源加以支撐。然而目標與成效之間並非自動銜接。' : '改革开放以来，中国通过五年规划持续设定国家发展目标，并以财政、金融、土地与人才等资源加以支撑。然而目标与成效之间并非自动衔接。'}</p><p class="ip-p">${t ? '本章把這一現象稱為轉化缺口，並嘗試從制度供給、組織能力與回饋機制三個維度（<span class="ip-pa">institution, capacity, feedback</span>）加以刻畫。' : '本章把这一现象称为转化缺口，并尝试从制度供给、组织能力与反馈机制三个维度（<span class="ip-pa">institution, capacity, feedback</span>）加以刻画。'}</p></div></div></div><div class="ip-folio"><span>1</span></div></div>`;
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
function TemplateThumb({ id, script, size, maxH }) {
    const l = layoutFor(id, script);
    const [slot, slotW] = useContentWidth();
    const pageW = size.width * PX_PER_MM;
    const pageH = size.height * PX_PER_MM;
    const scale = slotW > 0 ? Math.min(slotW / pageW, maxH / pageH) : 0;
    return (_jsx("span", { ref: slot, className: "ip-tpl-slot", style: { aspectRatio: `${size.width} / ${size.height}`, maxHeight: maxH }, children: scale > 0 && (_jsx("span", { className: "ip-tpl-thumb", style: { width: pageW * scale, height: pageH * scale }, children: _jsx("span", { className: bookClass(l), lang: bookLang(l), style: { ...bookVars(l, size), transform: `scale(${scale})` }, dangerouslySetInnerHTML: { __html: MINI_HTML(script) } }) })) }));
}
export function TemplateCard({ id, script, size, current, onPick, maxH = 180 }) {
    const t = interiorTemplate(id);
    return (_jsxs("button", { type: "button", role: "radio", "aria-checked": current, className: "gallery-item ip-tpl", onClick: onPick, title: t.note, children: [_jsx(TemplateThumb, { id: id, script: script, size: size, maxH: maxH }), _jsx("span", { className: "gallery-name", children: t.name })] }));
}
const catName = (t) => TEMPLATE_CATEGORIES.find((c) => c.id === t.category).name;
function FavButton({ id, name }) {
    const on = useTemplatePrefs((s) => s.favorites.includes(id));
    const toggle = useTemplatePrefs((s) => s.toggleFavorite);
    return (_jsx("button", { type: "button", className: `icon-btn tpl-fav${on ? ' is-on' : ''}`, "aria-pressed": on, "aria-label": on ? `取消收藏${name}` : `收藏${name}`, title: on ? '取消收藏' : '收藏', onClick: () => toggle(id), children: _jsx(Icon, { name: "star" }) }));
}
/**
 * 正文版式的樣式中心：側欄只放目前模板、最近使用（或常用）與收藏；
 * 全部 40 套在「瀏覽全部模板」對話框裡，可分類、篩選、搜尋、收藏與並排比較。
 */
export function TemplatePicker({ layout, size, onPick, onReset, differs }) {
    const [browsing, setBrowsing] = useState(false);
    const { favorites, recent, used } = useTemplatePrefs();
    const cur = templateInfo(interiorTemplate(layout.template));
    const pick = (id) => {
        used(id);
        onPick(id);
    };
    const recentIds = recent.filter((id) => id !== cur.id && TEMPLATE_REGISTRY.some((t) => t.id === id)).slice(0, 6);
    const quick = recentIds.length ? recentIds : COMMON_TEMPLATES.filter((id) => id !== cur.id).slice(0, 6);
    const favIds = favorites.filter((id) => TEMPLATE_REGISTRY.some((t) => t.id === id));
    return (_jsxs(_Fragment, { children: [_jsxs("div", { className: "tpl-current", children: [_jsx(TemplateCard, { id: cur.id, script: layout.script, size: size, current: true, onPick: () => setBrowsing(true), maxH: 150 }), _jsxs("div", { className: "tpl-current-info", children: [_jsxs("p", { className: "tpl-current-name", children: [_jsx("span", { children: cur.name }), _jsx(FavButton, { id: cur.id, name: cur.name })] }), _jsxs("p", { className: "muted tpl-meta", children: [catName(cur), "\u30FB", cur.direction === 'vertical' ? '直排' : '橫排', "\u30FB", cur.columns === 2 ? '雙欄' : '單欄', "\u30FB", COLOR_LABEL[cur.color]] }), _jsx("p", { className: "note", children: cur.note }), _jsxs("div", { className: "tpl-current-actions", children: [_jsxs("button", { type: "button", className: "btn btn-outline btn-sm", onClick: () => setBrowsing(true), children: ["\u700F\u89BD\u5168\u90E8 ", TEMPLATE_REGISTRY.length, " \u5957\u6A21\u677F"] }), differs && _jsx("button", { type: "button", className: "btn btn-quiet btn-sm", onClick: onReset, children: "\u6062\u5FA9\u6A21\u677F\u9810\u8A2D\u503C" })] })] })] }), _jsx(QuickRow, { label: recentIds.length ? '最近使用' : '常用', ids: quick, layout: layout, size: size, onPick: pick }), favIds.length > 0 && _jsx(QuickRow, { label: "\u6536\u85CF", ids: favIds.filter((id) => id !== cur.id), layout: layout, size: size, onPick: pick }), _jsx("p", { className: "note", children: "\u63DB\u6A21\u677F\u6703\u628A\u4E0B\u65B9\u8A2D\u5B9A\u63DB\u6210\u8A72\u6A21\u677F\u7684\u9810\u8A2D\u503C\uFF0C\u53EF\u4EE5\u5FA9\u539F\u3002" }), browsing && _jsx(TemplateBrowser, { layout: layout, size: size, onPick: (id) => { pick(id); setBrowsing(false); }, onClose: () => setBrowsing(false) })] }));
}
function QuickRow({ label, ids, layout, size, onPick }) {
    if (!ids.length)
        return null;
    return (_jsxs("div", { className: "ip-gallery-group", children: [_jsx("p", { className: "ip-gallery-label", children: label }), _jsx("div", { className: "gallery ip-gallery", role: "radiogroup", "aria-label": `${label}的版式模板`, children: ids.map((id) => (_jsx(TemplateCard, { id: id, script: layout.script, size: size, current: id === layout.template, onPick: () => onPick(id), maxH: 120 }, id))) })] }));
}
const COMPARE_MAX = 3;
const NUMBERING = { cn: '第一章', arabic: '第 1 章', en: 'Chapter 1', none: '不編號' };
const RUNNING = { both: '左書名右章名', chapter: '都用章名', none: '無' };
const FOLIO = { 'bottom-outer': '下方外側', 'bottom-center': '下方置中', 'top-outer': '上方外側' };
const FONT = { serif: '宋體', sans: '黑體', kai: '楷體' };
const COMPARE_ROWS = [
    ['分類', catName],
    ['適用', (t) => t.kinds.join('、')],
    ['方向與欄數', (t) => `${t.direction === 'vertical' ? '直排' : '橫排'}・${t.columns === 2 ? '雙欄' : '單欄'}`],
    ['正文／標題字體', (t) => `${FONT[t.defaults.bodyFont]}／${FONT[t.defaults.headFont]}`],
    ['字號與行距', (t) => `${t.defaults.fontSize} pt・${t.defaults.leading} 倍`],
    ['天頭／地腳／訂口／切口', (t) => `${t.defaults.marginTop}／${t.defaults.marginBottom}／${t.defaults.marginInner}／${t.defaults.marginOuter} mm`],
    ['章號', (t) => NUMBERING[t.defaults.chapterNumbering] ?? ''],
    ['小標編號', (t) => (t.defaults.headingNumbers ? '自動編號' : '不編號')],
    ['書眉', (t) => RUNNING[t.defaults.runningHead] ?? ''],
    ['頁碼', (t) => FOLIO[t.defaults.folio] ?? ''],
    ['色彩', (t) => COLOR_LABEL[t.color]],
    ['建議開本', (t) => t.trims.map(([w, h]) => `${w}×${h}`).join('、') + ' mm'],
];
export function TemplateBrowser({ layout, size, onPick, onClose }) {
    const ref = useRef(null);
    useEffect(() => {
        const d = ref.current;
        if (d && !d.open)
            d.showModal();
    }, []);
    const { favorites, recent } = useTemplatePrefs();
    const [q, setQ] = useState('');
    const [category, setCategory] = useState('all');
    const [direction, setDirection] = useState('');
    const [columns, setColumns] = useState('');
    const [color, setColor] = useState('');
    const [compare, setCompare] = useState([]);
    const list = useMemo(() => filterTemplates(TEMPLATE_REGISTRY, { q, category, direction: direction || undefined, columns: columns ? Number(columns) : undefined, color: color || undefined }, favorites, recent), [q, category, direction, columns, color, favorites, recent]);
    const count = (c) => filterTemplates(TEMPLATE_REGISTRY, { category: c }, favorites, recent).length;
    const cats = [['all', '全部'], ['favorites', '收藏'], ['recent', '最近使用'], ...TEMPLATE_CATEGORIES.map((c) => [c.id, c.name])];
    const toggleCompare = (id) => setCompare((c) => (c.includes(id) ? c.filter((x) => x !== id) : c.length >= COMPARE_MAX ? c : [...c, id]));
    const compared = compare.map((id) => TEMPLATE_REGISTRY.find((t) => t.id === id)).filter(Boolean);
    const reset = () => { setQ(''); setCategory('all'); setDirection(''); setColumns(''); setColor(''); };
    return (_jsx("dialog", { ref: ref, className: "dialog dialog-wide tpl-browser", "aria-labelledby": "tpl-browser-title", onClose: onClose, children: _jsxs("div", { className: "dialog-body", children: [_jsxs("div", { className: "tpl-browser-head", children: [_jsx("h2", { id: "tpl-browser-title", children: "\u6B63\u6587\u7248\u5F0F\u6A21\u677F" }), _jsx("button", { type: "button", className: "icon-btn", "aria-label": "\u95DC\u9589", onClick: () => ref.current?.close(), children: _jsx(Icon, { name: "remove" }) })] }), _jsxs("div", { className: "tpl-filters", children: [_jsx("input", { className: "input", type: "search", placeholder: "\u641C\u5C0B\u540D\u7A31\u3001\u9069\u7528\u985E\u578B\uFF0C\u4F8B\u5982\uFF1A\u6CD5\u5F8B\u3001\u96D9\u6B04\u3001Swiss", "aria-label": "\u641C\u5C0B\u6A21\u677F", value: q, onChange: (e) => setQ(e.target.value) }), _jsxs("label", { className: "tpl-filter", children: ["\u65B9\u5411", _jsxs("select", { className: "input", value: direction, onChange: (e) => setDirection(e.target.value), children: [_jsx("option", { value: "", children: "\u5168\u90E8" }), _jsx("option", { value: "horizontal", children: "\u6A6B\u6392" }), _jsx("option", { value: "vertical", children: "\u76F4\u6392" })] })] }), _jsxs("label", { className: "tpl-filter", children: ["\u6B04\u6578", _jsxs("select", { className: "input", value: columns, onChange: (e) => setColumns(e.target.value), children: [_jsx("option", { value: "", children: "\u5168\u90E8" }), _jsx("option", { value: "1", children: "\u55AE\u6B04" }), _jsx("option", { value: "2", children: "\u96D9\u6B04" })] })] }), _jsxs("label", { className: "tpl-filter", children: ["\u8272\u5F69", _jsxs("select", { className: "input", value: color, onChange: (e) => setColor(e.target.value), children: [_jsx("option", { value: "", children: "\u5168\u90E8" }), Object.keys(COLOR_LABEL).map((c) => _jsx("option", { value: c, children: COLOR_LABEL[c] }, c))] })] })] }), _jsx("div", { className: "tpl-cats chip-row", role: "group", "aria-label": "\u6A21\u677F\u5206\u985E", children: cats.map(([id, name]) => (_jsxs("button", { type: "button", "aria-pressed": category === id, className: "chip", onClick: () => setCategory(id), children: [name, _jsxs("span", { className: "num muted", children: [" ", count(id)] })] }, id))) }), _jsxs("p", { className: "muted tpl-count", "aria-live": "polite", children: [list.length, " \u5957", compare.length > 0 ? `・已選 ${compare.length} 套比較（最多 ${COMPARE_MAX} 套）` : '・勾選「比較」可並排看兩三套的規格'] }), list.length === 0 ? (_jsxs("div", { className: "tpl-empty", children: [_jsx("p", { children: "\u6C92\u6709\u7B26\u5408\u689D\u4EF6\u7684\u6A21\u677F\u3002" }), _jsx("button", { type: "button", className: "btn btn-quiet btn-sm", onClick: reset, children: "\u6E05\u9664\u7BE9\u9078" })] })) : (_jsx("div", { className: "tpl-grid", role: "radiogroup", "aria-label": "\u7248\u5F0F\u6A21\u677F", children: list.map((t) => (_jsxs("div", { className: "tpl-cell", children: [_jsx(TemplateCard, { id: t.id, script: layout.script, size: size, current: t.id === layout.template, onPick: () => onPick(t.id), maxH: 170 }), _jsxs("p", { className: "tpl-cell-meta muted", children: [catName(t), t.added ? '・新' : ''] }), _jsxs("div", { className: "tpl-cell-actions", children: [_jsx(FavButton, { id: t.id, name: t.name }), _jsxs("label", { className: "tpl-compare", children: [_jsx("input", { type: "checkbox", "aria-label": `比較${t.name}`, checked: compare.includes(t.id), disabled: !compare.includes(t.id) && compare.length >= COMPARE_MAX, onChange: () => toggleCompare(t.id) }), "\u6BD4\u8F03"] })] })] }, t.id))) })), compared.length >= 2 && (_jsxs("section", { className: "tpl-compare-view", "aria-labelledby": "tpl-compare-title", children: [_jsx("h3", { id: "tpl-compare-title", children: "\u4E26\u6392\u6BD4\u8F03" }), _jsx("div", { className: "table-scroll", children: _jsxs("table", { className: "tpl-compare-table", children: [_jsx("thead", { children: _jsxs("tr", { children: [_jsx("th", { scope: "col", children: _jsx("span", { className: "visually-hidden", children: "\u9805\u76EE" }) }), compared.map((t) => (_jsxs("th", { scope: "col", children: [_jsx(TemplateThumb, { id: t.id, script: layout.script, size: size, maxH: 200 }), _jsx("span", { className: "tpl-compare-name", children: t.name })] }, t.id)))] }) }), _jsxs("tbody", { children: [COMPARE_ROWS.map(([k, f]) => (_jsxs("tr", { children: [_jsx("th", { scope: "row", children: k }), compared.map((t) => _jsx("td", { children: f(t) }, t.id))] }, k))), _jsxs("tr", { children: [_jsx("th", { scope: "row", children: _jsx("span", { className: "visually-hidden", children: "\u5957\u7528" }) }), compared.map((t) => (_jsx("td", { children: _jsxs("button", { type: "button", className: "btn btn-outline btn-sm", onClick: () => onPick(t.id), children: ["\u5957\u7528", t.name] }) }, t.id)))] })] })] }) })] }))] }) }));
}
