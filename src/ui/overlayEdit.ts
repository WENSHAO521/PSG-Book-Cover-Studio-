import { useSyncExternalStore } from 'react';
import type { PointerEvent as ReactPointerEvent } from 'react';

/**
 * 正在設定的頁面圖片。設定面板展開某張圖時，預覽上的頁面圖片可以直接拖曳移動、拉右下角調大小。
 */
let editing: string | null = null;
const listeners = new Set<() => void>();

export function setEditingOverlay(id: string | null) {
  if (editing === id) return;
  editing = id;
  for (const l of listeners) l();
}

export function editingOverlay(): string | null {
  return editing;
}

export function useEditingOverlay(): string | null {
  return useSyncExternalStore(
    (cb) => { listeners.add(cb); return () => listeners.delete(cb); },
    () => editing,
    () => null,
  );
}

/** 在右下角這麼近（螢幕像素）按下就是調大小，否則是移動。 */
const HANDLE = 14;

export interface OverlayDragResult { id: string; x: number; y: number; width: number }

/**
 * 預覽上按下頁面圖片時開始拖曳。移動時直接改這張圖的位置（同一張圖在其他頁放開後才更新），放開時交回新的位置與寬度（頁面百分比）。
 * 偶數頁左右對調的圖（data-flip）把水平位置換回奇數頁的值再存。
 */
export function startOverlayDrag(e: PointerEvent | ReactPointerEvent, commit: (r: OverlayDragResult) => void): boolean {
  const el = (e.target as HTMLElement).closest<HTMLElement>('.ip-ov');
  const page = el?.closest<HTMLElement>('.ip-page');
  if (!el || !page || !el.dataset.ov || e.button !== 0) return false;
  const id = el.dataset.ov;
  if (editing !== id) setEditingOverlay(id);
  e.preventDefault();
  e.stopPropagation();
  const pr = page.getBoundingClientRect();
  const er = el.getBoundingClientRect();
  const flip = el.dataset.flip === '1';
  const resize = e.clientX > er.right - HANDLE && e.clientY > er.bottom - HANDLE;
  const startX = e.clientX;
  const startY = e.clientY;
  const x0 = parseFloat(el.style.left);
  const y0 = parseFloat(el.style.top);
  const w0 = parseFloat(el.style.width);
  const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, Math.round(v * 10) / 10));
  let x = x0, y = y0, w = w0;
  const move = (ev: PointerEvent) => {
    const dx = ((ev.clientX - startX) / pr.width) * 100;
    const dy = ((ev.clientY - startY) / pr.height) * 100;
    if (resize) {
      // 中心點固定，往右下拉兩倍放大
      w = clamp(w0 + 2 * dx, 5, 150);
      el.style.width = `${w}%`;
    } else {
      x = clamp(x0 + dx, -50, 150);
      y = clamp(y0 + dy, -50, 150);
      el.style.left = `${x}%`;
      el.style.top = `${y}%`;
    }
  };
  const up = () => {
    window.removeEventListener('pointermove', move);
    window.removeEventListener('pointerup', up);
    window.removeEventListener('pointercancel', up);
    if (x !== x0 || y !== y0 || w !== w0) commit({ id, x: flip ? clamp(100 - x, -50, 150) : x, y, width: w });
  };
  window.addEventListener('pointermove', move);
  window.addEventListener('pointerup', up);
  window.addEventListener('pointercancel', up);
  return true;
}
