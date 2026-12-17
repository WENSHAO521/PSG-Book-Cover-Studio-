/**
 * Adaptive Collision Detection：重疊、裁切與溢出偵測（純幾何，單位毫米）。
 */
import { intersection, outsideBy, type Rect } from './geometry';

export interface Placed {
  id: string;
  rect: Rect;
  /** 同一組的元素（例如書名第一行與第二行、巢狀元素）互相不算碰撞 */
  group?: string;
  /** 裝飾、底紋等允許與文字重疊的圖層 */
  decorative?: boolean;
}

export interface Collision {
  a: string;
  b: string;
  /** 重疊範圍（毫米） */
  w: number;
  h: number;
}

/**
 * 兩兩比較，重疊寬與高都超過 minOverlap 毫米才算碰撞（字形外框本來就有一點留白，避免誤報）。
 * 裝飾圖層與同組元素不比較（巢狀元素要由呼叫端給同一個 group）。
 */
export function findCollisions(items: readonly Placed[], minOverlap = 0.5): Collision[] {
  const out: Collision[] = [];
  const list = items.filter((i) => !i.decorative && i.rect.w > 0 && i.rect.h > 0);
  for (let i = 0; i < list.length; i++) {
    for (let j = i + 1; j < list.length; j++) {
      const a = list[i]!;
      const b = list[j]!;
      // 同組（同一出版元素的子項、巢狀元素）不比較；只靠幾何包含不能判定巢狀，
      // 完全落在書名範圍內的副書名仍是碰撞
      if (a.group && a.group === b.group) continue;
      const x = intersection(a.rect, b.rect);
      if (x && x.w > minOverlap && x.h > minOverlap) out.push({ a: a.id, b: b.id, w: x.w, h: x.h });
    }
  }
  return out;
}

export interface Outside {
  id: string;
  /** 超出安全區的最大距離（毫米） */
  by: number;
}

/** 超出安全區 tol 毫米以上的元素。 */
export function findOutside(items: readonly Placed[], safe: Rect, tol = 0.25): Outside[] {
  return items
    .filter((i) => !i.decorative)
    .map((i) => ({ id: i.id, by: outsideBy(safe, i.rect) }))
    .filter((o) => o.by > tol)
    .map((o) => ({ ...o, by: Math.round(o.by * 10) / 10 }));
}

/** 文字侵入保留區（手寫留白、條碼、特殊工藝區）。 */
export function findIntrusions(items: readonly Placed[], reserved: readonly Placed[], minOverlap = 0.5): Collision[] {
  const out: Collision[] = [];
  for (const r of reserved) for (const i of items) {
    if (i.decorative || i.id === r.id) continue;
    const x = intersection(i.rect, r.rect);
    if (x && x.w > minOverlap && x.h > minOverlap) out.push({ a: i.id, b: r.id, w: x.w, h: x.h });
  }
  return out;
}
