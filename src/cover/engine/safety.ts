/**
 * 安全區檢查：量測展開面上每一段文字、條碼與標誌的實際範圍，
 * 找出超出安全區（離裁切線、折線、書槽太近）或自動縮字仍放不下的元素。
 *
 * 只看實際印出的內容範圍（文字用 Range 量字形外框），不看排版框本身，
 * 所以左對齊的短書名放在寬框裡不會被誤判。
 */

export interface SafeMargins {
  /** 離裁切線（含精裝書殼的灰板邊） */
  trim: number;
  /** 離封面、封底與書脊、勒口之間的折線 */
  fold: number;
  /** 書脊左右兩側 */
  spine: number;
}

export const DEFAULT_SAFE: SafeMargins = { trim: 3, fold: 3, spine: 1.5 };

export interface SafetyIssue {
  panel: string;
  kind: 'outside' | 'overflow';
  /** 元素文字（截短）或類型 */
  what: string;
  /** 超出安全區的最大距離（毫米）；overflow 為 0 */
  by: number;
}

const ITEMS = ':is(.cm-fit-in, .cm-txt, .cm-blurb, .cm-barcode, .cm-logo):not([data-deco] *, [data-deco])';

/** 書殼面板靠書槽一側要多讓出書槽寬。 */
function insets(panel: HTMLElement, m: SafeMargins) {
  const key = panel.dataset.panel!;
  const hinge = Number(panel.dataset.hinge || 0);
  const left = panel.dataset.left === 'trim' ? m.trim : key === 'spine' ? m.spine : m.fold + (key === 'front' ? hinge : 0);
  const right = panel.dataset.right === 'trim' ? m.trim : key === 'spine' ? m.spine : m.fold + (key === 'back' ? hinge : 0);
  return { left, right, top: m.trim, bottom: m.trim };
}

function extent(el: Element): DOMRect | null {
  if (el.classList.contains('cm-barcode') || el.classList.contains('cm-logo')) return el.getBoundingClientRect();
  if (!el.textContent?.trim()) return null;
  const r = document.createRange();
  r.selectNodeContents(el);
  const b = r.getBoundingClientRect();
  return b.width || b.height ? b : null;
}

/** 檢查一張展開面（.cm-flat）。 */
export function checkSafety(flat: HTMLElement, m: SafeMargins = DEFAULT_SAFE): SafetyIssue[] {
  const out: SafetyIssue[] = [];
  for (const panel of flat.querySelectorAll<HTMLElement>('.cm-panel')) {
    const key = panel.dataset.panel!;
    const pr = panel.getBoundingClientRect();
    const wmm = Number(panel.dataset.w);
    if (!wmm || !pr.width) continue;
    const k = pr.width / wmm;
    const ins = insets(panel, m);
    const safe = { l: pr.left + ins.left * k, r: pr.right - ins.right * k, t: pr.top + ins.top * k, b: pr.bottom - ins.bottom * k };
    // 整層渲染的母版（文衡）：量測圖層裡對應面板的書稿欄位，水印屬裝飾不計
    const layered = flat.querySelectorAll(`.cm-layer [data-panel="${key}"] [data-field]:not([data-field="watermark"]):not([data-field] [data-field])`);
    for (const el of [...panel.querySelectorAll(ITEMS), ...layered]) {
      if (el.closest('.cm-over') || el.closest('[data-hidden]')) continue;
      const box = extent(el);
      if (!box) continue;
      const by = Math.max(safe.l - box.left, box.right - safe.r, safe.t - box.top, box.bottom - safe.b) / k;
      const what = el.classList.contains('cm-barcode') ? '條碼' : el.classList.contains('cm-logo') ? '標誌' : (el.textContent ?? '').trim().slice(0, 16);
      if (by > 0.25) out.push({ panel: key, kind: 'outside', what, by: Math.round(by * 10) / 10 });
    }
    for (const el of panel.querySelectorAll('[data-over]')) out.push({ panel: key, kind: 'overflow', what: (el.textContent ?? '').replace('書名過長', '').trim().slice(0, 16), by: 0 });
  }
  return out;
}
