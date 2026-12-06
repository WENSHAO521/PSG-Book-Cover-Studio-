import { jsx as _jsx, jsxs as _jsxs } from "react/jsx-runtime";
import { finishPreviewCss } from '../template/finishes';
import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { geometry, PX_PER_MM, round } from '../core/geometry';
import { CoverBody } from '../template/CoverBody';
import { isEngineRendered } from '../template/coverTemplates';
import { masterForTemplate } from '../template/masters';
import { EDIT_LIMITS } from '../cover/engine/edits';
import { Icon } from './fields';
import { useEditor } from './store';
import { applyCoverDraft, useCoverPreview } from './coverPreview';
const STEPS = [0.25, 0.33, 0.5, 0.67, 0.75, 1, 1.25, 1.5, 2, 3];
export function Canvas({ book, onPick, onPickElement }) {
    const selected = useEditor((s) => s.selected);
    const projectId = useEditor((s) => s.project?.id);
    const draft = useCoverPreview((s) => s.draft);
    const previewBook = useMemo(() => draft?.projectId === projectId && draft ? { ...book, style: applyCoverDraft(book.style, draft) } : book, [book, draft, projectId]);
    const guides = useEditor((s) => s.guides);
    const proOn = useEditor((s) => s.pro);
    const element = useEditor((s) => s.element);
    const setElement = useEditor((s) => s.setElement);
    const edit = useEditor((s) => s.edit);
    const pro = proOn && isEngineRendered(book.style.template);
    // 文衡的書稿存 classic，調整存在母版 ID（pcm-wenheng）下
    const tplId = masterForTemplate(book.style.template)?.id ?? book.style.template;
    const elemEdits = book.style.coverEdits?.[tplId];
    const setGuides = useEditor((s) => s.setGuides);
    const viewport = useRef(null);
    const stage = useRef(null);
    const [zoom, setZoom] = useState('fit');
    const [fit, setFit] = useState(1);
    const g = useMemo(() => geometry(book.spec, 'print'), [book.spec]);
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
    // 專業編輯：標出選取中的元素
    useEffect(() => {
        const root = stage.current;
        if (!root)
            return;
        root.querySelectorAll('.is-el-picked').forEach((el) => el.classList.remove('is-el-picked'));
        if (pro && element)
            root.querySelectorAll(`[data-el="${CSS.escape(element)}"]`).forEach((el) => el.classList.add('is-el-picked'));
    }, [pro, element, book]);
    const moveElement = (key, dx, dy, tag) => edit(`coverEdits.${tplId}.${key}.${tag}`, (p) => {
        const all = (p.style.coverEdits ??= {});
        const mine = (all[tplId] ??= {});
        const r = (n) => Math.round(Math.max(-EDIT_LIMITS.d, Math.min(EDIT_LIMITS.d, n)) * 10) / 10;
        const next = { ...mine[key], dx: r(dx), dy: r(dy) };
        if (!next.dx)
            delete next.dx;
        if (!next.dy)
            delete next.dy;
        if (Object.keys(next).length)
            mine[key] = next;
        else
            delete mine[key];
        if (!Object.keys(mine).length)
            delete all[tplId];
        if (!Object.keys(all).length)
            delete p.style.coverEdits;
    });
    const drag = useRef(null);
    const onPointerDown = (e) => {
        if (!pro || e.button !== 0)
            return;
        // 疊印副本（data-ghost-of）點到時選取它所複製的元素
        const target = e.target.closest('[data-el], [data-ghost-of]');
        if (!target || !stage.current?.contains(target))
            return;
        const key = target.dataset.el ?? target.dataset.ghostOf;
        const cur = elemEdits?.[key];
        drag.current = { key, x: e.clientX, y: e.clientY, dx: cur?.dx ?? 0, dy: cur?.dy ?? 0, els: [...stage.current.querySelectorAll(`[data-el="${CSS.escape(key)}"], [data-ghost-of="${CSS.escape(key)}"]`)], moved: false };
        e.currentTarget.setPointerCapture(e.pointerId);
        setElement(key);
        onPickElement?.(key);
        e.preventDefault();
    };
    const onPointerMove = (e) => {
        const d = drag.current;
        if (!d)
            return;
        const k = scale * PX_PER_MM;
        const mx = (e.clientX - d.x) / k;
        const my = (e.clientY - d.y) / k;
        if (!d.moved && Math.hypot(mx, my) < 0.3)
            return;
        d.moved = true;
        // SVG 元素（館藏圖像）以使用者座標（毫米）位移，HTML 元素以 mm
        d.els.forEach((el) => { el.style.translate = el instanceof SVGElement ? `${d.dx + mx}px ${d.dy + my}px` : `${d.dx + mx}mm ${d.dy + my}mm`; });
    };
    const onPointerUp = (e) => {
        const d = drag.current;
        drag.current = null;
        if (!d?.moved)
            return;
        const k = scale * PX_PER_MM;
        moveElement(d.key, d.dx + (e.clientX - d.x) / k, d.dy + (e.clientY - d.y) / k, 'drag');
    };
    const onKeyDown = (e) => {
        if (!pro || !element)
            return;
        const step = e.shiftKey ? 5 : 0.5;
        const v = { ArrowLeft: [-step, 0], ArrowRight: [step, 0], ArrowUp: [0, -step], ArrowDown: [0, step] }[e.key];
        if (e.key === 'Escape') {
            setElement(null);
            return;
        }
        if (!v)
            return;
        e.preventDefault();
        const cur = elemEdits?.[element];
        moveElement(element, (cur?.dx ?? 0) + v[0], (cur?.dy ?? 0) + v[1], 'nudge');
    };
    const current = Math.round(scale * 100);
    const stepZoom = (dir) => {
        const next = dir > 0 ? STEPS.find((s) => s > scale + 0.001) : [...STEPS].reverse().find((s) => s < scale - 0.001);
        if (next)
            setZoom(next);
    };
    return (_jsxs("section", { className: "canvas", "aria-label": "\u5C01\u9762\u756B\u5E03", children: [_jsx("div", { className: "canvas-viewport", ref: viewport, tabIndex: pro ? 0 : undefined, onKeyDown: onKeyDown, onPointerDown: onPointerDown, onPointerMove: onPointerMove, onPointerUp: onPointerUp, onClick: (e) => {
                    if (pro)
                        return;
                    const target = e.target.closest('[data-field], [data-panel]');
                    if (!target || !stage.current?.contains(target))
                        return;
                    onPick(target.dataset.field ?? `panel:${target.dataset.panel}`);
                }, children: _jsx("div", { className: "canvas-stage", style: { width: w * scale, height: (h + RULER) * scale }, children: _jsxs("div", { ref: stage, style: { transform: `scale(${scale})`, transformOrigin: '0 0', width: w }, children: [_jsx("div", { className: "ruler", "aria-hidden": "true", style: { height: RULER }, children: g.panels.map((p) => (_jsxs("div", { style: { width: p.width * PX_PER_MM }, children: [p.label, " ", _jsx("span", { className: "num", children: round(p.width) })] }, p.key))) }), _jsxs("div", { className: `canvas-jacket${pro ? ' is-pro' : ''}`, id: "canvas-jacket", children: [_jsx(CoverBody, { book: previewBook, screen: true }), guides && _jsx(ScreenGuides, { book: book }), guides && _jsx("style", { children: finishPreviewCss(previewBook.style, '#canvas-jacket') })] })] }) }) }), _jsxs("div", { className: "canvas-bar", children: [_jsxs("span", { className: "num readout-inline", children: ["\u6DE8\u5C3A\u5BF8 ", g.trim.width, " \u00D7 ", g.trim.height, " mm\uFF0C\u542B\u51FA\u8840 ", g.bleedBox.width, " \u00D7 ", g.bleedBox.height, " mm"] }), _jsxs("div", { className: "canvas-tools", children: [_jsxs("label", { className: "toggle", children: [_jsx("input", { type: "checkbox", checked: guides, onChange: (e) => setGuides(e.target.checked) }), _jsx("span", { children: "\u8F14\u52A9\u7DDA" })] }), _jsxs("div", { className: "zoom", role: "group", "aria-label": "\u7E2E\u653E", children: [_jsx("button", { type: "button", className: "icon-btn", "aria-label": "\u7E2E\u5C0F", onClick: () => stepZoom(-1), children: _jsx(Icon, { name: "minus" }) }), _jsxs("output", { className: "num", "aria-live": "polite", children: [current, "%"] }), _jsx("button", { type: "button", className: "icon-btn", "aria-label": "\u653E\u5927", onClick: () => stepZoom(1), children: _jsx(Icon, { name: "plus" }) }), _jsx("button", { type: "button", className: "btn btn-quiet btn-sm", "aria-pressed": zoom === 'fit', onClick: () => setZoom('fit'), children: "\u7B26\u5408\u8996\u7A97" }), _jsx("button", { type: "button", className: "btn btn-quiet btn-sm", "aria-pressed": zoom === 1, onClick: () => setZoom(1), children: "100%" })] })] })] })] }));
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
