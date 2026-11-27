import { jsx as _jsx, jsxs as _jsxs } from "react/jsx-runtime";
import { finishPreviewCss } from '../template/finishes';
import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { geometry, PX_PER_MM, round } from '../core/geometry';
import { Jacket } from '../template/Jacket';
import { Icon } from './fields';
import { useEditor } from './store';
const STEPS = [0.25, 0.33, 0.5, 0.67, 0.75, 1, 1.25, 1.5, 2, 3];
export function Canvas({ book, onPick }) {
    const selected = useEditor((s) => s.selected);
    const guides = useEditor((s) => s.guides);
    const setGuides = useEditor((s) => s.setGuides);
    const viewport = useRef(null);
    const stage = useRef(null);
    const [zoom, setZoom] = useState('fit');
    const [fit, setFit] = useState(1);
    const g = geometry(book.spec, 'print');
    const w = g.trim.width * PX_PER_MM;
    const h = g.trim.height * PX_PER_MM;
    const RULER = 28;
    useLayoutEffect(() => {
        const el = viewport.current;
        if (!el)
            return;
        const measure = () => {
            const pad = 64;
            setFit(Math.max(0.1, Math.min((el.clientWidth - pad) / w, (el.clientHeight - pad - RULER) / (h + RULER), 3)));
        };
        measure();
        const ro = new ResizeObserver(measure);
        ro.observe(el);
        return () => ro.disconnect();
    }, [w, h]);
    // 畫布與編輯欄位同步高亮
    useEffect(() => {
        const root = stage.current;
        if (!root)
            return;
        root.querySelectorAll('.is-picked').forEach((el) => el.classList.remove('is-picked'));
        if (!selected)
            return;
        const sel = selected.startsWith('panel:') ? `[data-panel="${selected.slice(6)}"]` : `[data-field="${CSS.escape(selected)}"]`;
        root.querySelectorAll(sel).forEach((el) => el.classList.add('is-picked'));
    }, [selected, book]);
    const scale = zoom === 'fit' ? fit : zoom;
    const current = Math.round(scale * 100);
    const stepZoom = (dir) => {
        const next = dir > 0 ? STEPS.find((s) => s > scale + 0.001) : [...STEPS].reverse().find((s) => s < scale - 0.001);
        if (next)
            setZoom(next);
    };
    return (_jsxs("section", { className: "canvas", "aria-label": "\u5C01\u9762\u756B\u5E03", children: [_jsx("div", { className: "canvas-viewport", ref: viewport, onClick: (e) => {
                    const target = e.target.closest('[data-field], [data-panel]');
                    if (!target || !stage.current?.contains(target))
                        return;
                    onPick(target.dataset.field ?? `panel:${target.dataset.panel}`);
                }, children: _jsx("div", { className: "canvas-stage", style: { width: w * scale, height: (h + RULER) * scale }, children: _jsxs("div", { ref: stage, style: { transform: `scale(${scale})`, transformOrigin: '0 0', width: w }, children: [_jsx("div", { className: "ruler", "aria-hidden": "true", style: { height: RULER }, children: g.panels.map((p) => (_jsxs("div", { style: { width: p.width * PX_PER_MM }, children: [p.label, " ", _jsx("span", { className: "num", children: round(p.width) })] }, p.key))) }), _jsxs("div", { className: "canvas-jacket", id: "canvas-jacket", children: [_jsx(Jacket, { book: book, screen: true }), guides && _jsx(ScreenGuides, { book: book }), guides && _jsx("style", { children: finishPreviewCss(book.style, '#canvas-jacket') })] })] }) }) }), _jsxs("div", { className: "canvas-bar", children: [_jsxs("span", { className: "num readout-inline", children: ["\u6DE8\u5C3A\u5BF8 ", g.trim.width, " \u00D7 ", g.trim.height, " mm\uFF0C\u542B\u51FA\u8840 ", g.bleedBox.width, " \u00D7 ", g.bleedBox.height, " mm"] }), _jsxs("div", { className: "canvas-tools", children: [_jsxs("label", { className: "toggle", children: [_jsx("input", { type: "checkbox", checked: guides, onChange: (e) => setGuides(e.target.checked) }), _jsx("span", { children: "\u8F14\u52A9\u7DDA" })] }), _jsxs("div", { className: "zoom", role: "group", "aria-label": "\u7E2E\u653E", children: [_jsx("button", { type: "button", className: "icon-btn", "aria-label": "\u7E2E\u5C0F", onClick: () => stepZoom(-1), children: _jsx(Icon, { name: "minus" }) }), _jsxs("output", { className: "num", "aria-live": "polite", children: [current, "%"] }), _jsx("button", { type: "button", className: "icon-btn", "aria-label": "\u653E\u5927", onClick: () => stepZoom(1), children: _jsx(Icon, { name: "plus" }) }), _jsx("button", { type: "button", className: "btn btn-quiet btn-sm", "aria-pressed": zoom === 'fit', onClick: () => setZoom('fit'), children: "\u7B26\u5408\u8996\u7A97" }), _jsx("button", { type: "button", className: "btn btn-quiet btn-sm", "aria-pressed": zoom === 1, onClick: () => setZoom(1), children: "100%" })] })] })] })] }));
}
/** 螢幕輔助線：折線與各面安全區（毫米座標）。 */
function ScreenGuides({ book }) {
    const g = geometry(book.spec, 'digital');
    return (_jsxs("svg", { className: "screen-guides", viewBox: `0 0 ${g.trim.width} ${g.trim.height}`, preserveAspectRatio: "none", "aria-hidden": "true", children: [g.panels.map((p) => {
                const s = p.key === 'spine' ? Math.min(3, p.width * 0.2) : p.key.endsWith('Flap') ? 8 : 10;
                const sy = p.key.endsWith('Flap') ? 8 : 10;
                return _jsx("rect", { className: "guide-safe", x: p.x + s, y: sy, width: Math.max(0.5, p.width - 2 * s), height: g.trim.height - 2 * sy }, p.key);
            }), g.panels.slice(1).map((p) => (_jsx("line", { className: "guide-fold", x1: p.x, y1: 0, x2: p.x, y2: g.trim.height }, p.key))), g.hinge !== undefined && g.panels.filter((p) => p.key === 'spine').flatMap((p) => [p.x - g.hinge, p.x + p.width + g.hinge]).map((x) => (_jsx("line", { className: "guide-fold guide-hinge", x1: x, y1: 0, x2: x, y2: g.trim.height }, `h${x}`)))] }));
}
