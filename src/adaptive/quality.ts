/**
 * Adaptive Quality Audit：出版品質自動驗收。
 *
 * 「沒有溢出」不等於排得好。這裡把一頁（或封面的一面）實際排出的文字群組量成客觀指標：
 * 文字跨度、與版心的比例、視覺重心、四邊留白、群組間距、碰撞、安全區、縮字下限、短殘欄、保留區，
 * 再依呼叫端提供的門檻產生問題清單。
 *
 * 指標只描述，不替設計下結論：每款母版的構圖意圖不同（滿版、偏上、留白大），
 * 所以「跨度、重心」只在呼叫端給了該母版的 expect 範圍時才判定，其餘只報告數值，
 * 交給風格保持度（styleDrift）與人工審查。
 */
import { findCollisions, findIntrusions, findOutside, type Placed } from './collision';
import { center, union, type Rect } from './geometry';
import { isRunt } from './typography';
import { roundTo } from './units';

export interface AuditItem extends Placed {
  /** 元素角色（title、author、press、body…），報告與 expect 用 */
  role?: string;
  /** 實際字級（pt） */
  pt?: number;
  /** 母版設計的最大字級（pt）；有值時才檢查縮字下限 */
  maxPt?: number;
  /** 直排各列（橫排各行）的字數，檢查短殘欄 */
  runs?: number[];
  /** 每列（行）容量；沒有時以最長一列為準 */
  capacity?: number;
}

export interface CompositionInput {
  /** 判定基準框：版心或安全區（毫米） */
  frame: Rect;
  /** 安全印刷區；沒有時以 frame 為準 */
  safe?: Rect;
  items: AuditItem[];
  /** 不可被文字侵入的保留區（手寫留白、條碼區、特殊工藝） */
  reserved?: Placed[];
}

export interface Bounds {
  min?: number;
  max?: number;
}

export interface Thresholds {
  /** 實際字級 / 設計字級 低於此值視為過度縮字（預設 0.6） */
  minScale: number;
  /** 碰撞判定的最小重疊（毫米） */
  collisionMm: number;
  /** 安全區容差（毫米） */
  safeTolMm: number;
  /** 最後一列字數低於容量此比例為短殘欄 */
  runtRatio: number;
  /** 實際字級的絕對下限（pt），低於此一律報錯 */
  minPt: number;
  /** 容量適配下限：小開本或長文字在 minScale 仍放不下時，可再縮到設計字級的此比例（預設 0.5）。
   * 介於 capacityScale 與 minScale 之間只記為 info（已按容量規則適配），低於 capacityScale 才警告。 */
  capacityScale: number;
}

export const DEFAULT_THRESHOLDS: Thresholds = { minScale: 0.6, collisionMm: 0.5, safeTolMm: 0.25, runtRatio: 1 / 3, minPt: 4.5, capacityScale: 0.5 };

/** 母版或頁型宣告的構圖意圖（比例以 frame 為 1）。 */
export interface CompositionExpect {
  spanX?: Bounds;
  spanY?: Bounds;
  /** 視覺重心相對 frame 中心的偏移（-0.5 到 0.5，正值偏右、偏下） */
  centroidX?: Bounds;
  centroidY?: Bounds;
  /** 群組間最大間距（毫米），避免過度分散 */
  maxGapMm?: number;
}

export interface CompositionMetrics {
  /** 文字聯集寬、高佔 frame 的比例 */
  spanX: number;
  spanY: number;
  /** 文字面積加權的視覺重心，相對 frame 中心（-0.5..0.5） */
  centroidX: number;
  centroidY: number;
  /** 文字聯集到 frame 四邊的距離（毫米，負值為超出） */
  margins: { top: number; right: number; bottom: number; left: number };
  /** 左右、上下留白比（小 / 大，1 為完全對稱） */
  balanceX: number;
  balanceY: number;
  /** 各群組（同 group 合併）到最近群組距離的最大、最小值（毫米） */
  maxGap: number;
  minGap: number;
  /** 最小縮字比例（實際 / 設計），沒有設計字級時為 1 */
  minScale: number;
  /** 最小實際字級（pt） */
  minPt: number;
}

export type Severity = 'error' | 'warn' | 'info';
export type Rule = 'collision' | 'outside-safe' | 'reserved' | 'scale-floor' | 'min-pt' | 'runt' | 'span' | 'centroid' | 'gap' | 'empty';

export interface Finding {
  rule: Rule;
  severity: Severity;
  items: string[];
  message: string;
  value?: number;
}

export interface CompositionReport {
  metrics: CompositionMetrics | null;
  findings: Finding[];
  /** 沒有任何 error */
  ok: boolean;
}

const inRange = (v: number, r?: Bounds) => !r || ((r.min === undefined || v >= r.min) && (r.max === undefined || v <= r.max));
const ratio = (a: number, b: number) => {
  const lo = Math.min(a, b);
  const hi = Math.max(a, b);
  return hi <= 0 ? 1 : Math.max(0, lo) / hi;
};

/** 量出構圖指標（items 為空時回傳 null）。 */
export function compositionMetrics(frame: Rect, items: readonly AuditItem[]): CompositionMetrics | null {
  const text = items.filter((i) => !i.decorative && i.rect.w > 0 && i.rect.h > 0);
  const u = union(text.map((i) => i.rect));
  if (!u || frame.w <= 0 || frame.h <= 0) return null;
  let ax = 0;
  let ay = 0;
  let total = 0;
  for (const i of text) {
    const a = i.rect.w * i.rect.h;
    const c = center(i.rect);
    ax += c.x * a;
    ay += c.y * a;
    total += a;
  }
  const fc = center(frame);
  const margins = { top: u.y - frame.y, right: frame.x + frame.w - (u.x + u.w), bottom: frame.y + frame.h - (u.y + u.h), left: u.x - frame.x };
  // 群組間距：先把同一 group 的子項合成一個範圍，再量每個群組到最近另一群組的距離
  // （兩向分離距離取大者，重疊為 0）。與排列方向無關；最大值大表示有群組孤立（過度分散）。
  const groups = new Map<string, Rect[]>();
  text.forEach((i, n) => {
    const key = i.group ?? `\u0000${n}`;
    groups.set(key, [...(groups.get(key) ?? []), i.rect]);
  });
  const boxes = [...groups.values()].map((rs) => union(rs)!);
  const gaps: number[] = [];
  for (const a of boxes) {
    let best = Infinity;
    for (const b of boxes) {
      if (a === b) continue;
      const gx = Math.max(b.x - (a.x + a.w), a.x - (b.x + b.w), 0);
      const gy = Math.max(b.y - (a.y + a.h), a.y - (b.y + b.h), 0);
      best = Math.min(best, Math.max(gx, gy));
    }
    if (Number.isFinite(best)) gaps.push(best);
  }
  const scales = text.filter((i) => i.pt && i.maxPt).map((i) => i.pt! / i.maxPt!);
  const pts = text.filter((i) => i.pt).map((i) => i.pt!);
  return {
    spanX: roundTo(u.w / frame.w, 3),
    spanY: roundTo(u.h / frame.h, 3),
    centroidX: roundTo((total ? ax / total : fc.x) / frame.w - fc.x / frame.w, 3),
    centroidY: roundTo((total ? ay / total : fc.y) / frame.h - fc.y / frame.h, 3),
    margins: { top: roundTo(margins.top), right: roundTo(margins.right), bottom: roundTo(margins.bottom), left: roundTo(margins.left) },
    balanceX: roundTo(ratio(margins.left, margins.right), 3),
    balanceY: roundTo(ratio(margins.top, margins.bottom), 3),
    maxGap: roundTo(gaps.length ? Math.max(...gaps) : 0),
    minGap: roundTo(gaps.length ? Math.min(...gaps) : 0),
    minScale: roundTo(scales.length ? Math.min(...scales) : 1, 3),
    minPt: roundTo(pts.length ? Math.min(...pts) : 0),
  };
}

/** 完整驗收：指標＋問題清單。 */
export function auditComposition(input: CompositionInput, expect: CompositionExpect = {}, th: Partial<Thresholds> = {}): CompositionReport {
  const t = { ...DEFAULT_THRESHOLDS, ...th };
  const findings: Finding[] = [];
  const metrics = compositionMetrics(input.frame, input.items);
  if (!metrics) {
    // 空白頁（例如完全留白的贈書頁）是合法輸出，只記錄
    findings.push({ rule: 'empty', severity: 'info', items: [], message: '頁面沒有文字' });
    return { metrics, findings, ok: true };
  }
  for (const c of findCollisions(input.items, t.collisionMm)) {
    findings.push({ rule: 'collision', severity: 'error', items: [c.a, c.b], message: `文字重疊 ${roundTo(c.w, 1)}×${roundTo(c.h, 1)} mm`, value: roundTo(Math.min(c.w, c.h), 1) });
  }
  for (const o of findOutside(input.items, input.safe ?? input.frame, t.safeTolMm)) {
    findings.push({ rule: 'outside-safe', severity: 'error', items: [o.id], message: `超出安全區 ${o.by} mm`, value: o.by });
  }
  for (const c of findIntrusions(input.items, input.reserved ?? [], t.collisionMm)) {
    findings.push({ rule: 'reserved', severity: 'error', items: [c.a, c.b], message: '文字侵入保留區（手寫、條碼或工藝區）' });
  }
  for (const i of input.items) {
    if (i.decorative) continue;
    // 量測精度 0.01 pt：剛好落在下限（4.497 這類版面取整誤差）不算低於下限
    if (i.pt !== undefined && roundTo(i.pt, 2) < t.minPt) findings.push({ rule: 'min-pt', severity: 'error', items: [i.id], message: `字級 ${roundTo(i.pt, 1)} pt 低於可印刷下限 ${t.minPt} pt`, value: roundTo(i.pt, 1) });
    // 縮到正好 60%（段落框的設計下限）時，量測誤差 ±0.5% 內不算低於下限
    else if (i.pt && i.maxPt && i.pt / i.maxPt < t.minScale - 0.005) {
      const r = i.pt / i.maxPt;
      const hard = r < t.capacityScale - 0.005;
      findings.push({ rule: 'scale-floor', severity: hard ? 'warn' : 'info', items: [i.id], message: hard ? `自動縮字到設計字級的 ${Math.round(r * 100)}%（容量下限 ${Math.round(t.capacityScale * 100)}%）` : `容量適配：縮到設計字級的 ${Math.round(r * 100)}%（一般下限 ${Math.round(t.minScale * 100)}%）`, value: roundTo(r, 3) });
    }
    if (i.runs && i.runs.length > 1) {
      const cap = i.capacity ?? Math.max(...i.runs);
      if (isRunt(i.runs, cap, t.runtRatio)) findings.push({ rule: 'runt', severity: 'warn', items: [i.id], message: `最後一欄只有 ${i.runs.at(-1)} 字（每欄 ${cap} 字）`, value: i.runs.at(-1) });
    }
  }
  if (!inRange(metrics.spanX, expect.spanX) || !inRange(metrics.spanY, expect.spanY)) {
    findings.push({ rule: 'span', severity: 'warn', items: [], message: `文字跨度 ${Math.round(metrics.spanX * 100)}%×${Math.round(metrics.spanY * 100)}% 不在母版設定範圍` });
  }
  if (!inRange(metrics.centroidX, expect.centroidX) || !inRange(metrics.centroidY, expect.centroidY)) {
    findings.push({ rule: 'centroid', severity: 'warn', items: [], message: `視覺重心偏移 (${metrics.centroidX}, ${metrics.centroidY}) 不在母版設定範圍` });
  }
  if (expect.maxGapMm !== undefined && metrics.maxGap > expect.maxGapMm) {
    findings.push({ rule: 'gap', severity: 'warn', items: [], message: `文字群組間距 ${metrics.maxGap} mm 過大（上限 ${expect.maxGapMm} mm）`, value: metrics.maxGap });
  }
  return { metrics, findings, ok: !findings.some((f) => f.severity === 'error') };
}

/**
 * 風格保持度：同一母版在不同開本、內容下的構圖指標與基準（設計開本、標準內容）比較。
 * 回傳 0–1 的偏離量（重心偏移與跨度差的最大值）；越小表示越保持原母版的構圖。
 */
export function styleDrift(base: CompositionMetrics, now: CompositionMetrics): number {
  return roundTo(Math.max(
    Math.abs(base.centroidX - now.centroidX),
    Math.abs(base.centroidY - now.centroidY),
    Math.abs(base.spanX - now.spanX) / 2,
    Math.abs(base.spanY - now.spanY) / 2,
  ), 3);
}
