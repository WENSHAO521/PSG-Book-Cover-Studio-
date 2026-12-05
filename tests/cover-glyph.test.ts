import { describe, expect, it } from 'vitest';
import { glyphLayout, hiIndex } from '../src/cover/layout/glyph';
import { LAYOUT_MASTER_SPECS } from '../src/cover/layout/catalog';
import type { GlyphSpec } from '../src/cover/layout/spec';

const inside = (G: GlyphSpec, l: ReturnType<typeof glyphLayout>) =>
  l.cells.every((p) => p.x >= G.box.x - 0.01 && p.y >= G.box.y - 0.01 && p.x + l.s <= G.box.x + G.box.w + 0.01 && p.y + l.s <= G.box.y + G.box.h + 0.01);
const overlap = (l: ReturnType<typeof glyphLayout>) =>
  l.cells.some((a, i) => l.cells.some((b, j) => i < j && Math.abs(a.x - b.x) < l.s - 0.01 && Math.abs(a.y - b.y) < l.s - 0.01));

describe('F 書名造型排字', () => {
  const F = LAYOUT_MASTER_SPECS.filter((m) => m.series === 'glyph');

  it('8 款書名造型母版，編號 151–158', () => {
    expect(F.map((m) => m.no)).toEqual([151, 152, 153, 154, 155, 156, 157, 158]);
    for (const m of F) expect(m.layout.glyph, m.id).toBeDefined();
  });

  it('1 到 32 字的書名：每款都不出框、字格不互相疊壓', () => {
    const bad: string[] = [];
    for (const m of F) {
      const G = m.layout.glyph!;
      for (let n = 1; n <= 32; n++) {
        const l = glyphLayout(n, G, 30);
        if (l.cells.length !== n || !inside(G, l) || overlap(l) || !(l.s > 3)) bad.push(`${m.id} n=${n} s=${l.s.toFixed(1)}`);
      }
    }
    expect(bad).toEqual([]);
  });

  it('錯落版式至少兩欄、雙數欄往下錯開', () => {
    const G = F.find((m) => m.id === 'pcm-f-cuoluo')!.layout.glyph!;
    const l = glyphLayout(4, G, 30);
    expect(new Set(l.cells.map((p) => p.x.toFixed(2))).size).toBe(2);
    expect(l.cells[2]!.y).toBeGreaterThan(l.cells[0]!.y);
  });

  it('階梯書名長時一階多字（最多 6 階），對角拆成前後兩半', () => {
    const stair = F.find((m) => m.id === 'pcm-f-jieti')!.layout.glyph!;
    expect(glyphLayout(5, stair, 30).mode).toBe('stair');
    const long = glyphLayout(32, stair, 30);
    expect(long.mode).toBe('stair');
    expect(new Set(long.cells.map((p) => p.y.toFixed(2))).size).toBe(6);
    expect(long.s).toBeGreaterThanOrEqual(9);
    const split = F.find((m) => m.id === 'pcm-f-duijiao')!.layout.glyph!;
    const l = glyphLayout(4, split, 30);
    expect(l.cells[0]!.x).toBeLessThan(l.cells[3]!.x);
    expect(l.cells[0]!.y).toBeLessThan(l.cells[3]!.y);
  });

  it('點題字預設第三字，書名不足三字取最後一字', () => {
    expect(hiIndex(5)).toBe(2);
    expect(hiIndex(2)).toBe(1);
    expect(hiIndex(5, -1)).toBe(4);
  });
});
