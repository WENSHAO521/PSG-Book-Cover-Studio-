import type { FinishProcess, FinishTarget, Style } from '../core/types';
import type { Geometry } from '../core/geometry';
import { elKeyOf, finishEntries, isElTarget, processLabel, usedProcesses } from '../template/finishes';
import { finishTargetLabel } from './elements';
import { finishSettingsOf, SPOT_NAME } from './model';
import { cutMaskWidth } from './cutMask';

/**
 * 工藝預檢：在實際排好的封面上量每個加工元素（字級、線寬、距裁切線與折線、重疊、書脊、
 * 圖像解析度），並檢查專色命名與疊印。門檻是可調的建議值，不是任何印刷標準。
 */
export interface FinishFinding {
  id: string;
  severity: 'error' | 'warning' | 'info';
  title: string;
  detail: string;
  key?: string;
}

interface Box { x0: number; y0: number; x1: number; y1: number }
interface Measured { target: FinishTarget; key: string; label: string; processes: FinishProcess[]; boxes: Box[]; textPt: number | null; lineMm: number | null; dpi: number | null }

const PT_PER_MM = 72 / 25.4;
const RELIEF = (p: FinishProcess[]) => p.includes('emboss') || p.includes('deboss');
const overlap = (a: Box, b: Box, pad = 0) => a.x0 < b.x1 + pad && b.x0 < a.x1 + pad && a.y0 < b.y1 + pad && b.y0 < a.y1 + pad;
const fmt = (n: number, d = 1) => (Math.round(n * 10 ** d) / 10 ** d).toString();

function hasOwnText(el: Element): boolean {
  for (const n of el.childNodes) if (n.nodeType === 3 && n.textContent?.trim()) return true;
  return false;
}

/**
 * 讀背景圖或 <img> 實際用於加工的像素寬（已載入的才算）。圖像有效輪廓（art.*.cut）的加工範圍是算出的遮罩，
 * 遮罩長邊最多 CUT_MAX_PX，所以以遮罩寬度計算，而不是原圖。
 */
/**
 * 元素（或其子孫）的背景圖網址。四邊淡出的圖版把圖放在內層子元素上
 * （外層只負責 x 遮罩），加工選取器選到的是外層，所以要往下找。
 * 先讀行內樣式（計算樣式會把相對網址轉成絕對網址，對不上快取）。
 */
function bgUrl(el: HTMLElement): string | null {
  for (const t of [el, ...el.querySelectorAll<HTMLElement>('*')]) {
    const m = /url\(["']?([^"')]+)["']?\)/.exec(t.style.backgroundImage || getComputedStyle(t).backgroundImage);
    if (m) return m[1]!;
  }
  return null;
}

function naturalWidth(el: HTMLElement, cache: Map<string, ImageSize>): number | null {
  const cut = !!el.dataset.fx?.endsWith('.cut');
  let size: ImageSize | null = null;
  const img = el instanceof HTMLImageElement ? el : el.querySelector('img');
  if (img) size = img.naturalWidth ? { w: img.naturalWidth, h: img.naturalHeight } : null;
  else {
    const u = bgUrl(el);
    size = u ? cache.get(u) ?? null : null;
  }
  if (!size) return null;
  return cut ? cutMaskWidth(size.w, size.h) : size.w;
}

export interface ImageSize { w: number; h: number }

/** 先載入加工圖像的原圖，取得像素尺寸（預檢解析度用）。 */
export async function loadImageSizes(root: ParentNode, style: Style): Promise<Map<string, ImageSize>> {
  const out = new Map<string, ImageSize>();
  const urls = new Set<string>();
  for (const e of finishEntries(style)) {
    root.querySelectorAll<HTMLElement>(e.selector).forEach((el) => {
      const u = bgUrl(el);
      if (u) urls.add(u);
    });
  }
  await Promise.all([...urls].map((u) => new Promise<void>((resolve) => {
    const im = new Image();
    im.onload = () => { out.set(u, { w: im.naturalWidth, h: im.naturalHeight }); resolve(); };
    im.onerror = () => resolve();
    im.src = u;
  })));
  return out;
}

/**
 * 量測並檢查。trimEl 是淨尺寸範圍的元素（印張的 .psg-trim 或畫布 #canvas-jacket），
 * g 是同一冊的幾何（用面板位置找折線與書脊）。
 */
export function finishPreflight(trimEl: HTMLElement, style: Style, g: Geometry, images = new Map<string, ImageSize>()): FinishFinding[] {
  const st = finishSettingsOf(style);
  const th = st.prod.thresholds;
  const out: FinishFinding[] = [];
  const tr = trimEl.getBoundingClientRect();
  const mmPerPx = tr.width > 0 ? g.trim.width / tr.width : 0;
  const entries = finishEntries(style);
  const used = usedProcesses(style);
  if (!mmPerPx) return out;

  const measured: Measured[] = [];
  for (const e of entries) {
    const els = [...trimEl.querySelectorAll<HTMLElement>(e.selector)];
    const shown = els.filter((el) => !el.closest('[data-hidden]'));
    const key = isElTarget(e.target) ? (elKeyOf(e.target) ?? e.target) : e.target;
    const label = finishTargetLabel(e.target);
    if (!els.length) {
      out.push({ id: `fx-missing-${key}`, severity: 'warning', key, title: '加工元素不在版面上', detail: `${label}在目前的母版或內容裡沒有對應元素，這項${e.processes.map(processLabel).join('、')}不會出版。` });
      continue;
    }
    if (!shown.length) {
      out.push({ id: `fx-hidden-${key}`, severity: 'info', key, title: '加工元素已隱藏', detail: `${label}目前隱藏，不進入任何工藝分版。` });
      continue;
    }
    const m: Measured = { target: e.target, key, label, processes: e.processes, boxes: [], textPt: null, lineMm: null, dpi: null };
    for (const el of shown) {
      const r = el.getBoundingClientRect();
      if (r.width <= 0 || r.height <= 0) continue;
      const b = { x0: (r.left - tr.left) * mmPerPx, y0: (r.top - tr.top) * mmPerPx, x1: (r.right - tr.left) * mmPerPx, y1: (r.bottom - tr.top) * mmPerPx };
      m.boxes.push(b);
      const scale = el.offsetWidth > 0 ? r.width / el.offsetWidth : 1;
      for (const t of [el, ...el.querySelectorAll<HTMLElement>('*')]) {
        if (!hasOwnText(t)) continue;
        const tScale = t.offsetWidth > 0 ? t.getBoundingClientRect().width / t.offsetWidth : scale;
        const pt = parseFloat(getComputedStyle(t).fontSize) * tScale * mmPerPx * PT_PER_MM;
        if (pt > 0) m.textPt = Math.min(m.textPt ?? Infinity, pt);
      }
      if (!m.textPt && !hasOwnText(el) && !el.querySelector('*')) {
        const cs = getComputedStyle(el);
        const border = Math.max(parseFloat(cs.borderTopWidth) || 0, parseFloat(cs.borderLeftWidth) || 0, parseFloat(cs.outlineWidth) || 0);
        const thin = Math.min(b.x1 - b.x0, b.y1 - b.y0);
        const line = border > 0 && cs.backgroundColor.replace(/\s/g, '').match(/rgba?\(.*,0\)|transparent/) ? border * scale * mmPerPx : thin < 3 ? thin : null;
        if (line !== null && line > 0) m.lineMm = Math.min(m.lineMm ?? Infinity, line);
      }
      const nw = naturalWidth(el, images);
      if (nw) {
        const dpi = nw / ((b.x1 - b.x0) / 25.4);
        m.dpi = Math.min(m.dpi ?? Infinity, dpi);
      }
    }
    if (m.boxes.length) measured.push(m);
  }

  const folds = g.panels.slice(1).map((p) => p.x);
  const spine = g.panels.find((p) => p.key === 'spine');
  for (const m of measured) {
    const relief = RELIEF(m.processes);
    const inked = m.processes.filter((p) => p === 'gold' || p === 'silver' || p === 'uv');
    if (m.textPt !== null) {
      const min = relief ? Math.max(th.reliefMinTextPt, inked.length ? th.minTextPt : 0) : th.minTextPt;
      if (m.textPt < min) out.push({ id: `fx-text-${m.key}`, severity: 'warning', key: m.key, title: '加工文字偏小', detail: `${m.label}最小約 ${fmt(m.textPt)} pt，低於${relief ? '凹凸' : '燙印、UV'}建議的 ${min} pt，細筆畫可能糊版或斷筆。` });
    }
    if (m.lineMm !== null) {
      const min = relief ? th.reliefMinLineMm : th.minLineMm;
      if (m.lineMm < min) out.push({ id: `fx-line-${m.key}`, severity: 'warning', key: m.key, title: '加工線條偏細', detail: `${m.label}線寬約 ${fmt(m.lineMm, 2)} mm，低於建議的 ${min} mm。` });
    }
    // 滿版的底圖、色塊會跨出血，不算離裁切線太近
    const full = m.boxes.some((b) => b.x1 - b.x0 > g.trim.width * 0.6 || b.y1 - b.y0 > g.trim.height * 0.9);
    if (!full) {
      const d = Math.min(...m.boxes.map((b) => Math.min(b.x0, b.y0, g.trim.width - b.x1, g.trim.height - b.y1)));
      if (d < th.trimMm) out.push({ id: `fx-trim-${m.key}`, severity: d < 0 ? 'error' : 'warning', key: m.key, title: d < 0 ? '加工範圍跨過裁切線' : '加工元素太靠近裁切線', detail: `${m.label}${d < 0 ? '超出裁切線' : `距裁切線約 ${fmt(d)} mm`}，建議至少 ${th.trimMm} mm，裁切誤差可能切到加工。` });
      for (const x of folds) {
        const near = Math.min(...m.boxes.map((b) => (b.x0 < x && b.x1 > x ? -1 : Math.min(Math.abs(b.x0 - x), Math.abs(b.x1 - x)))));
        if (near < th.foldMm) {
          out.push({ id: `fx-fold-${m.key}-${fmt(x)}`, severity: near < 0 && relief ? 'error' : 'warning', key: m.key, title: near < 0 ? '加工跨過折線' : '加工元素太靠近折線', detail: `${m.label}${near < 0 ? '跨過' : `距`}${fmt(x)} mm 處的折線${near < 0 ? '' : `約 ${fmt(near)} mm`}；折線處的燙印容易爆裂，凹凸會壓壞折痕。建議至少 ${th.foldMm} mm。` });
          break;
        }
      }
    }
    if (relief && spine && m.boxes.some((b) => b.x1 > spine.x && b.x0 < spine.x + spine.width)) {
      const hinge = g.hinge !== undefined ? `，精裝書槽 ${g.hinge} mm 內尤其容易壓壞` : '';
      out.push({ id: `fx-spine-${m.key}`, severity: 'warning', key: m.key, title: '書脊上的凹凸', detail: `${m.label}位於書脊；書脊會彎折${hinge}，凹凸容易破紙或走位，請和印廠確認。` });
    }
    if (m.dpi !== null && m.dpi < th.minDpi && (m.processes.includes('uv') || m.key.endsWith('.cut'))) {
      out.push({ id: `fx-dpi-${m.key}`, severity: 'warning', key: m.key, title: m.processes.includes('uv') ? '局部 UV 圖像解析度偏低' : '圖像輪廓解析度偏低', detail: `${m.label}約 ${Math.round(m.dpi)} dpi，低於 ${th.minDpi} dpi，輪廓遮罩邊緣可能出現鋸齒。` });
    }
    if (relief && inked.length && (m.lineMm ?? Infinity) < th.reliefMinLineMm * 2) {
      out.push({ id: `fx-reg-${m.key}`, severity: 'info', key: m.key, title: '多工藝套準', detail: `${m.label}同時有${m.processes.map(processLabel).join('、')}，細線處套準容差小，建議請印廠評估是否加大凹凸範圍。` });
    }
  }

  // 不同元素之間的重疊：擊凸與壓凹互斥、燙金與燙銀同處
  const pairs: [FinishProcess, FinishProcess, 'error' | 'warning', string][] = [
    ['emboss', 'deboss', 'error', '擊凸與壓凹重疊，同一處不能同時凸起又凹下。'],
    ['gold', 'silver', 'warning', '燙金與燙銀重疊，後燙的會蓋住先燙的，請確認是否為刻意設計。'],
  ];
  for (const [a, b, sev, text] of pairs) {
    const A = measured.filter((m) => m.processes.includes(a));
    const B = measured.filter((m) => m.processes.includes(b));
    for (const x of A) for (const y of B) {
      if (x === y) continue;
      if (x.boxes.some((p) => y.boxes.some((q) => overlap(p, q)))) out.push({ id: `fx-overlap-${a}-${x.key}-${y.key}`, severity: sev, key: x.key, title: `${processLabel(a)}與${processLabel(b)}重疊`, detail: `${x.label}與${y.label}：${text}` });
    }
  }

  // 空白版：用到的工藝在版面上一個可見元素都沒有
  for (const p of used) {
    if (!measured.some((m) => m.processes.includes(p))) out.push({ id: `fx-blank-${p}`, severity: 'error', title: `${processLabel(p)}版是空白的`, detail: `設定了${processLabel(p)}，但版面上沒有任何可見的加工元素，輸出的分版會是空白。請重新勾選或取消這項工藝。` });
  }

  // 專色命名與疊印
  const names = new Map<string, string>();
  for (const p of [...used, 'dieline'] as const) {
    const sp = st.prod.spot[p];
    if (!SPOT_NAME.test(sp.name)) out.push({ id: `fx-spot-name-${p}`, severity: 'error', title: '專色名稱不合規', detail: `${p === 'dieline' ? '刀模' : processLabel(p)}的專色名稱「${sp.name}」只能用英文字母、數字與底線，且以字母開頭。` });
    const dup = names.get(sp.name.toLowerCase());
    if (dup) out.push({ id: `fx-spot-dup-${p}`, severity: 'error', title: '專色名稱重複', detail: `${dup}與${p === 'dieline' ? '刀模' : processLabel(p)}都叫「${sp.name}」，RIP 會把兩版合成一版。` });
    names.set(sp.name.toLowerCase(), p === 'dieline' ? '刀模' : processLabel(p));
    if (!sp.overprint) out.push({ id: `fx-overprint-${p}`, severity: 'warning', title: `${p === 'dieline' ? '刀模' : processLabel(p)}未設定疊印`, detail: '專色版沒有疊印時，RIP 會在主印版上挖空這個範圍。工藝版通常設定疊印，請和印廠確認。' });
  }
  if (used.length) out.push({ id: 'fx-raster', severity: 'info', title: '分版遮罩為高解析點陣', detail: '工藝分版 PDF 的加工範圍以 1-bit 高解析點陣（ImageMask）寫入專色，刀模為向量線。若印廠要求向量燙印版，請以分版為對位參考另行描圖。' });
  return out;
}
