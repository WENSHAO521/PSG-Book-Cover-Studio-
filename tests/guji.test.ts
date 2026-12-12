import { describe, expect, it } from 'vitest';
import { LAYOUT_RANGE, layoutFor, parseInterior } from '../src/core/interior';
import { ALL_TRIMS } from '../src/core/trimSizes';
import { bookVars } from '../src/interior/engine';
import { DEFAULT_GUJI, GUJI_MIN_FONT, GUJI_PRESETS, GUJI_TEMPLATE, gujiFit, gujiLayoutPatch, gujiLeafSVG, gujiLeafSize, gujiPage, gujiPageFrameSize, sanitizeGuji } from '../src/interior/guji';
import { parseChapter } from '../src/interior/markdown';
import { blockHTML, herbItems, herbSegments, herbCells } from '../src/interior/render';
import { interiorTemplate } from '../src/interior/templates';

const rects = (svg: string) => (svg.match(/<rect /g) ?? []).length;

describe('古籍版式參數', () => {
  it('四款預設依使用者的四張參數表', () => {
    const by = Object.fromEntries(GUJI_PRESETS.map((p) => [p.id, p.params]));
    expect(by.zhu).toMatchObject({ frame: 3, rule: 0.3, border: 'four-single', rows: 10, pitch: 12, height: 220, heart: 24, noseTop: 49, noseBottom: 30, noseWidth: 12, tail: 'single', fish: 1, blackFish: true, color: 'red' });
    expect(by.lv).toMatchObject({ frame: 4, rule: 0.5, border: 'side-double', rows: 10, pitch: 12, height: 210, heart: 12, noseTop: 50, noseBottom: 40, noseWidth: 1, tail: 'shun', fish: 4, color: 'green' });
    expect(by.qing).toMatchObject({ frame: 3, rule: 0.3, border: 'four-single', rows: 8, pitch: 15, height: 220, heart: 15, tail: 'ni', fish: 2, color: 'cyan' });
    expect(by.mo).toMatchObject({ frame: 4, rule: 0.5, border: 'four-double', rows: 7, pitch: 18, height: 210, heart: 18, tail: 'shun', fish: 3, color: 'black' });
  });

  it('讀檔時夾回範圍、不認得的值換成預設；單魚尾只有一個魚尾', () => {
    const g = sanitizeGuji({ preset: 'mo', rows: 99, pitch: -3, border: 'x', color: 'purple', fish: 3, tail: 'single' });
    expect(g.rows).toBe(14);
    expect(g.pitch).toBe(6);
    expect(g.border).toBe('four-double');
    expect(g.color).toBe('black');
    expect(g.fish).toBe(1);
    expect(sanitizeGuji(null)).toEqual({ ...DEFAULT_GUJI, preset: undefined });
    expect(sanitizeGuji({ tail: 'shun', fish: 1 }).tail).toBe('single');
  });

  it('版框尺寸：半葉＝行數×界行＋中縫＋兩側框；整葉多一個半葉', () => {
    const p = GUJI_PRESETS[0]!.params;
    expect(gujiPageFrameSize(p)).toEqual({ width: 10 * 12 + 24 + 2 * 3, height: 220 });
    expect(gujiLeafSize(p).width).toBe(2 * 10 * 12 + 24 + 2 * 3);
    // 四周雙邊：外框＋1 mm 間距＋內線
    expect(gujiPageFrameSize(GUJI_PRESETS[3]!.params).width).toBeCloseTo(7 * 18 + 18 + 2 * (4 + 1 + 0.5));
  });

  it('套進開本：版心寬剛好是行數×界行寬，行距等於界行寬', () => {
    for (const trim of [{ width: 170, height: 240 }, { width: 148, height: 210 }, { width: 185, height: 260 }]) {
      for (const { params } of GUJI_PRESETS) {
        const fit = gujiFit(params, trim);
        const pitch = (fit.fontSize * fit.leading * 25.4) / 72;
        expect(pitch).toBeCloseTo(params.pitch * fit.scale, 2);
        const body = trim.width - fit.marginInner - fit.marginOuter;
        expect(body).toBeCloseTo(params.rows * params.pitch * fit.scale, 1);
        expect(fit.scale).toBeLessThanOrEqual(1);
        for (const m of [fit.marginTop, fit.marginBottom, fit.marginInner, fit.marginOuter]) { expect(m).toBeGreaterThanOrEqual(8); expect(m).toBeLessThanOrEqual(50); }
        expect(fit.fontSize).toBeLessThanOrEqual(28);
        expect(fit.leading).toBeLessThanOrEqual(2.6);
      }
    }
  });

  it('版框設得比開本能排的小時，框高與行數提高到排得出的大小，書內版框與面板、匯出一致', () => {
    const trim = { width: 170, height: 240 };
    for (const tweak of [{ height: 80 }, { rows: 4 }, { height: 80, rows: 4 }]) {
      const p = sanitizeGuji({ ...DEFAULT_GUJI, ...tweak });
      const patch = gujiLayoutPatch(p, trim);
      const g = patch.guji;
      const page = { ...trim, ...patch };
      const geo = gujiPage(g, page, 'left');
      // 書內實際的行數與框高，跟寫回版式（面板與整葉匯出用）的參數相同
      expect(geo.rows, JSON.stringify(tweak)).toBe(g.rows);
      const fit = gujiFit(g, trim);
      expect(geo.inner.y1 - geo.inner.y0 + 2 * fit.scale * (g.frame + (g.border === 'four-double' ? 1 + g.rule : 0))).toBeCloseTo(g.height * fit.scale, 0);
      for (const m of [patch.marginTop, patch.marginBottom, patch.marginInner, patch.marginOuter]) expect(m).toBeLessThanOrEqual(50.01);
      expect(g.height >= p.height && g.rows >= p.rows).toBe(true);
    }
    // 原本就排得下的不動
    expect(gujiLayoutPatch(DEFAULT_GUJI, trim).guji).toEqual(DEFAULT_GUJI);
  });

  it('版框對開本太大時，框高與行數降到字級不小於下限，存檔重開後行數不變', () => {
    expect(GUJI_MIN_FONT).toBe(LAYOUT_RANGE.fontSize.min);
    // 105 × 148 mm、界行 6 mm、半頁 14 行：原本會排出 6.75 pt，重開被夾成 7 pt 後只剩 13 行
    const small = { width: 105, height: 148 };
    const p = sanitizeGuji({ ...DEFAULT_GUJI, pitch: 6, rows: 14 });
    const patch = gujiLayoutPatch(p, small);
    expect(patch.fontSize).toBeGreaterThanOrEqual(GUJI_MIN_FONT);
    expect(gujiPage(patch.guji, { ...small, ...patch }, 'left').rows).toBe(patch.guji.rows);
    for (const t of ALL_TRIMS) {
      const trim = { width: t.W, height: t.H };
      for (const tweak of [{}, { pitch: 6, rows: 14, height: 320 }, { pitch: 25, rows: 14, height: 320 }, { pitch: 6, rows: 4, height: 80 }]) {
        const q = gujiLayoutPatch(sanitizeGuji({ ...DEFAULT_GUJI, ...tweak }), trim);
        const tag = `${t.id} ${JSON.stringify(tweak)}`;
        expect(q.fontSize, tag).toBeGreaterThanOrEqual(GUJI_MIN_FONT);
        // 存檔重開：字級在範圍內，不會被夾，書內行數仍等於面板行數
        const back = parseInterior({ layout: { ...layoutFor(GUJI_TEMPLATE, 'tc'), template: GUJI_TEMPLATE, ...q } }, 'tc', 1)!.layout;
        expect([back.fontSize, back.leading, back.marginTop, back.marginBottom, back.marginInner, back.marginOuter], tag).toEqual([q.fontSize, q.leading, q.marginTop, q.marginBottom, q.marginInner, q.marginOuter]);
        expect(gujiPage(q.guji, { ...trim, ...q }, 'left').rows, tag).toBe(q.guji.rows);
      }
    }
  });

  it('每頁的版框依實際版式畫：行數、欄線與版心在切口一側', () => {
    const p = GUJI_PRESETS[0]!.params;
    const page = { width: 170, height: 240, ...gujiLayoutPatch(p, { width: 170, height: 240 }) };
    const left = gujiPage(p, page, 'left'), right = gujiPage(p, page, 'right');
    expect(left.rows).toBe(10);
    expect(right.rows).toBe(10);
    // 左手頁切口在左：版心在文字左邊；右手頁反之
    expect(left.heart.x + left.heart.w).toBeCloseTo(page.marginOuter, 1);
    expect(right.heart.x).toBeCloseTo(170 - page.marginOuter, 1);
    expect(left.heart.x).toBeCloseTo(170 - right.heart.x - right.heart.w, 1);
    expect(left.svg).toMatch(/^<svg xmlns="http:\/\/www\.w3\.org\/2000\/svg" width="170mm" height="240mm"/);
    // 單魚尾、大黑口：魚尾一個（path）＋外框（path）
    expect((left.svg.match(/<path /g) ?? []).length).toBe(2);
  });

  it('魚尾數量與黑白：四魚尾上下各二，白魚尾只描邊', () => {
    const lv = GUJI_PRESETS[1]!.params;
    const leaf = gujiLeafSVG(lv).svg;
    expect((leaf.match(/<path fill="#2f6b47" d=/g) ?? []).length).toBe(4);
    const white = gujiLeafSVG({ ...lv, blackFish: false }).svg;
    expect((white.match(/fill="none" stroke=/g) ?? []).length).toBe(4);
    // 整葉：兩個半葉各 10 行 → 20 條欄線，加兩條象鼻與四條魚尾橫線、左右雙邊兩條內線
    expect(rects(leaf)).toBe(20 + 2 + 4 + 2);
  });

  it('古籍刻本模板：預設直排、版框參數存檔往返、字級可到 28 pt', () => {
    const t = interiorTemplate(GUJI_TEMPLATE);
    expect(t.defaults.direction).toBe('vertical');
    expect(t.defaults.guji).toEqual(DEFAULT_GUJI);
    const l = parseInterior({ layout: { ...layoutFor(GUJI_TEMPLATE, 'tc'), template: GUJI_TEMPLATE, fontSize: 25, guji: { ...DEFAULT_GUJI, rows: 9, color: 'green' } } }, 'tc', 1)!.layout;
    expect(l.fontSize).toBe(25);
    expect(l.guji).toMatchObject({ rows: 9, color: 'green' });
    expect(parseInterior({ layout: { template: 'psg-cn-gb', fontSize: 25 } }, 'tc', 1)!.layout.fontSize).toBeLessThanOrEqual(16);
    const vars = bookVars({ ...l, direction: 'vertical' }, { width: 170, height: 240 });
    expect(vars['--gj-recto']).toMatch(/^url\("data:image\/svg\+xml,/);
    expect(vars['--gj-recto']!.slice(4, -1)).not.toMatch(/[()']/);
    expect(vars['--gj-verso']).toBeDefined();
    expect(bookVars({ ...l, direction: 'horizontal' }, { width: 170, height: 240 })['--gj-recto']).toBeUndefined();
    expect(bookVars(layoutFor('psg-cn-gb', 'tc') as never, { width: 170, height: 240 })['--gj-recto']).toBeUndefined();
  });
});

describe('處方框', () => {
  it('::: 處方 開頭的區塊是 formula', () => {
    const { blocks } = parseChapter('# 醫案\n\n' + '::: 處方用藥\n柴胡 12g　黃芩 10g　半夏 9g　甘草 6g\n水煎服，日一劑。\n:::');
    const paras = blocks.filter((b) => b.type === 'para');
    expect(paras.every((b) => b.type === 'para' && b.box?.kind === 'formula')).toBe(true);
  });

  it('藥物行切成一味一格；其他說明照一般段落', () => {
    expect(herbItems([{ t: '柴胡 12g　黃芩 10g　半夏9g 大棗 3枚' }])).toEqual(['柴胡12g', '黃芩10g', '半夏9g', '大棗3枚']);
    expect(herbItems([{ t: '水煎服，日一劑。' }])).toBeNull();
    expect(herbItems([{ t: '柴胡 12g' }])).toBeNull();
    expect(herbItems([{ t: '柴胡 12g 黃芩 10g', fn: '1' }])).toBeNull();
    // 藥物格保留原文的空格與分隔符號：片段接回去等於原文
    for (const t of ['柴胡 12g　黃芩 10g　半夏9g 大棗 3枚', '柴胡12g、黃芩10g，甘草 6g']) {
      const seg = herbSegments(t);
      expect(seg.map((g) => g.s).join('')).toBe(t);
      expect(seg.filter((g) => g.herb)).toHaveLength(herbItems([{ t }])!.length);
    }
    // 清單項目的編號放在第一格裡，不丟、也不另佔一格
    const li = { type: 'para', role: 'li', marker: '1.', runs: [{ t: '柴胡12g、黃芩10g、半夏9g、甘草6g' }], box: { kind: 'formula' } } as unknown as Parameters<typeof blockHTML>[0];
    const html = blockHTML(li, { images: [], script: 'tc', en: false, label: () => '1', vertical: false });
    expect(html).toContain('is-herbs');
    expect(html).toMatch(/^<p[^>]*><span class="ip-herb"><span class="ip-mk">1\.<\/span>柴胡12g、<\/span>/);
    // 每格一味藥，分隔跟在格內，不另佔格線網格的一格
    expect(herbCells('柴胡12g、黃芩10g、半夏9g、甘草6g')).toEqual(['柴胡12g、', '黃芩10g、', '半夏9g、', '甘草6g']);
    expect(herbCells('柴胡 12g　黃芩 10g').join('')).toBe('柴胡 12g　黃芩 10g');
    // 帶格式的行（粗體、顏色）不轉成藥物格，照一般段落排，格式不丟
    expect(herbItems([{ t: '柴胡 12g', b: true }, { t: '　黃芩 10g' }])).toBeNull();
    expect(herbItems([{ t: '柴胡 12g　黃芩 10g', i: false }])).toEqual(['柴胡12g', '黃芩10g']);
  });
});
