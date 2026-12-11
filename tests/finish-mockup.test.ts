import { describe, expect, it } from 'vitest';
import { affine, bookBox, bookCorners, bookFaces, castShadow, floorPlane, hull, lightAt, lightOverlay, MOCKUP_LABEL, mockupAspect, PAPER_FINISH, placeFace, planScene, project, rng, toCamera, toWorld } from '../src/finish/mockup';
import type { BookBox, MockupScene, Vec2, Vec3 } from '../src/finish/mockup';

const dot = (a: Vec3, b: Vec3) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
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
    const cam = { rotate: [], distance: 600 };
    expect(Math.abs(project([10, 0, 100], cam)[0])).toBeGreaterThan(Math.abs(project([10, 0, -100], cam)[0]));
  });

  it('主燈在封面一側：每個場景的書脊都比封面暗', () => {
    for (const scene of ['standing', 'stack', 'front'] as MockupScene[]) {
      const plan = planScene(scene, box);
      const top = plan.books[plan.books.length - 1]!;
      const avg = (id: string) => {
        const f = placeFace(bookFaces(box).find((x) => x.id === id)!, top, plan.camera);
        return f.corners.reduce((a, p) => a + lightAt(p, f.normal, plan, PAPER_FINISH.matte), 0) / 4;
      };
      expect(avg('spine'), scene).toBeLessThan(avg('front') - 0.1);
    }
  });

  it('同一面上明暗有變化（不是平塗），貼近地面處較暗', () => {
    const plan = planScene('standing', box);
    const f = placeFace(bookFaces(box).find((x) => x.id === 'front')!, plan.books[0]!, plan.camera);
    const { n, d } = floorPlane(plan);
    const I = f.corners.map((p) => lightAt(p, f.normal, plan, PAPER_FINISH.matte, dot(n, p) - d));
    expect(Math.max(...I) - Math.min(...I)).toBeGreaterThan(0.15);
    // 四角順序：左上、右上、右下、左下；下緣貼地
    expect(Math.max(I[2]!, I[3]!)).toBeLessThan(Math.min(I[0]!, I[1]!));
  });

  it('亮面覆膜的反光比霧面強', () => {
    const plan = planScene('stack', box);
    const f = placeFace(bookFaces(box).find((x) => x.id === 'front')!, plan.books[2]!, plan.camera);
    const p = toCamera([-box.w * 0.18, box.h * 0.22, box.t / 2], plan.books[2]!, plan.camera);
    expect(lightAt(p, f.normal, plan, PAPER_FINISH.gloss)).toBeGreaterThan(lightAt(p, f.normal, plan, PAPER_FINISH.matte));
  });

  it('暗處疊黑、亮處疊白，透明度有上限', () => {
    expect(lightOverlay(0.5)[0]).toBe(0);
    expect(lightOverlay(0)[1]).toBeLessThanOrEqual(0.6);
    expect(lightOverlay(1.4)[0]).toBe(255);
    expect(lightOverlay(9)[1]).toBeLessThanOrEqual(0.32);
  });

  it('地面是最低那本書的最低點；立放的書向後倚，書頂比書底遠', () => {
    const plan = planScene('standing', box);
    const ys = bookCorners(box).map((c) => toWorld(c, plan.books[0]!)[1]);
    expect(Math.min(...ys)).toBeCloseTo(plan.floorY, 6);
    const topZ = toWorld([0, box.h / 2, 0], plan.books[0]!)[2], footZ = toWorld([0, -box.h / 2, 0], plan.books[0]!)[2];
    expect(topZ).toBeLessThan(footZ);
  });

  it('影子落在地面上，且在書本背光的一側', () => {
    for (const scene of ['standing', 'stack', 'front'] as MockupScene[]) {
      const plan = planScene(scene, box);
      const pts = plan.books.flatMap((b) => bookCorners(box).map((c) => toCamera(c, b, plan.camera)));
      const sh = castShadow(pts, plan);
      expect(sh.length, scene).toBeGreaterThan(0);
      const { n, d } = floorPlane(plan);
      for (const p of sh) expect(dot(n, p)).toBeCloseTo(d, 4);
      // 主燈在右側，影子的重心在書本重心左邊
      const cx = (q: number[][]) => q.reduce((a, p) => a + p[0]!, 0) / q.length;
      expect(cx(sh), scene).toBeLessThan(cx(pts));
    }
  });

  it('疊放：三本的錯位與轉角都不一樣', () => {
    const plan = planScene('stack', box);
    const xs = plan.books.map((b) => b.offset[0]), zs = plan.books.map((b) => b.offset[2]);
    expect(new Set(xs).size).toBe(3);
    expect(new Set(zs).size).toBe(3);
    const yaw = plan.books.map((b) => { const v = toWorld([1, 0, 0], { ...b, offset: [0, 0, 0] }); return Math.atan2(v[2], v[0]); });
    expect(new Set(yaw.map((a) => a.toFixed(3))).size).toBe(3);
  });

  it('凸包只留外圍的點', () => {
    const h = hull([[0, 0], [10, 0], [10, 10], [0, 10], [5, 5], [3, 7]]);
    expect(h).toHaveLength(4);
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
