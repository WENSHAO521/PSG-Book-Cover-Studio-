import { useLayoutEffect, useState } from 'react';
import type { RefObject } from 'react';

/**
 * 文衡（classic）在小開本的自動調整。版面本身不變，只在放不下時才介入，所以 16 開等原本放得下的開本畫面零改動：
 *
 * - 封底：內容提要太長、把底部出版資訊與條碼擠出版面時，內容提要、關鍵詞與上方留白一起按比例縮小（最小 70%）。
 * - 封面：書名、作者等單行（data-fit）超出寬度時，縮小字級到放得下（最小 40%，原 43 px 書名約縮到 20 pt）。
 *
 * 單行縮到下限仍放不下時改成折行（最多兩行），不裁掉文字；封底縮到下限仍放不下時保留下限，交給印前檢查報錯。
 */
export const BACK_MIN = 0.7;
export const LINE_MIN = 0.4;

export function useClassicFit(root: RefObject<HTMLElement | null>, enabled: boolean) {
  const [fonts, setFonts] = useState(0);
  useLayoutEffect(() => {
    const f = typeof document !== 'undefined' ? document.fonts : undefined;
    if (!enabled || !f) return;
    // 字型切片常連續載入完成，同一畫格只重量一次
    let frame = 0;
    const bump = () => {
      if (!frame) frame = requestAnimationFrame(() => { frame = 0; setFonts((n) => n + 1); });
    };
    f.addEventListener?.('loadingdone', bump);
    return () => {
      f.removeEventListener?.('loadingdone', bump);
      cancelAnimationFrame(frame);
    };
  }, [enabled]);
  // 每次渲染都重新量測（文字、開本、字型任一改變都會影響結果）
  useLayoutEffect(() => {
    const el = root.current;
    if (!el) return;
    fitBack(el.querySelector<HTMLElement>(':scope > .back'), enabled);
    fitLines(el, enabled);
  });
  return fonts;
}

const overflows = (back: HTMLElement) => back.scrollHeight > back.clientHeight + 1;

function fitBack(back: HTMLElement | null, enabled: boolean) {
  if (!back) return;
  back.style.removeProperty('--psg-back-k');
  delete back.dataset.fitK;
  if (!enabled || !overflows(back)) return;
  const set = (k: number) => {
    back.dataset.fitK = '';
    back.style.setProperty('--psg-back-k', String(k));
  };
  set(BACK_MIN);
  if (overflows(back)) return;
  let lo = BACK_MIN;
  let hi = 1;
  while (hi - lo > 0.01) {
    const m = (lo + hi) / 2;
    set(m);
    if (overflows(back)) hi = m;
    else lo = m;
  }
  set(Math.floor(lo * 1000) / 1000);
}

const lineOverflows = (el: HTMLElement) => el.scrollWidth > el.clientWidth + 1;

function fitLines(root: HTMLElement, enabled: boolean) {
  for (const el of root.querySelectorAll<HTMLElement>('.face [data-fit]')) {
    el.style.removeProperty('font-size');
    delete el.dataset.fitWrap;
    if (!enabled || !lineOverflows(el)) continue;
    const base = parseFloat(getComputedStyle(el).fontSize);
    let size = Math.max(base * LINE_MIN, (base * el.clientWidth) / el.scrollWidth);
    el.style.fontSize = size + 'px';
    // 字距、圓圈連接字等不完全隨字級等比，再微調一兩次
    for (let i = 0; i < 4 && el.scrollWidth > el.clientWidth + 1 && size > base * LINE_MIN; i++) {
      size = Math.max(base * LINE_MIN, size * 0.97);
      el.style.fontSize = size + 'px';
    }
    if (lineOverflows(el)) wrapLine(el, base);
  }
}

/**
 * 縮到下限仍放不下（例如很長的西文副書名）：改成折成兩行，不再把行尾裁掉。
 * 從 WRAP_START 開始往下找第一個「不超寬、最多兩行」的字級；都不行就停在下限並允許任意斷字。
 */
export const WRAP_START = 0.7;

function wrapLine(el: HTMLElement, base: number) {
  el.dataset.fitWrap = '';
  // 與同字級單行高度比較（行內的圓圈連接字等可能比行高還高），最多兩行
  const fits = () => {
    delete el.dataset.fitWrap;
    const one = el.scrollHeight;
    el.dataset.fitWrap = '';
    return !lineOverflows(el) && el.scrollHeight <= 2 * one + 2;
  };
  for (let k = WRAP_START; k >= LINE_MIN; k -= 0.025) {
    el.style.fontSize = base * k + 'px';
    if (fits()) return;
  }
  el.style.fontSize = base * LINE_MIN + 'px';
}

