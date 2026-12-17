import { useLayoutEffect, useState } from 'react';
import type { RefObject } from 'react';
import { largestFitting, overflows as overflowsBox } from '../adaptive';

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
    fitFront(el.querySelector<HTMLElement>('.face'), enabled);
  });
  return fonts;
}

const overflows = (back: HTMLElement) => overflowsBox(back, 'y');

function fitBack(back: HTMLElement | null, enabled: boolean) {
  if (!back) return;
  back.style.removeProperty('--psg-back-k');
  back.style.removeProperty('--psg-back-top');
  delete back.dataset.fitK;
  if (!enabled || !overflows(back)) return;
  const set = (k: number) => {
    back.dataset.fitK = '';
    back.style.setProperty('--psg-back-k', String(k));
  };
  // 下限也放不下時停在下限，交給印前檢查報錯
  const r = largestFitting(BACK_MIN, 1, (k) => (set(k), !overflows(back)), 0.01);
  if (!r.over) return set(Math.floor(r.value * 1000) / 1000);
  // 字級縮到下限仍放不下（袖珍本）：再把上方留白讓出來，最少留 BACK_TOP_MIN 倍（約 9 mm），仍不行才交給印前檢查
  const top = (k: number) => back.style.setProperty('--psg-back-top', String(k));
  const t = largestFitting(BACK_TOP_MIN, BACK_MIN, (k) => (top(k), !overflows(back)), 0.01);
  if (!t.over) top(Math.floor(t.value * 1000) / 1000);
}

/** 封底上方留白（74 px）可讓出到的比例下限。 */
export const BACK_TOP_MIN = 0.3;

const lineOverflows = (el: HTMLElement) => overflowsBox(el, 'x');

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


/** 封面文字區起點（拼音上方的留白，px）與往上移的下限（約 12 mm）。 */
export const FRONT_TOP = 118;
export const FRONT_TOP_MIN = 30;
const FRONT_GAP = 8;

/**
 * 封面文字（拼音、書名、冊次、副書名、作者）往下長到壓住底部出版社標誌時：
 * 先把整個文字區往上移（用掉上方留白，最多到 FRONT_TOP_MIN），不縮字、不裁字。
 * 量 offset 尺寸（不受畫面縮放影響）；放得下的開本不介入。
 */
function fitFront(face: HTMLElement | null, enabled: boolean) {
  const content = face?.querySelector<HTMLElement>(':scope > .content');
  const press = face?.querySelector<HTMLElement>(':scope > .press-wrap');
  if (!content) return;
  content.style.removeProperty('top');
  delete content.dataset.fitLift;
  if (!enabled || !press || !press.offsetHeight) return;
  const over = content.offsetTop + content.offsetHeight - (press.offsetTop - FRONT_GAP);
  if (over <= 0) return;
  const lift = Math.min(over, FRONT_TOP - FRONT_TOP_MIN);
  content.style.top = -lift + 'px';
  content.dataset.fitLift = String(Math.round(lift));
}
