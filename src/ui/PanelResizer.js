import { jsx as _jsx } from "react/jsx-runtime";
import { useContext, useLayoutEffect, useRef, useState } from 'react';
import { PANEL_MAX, PANEL_MIN, useLayoutPrefs, WorkspaceLayoutContext } from './layoutPrefs';
/** 左側面板右緣的拖曳把手：拖曳或用方向鍵調整寬度，雙擊恢復預設。 */
export function PanelResizer() {
    const workspace = useContext(WorkspaceLayoutContext);
    const updateWidth = useLayoutPrefs((s) => s.setPanelW);
    const setPanelW = (w) => updateWidth(w, workspace);
    const start = useRef(null);
    const frame = useRef(null);
    const finish = () => {
        if (frame.current !== null)
            cancelAnimationFrame(frame.current);
        frame.current = null;
        const drag = start.current;
        start.current = null;
        if (drag)
            setPanelW(drag.next);
    };
    useLayoutEffect(() => () => {
        if (frame.current !== null)
            cancelAnimationFrame(frame.current);
        frame.current = null;
        if (start.current)
            updateWidth(start.current.next, workspace);
        start.current = null;
    }, [updateWidth, workspace]);
    const width = (el) => el.parentElement?.getBoundingClientRect().width ?? 360;
    // 沒有自訂寬度時，讀屏軟體也要知道目前寬度：量一次面板
    const self = useRef(null);
    const [measured, setMeasured] = useState(360);
    useLayoutEffect(() => {
        const el = self.current;
        if (!el?.parentElement)
            return;
        const update = () => { const w = width(el); if (w > 0)
            setMeasured(Math.round(w)); };
        update();
        const observer = new ResizeObserver(update);
        observer.observe(el.parentElement);
        return () => observer.disconnect();
    }, []);
    return (_jsx("div", { ref: self, className: "panel-resizer", role: "separator", "aria-orientation": "vertical", "aria-label": "\u8ABF\u6574\u9762\u677F\u5BEC\u5EA6", "aria-valuemin": PANEL_MIN, "aria-valuemax": PANEL_MAX, "aria-valuenow": Math.min(PANEL_MAX, Math.max(PANEL_MIN, measured)), "aria-valuetext": `${measured} 像素`, tabIndex: 0, title: "\u62D6\u66F3\u8ABF\u6574\u5BEC\u5EA6\uFF0C\u96D9\u64CA\u6062\u5FA9\u9810\u8A2D", onDoubleClick: () => setPanelW(null), onKeyDown: (e) => {
            if (!['ArrowLeft', 'ArrowRight', 'Home', 'End'].includes(e.key))
                return;
            e.preventDefault();
            if (e.key === 'Home')
                setPanelW(PANEL_MIN);
            else if (e.key === 'End')
                setPanelW(PANEL_MAX);
            else
                setPanelW(width(e.currentTarget) + (e.key === 'ArrowRight' ? 16 : -16));
        }, onPointerDown: (e) => {
            if (!e.isPrimary || e.button !== 0)
                return;
            e.currentTarget.setPointerCapture(e.pointerId);
            const w = width(e.currentTarget);
            start.current = { x: e.clientX, w, next: w };
        }, onPointerMove: (e) => {
            if (!start.current)
                return;
            start.current.next = start.current.w + e.clientX - start.current.x;
            if (frame.current === null)
                frame.current = requestAnimationFrame(() => {
                    frame.current = null;
                    if (start.current)
                        updateWidth(start.current.next, workspace, false);
                });
        }, onPointerUp: (e) => {
            if (start.current)
                start.current.next = start.current.w + e.clientX - start.current.x;
            finish();
        }, onPointerCancel: finish, onLostPointerCapture: finish }));
}
