import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { geometry } from '../src/core/geometry';
import { diffProjects } from '../src/core/diff';
import { DEFAULT_HARDCOVER, effectiveSpec } from '../src/core/hardcover';
import { bookOf, createProject, parseProject, serializeProject } from '../src/core/project';
import { specSheet } from '../src/core/specsheet';
import type { Spec } from '../src/core/types';
import { geoFromSpec, MasterCover, sampleSpec } from '../src/cover/engine';
import { mapper } from '../src/cover/layout/render';
import { rect } from '../src/cover/masters/kit';
import { geo } from '../src/cover/masters/Flat';
import { sampleBook } from '../src/cover/masters/content';
import type { Ctx } from '../src/cover/masters/types';
import { bookBox, bookFaces, placeFace, planScene, project as projectPt } from '../src/finish/mockup';
import type { MockupScene } from '../src/finish/mockup';

const right = (s: Spec): Spec => ({ ...s, bindingSide: 'right' });

describe('右翻：展開面幾何', () => {
  it('勒口平裝：由左到右是前勒口、封面、書脊、封底、後勒口，總寬不變', () => {
    const spec = { ...sampleSpec('flapped'), backFlap: 70, frontFlap: 90 };
    const l = geoFromSpec(spec, 'flapped');
    const r = geoFromSpec(right(spec), 'flapped');
    expect(r.rtl).toBe(true);
    expect(l.rtl).toBeUndefined();
    expect(r.x).toEqual({ ff: 0, front: 90, spine: 260, back: 288, bf: 458 });
    expect(r.total).toBe(l.total);
  });

  it('輸出用的面板清單跟著反過來，摺線位置正確', () => {
    const spec = right({ ...sampleSpec('flapped'), backFlap: 70, frontFlap: 90 });
    const g = geometry(spec, 'print');
    expect(g.panels.map((p) => [p.key, p.x, p.width])).toEqual([
      ['frontFlap', 0, 90], ['front', 90, 170], ['spine', 260, 28], ['back', 288, 170], ['backFlap', 458, 70],
    ]);
    // 無勒口：封面在最左
    expect(geometry(right(sampleSpec('paperback')), 'print').panels.map((p) => p.key)).toEqual(['front', 'spine', 'back']);
  });

  it('精裝書殼與護封保留右翻', () => {
    const block: Spec = { ...sampleSpec('paperback'), binding: 'flapped', bindingSide: 'right', hardcover: { ...DEFAULT_HARDCOVER, enabled: true } };
    expect(effectiveSpec(block, 'case').bindingSide).toBe('right');
    const g = geoFromSpec(effectiveSpec(block, 'case'), 'case');
    expect(g.x.front).toBe(0);
    expect(g.x.back).toBe(g.W + g.S);
  });

  it('外緣出血：右翻時封面向左延伸，不蓋進書脊', () => {
    const g = geo('paperback', 170, 240, 28, 80, 'right');
    const c = { g } as Ctx;
    expect(rect(c, 'front')).toMatchObject({ x: -3, w: 173 });
    expect(rect(c, 'back')).toMatchObject({ x: 198, w: 173 });
    expect(rect(c, 'cover')).toMatchObject({ x: -3, w: g.total + 6 });
    const m = mapper(c);
    // l（版式的書脊側）右翻時是外緣：延伸到出血；r 停在書脊摺線
    expect(m.box({ x: 0, y: 0, w: 176, h: 250 }, { l: true, r: true })).toMatchObject({ x: -3, w: 173 });
    const lg = geo('paperback');
    expect(mapper({ g: lg } as Ctx).box({ x: 0, y: 0, w: 176, h: 250 }, { l: true, r: true })).toMatchObject({ x: lg.x.front, w: 173 });
  });

  it('勒口版：右翻時前勒口的外緣出血在左', () => {
    const g = geo('flapped', 170, 240, 28, 80, 'right');
    expect(rect({ g } as Ctx, 'ff')).toMatchObject({ x: -3, w: 83 });
    expect(rect({ g } as Ctx, 'bf')).toMatchObject({ x: g.x.bf, w: 83 });
    expect(rect({ g } as Ctx, 'front')).toMatchObject({ x: 80, w: 170 });
  });
});

describe('右翻：封面畫面與資料', () => {
  const panels = (html: string) => {
    const out: Record<string, { left: number; l: string; r: string }> = {};
    for (const m of html.matchAll(/class="cm-panel" data-panel="(\w+)"[^>]*?data-left="(\w+)" data-right="(\w+)"[^>]*?style="left:([\d.]+)mm/g)) out[m[1]!] = { left: Number(m[4]), l: m[2]!, r: m[3]! };
    return out;
  };

  it('各款封面的面板換位，外緣是裁切線、靠書脊的是摺線', () => {
    for (const id of ['pcm-wenheng', 'pcm-h-shanju', 'pcm-i-cangcui']) {
      const src = sampleBook({ masterId: id, preset: 'std', part: 'flapped' });
      const book = { ...src, spec: right(src.spec) };
      const html = renderToStaticMarkup(<MasterCover book={book} palette="book" />);
      const p = panels(html);
      expect(Object.keys(p), id).toEqual(['backFlap', 'back', 'spine', 'front', 'frontFlap']);
      expect(p.frontFlap!.left, id).toBeLessThan(p.front!.left);
      expect(p.front!.left, id).toBeLessThan(p.spine!.left);
      expect(p.spine!.left, id).toBeLessThan(p.back!.left);
      expect(p.back!.left, id).toBeLessThan(p.backFlap!.left);
      expect(p.frontFlap, id).toMatchObject({ l: 'trim', r: 'fold' });
      expect(p.backFlap, id).toMatchObject({ l: 'fold', r: 'trim' });
      expect(html, id).toContain('data-rtl=""');
    }
  });

  it('存檔讀檔保留右翻；左翻不寫入', () => {
    const p = createProject('sample', 'classic');
    p.volumes[0]!.spec.bindingSide = 'right';
    expect(parseProject(serializeProject(p)).volumes[0]!.spec.bindingSide).toBe('right');
    delete p.volumes[0]!.spec.bindingSide;
    expect('bindingSide' in parseProject(serializeProject(p)).volumes[0]!.spec).toBe(false);
  });

  it('改動紀錄寫成左翻、右翻', () => {
    const a = createProject('sample', 'classic');
    const b = structuredClone(a);
    b.volumes[0]!.spec.bindingSide = 'right';
    expect(diffProjects(a, b).map((c) => c.text)).toContain('翻頁方向 左翻 → 右翻');
  });

  it('印廠規格單註明右翻', () => {
    const p = createProject('sample', 'classic');
    expect(specSheet(p)).not.toContain('右翻');
    p.volumes[0]!.spec.bindingSide = 'right';
    expect(specSheet(p)).toContain('翻頁方向：右翻');
    expect(bookOf(p).spec.bindingSide).toBe('right');
  });
});

describe('右翻：成品樣張', () => {
  const box = { ...bookBox(right(sampleSpec('paperback', 148, 210, 18))) };
  const center = (scene: MockupScene, id: string) => {
    const plan = planScene(scene, box);
    const top = plan.books[plan.books.length - 1]!;
    const f = placeFace(bookFaces(box).find((x) => x.id === id)!, top, plan.camera);
    const pts = f.corners.map((c) => projectPt(c, plan.camera));
    return { visible: f.visible, x: pts.reduce((a, q) => a + q[0], 0) / 4 };
  };

  it('立放與正面都看得到封面與書脊，書脊在封面右側', () => {
    expect(box.rtl).toBe(true);
    for (const scene of ['standing', 'front'] as MockupScene[]) {
      expect(center(scene, 'spine').visible, scene).toBe(true);
      expect(center(scene, 'front').visible, scene).toBe(true);
      expect(center(scene, 'spine').x, scene).toBeGreaterThan(center(scene, 'front').x);
      expect(center(scene, 'fore').visible, scene).toBe(false);
    }
  });

  it('疊放：書脊仍朝向觀看者', () => {
    const plan = planScene('stack', box);
    for (const b of plan.books) {
      const ids = bookFaces(box).map((f) => placeFace(f, b, plan.camera)).filter((f) => f.visible).map((f) => f.id).sort();
      expect(ids).toEqual(['foot', 'front', 'spine']);
    }
  });
});
