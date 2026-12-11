import { describe, expect, it } from 'vitest';
import { affine, bookBox, bookFaces, lightVector, MOCKUP_LABEL, mockupAspect, placeFace, planScene, project, rng, shade, toCamera } from '../src/finish/mockup';
import type { BookBox, MockupScene, Vec2 } from '../src/finish/mockup';
import { bookOf, createProject } from '../src/core/project';
import { DEFAULT_HARDCOVER } from '../src/core/hardcover';

const box: BookBox = { w: 148, h: 210, t: 18, board: 0.35, square: 0 };
const visible = (scene: MockupScene, i = 0) => {
  const plan = planScene(scene, box);
  return bookFaces(box).map((f) => placeFace(f, plan.books[i]!, plan.camera)).filter((f) => f.visible).map((f) => f.id).sort();
};

describe('成品樣張：幾何', () => {
  it('立放：看得到封面、書脊與書頭，看不到封底與切口', () => {
    expect(visible('standing')).toEqual(['front', 'head', 'spine']);
  });

  it('疊放：每本書都看得到朝上的封面、朝向觀看者的書脊與書口', () => {
    for (const i of [0, 1, 2]) expect(visible('stack', i)).toEqual(['foot', 'front', 'spine']);
  });

  it('正面：只看得到封面與書脊', () => {
    expect(visible('front')).toEqual(['front', 'spine']);
  });

  it('立放時書脊在封面左側，書頭在上方', () => {
    const plan = planScene('standing', box);
    const at = (id: string) => {
      const f = placeFace(bookFaces(box).find((x) => x.id === id)!, plan.books[0]!, plan.camera);
      const pts = f.corners.map((c) => project(c, plan.camera));
      return { x: pts.reduce((a, p) => a + p[0], 0) / 4, y: pts.reduce((a, p) => a + p[1], 0) / 4 };
    };
    expect(at('spine').x).toBeLessThan(at('front').x);
    expect(at('head').y).toBeLessThan(at('front').y);
  });

  it('疊放的三本書由下往上排，不互相穿插', () => {
    const plan = planScene('stack', box);
    const ys = plan.books.map((b) => toCamera([0, 0, 0], b, { ...plan.camera, rotate: [] })[1]);
    expect(ys[0]).toBeLessThan(ys[1]!);
    expect(ys[1]).toBeLessThan(ys[2]!);
    expect(ys[1]! - ys[0]!).toBeCloseTo(box.t, 5);
  });

  it('仿射對應把三個來源點準確對到目標點', () => {
    const src: [Vec2, Vec2, Vec2] = [[0, 0], [100, 0], [0, 50]];
    const dst: [Vec2, Vec2, Vec2] = [[10, 20], [90, 35], [5, 80]];
    const m = affine(src, dst)!;
    const map = (p: Vec2): Vec2 => [m[0] * p[0] + m[2] * p[1] + m[4], m[1] * p[0] + m[3] * p[1] + m[5]];
    src.forEach((p, i) => { expect(map(p)[0]).toBeCloseTo(dst[i]![0], 6); expect(map(p)[1]).toBeCloseTo(dst[i]![1], 6); });
    expect(affine([[0, 0], [1, 1], [2, 2]], dst)).toBeNull();
  });

  it('透視：越近的點投影越大', () => {
    const cam = { rotate: [], distance: 600, floor: 0 };
    expect(Math.abs(project([10, 0, 100], cam)[0])).toBeGreaterThan(Math.abs(project([10, 0, -100], cam)[0]));
  });

  it('明暗介於 0.66 到 1，正對光源最亮', () => {
    const L = lightVector(315);
    expect(shade(L, L)).toBeCloseTo(1, 6);
    expect(shade([-L[0], -L[1], -L[2]], L)).toBeCloseTo(0.66, 6);
  });
});

describe('成品樣張：尺寸與標示', () => {
  it('平裝用書脊寬當厚度，精裝帶入灰板與飄口', () => {
    const p = createProject('blank');
    const spec = { ...p.volumes[0]!.spec, trimWidth: 150, trimHeight: 220, spine: 20 };
    expect(bookBox(spec)).toMatchObject({ w: 150, h: 220, t: 20, square: 0 });
    const hard = bookBox({ ...spec, hardcover: { enabled: true, board: 2.5, square: 3 } as never });
    expect(hard).toMatchObject({ board: 2.5, square: 3 });
  });

  it('精裝：bookOf 的封面尺寸已清掉 hardcover，灰板與飄口改從書芯規格讀', () => {
    const p = createProject('blank');
    p.volumes[0]!.spec = { ...p.volumes[0]!.spec, spine: 24, hardcover: { ...DEFAULT_HARDCOVER, enabled: true, board: 2.5, square: 3 } };
    const book = bookOf(p, 0);
    expect(book.spec.hardcover).toBeUndefined();
    expect(bookBox(book.spec)).toMatchObject({ board: 0.35, square: 0 });
    expect(bookBox(book.spec, book.block)).toMatchObject({ board: 2.5, square: 3, w: book.spec.trimWidth, h: book.spec.trimHeight });
  });

  it('書脊極薄時厚度至少 1 mm，封面材料厚度不超過三分之一', () => {
    const p = createProject('blank');
    const b = bookBox({ ...p.volumes[0]!.spec, spine: 0 });
    expect(b.t).toBe(1);
    expect(b.board).toBeLessThanOrEqual(1 / 3);
  });

  it('紙張質感以固定種子產生，每次相同', () => {
    const a = rng(11), b = rng(11);
    expect([a(), a(), a()]).toEqual([b(), b(), b()]);
  });

  it('樣張標示說明這是螢幕示意，不是印刷打樣', () => {
    expect(MOCKUP_LABEL).toContain('非印刷打樣');
    expect(mockupAspect('front')).toBeLessThan(1);
    expect(mockupAspect('stack')).toBeGreaterThan(1);
  });
});
