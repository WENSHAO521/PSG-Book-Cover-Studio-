import { jsx as _jsx, jsxs as _jsxs } from "react/jsx-runtime";
import { QjywMark } from '../template/QjywMark';
import { useEffect, useId, useRef, useState } from 'react';
import { useEditor } from './store';
import { useFrameInput } from './useFrameInput';
/** 欄位外框：標籤、說明、與畫布選取同步的高亮。 */
export function Field({ name, label, hint, children, error }) {
    const id = useId();
    const selected = useEditor((s) => s.selected === name);
    const ref = useRef(null);
    useEffect(() => {
        if (!selected || !ref.current)
            return;
        ref.current.scrollIntoView({ block: 'nearest' });
        const input = ref.current.querySelector('input, textarea, select');
        if (input && !ref.current.contains(document.activeElement))
            input.focus({ preventScroll: true });
    }, [selected]);
    return (_jsxs("div", { ref: ref, className: `field${selected ? ' is-selected' : ''}${error ? ' has-error' : ''}`, "data-field-wrap": name, children: [_jsx("label", { className: "field-label", htmlFor: id, children: label }), children(id), _jsx("p", { className: "field-hint", id: `${id}-hint`, role: error ? 'alert' : undefined, children: error ?? hint ?? '' })] }));
}
const useFocusSelect = (name) => {
    const select = useEditor((s) => s.select);
    return () => select(name);
};
export function TextInput({ name, label, value, onChange, hint, error, placeholder, mono }) {
    const onFocus = useFocusSelect(name);
    return (_jsx(Field, { name: name, label: label, hint: hint, error: error, children: (id) => (_jsx("input", { id: id, name: name, className: mono ? 'input num' : 'input', type: "text", autoComplete: "off", value: value, placeholder: placeholder, "aria-invalid": error ? true : undefined, "aria-describedby": `${id}-hint`, onFocus: onFocus, onChange: (e) => onChange(e.target.value) })) }));
}
export function TextArea({ name, label, value, onChange, hint, rows = 3 }) {
    const onFocus = useFocusSelect(name);
    return (_jsx(Field, { name: name, label: label, hint: hint, children: (id) => (_jsx("textarea", { id: id, name: name, className: "input", rows: rows, value: value, "aria-describedby": `${id}-hint`, onFocus: onFocus, onChange: (e) => onChange(e.target.value) })) }));
}
export function NumberInput({ name, label, value, onChange, min, max, step = 0.5, unit = 'mm', hint }) {
    const onFocus = useFocusSelect(name);
    // 輸入中保留原始字串，像把 240 改成 300 時的「3」「30」不會被擋掉；離開欄位時再夾到合法範圍
    const [draft, setDraft] = useState(null);
    const deferred = name.startsWith('layout.');
    const input = useFrameInput(value, onChange, undefined, deferred ? 120 : 0);
    const clamp = (v) => Math.min(max, Math.max(min, v));
    return (_jsx(Field, { name: name, label: label, hint: hint, children: (id) => (_jsxs("div", { className: "input-unit", children: [_jsx("input", { id: id, name: name, className: "input num", type: "number", inputMode: "decimal", min: min, max: max, step: step, value: draft ?? (Number.isFinite(input.value) ? String(input.value) : ''), "aria-describedby": `${id}-hint`, onFocus: onFocus, onChange: (e) => {
                        setDraft(e.target.value);
                        const v = e.target.valueAsNumber;
                        if (Number.isFinite(v) && v >= min && v <= max) {
                            if (deferred)
                                input.update(v);
                            else
                                onChange(v);
                        }
                    }, onBlur: (e) => {
                        const v = e.target.valueAsNumber;
                        input.flush();
                        if (Number.isFinite(v) && clamp(v) !== input.value)
                            onChange(clamp(v));
                        setDraft(null);
                    } }), unit && _jsx("span", { className: "unit", children: unit })] })) }));
}
/** 百分比滑桿，旁邊顯示目前數值。 */
export function RangeInput({ name, label, value, onChange, min, max, step = 5, hint, coverPreview }) {
    const onFocus = useFocusSelect(name);
    const input = useFrameInput(value, onChange, coverPreview, name.startsWith('layout.art.') ? 140 : 0);
    return (_jsx(Field, { name: name, label: label, hint: hint, children: (id) => (_jsxs("div", { className: "range-row", children: [_jsx("input", { id: id, name: name, type: "range", className: "range", min: min, max: max, step: step, value: input.value, "aria-describedby": `${id}-hint`, onFocus: onFocus, onChange: (e) => input.update(e.target.valueAsNumber), onBlur: input.flush, onPointerUp: input.flush, onPointerCancel: input.flush, onKeyUp: input.flush }), _jsxs("output", { className: "num", htmlFor: id, children: [input.value, "%"] })] })) }));
}
/**
 * 把使用者貼上的顏色轉成 #rrggbb：接受 #8A2B22、8a2b22、#abc、rgb(138, 43, 34) 或 138 43 34。認不出回傳 null。
 */
export function parseColor(input) {
    const s = input.trim().toLowerCase();
    const hex = s.replace(/^#/, '');
    if (/^[0-9a-f]{6}$/.test(hex))
        return `#${hex}`;
    if (/^[0-9a-f]{3}$/.test(hex))
        return `#${[...hex].map((c) => c + c).join('')}`;
    const nums = s.replace(/^rgba?\(|\)$/g, '').split(/[\s,，、]+/).filter(Boolean);
    if (nums.length === 3 && nums.every((n) => /^\d{1,3}$/.test(n) && Number(n) <= 255))
        return `#${nums.map((n) => Number(n).toString(16).padStart(2, '0')).join('')}`;
    return null;
}
/** 色塊旁的色碼欄：直接打或貼上色碼就改色，不必在瀏覽器的 R/G/B 面板逐格輸入。 */
export function HexInput({ value, onChange, label }) {
    const [draft, setDraft] = useState(null);
    const bad = draft !== null && draft.trim() !== '' && parseColor(draft) === null;
    return (_jsx("input", { className: `input hex-input num${bad ? ' is-invalid' : ''}`, "aria-label": `${label}色碼`, "aria-invalid": bad || undefined, spellCheck: false, placeholder: "#RRGGBB", value: draft ?? value.toUpperCase(), onChange: (e) => { setDraft(e.target.value); const c = parseColor(e.target.value); if (c && c !== value.toLowerCase())
            onChange(c); }, onFocus: (e) => e.target.select(), onBlur: () => setDraft(null), onKeyDown: (e) => { if (e.key === 'Enter')
            e.target.blur(); if (e.key === 'Escape') {
            setDraft(null);
            e.target.blur();
        } } }));
}
/** 原生色彩選擇器保持即時顯示，合併同一畫格的輸入。 */
export function ColorInput({ label, value, onChange, coverPreview }) {
    const input = useFrameInput(value, onChange, coverPreview);
    return (_jsx(Field, { name: "palette", label: label, children: (id) => (_jsxs("div", { className: "color-row", children: [_jsx("input", { id: id, type: "color", className: "swatch", value: input.value, onChange: (e) => input.update(e.target.value), onBlur: input.flush }), _jsx(HexInput, { label: label, value: input.value, onChange: (v) => { input.update(v); input.flush(); } })] })) }));
}
/** 可增刪、排序的文字清單（段落、關鍵詞、資訊行）。 */
export function ListInput({ name, label, items, onChange, addLabel, rows = 3, single, hint }) {
    const onFocus = useFocusSelect(name);
    const update = (i, v) => onChange(items.map((x, j) => (j === i ? v : x)));
    return (_jsx(Field, { name: name, label: label, hint: hint, children: (id) => (_jsxs("div", { className: "list", id: id, role: "group", "aria-label": label, children: [items.map((item, i) => (_jsxs("div", { className: "list-row", children: [single ? (_jsx("input", { className: "input", name: `${name}-${i}`, "aria-label": `${label} ${i + 1}`, value: item, onFocus: onFocus, onChange: (e) => update(i, e.target.value) })) : (_jsx("textarea", { className: "input", name: `${name}-${i}`, "aria-label": `${label} ${i + 1}`, rows: rows, value: item, onFocus: onFocus, onChange: (e) => update(i, e.target.value) })), _jsx(RowActions, { index: i, count: items.length, label: `${label} ${i + 1}`, onMove: (to) => onChange(move(items, i, to)), onRemove: () => onChange(items.filter((_, j) => j !== i)) })] }, i))), _jsx("button", { type: "button", className: "btn btn-quiet", onClick: () => onChange([...items, '']), children: addLabel })] })) }));
}
export function RowActions({ index, count, label, onMove, onRemove }) {
    return (_jsxs("div", { className: "row-actions", children: [_jsx("button", { type: "button", className: "icon-btn", "aria-label": `${label} 上移`, disabled: index === 0, onClick: () => onMove(index - 1), children: _jsx(Icon, { name: "up" }) }), _jsx("button", { type: "button", className: "icon-btn", "aria-label": `${label} 下移`, disabled: index === count - 1, onClick: () => onMove(index + 1), children: _jsx(Icon, { name: "down" }) }), _jsx("button", { type: "button", className: "icon-btn", "aria-label": `刪除${label}`, onClick: onRemove, children: _jsx(Icon, { name: "remove" }) })] }));
}
export function move(list, from, to) {
    if (to < 0 || to >= list.length)
        return list;
    const next = list.slice();
    const [item] = next.splice(from, 1);
    next.splice(to, 0, item);
    return next;
}
const PATHS = {
    up: 'M4 10l4-4 4 4',
    down: 'M4 6l4 4 4-4',
    remove: 'M4 4l8 8M12 4l-8 8',
    grip: 'M6 3.5v1M10 3.5v1M6 7.5v1M10 7.5v1M6 11.5v1M10 11.5v1',
    undo: 'M5 4L2 7l3 3M2 7h8a4 4 0 010 8H7',
    redo: 'M11 4l3 3-3 3M14 7H6a4 4 0 000 8h3',
    plus: 'M8 3v10M3 8h10',
    minus: 'M3 8h10',
    back: 'M10 3L5 8l5 5',
    check: 'M3 8.5l3 3 7-7',
    alert: 'M8 3v6M8 12v1',
    copy: 'M5 5h8v8H5zM3 11V3h8',
    chevron: 'M6 4l4 4-4 4',
    focus: 'M2 5V2h3M11 2h3v3M14 11v3h-3M5 14H2v-3',
    star: 'M8 2l1.8 3.9 4.2.5-3.1 2.9.8 4.2L8 11.4l-3.7 2.1.8-4.2L2 6.4l4.2-.5z',
    history: 'M2.5 8a5.5 5.5 0 105.5-5.5A5.5 5.5 0 004 4.3M3.5 2v2.8h2.8M8 5v3.2l2 1.3',
};
export function Icon({ name }) {
    return (_jsx("svg", { className: "icon", width: "16", height: "16", viewBox: "0 0 24 24", fill: "none", stroke: "currentColor", strokeWidth: "2", strokeLinecap: "round", strokeLinejoin: "round", "aria-hidden": "true", children: _jsx("path", { transform: "scale(1.5)", vectorEffect: "non-scaling-stroke", strokeWidth: "1.5", d: PATHS[name] ?? '' }) }));
}
/** 網站標誌：攤平的書封（勒口、封底、書脊、封面、勒口），與分頁圖示同一個圖形。 */
export function LogoMark({ size = 28 }) {
    return _jsx(QjywMark, { className: "logo-mark", size: size, decorative: true });
}
export function Wordmark() {
    return (_jsxs("span", { className: "wordmark-text", children: [_jsx(LogoMark, {}), _jsx("span", { className: "wordmark-name", children: "\u5168\u666F\u5370\u52D9" })] }));
}
