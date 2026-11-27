import { jsx as _jsx } from "react/jsx-runtime";
import { useLayoutEffect, useRef, useState } from 'react';
import { PANEL_MAX, PANEL_MIN, useLayoutPrefs } from './layoutPrefs';
/** 左側面板右緣的拖曳把手：拖曳或用方向鍵調整寬度，雙擊恢復預設。 */
export function PanelResizer() {
    const panelW = useLayoutPrefs((s) => s.panelW);
    const setPanelW = useLayoutPrefs((s) => s.setPanelW);
    const start = useRef(null);
    const width = (el) => el.parentElement?.getBoundingClientRect().width ?? 360;
    // 沒有自訂寬度時，讀屏軟體也要知道目前寬度：量一次面板
    const self = useRef(null);
    const [measured, setMeasured] = useState(360);
    useLayoutEffect(() => {
        if (self.current)
            setMeasured(Math.round(width(self.current)));
    }, [panelW]);
    return (_jsx("div", { ref: self, className: "panel-resizer", role: "separator", "aria-orientation": "vertical", "aria-label": "\u8ABF\u6574\u9762\u677F\u5BEC\u5EA6", "aria-valuemin": PANEL_MIN, "aria-valuemax": PANEL_MAX, "aria-valuenow": panelW ?? measured, "aria-valuetext": `${panelW ?? measured} 像素`, tabIndex: 0, title: "\u62D6\u66F3\u8ABF\u6574\u5BEC\u5EA6\uFF0C\u96D9\u64CA\u6062\u5FA9\u9810\u8A2D", onDoubleClick: () => setPanelW(null), onKeyDown: (e) => {
            if (e.key !== 'ArrowLeft' && e.key !== 'ArrowRight')
                return;
            e.preventDefault();
            setPanelW(width(e.currentTarget) + (e.key === 'ArrowRight' ? 16 : -16));
        }, onPointerDown: (e) => {
            e.currentTarget.setPointerCapture(e.pointerId);
            start.current = { x: e.clientX, w: width(e.currentTarget) };
        }, onPointerMove: (e) => {
            if (!start.current)
                return;
            setPanelW(start.current.w + e.clientX - start.current.x);
        }, onPointerUp: () => { start.current = null; }, onPointerCancel: () => { start.current = null; } }));
}
