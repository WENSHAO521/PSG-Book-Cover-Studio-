import { describe, expect, it } from 'vitest';
import {
  auditComposition, balanceRuns, blockExtent, charsPerLine, compositionMetrics, contains, descendingSteps, findCollisions, findIntrusions, findOutside,
  firstFitting, fontForChars, inset, intersection, isRunt, largestFitting, linesIn, mmToPt, outsideBy, ptToMm, safeArea, squeezeGap, styleDrift,
  textBlock, trimScale, trimShape, union, adaptSize, estimateTextHeight, liftTop,
} from '../src/adaptive';
import { designScale } from '../src/cover/engine/geometry';
import { fitDescending } from '../src/core/colophonPage';

describe('Adaptive Geometry', () => {
  it('版心：訂口、書口依奇偶頁與翻向互換', () => {
    const m = { top: 20, bottom: 25, inner: 22, outer: 16 };
    expect(textBlock({ W: 170, H: 240 }, m, 'recto')).toEqual({ x: 22, y: 20, w: 132, h: 195 });
    expect(textBlock({ W: 170, H: 240 }, m, 'verso')).toEqual({ x: 16, y: 20, w: 132, h: 195 });
    // 右翻（直排）右頁訂口在右
    expect(textBlock({ W: 170, H: 240 }, m, 'recto', true).x).toBe(16);
  });
  it('安全區、交集、聯集、包含與超出距離', () => {
    const s = safeArea({ W: 148, H: 210 }, 3);
    expect(s).toEqual({ x: 3, y: 3, w: 142, h: 204 });
    expect(inset(s, 200)).toEqual({ x: 203, y: 203, w: 0, h: 0 });
    expect(intersection({ x: 0, y: 0, w: 10, h: 10 }, { x: 5, y: 5, w: 10, h: 10 })).toEqual({ x: 5, y: 5, w: 5, h: 5 });
    expect(intersection({ x: 0, y: 0, w: 5, h: 5 }, { x: 5, y: 0, w: 5, h: 5 })).toBeNull();
    expect(union([{ x: 1, y: 2, w: 3, h: 4 }, { x: 10, y: 0, w: 1, h: 1 }])).toEqual({ x: 1, y: 0, w: 10, h: 6 });
    expect(contains(s, { x: 2.9, y: 3, w: 10, h: 10 }, 0.25)).toBe(true);
    expect(outsideBy(s, { x: 1, y: 10, w: 10, h: 10 })).toBe(2);
  });
  it('開本係數與封面 designScale 一致，且限制在 0.8–1.2', () => {
    expect(trimScale({ W: 148, H: 210 }, { W: 170, H: 240 })).toBe(0.871);
    expect(designScale({ W: 148, H: 210 })).toBe(trimScale({ W: 148, H: 210 }, { W: 170, H: 240 }));
    expect(trimScale({ W: 105, H: 148 }, { W: 170, H: 240 })).toBe(0.8);
    expect(trimScale({ W: 297, H: 420 }, { W: 170, H: 240 })).toBe(1.2);
    expect(trimShape({ W: 100, H: 210 })).toBe('narrow');
    expect(trimShape({ W: 210, H: 210 })).toBe('wide');
    expect(trimShape({ W: 170, H: 240 })).toBe('regular');
  });
});

describe('Adaptive Typography', () => {
  it('單位換算與字數、行數', () => {
    expect(ptToMm(72)).toBeCloseTo(25.4);
    expect(mmToPt(25.4)).toBeCloseTo(72);
    // 10.5 pt 宋體、版心 105 mm：28 字一行
    expect(charsPerLine(105, 10.5)).toBe(28);
    expect(charsPerLine(105, 10.5, 0.05)).toBe(26);
    expect(charsPerLine(105, fontForChars(105, 30))).toBe(30);
    expect(blockExtent(1, 10, 1.6)).toBeCloseTo(ptToMm(10));
    expect(linesIn(blockExtent(12, 10, 1.6), 10, 1.6)).toBe(12);
    expect(linesIn(1, 10, 1.6)).toBe(0);
  });
  it('均衡分欄：不留短殘欄，欄數不增加', () => {
    expect(balanceRuns(50, 20)).toEqual([17, 17, 16]);
    expect(balanceRuns(40, 20)).toEqual([20, 20]);
    expect(balanceRuns(3, 20)).toEqual([3]);
    expect(balanceRuns(0, 20)).toEqual([]);
    expect(isRunt([20, 20, 4], 20)).toBe(true);
    expect(isRunt(balanceRuns(44, 20), 20)).toBe(false);
    expect(isRunt([3], 20)).toBe(false);
  });
  it('先壓縮間距；使用者設定的字級永遠採用', () => {
    expect(squeezeGap(8, 3, 2)).toBe(8);
    expect(squeezeGap(8, 3, -2)).toBe(6);
    expect(squeezeGap(8, 3, -20)).toBe(3);
    expect(adaptSize(12, 0.8, { minPt: 8 })).toEqual({ pt: 9.600000000000001, userSet: false, belowMin: false });
    expect(adaptSize(12, 0.5, { minPt: 8 }).pt).toBe(8);
    expect(adaptSize(12, 0.5, { minPt: 8, userPt: 7 })).toEqual({ pt: 7, userSet: true, belowMin: true });
  });
});

describe('自適應搜尋', () => {
  it('找出放得下的最大值，並讓量測停在採用值', () => {
    let last = 0;
    const r = largestFitting(6, 30, (v) => ((last = v), v <= 17.3));
    expect(r.over).toBe(false);
    expect(r.value).toBeLessThanOrEqual(17.3);
    expect(r.value).toBeGreaterThan(17.3 - 0.25);
    expect(last).toBe(r.value);
  });
  it('上限放得下不縮；下限也放不下標記溢出、停在下限', () => {
    expect(largestFitting(6, 30, () => true)).toMatchObject({ value: 30, atMax: true, over: false, probes: 1 });
    let last = 0;
    expect(largestFitting(6, 30, (v) => ((last = v), false))).toMatchObject({ value: 6, over: true });
    expect(last).toBe(6);
    // 下限大於上限時不放大
    expect(largestFitting(40, 30, () => true).value).toBe(30);
  });
  it('逐步候選值包含下限；版權頁沿用同一實作', () => {
    expect(descendingSteps(1, 0.4, 0.25)).toEqual([0.75, 0.5, 0.4]);
    expect(descendingSteps(0.4, 0.4, 0.1)).toEqual([]);
    expect(fitDescending).toBe(descendingSteps);
    expect(firstFitting([3, 2, 1], (n) => n < 3)).toBe(2);
    expect(firstFitting([3], () => false)).toBeUndefined();
  });
});

describe('碰撞與品質驗收', () => {
  const frame = { x: 0, y: 0, w: 100, h: 150 };
  it('碰撞：同組、巢狀（同 group）、裝飾不算；保留區侵入與超出安全區', () => {
    const items = [
      { id: 'title1', group: 'title', rect: { x: 10, y: 10, w: 60, h: 12 } },
      { id: 'title2', group: 'title', rect: { x: 10, y: 20, w: 60, h: 12 } },
      { id: 'author', group: 'author', rect: { x: 10, y: 30, w: 30, h: 6 } },
      { id: 'inner', group: 'author', rect: { x: 12, y: 33, w: 5, h: 2 } },
      { id: 'mark', decorative: true, rect: { x: 0, y: 0, w: 100, h: 150 } },
    ];
    expect(findCollisions(items)).toEqual([{ a: 'title2', b: 'author', w: 30, h: 2 }]);
    expect(findIntrusions(items, [{ id: 'hand', rect: { x: 50, y: 100, w: 40, h: 20 } }])).toEqual([]);
    expect(findIntrusions([{ id: 'from', rect: { x: 60, y: 110, w: 10, h: 5 } }], [{ id: 'hand', rect: { x: 50, y: 100, w: 40, h: 20 } }])).toHaveLength(1);
    // 幾何上完全落在書名範圍內、但屬於不同元素的副書名仍是碰撞
    expect(findCollisions([{ id: 'title', rect: { x: 10, y: 10, w: 60, h: 20 } }, { id: 'sub', rect: { x: 20, y: 15, w: 30, h: 8 } }])).toHaveLength(1);
    expect(auditComposition({ frame, items: [{ id: 'title', rect: { x: 10, y: 10, w: 60, h: 20 } }, { id: 'sub', rect: { x: 20, y: 15, w: 30, h: 8 } }] }).ok).toBe(false);
    expect(findOutside([{ id: 'x', rect: { x: 1, y: 10, w: 10, h: 10 } }], inset(frame, 3))).toEqual([{ id: 'x', by: 2 }]);
  });
  it('指標：跨度、重心、留白平衡、群組間距、縮字比例', () => {
    const m = compositionMetrics(frame, [
      { id: 'a', rect: { x: 20, y: 30, w: 60, h: 20 }, pt: 30, maxPt: 40 },
      { id: 'b', rect: { x: 30, y: 60, w: 40, h: 10 }, pt: 10 },
    ])!;
    expect(m.spanX).toBe(0.6);
    expect(m.spanY).toBeCloseTo(40 / 150, 3);
    expect(m.centroidX).toBe(0);
    expect(m.centroidY).toBeLessThan(0);
    expect(m.margins).toEqual({ top: 30, right: 20, bottom: 80, left: 20 });
    expect(m.balanceX).toBe(1);
    expect(m.maxGap).toBe(10);
    expect(m.minScale).toBe(0.75);
    expect(m.minPt).toBe(10);
  });
  it('群組間距以整組範圍量，組內行距不會掩蓋孤立的群組', () => {
    const m = compositionMetrics(frame, [
      { id: 't1', group: 'title', rect: { x: 10, y: 10, w: 60, h: 8 } },
      { id: 't2', group: 'title', rect: { x: 10, y: 20, w: 60, h: 8 } },
      { id: 'a1', group: 'author', rect: { x: 10, y: 108, w: 30, h: 4 } },
      { id: 'a2', group: 'author', rect: { x: 10, y: 114, w: 30, h: 4 } },
    ])!;
    expect(m.maxGap).toBe(80);
    expect(auditComposition({ frame, items: [
      { id: 't1', group: 'title', rect: { x: 10, y: 10, w: 60, h: 8 } },
      { id: 'a1', group: 'author', rect: { x: 10, y: 108, w: 30, h: 4 } },
    ] }, { maxGapMm: 20 }).findings.map((f) => f.rule)).toContain('gap');
  });
  it('驗收：錯誤、警告與母版自己的構圖範圍；空白頁合法', () => {
    const r = auditComposition({
      frame,
      safe: inset(frame, 3),
      items: [
        { id: 'title', rect: { x: 10, y: 10, w: 80, h: 20 }, pt: 18, maxPt: 40 },
        { id: 'press', rect: { x: 10, y: 140, w: 30, h: 3 }, pt: 4 },
        { id: 'poem', rect: { x: 60, y: 40, w: 20, h: 80 }, pt: 12, runs: [20, 20, 3] },
      ],
    }, { spanY: { max: 0.5 }, maxGapMm: 10 });
    const rules = r.findings.map((f) => `${f.severity}:${f.rule}`).sort();
    expect(rules).toEqual(['error:min-pt', 'warn:gap', 'warn:runt', 'warn:scale-floor', 'warn:span']);
    expect(r.ok).toBe(false);
    expect(auditComposition({ frame, items: [] })).toMatchObject({ ok: true, metrics: null, findings: [{ rule: 'empty', severity: 'info' }] });
  });
  it('可印刷下限：量測取整誤差（4.497 pt）不算低於 4.5 pt，4.45 pt 仍報錯', () => {
    const at = (pt: number) => auditComposition({ frame, items: [{ id: 'py', rect: { x: 10, y: 10, w: 40, h: 2 }, pt }] }).findings.map((f) => f.rule);
    expect(at(4.497)).not.toContain('min-pt');
    expect(at(4.45)).toContain('min-pt');
    const sc = (pt: number) => auditComposition({ frame, items: [{ id: 'p', rect: { x: 10, y: 10, w: 40, h: 2 }, pt, maxPt: 10 }] }).findings.map((f) => f.rule);
    expect(sc(5.98)).not.toContain('scale-floor');
    expect(sc(5.9)).toContain('scale-floor');
  });
  it('容量規則：縮到 50%–60% 記為 info（已按容量適配），低於 50% 才警告', () => {
    const sev = (pt: number) => auditComposition({ frame, items: [{ id: 'p', rect: { x: 10, y: 10, w: 40, h: 2 }, pt, maxPt: 10 }] }).findings.filter((f) => f.rule === 'scale-floor').map((f) => f.severity);
    expect(sev(5.5)).toEqual(['info']);
    expect(sev(4.98)).toEqual(['info']);
    expect(sev(4.9)).toEqual(['warn']);
  });
  it('風格保持度：同構圖為 0，重心移動時增加', () => {
    const items = [{ id: 'a', rect: { x: 20, y: 20, w: 60, h: 20 } }];
    const base = compositionMetrics(frame, items)!;
    expect(styleDrift(base, base)).toBe(0);
    const moved = compositionMetrics(frame, [{ id: 'a', rect: { x: 20, y: 80, w: 60, h: 20 } }])!;
    expect(styleDrift(base, moved)).toBe(0.4);
  });
});

describe('封底文字區起點', () => {
  it('估計高度：字數越多、欄越窄越高；段距計入', () => {
    const one = estimateTextHeight(['字'.repeat(40)], 60, 9, 1.7);
    expect(estimateTextHeight(['字'.repeat(80)], 60, 9, 1.7)).toBeGreaterThan(one);
    expect(estimateTextHeight(['字'.repeat(40)], 30, 9, 1.7)).toBeGreaterThan(one);
    expect(estimateTextHeight(['字'.repeat(40), '字'], 60, 9, 1.7)).toBeGreaterThan(one);
  });
  it('起點上移：放得下不動，放不下往上移、最多到下限，母版本來就更高時不往下推', () => {
    expect(liftTop(40, 200, 100, 12)).toBe(40);
    expect(liftTop(40, 200, 180, 12)).toBe(20);
    expect(liftTop(40, 200, 300, 12)).toBe(12);
    expect(liftTop(8, 200, 300, 12)).toBe(8);
  });
});
