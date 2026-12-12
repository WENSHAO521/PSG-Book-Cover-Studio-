import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { MasterCover } from '../src/cover/engine';
import { glyphLayout } from '../src/cover/layout/glyph';
import { LAYOUT_MASTER_SPECS, LAYOUT_SERIES } from '../src/cover/layout/catalog';
import { sampleBook } from '../src/cover/masters/content';
import { masterCode, COVER_SERIES } from '../src/template/masters/registry';
import { interiorPairings } from '../src/template/coverPairing';

const render = (id: string, own = false) => renderToStaticMarkup(<MasterCover book={sampleBook({ masterId: id, preset: own ? 'std' : 'full', part: 'jacket', own })} palette="book" />);

describe('I 全景經典學術', () => {
  const I = LAYOUT_MASTER_SPECS.filter((m) => m.series === 'academic');

  it('單獨一組：10 款（十全十美），編號 181–190，代號 I1–I10，書系名「全景經典學術」；不用館藏圖', () => {
    expect(I.map((m) => m.no)).toEqual([181, 182, 183, 184, 185, 186, 187, 188, 189, 190]);
    expect(I.map((m) => masterCode(m.no))).toEqual(['I1', 'I2', 'I3', 'I4', 'I5', 'I6', 'I7', 'I8', 'I9', 'I10']);
    expect(LAYOUT_SERIES.find((s) => s.id === 'academic')?.zh).toBe('I 全景經典學術');
    expect(COVER_SERIES.find((s) => s.id === 'academic')?.zh).toBe('I 全景經典學術');
    for (const m of I) expect(m.art, m.id).toBeUndefined();
  });

  it('色底大字三款同一版式、三種底色；名稱不與其他母版重複', () => {
    const three = I.filter((m) => ['pcm-i-cangcui', 'pcm-i-dianqing', 'pcm-i-danzhe'].includes(m.id));
    expect(new Set(three.map((m) => m.layout.id))).toEqual(new Set(['i-jingdian']));
    expect(new Set(three.map((m) => m.pal.paper)).size).toBe(3);
    const names = LAYOUT_MASTER_SPECS.map((m) => m.zh);
    for (const m of I) expect(names.filter((n) => n === m.zh), m.zh).toHaveLength(1);
  });

  it('書名放在色底上的款：色底在結構層，關掉插圖時書名仍有底色可襯', () => {
    const inside = (a: { x: number; y: number; w: number; h: number }, b: typeof a) => a.x >= b.x && a.y >= b.y && a.x + a.w <= b.x + b.w && a.y + a.h <= b.y + b.h;
    for (const m of I.filter((x) => x.layout.glyph?.on && x.layout.glyph.on !== 'paper')) {
      const g = m.layout.glyph!;
      const under = (m.layout.panels ?? []).filter((p) => p.tone === g.on);
      for (const b of [g.box, g.fallback ?? g.box]) expect(under.some((p) => inside(b, p.box)), m.id).toBe(true);
    }
  });

  it('書名造型的款：書名 1 到 24 字都排得進框，不疊字', () => {
    for (const m of I.filter((x) => x.layout.glyph)) {
      const S = m.layout.glyph!;
      for (let n = 1; n <= 24; n++) {
        const l = glyphLayout(n, S, (m.layout.type?.titleSize ?? 60) * 25.4 / 72);
        expect(l.cells.length, `${m.id} n=${n}`).toBe(n);
        const R = l.mode === S.mode ? S.box : S.fallback ?? S.box;
        expect(l.cells.every((p) => p.x >= R.x - 0.01 && p.y >= R.y - 0.01 && p.x + l.s <= R.x + R.w + 0.01 && p.y + l.s <= R.y + R.h + 0.01), `${m.id} n=${n}`).toBe(true);
      }
    }
  });

  it('版畫山、層山、淡彩山水、書影斜切、城影、綢帶、銘文帶、引文框畫在封面上，有工藝加工鍵', () => {
    const keys: Record<string, string[]> = {
      'pcm-i-cangcui': ['deco:print', 'deco:shadow'], 'pcm-i-shuangbi': ['deco:hills'],
      'pcm-i-dancai': ['deco:landscape'], 'pcm-i-xuanhu': ['deco:panel', 'deco:shadow'],
      'pcm-i-chicheng': ['deco:skyline'], 'pcm-i-yundai': ['deco:ribbon', 'deco:slip'],
      'pcm-i-mingwen': ['deco:grain', 'deco:bronze', 'deco:ghost'], 'pcm-i-shenlin': ['deco:quote'],
    };
    for (const [id, ks] of Object.entries(keys)) {
      const html = render(id);
      for (const k of ks) expect(html, `${id} ${k}`).toContain(`data-el="${k}"`);
    }
  });

  it('雙璧印出英文書名；色底三款印出書系名與冊號', () => {
    expect(render('pcm-i-shuangbi', true)).toContain('Rivers &amp; Ranges');
    expect(render('pcm-i-dianqing', true)).toContain('全景經典學術');
    expect(render('pcm-i-yundai', true)).toContain('Investigating Things');
    expect(render('pcm-i-chicheng', true)).toContain('City of Lasting Peace');
  });

  it('封面配對建議中文學術正文', () => {
    expect(interiorPairings('pcm-i-cangcui').map((p) => p.id)).toContain('psg-cn-gb');
  });
});
