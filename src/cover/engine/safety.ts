/**
 * 安全區檢查：量測展開面上每一段文字、條碼與標誌的實際範圍，
 * 找出超出安全區（離裁切線、折線、書槽太近）或自動縮字仍放不下的元素。
 *
 * 只看實際印出的內容範圍（文字用 Range 量字形外框），不看排版框本身，
 * 所以左對齊的短書名放在寬框裡不會被誤判。
 */

import { spineSafe } from './spineLayout';
import { auditComposition, collectItems, inkRect, inset, overflows, pxPerMm, type CompositionReport, type Thresholds } from '../../adaptive';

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
  /** 元素經過專業編輯（位移、字級或字體） */
  edited?: boolean;
  byline?: boolean;
}

const ITEMS = ':is(.cm-fit-in, .cm-credit, .cm-txt, .cm-blurb, .cm-para, .cm-l-gch, .cm-barcode, .cm-logo, .cm-press-zh, .cm-press-en):not([data-deco] *, [data-deco])';

/** 文衡的封面與書脊沿用原版結構（.psg-jacket）：量測其中的書稿欄位，水印屬裝飾不計。 */
const LAYERED = '.psg-jacket [data-field]:not([data-field="watermark"]):not([data-field] [data-field]):not(.cm-b)';

/** 書殼面板靠書槽一側要多讓出書槽寬。 */
function insets(panel: HTMLElement, m: SafeMargins) {
  const key = panel.dataset.panel!;
  const hinge = Number(panel.dataset.hinge || 0);
  const sp = Math.min(m.spine, spineSafe(Number(panel.dataset.w) || 99));
  // 書槽在書脊兩側：左翻是封面左緣與封底右緣，右翻反過來
  const rtl = panel.dataset.rtl !== undefined;
  const left = panel.dataset.left === 'trim' ? m.trim : key === 'spine' ? sp : m.fold + (key === (rtl ? 'back' : 'front') ? hinge : 0);
  const right = panel.dataset.right === 'trim' ? m.trim : key === 'spine' ? sp : m.fold + (key === (rtl ? 'front' : 'back') ? hinge : 0);
  return { left, right, top: m.trim, bottom: m.trim };
}

/** 實際印出的範圍：條碼、標誌量元素本身；文字量字形外框，直排的書名與署名以行框量寬（與書脊排版引擎一致）。 */
function extent(el: Element): DOMRect | null {
  const graphic = el.classList.contains('cm-barcode') || el.classList.contains('cm-logo');
  return inkRect(el, { graphic, lineBox: el.classList.contains('cm-fit-in') || el.classList.contains('cm-credit') });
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
    // 文衡的封面與書脊沿用原版結構（.psg-jacket）：量測其中的書稿欄位，水印屬裝飾不計
    const layered = panel.querySelectorAll(LAYERED);
    for (const el of [...panel.querySelectorAll(ITEMS), ...layered]) {
      if (el.closest('.cm-over') || el.closest('[data-hidden]')) continue;
      const box = extent(el);
      if (!box) continue;
      const by = Math.max(safe.l - box.left, box.right - safe.r, safe.t - box.top, box.bottom - safe.b) / k;
      const what = el.classList.contains('cm-barcode') ? '條碼' : el.classList.contains('cm-logo') ? '標誌' : (el.textContent ?? '').trim().slice(0, 16);
      if (by > 0.25) out.push({ panel: key, kind: 'outside', what, by: Math.round(by * 10) / 10, ...(el.closest('[data-edited]') ? { edited: true } : {}) });
    }
    // 原版結構的單行文字（data-fit）縮到最小仍放不下
    for (const el of panel.querySelectorAll<HTMLElement>('.psg-jacket [data-fit]')) {
      if (el.closest('[data-hidden]')) continue;
      if (overflows(el, 'inline', 2)) out.push({ panel: key, kind: 'overflow', what: (el.textContent ?? '').trim().slice(0, 16), by: 0 });
    }
    for (const el of panel.querySelectorAll('[data-over]')) {
      if (el.closest('[data-hidden]') || el.parentElement?.closest('[data-over]')) continue;
      if (el.closest('.cm-u-byline')) {
        out.push({ panel: key, kind: 'overflow', what: '直排署名', by: 0, byline: true });
      } else {
        out.push({ panel: key, kind: 'overflow', what: (el.textContent ?? '').replace('書名過長', '').trim().slice(0, 16), by: 0 });
      }
    }
  }
  return out;
}

export interface InkIssue {
  panel: string;
  what: string;
  /** 字級（pt） */
  pt: number;
  color: string;
}

/**
 * 小字的黑色：交印 CMYK 只把中性灰（R≈G≈B）轉成單色黑版，
 * 看起來近黑但帶色偏的小字（例如 #1a1a2e）會變成四色疊印，套印不準時出現彩色毛邊。
 * 只看 9 pt 以下、看起來就是黑色（每個通道都低於 40）的文字；深藍、深棕等刻意的有色深字不列。
 */
export function checkInk(flat: HTMLElement, maxPt = 9): InkIssue[] {
  const out: InkIssue[] = [];
  const view = flat.ownerDocument.defaultView;
  if (!view) return out;
  for (const panel of flat.querySelectorAll<HTMLElement>('.cm-panel')) {
    const seen = new Set<string>();
    for (const el of panel.querySelectorAll<HTMLElement>(':is(.cm-fit-in, .cm-credit, .cm-txt, .cm-blurb, .cm-para), :is(.cm-fit-in, .cm-credit, .cm-txt, .cm-blurb, .cm-para) *')) {
      if (el.closest('[data-hidden]') || el.closest('[data-deco]')) continue;
      const own = [...el.childNodes].filter((n) => n.nodeType === 3).map((n) => n.textContent ?? '').join('').trim();
      if (!own) continue;
      const cs = view.getComputedStyle(el);
      const m = cs.color.match(/\d+(\.\d+)?/g)?.map(Number);
      if (!m || m.length < 3 || (m[3] !== undefined && m[3] < 1)) continue;
      const [r, g, b] = m as [number, number, number];
      const hi = Math.max(r, g, b), lo = Math.min(r, g, b);
      if (hi >= 40 || hi - lo <= 3) continue;
      // 母版以毫米排版，計算後的字級不受畫布縮放影響
      const real = Math.round(parseFloat(cs.fontSize) * 0.75 * 10) / 10;
      if (real > maxPt) continue;
      const color = '#' + [r, g, b].map((v) => Math.round(v).toString(16).padStart(2, '0')).join('');
      const k = `${color}|${own.slice(0, 8)}`;
      if (seen.has(k)) continue;
      seen.add(k);
      out.push({ panel: panel.dataset.panel!, what: own.slice(0, 16), pt: real, color });
    }
  }
  return out;
}

/** 經過專業編輯的文字與同一面的其他文字重疊（兩邊各重疊 1 mm 以上）。 */
export function checkOverlap(flat: HTMLElement): { panel: string; a: string; b: string }[] {
  const out: { panel: string; a: string; b: string }[] = [];
  for (const panel of flat.querySelectorAll<HTMLElement>('.cm-panel')) {
    const wmm = Number(panel.dataset.w);
    const pw = panel.getBoundingClientRect().width;
    if (!wmm || !pw) continue;
    const k = pw / wmm;
    const items = [...panel.querySelectorAll<HTMLElement>('[data-el]')]
      .filter((el) => !el.closest('[data-hidden]') && !el.parentElement?.closest('[data-el]') && !el.hasAttribute('data-shape'))
      .map((el) => ({ el, box: extent(el) }))
      .filter((x): x is { el: HTMLElement; box: DOMRect } => !!x.box);
    for (const a of items) {
      if (!a.el.hasAttribute('data-edited')) continue;
      for (const b of items) {
        if (a === b || (b.el.hasAttribute('data-edited') && items.indexOf(b) < items.indexOf(a))) continue;
        const ox = Math.min(a.box.right, b.box.right) - Math.max(a.box.left, b.box.left);
        const oy = Math.min(a.box.bottom, b.box.bottom) - Math.max(a.box.top, b.box.top);
        if (ox > k && oy > k) out.push({ panel: panel.dataset.panel!, a: (a.el.textContent ?? '').trim().slice(0, 12), b: (b.el.textContent ?? '').trim().slice(0, 12) });
      }
    }
  }
  return out;
}

export interface PanelQuality {
  panel: string;
  report: CompositionReport;
}

/**
 * 構圖品質（全景自適應排版引擎的 Quality Audit）：每一面量出全部文字群組的成品毫米座標，
 * 檢查文字互相碰撞、超出安全區、過度縮字，並記錄文字跨度、重心、留白與群組間距。
 *
 * 同一出版元素（data-el）裡的子項（書名造型的單字、書名兩行）視為一組，互不算碰撞；
 * 段落流（.cm-para）已由外層整框縮字，個別段落不另計縮字比例。
 */
export function checkComposition(flat: HTMLElement, m: SafeMargins = DEFAULT_SAFE, th: Partial<Thresholds> = {}): PanelQuality[] {
  const out: PanelQuality[] = [];
  for (const panel of flat.querySelectorAll<HTMLElement>('.cm-panel')) {
    const key = panel.dataset.panel!;
    const wmm = Number(panel.dataset.w);
    if (!wmm || !panel.getBoundingClientRect().width) continue;
    const k = pxPerMm({ el: panel, wMm: wmm });
    const hmm = panel.getBoundingClientRect().height / k;
    const ins = insets(panel, m);
    const frame = { x: 0, y: 0, w: wmm, h: hmm };
    const safe = inset(frame, ins);
    const els = [...panel.querySelectorAll(ITEMS), ...panel.querySelectorAll(LAYERED)].filter((el) => !el.closest('.cm-over') && !el.closest('[data-hidden]'));
    const items = collectItems({ el: panel, wMm: wmm }, els, {
      // 英文社名是以 textLength 鎖定寬度的 SVG 文字，CSS 字級量不到實際字級，當圖形量範圍
      graphic: (el) => el.classList.contains('cm-barcode') || el.classList.contains('cm-logo') || el.classList.contains('cm-press-en'),
      em: true,
      id: (el) => (el.closest('[data-el]') as HTMLElement | null)?.dataset.el ?? (el as HTMLElement).dataset.field ?? (el.textContent ?? '').trim().slice(0, 12),
      maxPt: (el) => {
        const own = Number((el as HTMLElement).dataset.fitMax);
        if (own > 0) return own;
        // 段落流（Flow）的設計字級記在外層 .cm-flow-in；段落另有 em 字級時按比例換算
        const flow = el.closest<HTMLElement>('.cm-flow-in[data-fit-max]');
        const max = Number(flow?.dataset.fitMax);
        if (!flow || !(max > 0)) return undefined;
        const fs = parseFloat(getComputedStyle(flow).fontSize);
        return fs > 0 ? (max * parseFloat(getComputedStyle(el).fontSize)) / fs : undefined;
      },
    }).map((it) => ({ ...it, group: it.id }));
    out.push({ panel: key, report: auditComposition({ frame, safe, items }, {}, th) });
  }
  return out;
}
