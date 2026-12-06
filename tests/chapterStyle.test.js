import { describe, expect, it } from 'vitest';
import { chapterStyleDefaults, layoutFor, parseChapterStyle } from '../src/core/interior';
import { chapterStyleDeco, chapterStyleDedicated, chapterStyleFrame, chapterStyleHead, genericOpening } from '../src/interior/chapterStyle';
import { bookClass, usesMasterOpening } from '../src/interior/engine';
const img = { id: 'i1', name: 'a.png', src: 'data:image/png;base64,AA', width: 2000, height: 1000 };
describe('通用章首樣式', () => {
    it('讀回時只留認得的欄位，超出範圍改回預設', () => {
        expect(parseChapterStyle({ kind: 'bogus' })).toBeUndefined();
        const cs = parseChapterStyle({ kind: 'image-top', top: 999, align: 'right', imageId: 'i1', color: 'red', extra: 1 });
        expect(cs).toMatchObject({ kind: 'image-top', top: 50, align: 'right', imageId: 'i1', imageSize: 42 });
        expect(cs.color).toBeUndefined();
        expect(parseChapterStyle({ kind: 'center', parts: true, matter: 'yes' })).toMatchObject({ parts: true });
        expect(parseChapterStyle({ kind: 'center', matter: 'yes' }).matter).toBeUndefined();
    });
    it('取代母版章首，但保留母版其他設計', () => {
        const layout = { ...layoutFor('psg-ch-swiss', 'sc'), chapterStyle: chapterStyleDefaults('left') };
        expect(genericOpening(layout)).toBe(true);
        expect(usesMasterOpening(layout)).toBe(false);
        const cls = bookClass(layout);
        expect(cls).toContain('has-cs');
        expect(cls).not.toMatch(/\bmk-/);
        expect(cls).toContain('tpl-psg-ch-swiss');
        expect(genericOpening({ ...layout, direction: 'vertical' })).toBe(false);
    });
    it('圖片框、色帶與章名位置', () => {
        const top = { ...chapterStyleDefaults('image-top'), imageId: 'i1', top: 10 };
        expect(chapterStyleHead(top, 24).style).toContain('--cs-top:0.47');
        expect(chapterStyleHead(top, 24).style).toContain('--cs-title:24pt');
        expect(chapterStyleDeco(top, 1, [img])).toContain('height:42%');
        expect(chapterStyleDeco(top, 1, [])).not.toContain('cs-img');
        expect(chapterStyleDeco(chapterStyleDefaults('band'), 3, [])).toContain('>03<');
        expect(chapterStyleHead({ ...chapterStyleDefaults('center'), rule: false }).cls).toContain('cs-norule');
        expect(chapterStyleFrame(top, { width: 170, height: 240 })).toEqual({ w: 170, h: 240 * 0.42 });
    });
    it('會蓋到正文的構圖一律獨佔一頁', () => {
        expect(chapterStyleDedicated({ ...chapterStyleDefaults('image-side'), dedicated: false })).toBe(true);
        expect(chapterStyleDedicated({ ...chapterStyleDefaults('band'), dedicated: false })).toBe(true);
        expect(chapterStyleDedicated(chapterStyleDefaults('center'))).toBe(false);
    });
});
