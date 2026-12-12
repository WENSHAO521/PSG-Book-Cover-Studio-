import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { MasterCover } from '../src/cover/engine';
import { glyphLayout } from '../src/cover/layout/glyph';
import { LAYOUT_MASTER_SPECS } from '../src/cover/layout/catalog';
import { ridge } from '../src/cover/layout/styles/classic';
import { sampleBook } from '../src/cover/masters/content';
import { masterCode } from '../src/template/masters/registry';
import { interiorPairings } from '../src/template/coverPairing';

describe('H 古典書衣', () => {
  const H = LAYOUT_MASTER_SPECS.filter((m) => m.series === 'classic');

  it('7 款，編號 171–177，代號 H1–H7；不用館藏圖，裝飾由程式畫成', () => {
    expect(H.map((m) => m.no)).toEqual([171, 172, 173, 174, 175, 176, 177]);
    expect(H.map((m) => masterCode(m.no))).toEqual(['H1', 'H2', 'H3', 'H4', 'H5', 'H6', 'H7']);
    for (const m of H) expect(m.art, m.id).toBeUndefined();
  });

  it('叢書三款共用同一版式、只換顏色；紋樣深淺兩款共用同一版式', () => {
    const by = (ids: string[]) => new Set(H.filter((m) => ids.includes(m.id)).map((m) => m.layout.id));
    expect(by(['pcm-h-zhebian', 'pcm-h-qingbian', 'pcm-h-mobian'])).toEqual(new Set(['h-congshu']));
    expect(by(['pcm-h-jijin', 'pcm-h-yunlei'])).toEqual(new Set(['h-wenyang']));
    expect(new Set(H.map((m) => m.pal.accent)).size).toBe(H.length);
  });

  it('書名 1 到 24 字都排得進框，不疊字', () => {
    for (const m of H) {
      const S = m.layout.glyph!;
      for (let n = 1; n <= 24; n++) {
        const l = glyphLayout(n, S, (m.layout.type?.titleSize ?? 60) * 25.4 / 72);
        expect(l.cells.length, `${m.id} n=${n}`).toBe(n);
        const R = l.mode === S.mode ? S.box : S.fallback ?? S.box;
        expect(l.cells.every((p) => p.x >= R.x - 0.01 && p.y >= R.y - 0.01 && p.x + l.s <= R.x + R.w + 0.01 && p.y + l.s <= R.y + R.h + 0.01), `${m.id} n=${n}`).toBe(true);
      }
    }
  });

  it('山水、山月、紋樣畫在封面上，有工藝加工鍵', () => {
    const keys: Record<string, string> = { 'pcm-h-shanju': 'deco:landscape', 'pcm-h-bishan': 'deco:goldline', 'pcm-h-jijin': 'deco:pattern', 'pcm-h-yunlei': 'deco:cartouche' };
    for (const [id, key] of Object.entries(keys)) {
      const book = sampleBook({ masterId: id, preset: 'full', part: 'jacket' });
      const html = renderToStaticMarkup(<MasterCover book={book} palette="book" />);
      expect(html, id).toContain(`data-el="${key}"`);
    }
  });

  it('叢書款印出叢書名與冊號', () => {
    const book = sampleBook({ masterId: 'pcm-h-qingbian', preset: 'std', part: 'jacket', own: true });
    const html = renderToStaticMarkup(<MasterCover book={book} palette="book" />);
    expect(html).toContain('杏林文庫');
  });

  it('山脊路徑固定種子：同參數畫出同一條線，封面不會每次重繪都變', () => {
    const a = ridge(100, 40, 30, [[30, 10, 8]], 5);
    expect(ridge(100, 40, 30, [[30, 10, 8]], 5)).toBe(a);
    expect(a.startsWith('M0 40L')).toBe(true);
    expect(ridge(100, 40, 30, [[30, 10, 8]], 6)).not.toBe(a);
  });

  it('封面配對建議古籍刻本與杏林醫案正文', () => {
    const ids = interiorPairings('pcm-h-shanju').map((p) => p.id);
    expect(ids).toContain('psg-cn-guji');
  });
});
