import { useLayoutEffect, useRef, useState } from 'react';
import { PANEL_MAX, PANEL_MIN, useLayoutPrefs } from './layoutPrefs';

/** 左側面板右緣的拖曳把手：拖曳或用方向鍵調整寬度，雙擊恢復預設。 */
export function PanelResizer() {
  const panelW = useLayoutPrefs((s) => s.panelW);
  const setPanelW = useLayoutPrefs((s) => s.setPanelW);
  const start = useRef<{ x: number; w: number } | null>(null);
  const width = (el: HTMLElement) => el.parentElement?.getBoundingClientRect().width ?? 360;
  // 沒有自訂寬度時，讀屏軟體也要知道目前寬度：量一次面板
  const self = useRef<HTMLDivElement>(null);
  const [measured, setMeasured] = useState(360);
  useLayoutEffect(() => {
    if (self.current) setMeasured(Math.round(width(self.current)));
  }, [panelW]);
  return (
    <div
      ref={self}
      className="panel-resizer"
      role="separator"
      aria-orientation="vertical"
      aria-label="調整面板寬度"
      aria-valuemin={PANEL_MIN}
      aria-valuemax={PANEL_MAX}
      aria-valuenow={panelW ?? measured}
      aria-valuetext={`${panelW ?? measured} 像素`}
      tabIndex={0}
      title="拖曳調整寬度，雙擊恢復預設"
      onDoubleClick={() => setPanelW(null)}
      onKeyDown={(e) => {
        if (e.key !== 'ArrowLeft' && e.key !== 'ArrowRight') return;
        e.preventDefault();
        setPanelW(width(e.currentTarget) + (e.key === 'ArrowRight' ? 16 : -16));
      }}
      onPointerDown={(e) => {
        e.currentTarget.setPointerCapture(e.pointerId);
        start.current = { x: e.clientX, w: width(e.currentTarget) };
      }}
      onPointerMove={(e) => {
        if (!start.current) return;
        setPanelW(start.current.w + e.clientX - start.current.x);
      }}
      onPointerUp={() => { start.current = null; }}
      onPointerCancel={() => { start.current = null; }}
    />
  );
}
