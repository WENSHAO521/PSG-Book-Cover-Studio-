import { useContext, useLayoutEffect, useRef, useState } from 'react';
import { PANEL_MAX, PANEL_MIN, useLayoutPrefs, WorkspaceLayoutContext } from './layoutPrefs';

/**
 * 面板邊緣的拖曳把手：拖曳或用方向鍵調整寬度，雙擊恢復預設。
 * edge 是把手在面板的哪一邊：面板在畫面左側用 right（預設），在右側用 left。
 */
export function PanelResizer({ edge = 'right' }: { edge?: 'left' | 'right' } = {}) {
  const dir = edge === 'left' ? -1 : 1;
  const workspace = useContext(WorkspaceLayoutContext);
  const updateWidth = useLayoutPrefs((s) => s.setPanelW);
  const setPanelW = (w: number | null) => updateWidth(w, workspace);
  const start = useRef<{ x: number; w: number; next: number } | null>(null);
  const frame = useRef<number | null>(null);
  const finish = () => {
    if (frame.current !== null) cancelAnimationFrame(frame.current);
    frame.current = null;
    const drag = start.current;
    start.current = null;
    if (drag) setPanelW(drag.next);
  };
  useLayoutEffect(() => () => {
    if (frame.current !== null) cancelAnimationFrame(frame.current);
    frame.current = null;
    if (start.current) updateWidth(start.current.next, workspace);
    start.current = null;
  }, [updateWidth, workspace]);
  // 面板裡另有固定欄（例如稿件的章節欄）時，CSS 用 --panel-offset 告訴把手：存的寬度不含那一欄
  const width = (el: HTMLElement) => {
    const parent = el.parentElement;
    if (!parent) return 360;
    const offset = parseFloat(getComputedStyle(parent).getPropertyValue('--panel-offset')) || 0;
    return parent.getBoundingClientRect().width - offset;
  };
  // 沒有自訂寬度時，讀屏軟體也要知道目前寬度：量一次面板
  const self = useRef<HTMLDivElement>(null);
  const [measured, setMeasured] = useState(360);
  useLayoutEffect(() => {
    const el = self.current;
    if (!el?.parentElement) return;
    const update = () => { const w = width(el); if (w > 0) setMeasured(Math.round(w)); };
    // 不在掛載當下量：那時整頁剛插入，讀樣式會強迫瀏覽器先把整頁樣式算完（封面頁約 0.2 秒）。
    // ResizeObserver 開始觀察後，瀏覽器排完版本來就會回報一次，那時量幾乎不花時間。
    const observer = new ResizeObserver(update);
    observer.observe(el.parentElement);
    return () => observer.disconnect();
  }, []);
  return (
    <div
      ref={self}
      className={`panel-resizer${edge === 'left' ? ' is-left' : ''}`}
      role="separator"
      aria-orientation="vertical"
      aria-label="調整面板寬度"
      aria-valuemin={PANEL_MIN}
      aria-valuemax={PANEL_MAX}
      aria-valuenow={Math.min(PANEL_MAX, Math.max(PANEL_MIN, measured))}
      aria-valuetext={`${measured} 像素`}
      tabIndex={0}
      title="拖曳調整寬度，雙擊恢復預設"
      onDoubleClick={() => setPanelW(null)}
      onKeyDown={(e) => {
        if (!['ArrowLeft', 'ArrowRight', 'Home', 'End'].includes(e.key)) return;
        e.preventDefault();
        if (e.key === 'Home') setPanelW(PANEL_MIN);
        else if (e.key === 'End') setPanelW(PANEL_MAX);
        else setPanelW(width(e.currentTarget) + (e.key === 'ArrowRight' ? 16 : -16) * dir);
      }}
      onPointerDown={(e) => {
        if (!e.isPrimary || e.button !== 0) return;
        e.currentTarget.setPointerCapture(e.pointerId);
        const w = width(e.currentTarget);
        start.current = { x: e.clientX, w, next: w };
      }}
      onPointerMove={(e) => {
        if (!start.current) return;
        start.current.next = start.current.w + (e.clientX - start.current.x) * dir;
        if (frame.current === null) frame.current = requestAnimationFrame(() => {
          frame.current = null;
          if (start.current) updateWidth(start.current.next, workspace, false);
        });
      }}
      onPointerUp={(e) => {
        if (start.current) start.current.next = start.current.w + (e.clientX - start.current.x) * dir;
        finish();
      }}
      onPointerCancel={finish}
      onLostPointerCapture={finish}
    />
  );
}
