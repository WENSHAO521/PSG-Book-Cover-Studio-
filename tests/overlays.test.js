import { describe, expect, it } from 'vitest';
import { createProject } from '../src/core/project';
import { ensureInterior, layoutFor, parseInterior, parseOverlays } from '../src/core/interior';
import { overlayHTML, overlayOnPage, overlayPPI, pageListMatcher, pageOverlays } from '../src/interior/overlays';
import { checkInterior } from '../src/interior/check';
const img = { id: 'i1', name: 'leaf.png', src: 'data:image/png;base64,AA', width: 1200, height: 600 };
const base = { id: 'o1', imageId: 'i1', scope: 'all', side: 'both', x: 80, y: 20, width: 40, opacity: 100, layer: 'below', mirror: true };
const page = (p) => ({ index: 5, kind: 'body', chapter: 'c1', folio: '3', recto: true, front: false, part: false, ...p });
describe('頁面圖片', () => {
    it('頁碼清單：單頁、區間、羅馬數字與第 n 張', () => {
        const m = pageListMatcher('3, 12-15，iii #9');
        expect(m({ index: 0, folio: '3' })).toBe(true);
        expect(m({ index: 0, folio: '13' })).toBe(true);
        expect(m({ index: 0, folio: '16' })).toBe(false);
        expect(m({ index: 0, folio: 'III' })).toBe(true);
        expect(m({ index: 8, folio: '40' })).toBe(true);
        expect(m({ index: 0, folio: 'iv' })).toBe(false);
    });
    it('依範圍與左右頁決定放不放，空白頁一律不放', () => {
        expect(overlayOnPage(base, page({ kind: 'blank' }))).toBe(false);
        expect(overlayOnPage({ ...base, scope: 'opening' }, page({ kind: 'opening' }))).toBe(true);
        expect(overlayOnPage({ ...base, scope: 'opening' }, page({ kind: 'opening', part: true }))).toBe(false);
        expect(overlayOnPage({ ...base, scope: 'part' }, page({ kind: 'opening', part: true }))).toBe(true);
        expect(overlayOnPage({ ...base, scope: 'body' }, page({ kind: 'opening' }))).toBe(false);
        expect(overlayOnPage({ ...base, scope: 'front' }, page({ front: true }))).toBe(true);
        expect(overlayOnPage({ ...base, side: 'verso' }, page({ recto: true }))).toBe(false);
        expect(overlayOnPage({ ...base, scope: 'chapter', chapter: 'c1' }, page({}))).toBe(false);
        expect(overlayOnPage({ ...base, scope: 'chapter', chapter: 'c1', chapterPages: 'all' }, page({}))).toBe(true);
        expect(overlayOnPage({ ...base, scope: 'pages', pages: '2-4' }, page({}))).toBe(true);
        expect(overlayOnPage({ ...base, hidden: true }, page({}))).toBe(false);
        expect(overlayOnPage({ ...base, scope: 'title' }, page({ kind: 'title' }))).toBe(true);
        expect(overlayOnPage({ ...base, scope: 'toc' }, page({ kind: 'toc-first' }))).toBe(true);
        expect(overlayOnPage({ ...base, scope: 'index' }, page({ kind: 'index' }))).toBe(true);
        expect(overlayOnPage({ ...base, scope: 'front-opening' }, page({ kind: 'opening', matter: 'front' }))).toBe(true);
        expect(overlayOnPage({ ...base, scope: 'front-opening' }, page({ kind: 'opening', matter: 'body' }))).toBe(false);
        expect(overlayOnPage({ ...base, scope: 'back-opening' }, page({ kind: 'opening', matter: 'back' }))).toBe(true);
    });
    it('偶數頁左右對調，圖片照原比例，分上下兩層', () => {
        expect(overlayHTML(base, img, true)).toContain('left:80%');
        const verso = overlayHTML(base, img, false);
        expect(verso).toContain('left:20%');
        expect(verso).toContain('data-flip="1"');
        expect(verso).toContain('aspect-ratio:1200 / 600');
        expect(overlayHTML({ ...base, mirror: false }, img, false)).toContain('left:80%');
        const r = pageOverlays([base, { ...base, id: 'o2', layer: 'above', opacity: 50 }, { ...base, id: 'o3', imageId: 'gone' }], [img], page({}));
        expect(r.below).toContain('data-ov="o1"');
        expect(r.above).toContain('opacity:0.5');
        expect(r.below + r.above).not.toContain('o3');
    });
    it('讀回時超出範圍的數值改回預設、丟掉沒有圖的設定', () => {
        const list = parseOverlays([{ imageId: 'i1', width: 999, x: -300, opacity: 0, scope: 'bogus', layer: 'above', mirror: false }, { width: 20 }]);
        expect(list).toHaveLength(1);
        expect(list[0]).toMatchObject({ width: 40, x: 50, opacity: 100, scope: 'opening', layer: 'above', mirror: false, side: 'both' });
        const p = createProject('blank');
        ensureInterior(p).overlays = [base];
        expect(parseInterior(JSON.parse(JSON.stringify(p.interior)), 'sc', 1).overlays).toEqual([base]);
    });
    it('依印刷寬度檢查解析度，頁面圖片用到的圖不算沒用到', () => {
        expect(overlayPPI({ width: 40 }, img, 150)).toBe(508);
        const layout = layoutFor('classic', 'tc');
        const f = checkInterior({ chapters: [], allChapters: [], images: [img], layout, size: { width: 170, height: 240 }, result: null, overlays: [{ ...base, width: 100 }] });
        expect(f.some((x) => x.id === 'unused')).toBe(false);
        expect(f.find((x) => x.id === 'ov-ppi-i1')?.severity).toBe('warning');
    });
});
