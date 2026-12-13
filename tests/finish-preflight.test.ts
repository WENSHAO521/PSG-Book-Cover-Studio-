import { describe, expect, it } from 'vitest';
import type { FinishProcess, Style } from '../src/core/types';

const fin = (o: Record<string, FinishProcess[]>) => o as NonNullable<Style['finishes']>;
import { createProject } from '../src/core/project';
import { geometry } from '../src/core/geometry';
import { DEFAULT_FINISH_SETTINGS } from '../src/finish/model';
import { finishPreflight } from '../src/finish/preflight';
import { elTarget } from '../src/template/finishes';

/** 在 jsdom 裡以 1 px = 1 mm 擺出元素（jsdom 不排版，直接給定外框）。 */
function stage(items: { key: string; x: number; y: number; w: number; h: number; text?: string; font?: number; hidden?: boolean }[], trimW: number, trimH: number) {
  const trim = document.createElement('div');
  const rect = (x: number, y: number, w: number, h: number) => () => ({ left: x, top: y, right: x + w, bottom: y + h, width: w, height: h, x, y, toJSON() {} }) as DOMRect;
  trim.getBoundingClientRect = rect(0, 0, trimW, trimH);
  for (const it of items) {
    const el = document.createElement('div');
    el.setAttribute('data-el', it.key);
    if (it.hidden) el.setAttribute('data-hidden', '');
    if (it.text) { el.textContent = it.text; el.style.fontSize = `${it.font ?? 10}px`; }
    el.getBoundingClientRect = rect(it.x, it.y, it.w, it.h);
    Object.defineProperty(el, 'offsetWidth', { value: it.w });
    trim.append(el);
  }
  document.body.append(trim);
  return trim;
}

describe('工藝預檢（版面量測）', () => {
  const p = createProject('sample', 'pcm-a-zhukuang');
  const g = geometry(p.volumes[0]!.spec, 'print');
  const front = g.panels.find((x) => x.key === 'front')!;
  const spine = g.panels.find((x) => x.key === 'spine')!;

  it('找出小字、靠裁切線、跨折線、書脊凹凸、凹凸互相重疊、空白版與找不到的元素', () => {
    p.style.finishes = fin({
      [elTarget('front.title')]: ['gold'],
      [elTarget('front.subtitle')]: ['emboss'],
      [elTarget('front.authors')]: ['deboss'],
      [elTarget('spine.title')]: ['deboss'],
      [elTarget('front.pinyin')]: ['silver'],
      [elTarget('front.nothing')]: ['uv'],
    });
    const trim = stage([
      { key: 'front.title', x: front.x + 20, y: 30, w: 60, h: 20, text: '書名', font: 1.5 },
      { key: 'front.subtitle', x: front.x + 20, y: 1, w: 60, h: 10, text: '副題', font: 6 },
      { key: 'front.authors', x: front.x + 30, y: 5, w: 30, h: 10, text: '作者', font: 6 },
      { key: 'spine.title', x: spine.x + 1, y: 40, w: Math.max(2, spine.width - 2), h: 80, text: '書脊', font: 6 },
      { key: 'front.pinyin', x: front.x - 2, y: 60, w: 30, h: 5, text: 'pinyin', font: 6, hidden: true },
    ], g.trim.width, g.trim.height);
    const ids = finishPreflight(trim, p.style, g).map((f) => f.id);
    expect(ids).toContain('fx-text-front.title');
    expect(ids.some((x) => x.startsWith('fx-trim-front.subtitle'))).toBe(true);
    expect(ids).toContain('fx-spine-spine.title');
    expect(ids.some((x) => x.startsWith('fx-overlap-emboss-front.subtitle-front.authors'))).toBe(true);
    expect(ids).toContain('fx-hidden-front.pinyin');
    expect(ids).toContain('fx-blank-silver');
    expect(ids).toContain('fx-missing-front.nothing');
    trim.remove();
  });

  it('專色名稱重複、未疊印要提醒；門檻可依印廠調整', () => {
    const q = createProject('sample', 'pcm-a-zhukuang');
    q.style.finishes = fin({ [elTarget('front.title')]: ['gold', 'emboss'] });
    q.style.finishSettings = structuredClone(DEFAULT_FINISH_SETTINGS);
    q.style.finishSettings.prod.spot.emboss.name = 'Foil_Gold';
    q.style.finishSettings.prod.spot.gold.overprint = false;
    q.style.finishSettings.prod.thresholds.minTextPt = 30;
    const trim = stage([{ key: 'front.title', x: front.x + 20, y: 30, w: 60, h: 20, text: '書名', font: 8 }], g.trim.width, g.trim.height);
    const ids = finishPreflight(trim, q.style, g).map((f) => f.id);
    expect(ids).toContain('fx-spot-dup-emboss');
    expect(ids).toContain('fx-overprint-gold');
    expect(ids).toContain('fx-text-front.title');
    q.style.finishSettings.prod.thresholds.minTextPt = 2;
    q.style.finishSettings.prod.thresholds.reliefMinTextPt = 2;
    expect(finishPreflight(trim, q.style, g).map((f) => f.id)).not.toContain('fx-text-front.title');
    trim.remove();
  });
});

describe('圖像有效輪廓的解析度', () => {
  it('以遮罩實際尺寸（不是原圖）檢查輪廓解析度', async () => {
    const { cutMaskWidth, CUT_MAX_PX } = await import('../src/finish/cutMask');
    expect(cutMaskWidth(3000, 2000)).toBe(CUT_MAX_PX);
    expect(cutMaskWidth(800, 600)).toBe(800);
    const p = createProject('sample', 'pcm-d-qiwu');
    const g = geometry(p.volumes[0]!.spec, 'print');
    const front = g.panels.find((x) => x.key === 'front')!;
    p.style.finishes = fin({ [elTarget('art.main.cut')]: ['uv'] });
    const trim = document.createElement('div');
    trim.getBoundingClientRect = () => ({ left: 0, top: 0, right: g.trim.width, bottom: g.trim.height, width: g.trim.width, height: g.trim.height, x: 0, y: 0, toJSON() {} }) as DOMRect;
    const el = document.createElement('div');
    el.setAttribute('data-fx', 'art.main.cut');
    el.style.backgroundImage = 'url("art.jpg")';
    // 寬 400 mm 的放置：原圖 20000 px 約 1270 dpi，遮罩 2048 px 只有約 130 dpi
    el.getBoundingClientRect = () => ({ left: front.x, top: 10, right: front.x + 400, bottom: 210, width: 400, height: 200, x: front.x, y: 10, toJSON() {} }) as DOMRect;
    Object.defineProperty(el, 'offsetWidth', { value: 400 });
    trim.append(el);
    document.body.append(trim);
    const found = finishPreflight(trim, p.style, g, new Map([['art.jpg', { w: 20000, h: 10000 }]]));
    const dpi = found.find((f) => f.id === 'fx-dpi-art.main.cut');
    expect(dpi?.detail).toMatch(/約 13\d dpi/);
    trim.remove();
  });
});

describe('巢狀圖版的解析度', () => {
  it('四邊淡出圖版的圖在內層，局部 UV 仍要查得到解析度', () => {
    const p = createProject('sample', 'pcm-d-qiwu');
    const g = geometry(p.volumes[0]!.spec, 'print');
    const front = g.panels.find((x) => x.key === 'front')!;
    p.style.finishes = fin({ [elTarget('art.main')]: ['uv'] });
    const trim = document.createElement('div');
    trim.getBoundingClientRect = () => ({ left: 0, top: 0, right: g.trim.width, bottom: g.trim.height, width: g.trim.width, height: g.trim.height, x: 0, y: 0, toJSON() {} }) as DOMRect;
    const outer = document.createElement('div');
    outer.setAttribute('data-el', 'art.main');
    const inner = document.createElement('div');
    inner.style.backgroundImage = 'url("art.jpg")';
    outer.append(inner);
    // 寬 100 mm、原圖 400 px：約 102 dpi，低於門檻
    outer.getBoundingClientRect = () => ({ left: front.x, top: 10, right: front.x + 100, bottom: 110, width: 100, height: 100, x: front.x, y: 10, toJSON() {} }) as DOMRect;
    Object.defineProperty(outer, 'offsetWidth', { value: 100 });
    trim.append(outer);
    document.body.append(trim);
    const found = finishPreflight(trim, p.style, g, new Map([['art.jpg', { w: 400, h: 400 }]]));
    expect(found.map((f) => f.id)).toContain('fx-dpi-art.main');
    trim.remove();
  });
});
