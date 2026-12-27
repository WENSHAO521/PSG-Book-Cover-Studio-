import { describe, expect, it } from 'vitest';
import type { BookBox } from '../src/finish/mockup';
import { arcs, blockOf, bookMesh, leafCurve, placeBook, sectionOf, stackCurve, STRIDE } from '../src/finish/stage/mesh';
import type { BookShape, BookState, Part } from '../src/finish/stage/mesh';
import { CLIPS, clipScript, presetView, readingView, showcaseSpreads, spreadOfPage, spreadPages, StageMotion } from '../src/finish/stage/motion';
import { apply, cameraOf, hitBook, mul, potSize } from '../src/finish/stage/renderer';
import { makeClip } from '../src/finish/stage/clip';
import { imageSize, videoSize } from '../src/finish/stage/compose';
import type { StageRenderer } from '../src/finish/stage/renderer';
import { muxMp4, runs } from '../src/finish/stage/mp4';

const paperback: BookBox = { w: 148, h: 210, t: 18, board: 0.35, square: 0 };
const hard: BookBox = { w: 156, h: 216, t: 26, board: 2.5, square: 3 };
const shape = (box: BookBox, flap = 0): BookShape => ({ box, frontFlap: flap, backFlap: flap });
const closed: BookState = { pose: 0, cover: 0, turned: 0, leaf: null };
const open = (turned: number, leaf: number | null = null): BookState => ({ pose: 1, cover: 1, turned, leaf });
const part = (s: BookShape, st: BookState, p: Part) => {
  const d = bookMesh(s, st).find((b) => b.part === p)?.data ?? [];
  return Array.from({ length: d.length / STRIDE }, (_, i) => d.slice(i * STRIDE, (i + 1) * STRIDE));
};
const range = (rows: number[][], k: number) => [Math.min(...rows.map((r) => r[k]!)), Math.max(...rows.map((r) => r[k]!))] as const;

describe('立體翻頁：書的形狀', () => {
  it('闔上時外框就是成品尺寸：寬、高、厚', () => {
    for (const b of [paperback, hard]) {
      const all = bookMesh(shape(b), closed).flatMap((x) => Array.from({ length: x.data.length / STRIDE }, (_, i) => x.data.slice(i * STRIDE, i * STRIDE + 3)));
      const size = [0, 1, 2].map((k) => { const [a, z] = range(all, k); return z - a; });
      expect(size[0]).toBeCloseTo(b.w, 1);
      expect(size[1]).toBeCloseTo(b.h, 1);
      expect(size[2]).toBeCloseTo(b.t, 1);
    }
  });

  it('封面貼圖左緣在書脊、右緣在切口；右翻的書左右對調但貼圖不反轉', () => {
    for (const rtl of [false, true]) {
      const outer = part(shape({ ...hard, ...(rtl ? { rtl } : {}) }), closed, 'front').filter((r) => r[5]! > 0.9);
      const at = (u: number) => outer.filter((r) => Math.abs(r[6]! - u) < 0.03).map((r) => r[0]!);
      const lo = Math.min(...outer.map((r) => r[6]!)), hi = Math.max(...outer.map((r) => r[6]!));
      // 不論左翻右翻，貼圖的 u 都往畫面右邊增加
      expect(Math.min(...at(hi))).toBeGreaterThan(Math.max(...at(lo)));
    }
  });

  it('勒口折在封面內側，掀開封面才朝上；沒有勒口就不畫', () => {
    expect(part(shape(paperback), closed, 'frontFlap')).toHaveLength(0);
    const f = part(shape(paperback, 80), open(0), 'frontFlap');
    expect(f.length).toBeGreaterThan(0);
    // 攤開後在書脊左邊、法線朝上，寬約 80 mm（封面從書脊斜斜搭到桌面，水平方向略短）
    const [a, z] = range(f, 0);
    expect(z).toBeLessThan(0);
    expect(z - a).toBeGreaterThan(79);
    expect(z - a).toBeLessThanOrEqual(80);
    expect(f.every((r) => r[5]! > 0.9)).toBe(true);
  });

  it('翻到哪裡，左右兩疊的厚度就按比例分；書頁長度不變', () => {
    for (const b of [paperback, hard]) for (const turned of [0.1, 0.5, 0.9]) {
      const sec = sectionOf(b, { cover: 1, turned });
      for (const side of ['right', 'left'] as const) {
        const c = stackCurve(b, sec, side, turned, 1);
        expect(arcs(c).at(-1)!, `${side} ${turned}`).toBeCloseTo(blockOf(b).width, 3);
      }
    }
    const { thick } = blockOf(paperback);
    const sec = sectionOf(paperback, { cover: 1, turned: 0.5 });
    expect(stackCurve(paperback, sec, 'right', 0.5, 1).at(-1)![1]).toBeCloseTo(thick / 2, 3);
    expect(stackCurve(paperback, sec, 'left', 0.5, 1).at(-1)![1]).toBeCloseTo(thick / 2, 3);
  });

  it('書頁都在桌面以上，兩端沒翻過的部分不穿過書脊', () => {
    for (const turned of [0, 0.25, 0.5, 0.75, 1]) {
      const s = shape(paperback);
      const placed = placeBook(s, open(turned));
      const ys = bookMesh(s, open(turned)).flatMap((b) => Array.from({ length: b.data.length / STRIDE }, (_, i) => apply(placed.matrix, [b.data[i * STRIDE]!, b.data[i * STRIDE + 1]!, b.data[i * STRIDE + 2]!])[1]));
      expect(Math.min(...ys), String(turned)).toBeGreaterThan(-0.6);
    }
  });

  it('正在翻的書頁：長度不變，從右邊開始、落到左邊，中途離開桌面', () => {
    const sec = sectionOf(paperback, { cover: 1, turned: 0.4 });
    const at = (t: number) => leafCurve(paperback, sec, 0.4, t);
    for (const t of [0, 0.3, 0.6, 1]) expect(arcs(at(t)).at(-1)!).toBeCloseTo(blockOf(paperback).width, 3);
    expect(at(0).at(-1)![0]).toBeGreaterThan(120);
    expect(at(1).at(-1)![0]).toBeLessThan(-120);
    expect(Math.max(...at(0.5).map((p) => p[1]))).toBeGreaterThan(60);
    // 靜置的兩端與書疊最上面一頁重合
    const rest = stackCurve(paperback, sec, 'right', 0.4, 1);
    expect(at(0).at(-1)![1]).toBeCloseTo(rest.at(-1)![1], 0);
  });
});

describe('立體翻頁：擺放與鏡頭', () => {
  it('立放時落在地面、書脊在左；平放時封面朝上、天頭朝遠處', () => {
    const s = shape(paperback);
    const up = placeBook(s, closed);
    expect(apply(up.matrix, [0, -105, 0])[1]).toBeCloseTo(0, 1);
    expect(apply(up.matrix, [0, 0, 0])[0]).toBeLessThan(0);
    const flat = placeBook(s, { ...closed, pose: 1 });
    expect(apply(flat.matrix, [70, 105, 18])[2]).toBeCloseTo(-105, 1);
    expect(apply(flat.matrix, [70, 0, 18])[1]).toBeGreaterThan(17);
  });

  it('每個固定視角、每種比例，整本書都在畫面裡', () => {
    for (const b of [paperback, hard]) for (const ratio of [16 / 9, 1, 9 / 16]) {
      const cases: [BookState, ReturnType<typeof presetView>][] = [...(['oblique', 'front', 'spine', 'back'] as const).map((id): [BookState, ReturnType<typeof presetView>] => [closed, presetView(id)]), [{ ...closed, pose: 1 }, presetView('top')], [open(0.5), presetView('top')]];
      for (const [st, view] of cases) {
        const p = placeBook(shape(b), st);
        const cam = cameraOf(view, p, ratio);
        for (const m of bookMesh(shape(b), st)) for (let i = 0; i < m.data.length; i += STRIDE) {
          const w = apply(p.matrix, [m.data[i]!, m.data[i + 1]!, m.data[i + 2]!]);
          const c = apply(cam.matrix, [w[0], w[1], w[2]]);
          expect(Math.max(Math.abs(c[0] / c[3]), Math.abs(c[1] / c[3]))).toBeLessThanOrEqual(1);
        }
      }
    }
  });

  it('橫開本、厚書攤開時也不裁切：各種比例、翻到各處、掀封面途中', () => {
    const wide: BookBox = { w: 297, h: 210, t: 28, board: 0.35, square: 0 };
    let most = 0;
    for (const b of [wide, { ...wide, rtl: true }, hard, paperback]) for (const ratio of [16 / 9, 1, 3 / 4, 9 / 16]) for (const st of [open(0), open(0.5), open(1), ...[0.2, 0.35, 0.5, 0.65, 0.8].flatMap((leaf) => [0, 0.5, 1].map((turned) => ({ pose: 1, cover: 1, turned, leaf }))), ...[0.1, 0.2, 0.3, 0.4, 0.5, 0.6, 0.8, 0.9].map((cover) => ({ pose: 1, cover, turned: 0, leaf: null }))]) {
      const p = placeBook(shape(b), st);
      const cam = cameraOf(readingView(), p, ratio);
      for (const m of bookMesh(shape(b), st)) for (let i = 0; i < m.data.length; i += STRIDE) {
        const w = apply(p.matrix, [m.data[i]!, m.data[i + 1]!, m.data[i + 2]!]);
        const c = apply(cam.matrix, [w[0], w[1], w[2]]);
        most = Math.max(most, Math.abs(c[0] / c[3]), Math.abs(c[1] / c[3]));
      }
    }
    expect(most).toBeLessThanOrEqual(0.99);
    // 也不會留太多空白
    expect(most).toBeGreaterThan(0.85);
  });

  it('矩陣相乘與單位矩陣', () => {
    const I = [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1];
    const T = [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 5, 6, 7, 1];
    expect(mul(I, T)).toEqual(T);
    expect(apply(mul(T, T), [1, 1, 1])).toEqual([11, 13, 15, 1]);
  });

  it('點封面會掀開；攤開後點右邊往後、左邊往前，右翻的書相反；點空白處沒有動作', () => {
    const front = presetView('front');
    expect(hitBook(shape(paperback), closed, front, 1, 0.5, 0.5)).toBe('cover');
    expect(hitBook(shape(paperback), closed, front, 1, 0.02, 0.02)).toBeNull();
    expect(hitBook(shape(paperback), closed, presetView('back'), 1, 0.5, 0.5)).toBeNull();
    const top = presetView('top');
    expect(hitBook(shape(paperback), open(0.5), top, 1, 0.7, 0.5)).toBe('next');
    expect(hitBook(shape(paperback), open(0.5), top, 1, 0.3, 0.5)).toBe('prev');
    expect(hitBook(shape({ ...paperback, rtl: true }), open(0.5), top, 1, 0.3, 0.5)).toBe('next');
  });

  it('貼圖尺寸是 2 的次方，不超過上限', () => {
    expect(potSize(1100, 4096)).toBe(2048);
    expect(potSize(1024, 4096)).toBe(1024);
    expect(potSize(9000, 4096)).toBe(4096);
  });
});

describe('立體翻頁：動作', () => {
  const run = (m: StageMotion, seconds: number, each?: () => void) => { for (let t = 0; t < seconds; t += 1 / 60) { m.step(1 / 60); each?.(); } };

  it('翻到某頁：先放平、再掀封面、再翻頁；掀封面前書一定是平的', () => {
    const m = new StageMotion(50);
    m.openTo(12);
    run(m, 6, () => { if (m.book.cover > 0) expect(m.book.pose).toBe(1); if (m.book.leaf !== null) expect(m.book.cover).toBe(1); });
    expect(m.settled).toBe(true);
    expect(m.book).toEqual({ pose: 1, cover: 1, turned: 12 / 50, leaf: null });
    expect(m.faces).toEqual({ left: 23, right: 24, leafFront: null, leafBack: null });
  });

  it('翻頁途中：右邊露出新的一頁，書頁正面是舊的右頁、背面是新的左頁；往回翻時相反', () => {
    const m = new StageMotion(50);
    m.openTo(3); m.finish();
    m.openTo(4); m.step(0.1); m.step(0.3);
    expect(m.faces).toEqual({ left: 5, right: 8, leafFront: 6, leafBack: 7 });
    const a = m.book.leaf!;
    m.step(0.1);
    expect(m.book.leaf!).toBeGreaterThan(a);
    m.finish();
    m.openTo(3); m.step(0.1); m.step(0.3);
    expect(m.faces).toEqual({ left: 5, right: 8, leafFront: 6, leafBack: 7 });
    const b = m.book.leaf!;
    m.step(0.1);
    expect(m.book.leaf!).toBeLessThan(b);
  });

  it('按「正面」會先翻回、闔上再立起；最後一個對頁右邊是封底內側', () => {
    const m = new StageMotion(4);
    m.openTo(99); m.finish();
    expect(m.spreadGoal).toBe(4);
    expect(m.faces.right).toBeNull();
    m.preset('front');
    run(m, 5);
    expect(m.settled).toBe(true);
    expect(m.book).toEqual({ pose: 0, cover: 0, turned: 0, leaf: null });
  });

  it('轉到固定視角走較近的一側', () => {
    const m = new StageMotion(4);
    m.setView({ ...presetView('front'), yaw: 350 });
    m.preset('front');
    m.finish();
    expect(m.view.yaw).toBeCloseTo(360, 5);
  });

  it('頁碼與對頁的換算', () => {
    expect(spreadPages(0, 10)).toEqual([0]);
    expect(spreadPages(3, 10)).toEqual([5, 6]);
    expect(spreadPages(5, 10)).toEqual([9]);
    expect([0, 1, 2, 3].map(spreadOfPage)).toEqual([0, 1, 1, 2]);
  });
});

describe('立體翻頁：影片腳本與封裝', () => {
  it('挑出書名頁、目錄、章首與正文，依先後排列且不重複', () => {
    const kinds = ['blank', 'blank', 'title', 'colophon', 'toc-first', 'toc', 'opening', ...Array<string>(60).fill('body')];
    const s = showcaseSpreads(kinds.map((kind) => ({ kind })));
    expect(s.length).toBeGreaterThanOrEqual(3);
    expect(s.length).toBeLessThanOrEqual(4);
    expect([...s].sort((a, b) => a - b)).toEqual(s);
    expect(new Set(s).size).toBe(s.length);
    expect(s).toContain(spreadOfPage(6));
    expect(showcaseSpreads([])).toEqual([1]);
  });

  it('腳本演完時書已經闔上立起，指令都在片長之內', () => {
    for (const { id } of CLIPS) for (const rtl of [false, true]) {
      const script = clipScript(id, rtl, [2, 5, 9]);
      const m = new StageMotion(40, rtl);
      const cues = [...script.cues];
      expect(cues.every((c) => c.at < script.seconds)).toBe(true);
      for (let i = 0; i < script.seconds * 30; i++) {
        while (cues.length && cues[0]!.at <= i / 30) cues.shift()!.run(m);
        m.step(1 / 30);
      }
      expect(m.book, id).toEqual({ pose: 0, cover: 0, turned: 0, leaf: null });
    }
  });

  it('旋轉一圈的頭尾是同一個角度', () => {
    const { view, seconds } = clipScript('turntable', false, []);
    expect(Math.abs(view!(seconds).yaw - view!(0).yaw)).toBeCloseTo(360, 6);
  });

  it('輸出尺寸：圖片固定長邊，影片固定短邊且都是偶數', () => {
    expect(imageSize('3:4', 2400)).toEqual({ width: 1800, height: 2400 });
    expect(imageSize('16:9', 1200)).toEqual({ width: 1200, height: 675 });
    expect(videoSize('16:9', 1080)).toEqual({ width: 1920, height: 1080 });
    expect(videoSize('9:16', 720)).toEqual({ width: 720, height: 1280 });
    expect(videoSize('16:9', 2160)).toEqual({ width: 3840, height: 2160 });
  });

  it('MP4：索引在前，畫格位置與內容對得上', () => {
    const samples = [[1, 2, 3], [4, 5], [6]].map((d, i) => ({ data: Uint8Array.from(d), key: i === 0, time: (i * 1e6) / 30 }));
    const out = muxMp4({ codec: 'vp09.00.51.08', width: 1280, height: 720, fps: 30 }, samples);
    const s = String.fromCharCode(...out);
    expect(s.slice(4, 8)).toBe('ftyp');
    expect(s.indexOf('moov')).toBeLessThan(s.indexOf('mdat'));
    const at = s.indexOf('stco') + 12;
    const view = new DataView(out.buffer);
    const first = view.getUint32(at);
    expect([...out.slice(first)]).toEqual([1, 2, 3, 4, 5, 6]);
    expect(s).not.toContain('ctts');
    expect(runs([5, 5, 7])).toEqual([[2, 5], [1, 7]]);
  });

  it('MP4：編碼器調動過畫格順序時寫入顯示時間；H.264 缺參數時擋下', () => {
    const mk = (n: number, i: number) => ({ data: Uint8Array.of(i), key: i === 0, time: (n * 1e6) / 30 });
    const out = muxMp4({ codec: 'avc1.640033', width: 640, height: 360, fps: 30, description: Uint8Array.of(1, 100, 0, 51) }, [0, 2, 1, 3].map(mk));
    expect(String.fromCharCode(...out)).toContain('ctts');
    expect(() => muxMp4({ codec: 'avc1.640033', width: 640, height: 360, fps: 30 }, [mk(0, 0)])).toThrow('H.264');
    expect(() => muxMp4({ codec: 'vp09.00.51.08', width: 640, height: 360, fps: 30 }, [])).toThrow();
  });

  it('編碼收尾時才按取消，也不會產出影片', async () => {
    const g = globalThis as Record<string, unknown>;
    const old = { VideoEncoder: g.VideoEncoder, VideoFrame: g.VideoFrame, document: g.document };
    const ctl = new AbortController();
    let closed = 0;
    class Encoder {
      static isConfigSupported = async () => ({ supported: true });
      state = 'configured';
      configure() { /* 測試用 */ }
      async flush() { ctl.abort(); }
      close() { this.state = 'closed'; closed++; }
    }
    try {
      g.VideoEncoder = Encoder;
      g.VideoFrame = class {};
      g.document = { createElement: () => ({ getContext: () => null }) };
      let name = '';
      await makeClip({
        renderer: {} as StageRenderer, script: { seconds: 0, spreads: [], cues: [] }, leaves: 1, width: 1280, height: 720,
        frame: { shape: shape(paperback) } as Parameters<typeof makeClip>[0]['frame'], covers: {}, page: () => undefined, signal: ctl.signal, onProgress: () => undefined,
      }).catch((e: Error) => { name = e.name; });
      expect(name).toBe('AbortError');
      expect(closed).toBe(1);
    } finally {
      Object.assign(g, old);
    }
  });
});
