import { describe, expect, it } from 'vitest';
import { artMismatch, artSize, artZones, coverSheet, GUIDE_GROUP, guessFit, pageCrop, pageSheet, templateDocument } from '../src/finish/coverArt';
import { isPsd, pack, readPsd, writePsd } from '../src/finish/psd';
import type { PsdDocument } from '../src/finish/psd';
import type { Spec } from '../src/core/types';

const spec: Spec = { trimWidth: 148, trimHeight: 210, spine: 18, frontFlap: 80, backFlap: 80, bleed: 3, binding: 'flapped', pages: 300, paperThickness: 0.1, bindingAllowance: 0, autoSpine: false };
const px = (mm: number, ppi = 300) => Math.round((mm * ppi) / 25.4);
const noise = (w: number, h: number) => Uint8ClampedArray.from({ length: w * h * 4 }, (_, i) => (i % 4 === 3 ? 255 : (Math.imul(i, 2654435761) >>> 24)));

describe('PSD 讀寫', () => {
  const doc = (w: number, h: number, composite = noise(w, h)): PsdDocument => ({
    width: w, height: h, ppi: 300, composite,
    guides: [{ at: 12, vertical: true }, { at: 7.5, vertical: false }],
    layers: [{ name: '白底', left: 0, top: 0, width: w, height: h, solid: [255, 255, 255] }, { name: GUIDE_GROUP, hidden: true, layers: [{ name: '封面', left: 2, top: 1, width: 5, height: 4, solid: [1, 2, 3], opacity: 0.4 }] }],
  });

  it('寫出再讀回：像素、解析度、參考線、圖層與群組都一致', () => {
    const d = doc(33, 21);
    const bytes = writePsd(d);
    expect(isPsd(bytes)).toBe(true);
    const back = readPsd(bytes);
    expect([back.width, back.height, back.ppi, back.mode]).toEqual([33, 21, 300, 'rgb']);
    expect([...back.rgba]).toEqual([...d.composite]);
    expect(back.guides).toEqual(d.guides);
    expect(back.layers).toEqual([{ name: GUIDE_GROUP, visible: false, group: true }, { name: '封面', visible: true, group: false }, { name: '白底', visible: true, group: false }]);
  });

  it('大檔縮小時取平均，不是抽點', () => {
    const w = 40, h = 20, c = new Uint8ClampedArray(w * h * 4).fill(255);
    for (let i = 0; i < w * h; i++) if (i % 2) c[i * 4] = c[i * 4 + 1] = c[i * 4 + 2] = 0;
    const small = readPsd(writePsd(doc(w, h, c)), 20);
    expect([small.step, small.outWidth, small.outHeight]).toEqual([2, 20, 10]);
    expect(small.rgba[0]).toBeGreaterThan(120);
    expect(small.rgba[0]).toBeLessThan(136);
  });

  it('一列的壓縮：長重複與不重複的內容都能還原', () => {
    expect([...pack(Uint8Array.from([5, 5, 5, 5]))]).toEqual([253, 5]);
    expect([...pack(Uint8Array.from([1, 2, 3]))]).toEqual([2, 1, 2, 3]);
    expect(pack(new Uint8Array(1000)).length).toBeLessThan(20);
  });

  it('不能用的檔案給看得懂的原因', () => {
    expect(() => readPsd(new Uint8Array(40))).toThrow('不是 PSD');
    const bytes = writePsd(doc(16, 16));
    expect(() => readPsd(bytes.slice(0, bytes.length - 60))).toThrow('不完整');
    const lab = bytes.slice();
    lab[25] = 9;
    expect(() => readPsd(lab)).toThrow('RGB、灰階或 CMYK');
    // 沒有勾「最大化相容性」：版本資訊裡標示沒有合併影像
    const at = bytes.findIndex((_, i) => bytes[i] === 0x38 && bytes[i + 1] === 0x42 && bytes[i + 2] === 0x49 && bytes[i + 3] === 0x4d && bytes[i + 4] === 0x04 && bytes[i + 5] === 0x21);
    const bare = bytes.slice();
    bare[at + 16] = 0;
    expect(() => readPsd(bare)).toThrow('最大化相容性');
  });
});

describe('封面檔對到展開面', () => {
  it('依尺寸認出整張展開面、沒有勒口的展開面、只有封面，以及有沒有出血', () => {
    const cases = [['spread', true], ['spread', false], ['noflaps', true], ['noflaps', false], ['front', true], ['front', false]] as const;
    for (const [layout, bleed] of cases) {
      const s = artSize(spec, { layout, bleed });
      expect(guessFit(spec, px(s.width), px(s.height), 300), `${layout} ${bleed}`).toEqual({ layout, bleed });
    }
  });

  it('各面切在正確的位置；右翻的書前勒口在最左', () => {
    const size = artSize(spec, { layout: 'spread', bleed: true });
    const w = px(size.width), h = px(size.height);
    const z = artZones(spec, { layout: 'spread', bleed: true }, w, h);
    const k = w / size.width;
    expect(z.backFlap!.x).toBeCloseTo(3 * k, 0);
    expect(z.spine!.x).toBeCloseTo((3 + 80 + 148) * k, 0);
    expect(z.front!.x).toBeCloseTo((3 + 80 + 148 + 18) * k, 0);
    expect(z.front!.w).toBeCloseTo(148 * k, 0);
    const r = artZones({ ...spec, bindingSide: 'right' }, { layout: 'spread', bleed: true }, w, h);
    expect(r.frontFlap!.x).toBeCloseTo(3 * k, 0);
    expect(r.front!.x).toBeLessThan(r.spine!.x);
  });

  it('書脊寬度和檔案對不上時，以書脊中線對齊，並看得出差多少', () => {
    const fit = { layout: 'noflaps', bleed: true } as const;
    const s = artSize({ ...spec, spine: 30 }, fit);
    const w = px(s.width), h = px(s.height);
    expect(artMismatch(spec, fit, w, h)).toBeGreaterThan(0.015);
    const z = artZones(spec, fit, w, h);
    expect(z.spine!.x + z.spine!.w / 2).toBeCloseTo(w / 2, 0);
  });

  it('內頁圖：比例像含出血時裁掉四周，否則整張使用', () => {
    const page = { width: 148, height: 210, bleed: 3 };
    expect(pageCrop(page, 1480, 2100)).toEqual({ x: 0, y: 0, w: 1480, h: 2100 });
    const c = pageCrop(page, 1540, 2160);
    expect(c.x).toBeCloseTo(30, 0);
    expect(c.w).toBeCloseTo(1480, 0);
  });
});

describe('PSD 模板', () => {
  it('封面模板：尺寸含出血，參考線標出每一道摺線與裁切線，匯入時能對回原位', () => {
    const sheet = coverSheet(spec, 150);
    expect([sheet.width, sheet.height]).toEqual([px(480, 150), px(216, 150)]);
    const v = sheet.guides.filter((g) => g.vertical).map((g) => g.at);
    for (const mm of [3, 83, 231, 249, 397, 477]) expect(v).toContain(px(mm, 150));
    const back = readPsd(writePsd(templateDocument(sheet, 150)));
    expect(back.ppi).toBe(150);
    expect(back.layers.some((l) => l.name === GUIDE_GROUP && l.group && l.visible)).toBe(true);
    const fit = guessFit(spec, back.width, back.height, back.ppi);
    expect(fit).toEqual({ layout: 'spread', bleed: true });
    const z = artZones(spec, fit, back.width, back.height);
    // 書脊區的中心是書脊的參考色，不是封面的
    const at = (x: number) => { const o = (Math.round(back.height * 0.9) * back.width + Math.round(x)) * 4; return [...back.rgba.slice(o, o + 3)]; };
    expect(at(z.spine!.x + z.spine!.w / 2)).not.toEqual(at(z.front!.x + z.front!.w / 2));
    expect(at(z.spine!.x + 2)).toEqual(at(z.spine!.x + z.spine!.w - 3));
  });

  it('內頁模板：左右頁的裝訂邊相反', () => {
    const page = { width: 148, height: 210, bleed: 3, top: 20, bottom: 22, inner: 24, outer: 16 };
    const right = pageSheet(page, false, 300), left = pageSheet(page, true, 300);
    expect(right.zones[1]!.left).toBe(px(27));
    expect(left.zones[1]!.left).toBe(px(19));
    expect(Math.abs(right.zones[1]!.width - left.zones[1]!.width)).toBeLessThanOrEqual(1);
  });
});
