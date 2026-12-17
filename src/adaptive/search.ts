/**
 * 自適應搜尋：在上下限之間找出「仍放得下」的最大值（字級、縮放係數、間距）。
 *
 * 全站原本有五、六份各自寫的二分搜尋（封面縮字、段落流、文衡封底、版權頁…），
 * 精度與邊界處理各不相同。這裡是共用的唯一實作：
 * - test(v) 必須單調：v 放得下時，比 v 小的值也放得下。
 * - test 可以有副作用（例如把字級寫到元素上量測）；回傳前一定以最後結果再呼叫一次 test，
 *   讓元素停在採用的值上。
 */

export interface FitResult {
  /** 採用的值 */
  value: number;
  /** 上限就放得下（沒有縮小） */
  atMax: boolean;
  /** 下限也放不下（value 為下限，內容仍溢出） */
  over: boolean;
  /** 呼叫 test 的次數（效能檢查用） */
  probes: number;
}

/**
 * 找 [lo, hi] 間 test 為真的最大值，精度 eps。
 * hi 放得下直接回傳 hi；lo 也放不下回傳 lo 並標記 over（不再往下縮，交給品質檢查報告）。
 */
export function largestFitting(lo: number, hi: number, test: (v: number) => boolean, eps = 0.25): FitResult {
  let probes = 0;
  const t = (v: number) => (probes++, test(v));
  const floor = Math.min(lo, hi);
  if (t(hi)) return { value: hi, atMax: true, over: false, probes };
  if (!t(floor)) return { value: floor, atMax: false, over: true, probes };
  let a = floor;
  let b = hi;
  while (b - a > eps) {
    const m = (a + b) / 2;
    if (t(m)) a = m;
    else b = m;
  }
  t(a);
  return { value: a, atMax: false, over: false, probes };
}

/**
 * 由起點往下、間隔 step 的候選值，最後一定包含 floor 本身（起點不在格點上也一樣）。
 * 用於「一步一步試」的情境（例如版權頁先縮間距再縮字級），不低於 floor。
 */
export function descendingSteps(start: number, floor: number, step: number): number[] {
  if (start <= floor || step <= 0) return [];
  const values: number[] = [];
  for (let i = 1; ; i++) {
    const candidate = Math.round((start - step * i) * 1000) / 1000;
    if (candidate <= floor) break;
    if (candidate < start && candidate !== values.at(-1)) values.push(candidate);
  }
  return [...values, floor];
}

/** 依序試候選值，回傳第一個放得下的；都不行回傳 undefined。 */
export function firstFitting<T>(candidates: readonly T[], test: (c: T) => boolean): T | undefined {
  for (const c of candidates) if (test(c)) return c;
  return undefined;
}
