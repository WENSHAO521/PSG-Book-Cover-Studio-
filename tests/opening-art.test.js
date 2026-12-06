import { describe, expect, it } from 'vitest';
import { layoutFor, parseInterior } from '../src/core/interior';
import { bookVars } from '../src/interior/engine';
import { artPPI, CATALOG, masterHeadSizes, masterHeadType, openingArtFrame, openingDecoHTML } from '../src/interior/masters';
import { checkInterior } from '../src/interior/check';
const base = { mode: 'default', opacity: 100, scale: 100, x: 0, y: 0, fit: 'cover' };
const img = { id: 'a', name: 'art.png', src: 'data:image/png;base64,AAAA', width: 2600, height: 1800 };
const size = { width: 185, height: 260 };
describe('章首插畫設定（韓式留白上方圖位）', () => {
    it('讀檔時驗證；沒有設定就不寫進去', () => {
        const l = parseInterior({ layout: { template: 'psg-kr-essay', art: { mode: 'custom', imageId: 'a', opacity: 5, scale: 120, x: 99, fit: 'x' } } }, 'sc', 1).layout;
        expect(l.art).toEqual({ mode: 'custom', imageId: 'a', opacity: 100, scale: 120, x: 0, y: 0, fit: 'cover' });
        expect(parseInterior({ layout: { template: 'psg-kr-essay' } }, 'sc', 1).layout.art).toBeUndefined();
    });
    it('關閉拿掉插畫；自訂換成圖片；大小與位移用 transform；沒有圖就不印', () => {
        expect(openingDecoHTML('psg-kr-essay', 1, '第一章', { ...base, mode: 'off' })).not.toContain('psg-art');
        const custom = openingDecoHTML('psg-kr-essay', 1, '第一章', { ...base, mode: 'custom', scale: 120, x: 10, fit: 'contain' }, img);
        expect(custom).toContain('<img src="data:image/png;base64,AAAA"');
        expect(custom).toContain('object-fit:contain');
        expect(custom).toContain('translate(10%, 0%) scale(1.2)');
        // 選了自訂但還沒上傳圖：韓式留白預設不放圖，只留白
        expect(openingDecoHTML('psg-kr-essay', 1, '', { ...base, mode: 'custom' })).not.toContain('psg-art');
        expect(openingDecoHTML('psg-kr-essay', 1, '第一章')).not.toContain('psg-art');
    });
    it('插畫框按實際開本換算毫米，算出有效解析度', () => {
        const f = openingArtFrame('psg-kr-essay', size);
        expect(f.w).toBeCloseTo(185);
        expect(f.h).toBeCloseTo(115.56, 1);
        expect(openingArtFrame('psg-kr-essay', size, 150).w).toBeCloseTo(277.5);
        expect(openingArtFrame('psg-fr-gallimard', size)).toBeUndefined();
        expect(artPPI({ width: 2000, height: 1200 }, f, 'cover')).toBe(264);
        expect(artPPI(img, f, 'cover')).toBeGreaterThan(300);
    });
    it('品質檢查提醒低解析度的自訂插畫，並不把它算成沒用到的圖片', () => {
        const layout = { ...layoutFor('psg-kr-essay'), art: { ...base, mode: 'custom', imageId: 'a' } };
        const adequate = checkInterior({ chapters: [], allChapters: [], images: [img], layout, size, result: null });
        expect(adequate.some((f) => f.id === 'art-ppi')).toBe(false);
        const low = { ...img, width: 1500, height: 900 };
        const out = checkInterior({ chapters: [], allChapters: [], images: [low], layout, size, result: null });
        expect(out.find((f) => f.id === 'art-ppi')?.title).toContain('198 ppi');
        expect(out.some((f) => f.id === 'unused')).toBe(false);
    });
    it('預設公版圖版解析度足夠', () => {
        const out = checkInterior({ chapters: [], allChapters: [], images: [], layout: layoutFor('psg-kr-essay'), size, result: null });
        expect(out.some((f) => f.id === 'art-museum-ppi')).toBe(false);
    });
});
describe('章首字號', () => {
    it('預設跟著模板，填了就覆蓋', () => {
        expect(masterHeadSizes('psg-fr-gallimard')).toEqual({ label: 9, title: 21 });
        expect(masterHeadSizes('psg-uk-penguin')).toEqual({ label: 9, title: 22 });
        const s = { width: 170, height: 240 };
        expect(bookVars(layoutFor('psg-kr-essay'), s)['--c-title']).toBe('24pt');
        expect(bookVars({ ...layoutFor('psg-fr-gallimard'), chapterTitleSize: 28, chapterLabelSize: 12 }, s)).toMatchObject({ '--c-title': '28pt', '--c-label': '12pt' });
        const l = parseInterior({ layout: { template: 'psg-fr-gallimard', chapterTitleSize: 99, chapterLabelSize: 12 } }, 'sc', 1).layout;
        expect(l.chapterLabelSize).toBe(12);
        for (const id of CATALOG.map((c) => c.id)) {
            const t = masterHeadType(id);
            expect(t.title, id).toBeGreaterThanOrEqual(17);
            expect(t.title, id).toBeLessThanOrEqual(32);
            expect(t.label, id).toBeLessThan(t.title);
        }
    });
});
