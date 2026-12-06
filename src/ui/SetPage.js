import { jsx as _jsx, jsxs as _jsxs, Fragment as _Fragment } from "react/jsx-runtime";
import { bookSetOf, cnCount, defaultBookSet, priceWithCurrency, SET_SHOW, setIsbnClashes, sumPrices } from '../core/bookset';
import { flaps } from '../core/geometry';
import { checkSet } from '../core/preflight';
import { ean13Modules, humanReadable, validateIsbn } from '../core/isbn';
import { bookOf, volumeName } from '../core/project';
import { ColophonCard, CurrencyInput } from './ColophonStudio';
import { InfoTabs, ProjectHeader } from './Shell';
import { Canvas } from './Canvas';
import { PanelResizer } from './PanelResizer';
import { Icon, TextInput } from './fields';
import { Group } from './Sections';
import { useEditor } from './store';
import { projectRoute, routeHref } from './route';
import { BackThumb } from './Thumbs';
/** 「全套」頁：多卷本的全套書號與全套定價，以及各冊書號、定價一覽。 */
function useEditSet() {
    const edit = useEditor((s) => s.edit);
    return (k, v) => edit(`set.${k}`, (p) => {
        p.set ??= defaultBookSet();
        p.set[k] = v;
    });
}
export function SetWorkbench({ project }) {
    const rawVolume = useEditor((s) => s.volume);
    const volume = Math.min(rawVolume, project.volumes.length - 1);
    const multi = project.volumes.length > 1;
    const book = bookOf(project, volume);
    return (_jsxs("div", { className: "workbench info-bench", children: [_jsx(ProjectHeader, { project: project, title: "\u51FA\u7248\u8CC7\u8A0A" }), _jsxs("aside", { className: "panel panel-edit", "aria-label": "\u5168\u5957\u66F8\u865F\u8207\u5B9A\u50F9", children: [_jsx(PanelResizer, {}), _jsx(InfoTabs, { project: project, current: "set" }), _jsxs("div", { className: "panel-scroll", children: [_jsx("h1", { className: "info-panel-title", children: "\u5168\u5957\u66F8\u865F\u8207\u5B9A\u50F9" }), _jsx("p", { className: "note", children: "\u591A\u5377\u672C\u9664\u4E86\u6BCF\u4E00\u518A\u5404\u81EA\u7684\u66F8\u865F\u8207\u5B9A\u50F9\uFF0C\u901A\u5E38\u9084\u6709\u4E00\u500B\u5168\u5957\u66F8\u865F\uFF08\u5957\u66F8 ISBN\uFF09\u548C\u5168\u5957\u5B9A\u50F9\u3002\u9019\u88E1\u96C6\u4E2D\u7BA1\u7406\u5168\u5957\u8207\u5404\u518A\u7684\u66F8\u865F\u3001\u5B9A\u50F9\uFF0C\u4E26\u6C7A\u5B9A\u5C01\u5E95\u8207\u7248\u6B0A\u9801\u8981\u5370\u54EA\u4E9B\u3002" }), multi ? _jsx(SetEditor, { project: project, volume: volume }) : _jsx(SingleVolume, { project: project })] })] }), multi ? _jsx("section", { className: "canvas info-canvas", "aria-label": "\u9810\u89BD", children: _jsx(SetPreview, { project: project, volume: volume }) }) : _jsx(Canvas, { book: book, onPick: () => undefined })] }));
}
function SingleVolume({ project }) {
    return (_jsxs("section", { className: "set-empty", children: [_jsx("h2", { children: "\u76EE\u524D\u662F\u55AE\u518A" }), _jsx("p", { className: "note", children: "\u5168\u5957\u66F8\u865F\u8207\u5168\u5957\u5B9A\u50F9\u7528\u65BC\u5169\u518A\u4EE5\u4E0A\u7684\u591A\u5377\u672C\u3002\u5148\u5728\u51FA\u7248\u8CC7\u8A0A\u7684\u300C\u5206\u518A\u300D\u5206\u9801\u65B0\u589E\u5206\u518A\uFF0C\u518D\u56DE\u5230\u9019\u88E1\u586B\u5BEB\u3002" }), _jsxs("a", { className: "btn btn-primary", href: routeHref(projectRoute(project.id, 'info', 'volumes')), children: [_jsx(Icon, { name: "plus" }), " \u5230\u300C\u5206\u518A\u300D\u65B0\u589E\u4E00\u518A"] })] }));
}
const isbnError = (value) => {
    const v = validateIsbn(value);
    return v.status === 'format' ? 'ISBN-13 應為 978 或 979 開頭的 13 位數字' : v.status === 'checksum' ? `校驗位應為 ${v.expected}` : null;
};
function SetEditor({ project, volume }) {
    const set = bookSetOf(project);
    const editSet = useEditSet();
    // 有後勒口的冊次，QR Code 印在勒口上，不佔封底高度
    const hasBackFlap = project.volumes.every((v) => flaps(v.spec).back > 0);
    const script = project.style.script;
    const sum = sumPrices(project.volumes.map((v) => priceWithCurrency(v.price, v.currency)), script, set.countNote);
    const clashes = setIsbnClashes(project);
    const setIsbn = validateIsbn(set.isbn);
    const findings = checkSet(project).filter((f) => f.severity !== 'pass');
    // 還沒有全套資料的書稿視為未啟用；改任何全套欄位時才寫入並啟用
    const enabled = !!project.set?.enabled;
    const off = !enabled;
    const count = project.volumes.length;
    return (_jsxs("div", { className: "set-form", children: [_jsxs("label", { className: "toggle set-switch", children: [_jsx("input", { type: "checkbox", name: "set.enabled", checked: enabled, onChange: (e) => editSet('enabled', e.target.checked) }), _jsxs("span", { children: ["\u9019\u5957\u66F8\u6709\u5168\u5957\u66F8\u865F\u8207\u5168\u5957\u5B9A\u50F9\uFF08\u5171 ", count, " \u518A\uFF09"] })] }), off && _jsx("p", { className: "note", children: "\u672A\u555F\u7528\uFF1A\u5C01\u5E95\u8207\u7248\u6B0A\u9801\u53EA\u5370\u5404\u518A\u81EA\u5DF1\u7684\u66F8\u865F\u8207\u5B9A\u50F9\u3002\u52FE\u9078\u4E0A\u65B9\u5373\u53EF\u555F\u7528\u3002" }), _jsxs("div", { className: `set-body${off ? ' is-off' : ''}`, children: [findings.length > 0 && (_jsx("ul", { className: "set-issues", children: findings.map((f) => (_jsxs("li", { className: `check check-${f.severity}`, children: [_jsx("span", { className: "check-badge", children: f.severity === 'error' ? '需修正' : '提醒' }), _jsxs("div", { className: "check-body", children: [_jsx("p", { className: "check-title", children: f.title }), _jsx("p", { className: "check-detail", children: f.detail })] })] }, f.id))) })), _jsx(Group, { title: "\u5168\u5957\u66F8\u865F", children: _jsxs("div", { className: "set-isbn", children: [_jsx(TextInput, { name: "set.isbn", label: "\u5168\u5957 ISBN", mono: true, value: set.isbn, placeholder: "978-7-\u2026", error: isbnError(set.isbn) ?? (clashes.length ? `與「${volumeName(project, clashes[0])}」的書號相同` : null), hint: setIsbn.status === 'valid' ? '校驗通過，與各冊書號都不同' : '套書另外申請的書號，與各冊書號不同', onChange: (v) => editSet('isbn', v) }), _jsx(MiniBarcode, { isbn: set.isbn })] }) }), _jsxs(Group, { title: "\u5168\u5957\u5B9A\u50F9", children: [_jsxs("div", { className: "segmented", role: "radiogroup", "aria-label": "\u5168\u5957\u5B9A\u50F9", children: [_jsx("button", { type: "button", role: "radio", "aria-checked": set.autoPrice, className: "segment", onClick: () => editSet('autoPrice', true), children: "\u5404\u518A\u5B9A\u50F9\u52A0\u7E3D" }), _jsx("button", { type: "button", role: "radio", "aria-checked": !set.autoPrice, className: "segment", onClick: () => {
                                            // 改成手動時，先帶入目前的合計，方便直接改成優惠價
                                            if (!set.price.trim() && sum.text)
                                                editSet('price', sum.text);
                                            editSet('autoPrice', false);
                                        }, children: "\u624B\u52D5\u586B\u5BEB" })] }), set.autoPrice ? (_jsxs("div", { className: "set-sum", "data-field-wrap": "set.price", children: [_jsx("p", { className: "set-sum-value", children: sum.text || '—' }), _jsx("p", { className: "field-hint", children: sum.mixed ? '各冊幣別不一致，請統一幣別或手動填寫全套定價。' : sum.total === null
                                            ? `${sum.missing.map((i) => volumeName(project, i)).join('、')}還沒有定價，補上後自動加總。`
                                            : `${project.volumes.map((v) => priceWithCurrency(v.price, v.currency).trim()).join(' ＋ ')}` }), _jsxs("label", { className: "toggle", children: [_jsx("input", { type: "checkbox", name: "set.countNote", checked: set.countNote, onChange: (e) => editSet('countNote', e.target.checked) }), _jsxs("span", { children: ["\u5F8C\u9762\u52A0\u4E0A\u518A\u6578\uFF0C\u4F8B\u5982\u300C\uFF08\u5168", cnCount(count), script === 'tc' ? '冊' : '册', "\uFF09\u300D"] })] })] })) : (_jsxs(_Fragment, { children: [_jsx(TextInput, { name: "set.price", label: "\u5168\u5957\u5B9A\u50F9", value: set.price, placeholder: sum.text || (script === 'tc' ? '全套定價 368.00 元' : '全套定价 368.00 元'), hint: sum.total !== null ? `各冊合計 ${sum.text}。全套優惠價可以低於合計。` : '各冊定價尚未填齊，無法提供合計。', onChange: (v) => editSet('price', v) }), _jsx(CurrencyInput, { name: "set.currency", price: set.price, value: set.currency, onChange: (v) => editSet('currency', v) })] }))] }), _jsx(Group, { title: "\u5404\u518A\u66F8\u865F\u8207\u5B9A\u50F9", children: _jsx(VolumeTable, { project: project, current: volume, setTotal: sum.total !== null ? sum.text : null }) }), _jsxs(Group, { title: "\u5370\u5728\u54EA\u88E1", children: [_jsx(ShowPicker, { label: "\u5C01\u5E95\u5B9A\u50F9", name: "set.backPrice", value: set.backPrice, onPick: (v) => editSet('backPrice', v) }), _jsx(ShowPicker, { label: "\u5C01\u5E95\u689D\u78BC", name: "set.backBarcode", value: set.backBarcode, onPick: (v) => editSet('backBarcode', v) }), _jsx("p", { className: "note", children: "\u5404\u518A\u53EF\u55AE\u7368\u8CFC\u8CB7\u6642\uFF0C\u901A\u5E38\u5370\u672C\u518A\u689D\u78BC\uFF1B\u53EA\u6210\u5957\u92B7\u552E\u6642\u6539\u5370\u5168\u5957\u689D\u78BC\u3002\u5169\u8005\u90FD\u5370\u6642\uFF0C\u5169\u500B\u689D\u78BC\u4E0A\u4E0B\u758A\u653E\u3001\u7E2E\u70BA 85%\uFF0C\u4E26\u5728\u66F8\u865F\u524D\u6A19\u51FA\u518A\u6B21\u8207\u300C\u5168\u5957\u300D\u3002" }), set.backBarcode === 'both' && project.content.qr.show && !hasBackFlap && (_jsx("p", { className: "note set-warn", children: "\u5E73\u88DD\u7121\u52D2\u53E3\u6642 QR Code \u4E5F\u5370\u5728\u5C01\u5E95\uFF0C\u4E09\u500B\u78BC\u758A\u5728\u4E00\u8D77\u9700\u8981\u8F03\u591A\u9AD8\u5EA6\uFF1B\u82E5\u5370\u524D\u6AA2\u67E5\u986F\u793A\u5C01\u5E95\u8D85\u51FA\u7248\u9762\uFF0C\u8ACB\u7CBE\u7C21\u5167\u5BB9\u63D0\u8981\u6216\u95DC\u9589 QR Code\u3002" })), _jsxs("label", { className: "toggle toggle-field", children: [_jsx("input", { type: "checkbox", name: "set.colophon", checked: set.colophon, onChange: (e) => editSet('colophon', e.target.checked) }), _jsx("span", { children: "\u7248\u6B0A\u9801\u8207 CIP \u52A0\u4E0A\u5168\u5957\u66F8\u865F\u8207\u5168\u5957\u5B9A\u50F9" })] })] })] })] }));
}
function ShowPicker({ label, name, value, onPick }) {
    return (_jsxs("div", { className: "field", "data-field-wrap": name, children: [_jsx("span", { className: "field-label", id: `${name}-label`, children: label }), _jsx("div", { className: "segmented", role: "radiogroup", "aria-labelledby": `${name}-label`, children: SET_SHOW.map((o) => (_jsx("button", { type: "button", role: "radio", "aria-checked": value === o.id, className: "segment", onClick: () => onPick(o.id), children: o.label }, o.id))) })] }));
}
/** 各冊一覽：直接在表格裡改書號與定價，重複的書號會標出來。 */
function VolumeTable({ project, current, setTotal }) {
    const edit = useEditor((s) => s.edit);
    const setVolume = useEditor((s) => s.setVolume);
    const setDigits = validateIsbn(bookSetOf(project).isbn);
    const digits = project.volumes.map((v) => { const x = validateIsbn(v.isbn); return x.status === 'valid' ? x.digits : ''; });
    return (_jsx("div", { className: "set-table-wrap", children: _jsxs("table", { className: "set-table", children: [_jsx("thead", { children: _jsxs("tr", { children: [_jsx("th", { scope: "col", children: "\u5206\u518A" }), _jsx("th", { scope: "col", children: "ISBN" }), _jsx("th", { scope: "col", children: "\u5B9A\u50F9" })] }) }), _jsx("tbody", { children: project.volumes.map((v, i) => {
                        const err = isbnError(v.isbn);
                        const dup = digits[i] && digits.some((d, j) => j !== i && d === digits[i]);
                        const clash = digits[i] && setDigits.status === 'valid' && setDigits.digits === digits[i];
                        const msg = err ?? (dup ? '與其他分冊重複' : clash ? '與全套書號相同' : null);
                        const name = volumeName(project, i);
                        return (_jsxs("tr", { className: i === current ? 'is-current' : undefined, children: [_jsx("th", { scope: "row", children: _jsx("button", { type: "button", className: "link-btn", onClick: () => setVolume(i), "aria-current": i === current ? 'true' : undefined, title: "\u5728\u53F3\u5074\u9810\u89BD\u9019\u4E00\u518A", children: name }) }), _jsxs("td", { children: [_jsx("input", { className: "input num", name: `volumes.${i}.isbn`, "aria-label": `${name} ISBN`, autoComplete: "off", value: v.isbn, placeholder: "978-7-\u2026", "aria-invalid": msg ? true : undefined, onChange: (e) => edit(`volume.${i}.isbn`, (p) => { p.volumes[i].isbn = e.target.value; }) }), msg && _jsx("span", { className: "set-cell-error", role: "alert", children: msg })] }), _jsx("td", { children: _jsx("input", { className: "input", name: `volumes.${i}.price`, "aria-label": `${name}定價`, autoComplete: "off", value: v.price, placeholder: project.style.script === 'tc' ? '定價 128.00 元' : '定价 128.00 元', onChange: (e) => edit(`volume.${i}.price`, (p) => { p.volumes[i].price = e.target.value; }) }) })] }, v.id));
                    }) }), _jsx("tfoot", { children: _jsxs("tr", { children: [_jsx("th", { scope: "row", children: "\u5408\u8A08" }), _jsx("td", {}), _jsx("td", { className: "set-total", children: setTotal ?? '定價未填齊' })] }) })] }) }));
}
function MiniBarcode({ isbn }) {
    const v = validateIsbn(isbn);
    const modules = v.status === 'valid' ? ean13Modules(v.digits) : null;
    if (!modules)
        return _jsx("div", { className: "set-barcode is-empty", "aria-hidden": "true", children: _jsx("span", { children: "\u689D\u78BC" }) });
    return (_jsxs("div", { className: "set-barcode", children: [_jsx("svg", { viewBox: `0 0 ${modules.length} 62`, preserveAspectRatio: "none", shapeRendering: "crispEdges", role: "img", "aria-label": `全套條碼 EAN-13 ${v.digits}`, children: modules.map((m, i) => (m.bar ? _jsx("rect", { x: i, y: 0, width: 1, height: m.guard ? 62 : 55 }, i) : null)) }), _jsx("span", { className: "num", children: humanReadable(v.digits) })] }));
}
/** 右側預覽：目前分冊的封底與版權頁。 */
function SetPreview({ project, volume }) {
    const book = bookOf(project, volume);
    const id = project.id;
    return (_jsxs("aside", { className: "set-preview", "aria-label": "\u9810\u89BD", children: [_jsxs("h2", { className: "set-preview-title", children: [volumeName(project, volume), "\u7684\u5C01\u5E95"] }), _jsx("a", { className: "set-back", href: routeHref(projectRoute(id, 'cover', 'back')), title: "\u5230\u5C01\u9762\u7DE8\u8F2F\u5C01\u5E95", children: _jsx(BackThumb, { book: book, height: 420 }) }), _jsxs("h2", { className: "set-preview-title", children: [volumeName(project, volume), "\u7684\u7248\u6B0A\u9801"] }), _jsx(ColophonCard, { project: project, volume: volume }), _jsxs("p", { className: "note", children: ["\u7248\u6B0A\u9801\u5176\u4ED6\u6B04\u4F4D\u5728", _jsx("a", { href: routeHref(projectRoute(id, 'info', 'colophon')), children: "\u300C\u7248\u6B0A\u9801\u300D\u9801\u9762" }), "\u586B\u5BEB\uFF1B\u5C01\u9762\u8207\u5167\u6587\u6392\u7248\u7528\u7684\u662F\u540C\u4E00\u5F35\u7248\u6B0A\u9801\u3002"] })] }));
}
