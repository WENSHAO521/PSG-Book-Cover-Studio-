import { describe, expect, it } from 'vitest';
import { normalizeMaskComposite } from '../src/ui/snapshot';

describe('normalizeMaskComposite', () => {
  it('把 -webkit-mask-composite 的舊關鍵字換成標準 mask-composite', () => {
    // 圖區邊緣淡出（fade xy）算出的 mask-composite 是 source-in，
    // 直接寫進標準 mask 簡寫不合法，整條遮罩宣告會被丟掉。
    expect(normalizeMaskComposite('source-in, source-in')).toBe('intersect, intersect');
    expect(normalizeMaskComposite('source-over')).toBe('add');
    expect(normalizeMaskComposite('source-out')).toBe('exclude');
    expect(normalizeMaskComposite('intersect')).toBe('intersect');
  });
});
