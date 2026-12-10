import { describe, expect, it } from 'vitest';
import { glyphLayout } from '../src/cover/layout/glyph';
import { LAYOUT_MASTER_SPECS } from '../src/cover/layout/catalog';
import { masterCode } from '../src/template/masters/registry';
import { ARTWORKS } from '../src/cover/masters/artworks';

describe('G 文學書衣', () => {
  const G = LAYOUT_MASTER_SPECS.filter((m) => m.series === 'literary');

  it('6 款，編號 161–166，代號 G1–G6，每款都有館藏圖', () => {
    expect(G.map((m) => m.no)).toEqual([161, 162, 163, 164, 165, 166]);
    expect(G.map((m) => masterCode(m.no))).toEqual(['G1', 'G2', 'G3', 'G4', 'G5', 'G6']);
    for (const m of G) {
      expect(m.art?.length, m.id).toBeGreaterThan(0);
      for (const a of m.art!) expect(ARTWORKS.some((r) => r.objectId === a.met), `${m.id} met-${a.met}`).toBe(true);
    }
  });

  it('6 款版式各不相同（版式 ID 不重複）', () => {
    expect(new Set(G.map((m) => m.layout.id)).size).toBe(6);
  });

  it('書名造型的款式：1 到 24 字都排得進框，不疊字', () => {
    for (const m of G.filter((x) => x.layout.glyph)) {
      const S = m.layout.glyph!;
      for (let n = 1; n <= 24; n++) {
        const l = glyphLayout(n, S, (m.layout.type?.titleSize ?? 60) * 25.4 / 72);
        expect(l.cells.length, `${m.id} n=${n}`).toBe(n);
        const R = l.mode === S.mode ? S.box : S.fallback ?? S.box;
        expect(l.cells.every((p) => p.x >= R.x - 0.01 && p.y >= R.y - 0.01 && p.x + l.s <= R.x + R.w + 0.01 && p.y + l.s <= R.y + R.h + 0.01), `${m.id} n=${n}`).toBe(true);
      }
    }
  });

  it('修過的館藏預覽圖都註明處理方式', () => {
    for (const id of [40004, 40433]) expect((ARTWORKS.find((a) => a.objectId === id) as unknown as { processing?: string }).processing, String(id)).toBeTruthy();
  });
});
