import { describe, expect, it } from 'vitest';
import type { FinishProcess, Style } from '../src/core/types';

const fin = (o: Record<string, FinishProcess[]>) => o as NonNullable<Style['finishes']>;
import { createProject, parseProject, serializeProject } from '../src/core/project';
import { DEFAULT_FINISH_SETTINGS, lightVector, metalOf, parseFinishSettings } from '../src/finish/model';
import { filterChain, fxId } from '../src/finish/filters';
import { computeCut } from '../src/finish/cutMask';
import { comboIssues, effectCss, elTarget, excludes, expandLegacyFinishes, knockoutCss, plateCss, usedProcesses } from '../src/template/finishes';
import { finishElementsCsv, finishSpecText } from '../src/finish/report';
import { checkFinishes } from '../src/core/preflight';

const sim = DEFAULT_FINISH_SETTINGS.sim;

describe('材質與光照模型', () => {
  it('五種金色、三種銀色預設各有不同的多段漸層，不是單一平塗色', () => {
    const golds = (['bright', 'matte', 'champagne', 'antique', 'old'] as const).map((p) => metalOf('gold', { ...sim, gold: { ...sim.gold, preset: p } })!);
    for (const g of golds) expect(new Set(g.ramp).size).toBe(5);
    expect(new Set(golds.map((g) => g.ramp.join())).size).toBe(5);
    const custom = metalOf('gold', { ...sim, gold: { preset: 'custom', color: '#c0392b', reflect: 70 } })!;
    expect(custom.ramp[2]!.toLowerCase()).toBe('#c0392b');
    expect(metalOf('uv', sim)).toBeNull();
    // 啞金比亮金粗糙、反光低
    expect(golds[1]!.roughness).toBeGreaterThan(golds[0]!.roughness);
  });

  it('光源方向以羅盤角度表示：315° 為左上，陰影落在右下', () => {
    const v = lightVector({ ...sim, lightAngle: 315 });
    expect(v.x).toBeLessThan(0);
    expect(v.y).toBeLessThan(0);
    const r = lightVector({ ...sim, lightAngle: 90 });
    expect(r.x).toBeCloseTo(1);
    expect(Math.abs(r.y)).toBeLessThan(1e-9);
  });

  it('濾鏡鏈依工序：金屬 → UV → 凹凸；無色凹凸只在沒有燙印時生效；參數變了濾鏡 id 也變', () => {
    expect(filterChain(sim, ['gold', 'emboss'], false, 'e')).toBe(`url(#${fxId(sim, 'gold', 'e')}) url(#${fxId(sim, 'emboss', 'e')})`);
    expect(filterChain(sim, ['uv', 'deboss'], false, 'j')).toBe(`url(#${fxId(sim, 'uv', 'j')}) url(#${fxId(sim, 'deboss', 'j')})`);
    expect(filterChain(sim, ['emboss'], true, 'e')).toContain('emboss-blind');
    expect(filterChain(sim, ['gold', 'emboss'], true, 'e')).not.toContain('blind');
    expect(fxId({ ...sim, relief: 80 }, 'emboss', 'e')).not.toBe(fxId(sim, 'emboss', 'e'));
  });
});

describe('工藝效果、主印版與分版互不污染', () => {
  const p = createProject('sample', 'pcm-a-zhukuang');
  p.style.finishes = fin({ [elTarget('base.frame')]: ['gold'], [elTarget('front.title')]: ['emboss'] });

  it('效果樣式只在效果範圍內生效，帶濾鏡；分版不含任何模擬濾鏡', () => {
    const fx = effectCss(p.style, '#canvas-jacket[data-fx-view="effect"]');
    expect(fx).toContain('#canvas-jacket[data-fx-view="effect"] [data-fx="base.frame"]');
    expect(fx).toMatch(/psgfx-[a-z0-9]+-gold-e/);
    const plate = plateCss(p.style, 'gold');
    expect(plate).not.toMatch(/psgfx-[a-z0-9]+-(gold|emboss)/);
    expect(plate).toContain('[data-fx="base.frame"]');
    expect(plate).not.toContain('front.title');
  });

  it('主印版預設照印；設定鏤空時只把加工處變紙白；無色凹凸不印墨', () => {
    expect(knockoutCss(p.style, '.x')).toBe('');
    const q = structuredClone(p);
    q.style.finishSettings = structuredClone(DEFAULT_FINISH_SETTINGS);
    q.style.finishSettings.prod.underprint.gold = 'knockout';
    q.style.finishSettings.blind = [elTarget('front.title')];
    const ko = knockoutCss(q.style, '.x');
    expect(ko).toContain('.x [data-fx="base.frame"]');
    expect(ko).toContain('brightness(0) invert(1)');
    expect(ko).toContain('[data-ghost-of="front.title"]{visibility:hidden');
  });

  it('擊凸與壓凹互斥；同一元素金銀並用提醒', () => {
    expect(excludes(['emboss'], 'deboss')).toBe('emboss');
    const q = createProject('sample', 'pcm-a-zhukuang');
    q.style.finishes = fin({ [elTarget('front.title')]: ['gold', 'silver'] });
    expect(comboIssues(q.style).map((x) => x.id)).toContain('combo-foils');
  });
});

describe('舊書稿與存檔', () => {
  it('舊版分類設定照常讀入，沒有 finishSettings 時用預設值、不改設計', () => {
    const p = createProject('sample', 'pcm-a-sujian');
    p.style.finishes = { title: ['gold'], ornament: ['emboss'] };
    const raw = JSON.parse(serializeProject(p));
    delete raw.project.style.finishSettings;
    const back = parseProject(JSON.stringify(raw));
    expect(back.style.finishes).toEqual({ title: ['gold'], ornament: ['emboss'] });
    expect(back.style.finishSettings).toBeUndefined();
    expect(usedProcesses(back.style)).toEqual(['gold', 'emboss']);
  });

  it('逐元素設定與工藝參數存檔後原樣讀回；壞資料被清掉，擊凸壓凹並存時只留先設定的', () => {
    const p = createProject('sample', 'pcm-e-zibiao');
    p.style.finishes = fin({ [elTarget('front.big')]: ['emboss'], [elTarget('front.title')]: ['silver'] });
    p.style.finishSettings = structuredClone(DEFAULT_FINISH_SETTINGS);
    p.style.finishSettings.sim.lightAngle = 45;
    p.style.finishSettings.prod.spot.silver.name = 'Foil_Silver_877';
    const back = parseProject(serializeProject(p));
    expect(back.style.finishes).toEqual(p.style.finishes);
    expect(back.style.finishSettings?.sim.lightAngle).toBe(45);
    expect(back.style.finishSettings?.prod.spot.silver.name).toBe('Foil_Silver_877');
    const raw = JSON.parse(serializeProject(p));
    raw.project.style.finishes['el:front.big'] = ['emboss', 'deboss'];
    raw.project.style.finishes['el:<script>'] = ['gold'];
    raw.project.style.finishSettings.prod.spot.gold.name = 'Gold Foil!';
    raw.project.style.finishSettings.sim.relief = 999;
    const bad = parseProject(JSON.stringify(raw));
    expect(bad.style.finishes?.['el:front.big' as never]).toEqual(['emboss']);
    expect(Object.keys(bad.style.finishes ?? {})).not.toContain('el:<script>');
    expect(bad.style.finishSettings?.prod.spot.gold.name).toBe('Foil_Gold');
    expect(bad.style.finishSettings?.sim.relief).toBe(100);
  });

  it('parseFinishSettings 對任何輸入都不會丟例外', () => {
    for (const x of [null, 1, 'x', [], { sim: 1 }, { prod: { spot: { gold: { tint: 'a' } } } }]) expect(() => parseFinishSettings(x)).not.toThrow();
  });

  it('逐元素設定不被誤報為「母版沒有對應元素」；書脊上的凹凸照樣提醒', () => {
    const p = createProject('sample', 'pcm-a-zhukuang');
    p.style.finishes = fin({ [elTarget('front.title')]: ['gold'], [elTarget('spine.title')]: ['deboss'] });
    const ids = checkFinishes(p).map((f) => f.id);
    expect(ids).not.toContain('finish-orphan');
    expect(ids).toContain('finish-spine');
  });
});

describe('有效輪廓遮罩', () => {
  it('筆觸遮罩只留比紙暗的墨色；器物遮罩去掉與邊緣相連的背景', () => {
    const w = 40, h = 40;
    const px = new Uint8ClampedArray(w * h * 4);
    for (let i = 0; i < w * h; i++) px.set([235, 230, 220, 255], i * 4);
    for (let y = 15; y < 25; y++) for (let x = 15; x < 25; x++) px.set([30, 25, 20, 255], (y * w + x) * 4);
    const ink = computeCut(px, w, h, 'ink');
    expect(ink[20 * w + 20]).toBe(255);
    expect(ink[2 * w + 2]).toBe(0);
    const obj = computeCut(px, w, h, 'object');
    expect(obj[20 * w + 20]).toBeGreaterThan(200);
    expect(obj[1 * w + 1]).toBe(0);
  });
});

describe('工藝說明與元素清單', () => {
  it('元素清單列出每個加工元素與專色；說明標示模擬非交印、未做 PDF/X 預檢', () => {
    const p = createProject('sample', 'pcm-g-fenjin');
    p.style.finishes = fin({ [elTarget('front.title')]: ['gold', 'emboss'] });
    const csv = finishElementsCsv(p);
    expect(csv).toContain('front.title');
    expect(csv).toContain('Foil_Gold + Emboss');
    const text = finishSpecText(p, [{ id: 'x', severity: 'warning', title: '測試', detail: '細節' }]);
    expect(text).toContain('Foil_Gold');
    expect(text).toContain('【提醒】測試');
    expect(text).toContain('非交印文件');
    expect(text).toContain('未做第三方 PDF/X 預檢');
  });
});

describe('settings edits inside the store draft', () => {
  it('copies existing settings out of an immer draft (structuredClone of a draft throws)', async () => {
    const { produce } = await import('immer');
    const { draftSettings, DEFAULT_FINISH_SETTINGS } = await import('../src/finish/model');
    const base = { style: { finishSettings: structuredClone(DEFAULT_FINISH_SETTINGS) } };
    base.style.finishSettings.sim.gold.preset = 'matte';
    const next = produce(base, (d) => {
      const cur = draftSettings(d.style.finishSettings);
      cur.sim.gold.preset = 'antique';
      d.style.finishSettings = cur;
    });
    expect(next.style.finishSettings.sim.gold.preset).toBe('antique');
    expect(base.style.finishSettings.sim.gold.preset).toBe('matte');
    expect(draftSettings(undefined)).toEqual(DEFAULT_FINISH_SETTINGS);
  });
});

describe('Codex review fixes', () => {
  it('blind relief is ignored once the element also has UV (keeps the printed element)', () => {
    const s = DEFAULT_FINISH_SETTINGS.sim;
    expect(filterChain(s, ['uv', 'emboss'], true, 'e')).not.toContain('blind');
    expect(filterChain(s, ['emboss'], true, 'e')).toContain('emboss-blind');
  });

  it('main-print knockout and effect styles never reach a separation sheet', async () => {
    const { createElement } = await import('react');
    const { renderToStaticMarkup } = await import('react-dom/server');
    const { Sheet } = await import('../src/template/Sheet');
    const { bookOf } = await import('../src/core/project');
    const p = createProject('sample', 'pcm-a-zhukuang');
    p.style.finishes = { [elTarget('front.title')]: ['gold'] } as NonNullable<Style['finishes']>;
    p.style.finishSettings = structuredClone(DEFAULT_FINISH_SETTINGS);
    p.style.finishSettings.prod.underprint.gold = 'knockout';
    const book = bookOf(p, 0);
    const main = renderToStaticMarkup(createElement(Sheet, { book, mode: 'print' }));
    expect(main).toContain('.psg-sheet[data-mode]:not([data-effect]):not([data-plate])');
    const plate = renderToStaticMarkup(createElement(Sheet, { book, mode: 'print', plate: 'gold' }));
    expect(plate).toContain('.psg-sheet[data-plate=&quot;gold&quot;]');
    expect(plate).not.toMatch(/\.psg-sheet\[data-plate\]\s/);
  });

  it('offers only separation resolutions that fit the browser canvas', async () => {
    const { maxSeparationDpi, separationDpis } = await import('../src/ui/FinishExport');
    const wide = maxSeparationDpi([{ width: 534, height: 260 }]);
    expect(wide).toBe(Math.floor((16384 * 25.4) / 534));
    expect(separationDpis(wide)).toEqual([600]);
    expect(separationDpis(maxSeparationDpi([{ width: 320, height: 240 }]))).toEqual([600, 1200]);
    expect(separationDpis(500)).toEqual([500]);
  });
});

describe('舊版整層設定轉逐元素：無色凹凸一併帶過去', () => {
  const keys = { title: ['front.title', 'spine.title'], deco: ['base.panel1'] } as Record<string, string[]>;
  const keysFor = (t: string) => keys[t] ?? [];

  it('整層設了無色時，展開後各元素也是無色，舊鍵從無色清單移除', () => {
    const r = expandLegacyFinishes({ title: ['emboss'] } as never, ['title'], keysFor);
    expect(r.finishes).toEqual({ 'el:front.title': ['emboss'], 'el:spine.title': ['emboss'] });
    expect(r.blind.sort()).toEqual(['el:front.title', 'el:spine.title']);
  });

  it('整層不是無色時，展開後不新增無色，其他元素原有的無色保留', () => {
    const r = expandLegacyFinishes({ title: ['deboss'], [elTarget('base.panel1')]: ['emboss'] } as never, [elTarget('base.panel1')], keysFor);
    expect(r.blind).toEqual([elTarget('base.panel1')]);
    expect(r.finishes[elTarget('front.title')]).toEqual(['deboss']);
  });

  it('元素已有自己的設定時，保留它原本的無色與否；擊凸與壓凹衝突時保留擊凸', () => {
    const r = expandLegacyFinishes({ title: ['deboss'], [elTarget('front.title')]: ['emboss'] } as never, ['title'], keysFor);
    expect(r.finishes[elTarget('front.title')]).toEqual(['emboss']);
    expect(r.blind).toEqual([elTarget('spine.title')]);
  });

  it('封面上找不到對應元素的分類直接移除，無色清單也一起清掉', () => {
    const r = expandLegacyFinishes({ watermark: ['uv'] } as never, ['watermark'], keysFor);
    expect(r.finishes).toEqual({});
    expect(r.blind).toEqual([]);
  });
});
