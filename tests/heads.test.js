import { describe, expect, it } from 'vitest';
import { createChapter, defaultInterior, layoutFor, parseInterior } from '../src/core/interior';
import { headSources } from '../src/interior/compose';
describe('書眉與頁碼', () => {
    it('沒有分開設定時沿用舊選項，舊書稿書眉不變', () => {
        const l = layoutFor('classic', 'tc');
        expect(headSources({ ...l, runningHead: 'both' })).toEqual(['book', 'chapter']);
        expect(headSources({ ...l, runningHead: 'chapter' })).toEqual(['chapter', 'chapter']);
        expect(headSources({ ...l, runningHead: 'none' })).toEqual(['none', 'none']);
    });
    it('奇偶頁可分開設定，只設一邊時另一邊用預設', () => {
        const l = layoutFor('classic', 'tc');
        expect(headSources({ ...l, headVerso: 'volume', headRecto: 'section' })).toEqual(['volume', 'section']);
        expect(headSources({ ...l, headRecto: 'part' })).toEqual(['book', 'part']);
    });
    it('讀檔保留新欄位與章節結構，不合法的值丟掉；舊檔不會多出欄位', () => {
        const it0 = defaultInterior('tc');
        const ch = { ...createChapter('# 第一部分 背景'), role: 'part' };
        const raw = JSON.parse(JSON.stringify({ ...it0, chapters: [ch, { ...createChapter('# x'), role: 'bogus' }], layout: { ...it0.layout, headVerso: 'volume', headRecto: 'nope', headCustom: '叢書', folio: 'top-inner', folioStyle: 'roman', folioPrefix: '— ', folioSuffix: ' —' } }));
        const out = parseInterior(raw, 'tc', 1);
        expect(out.layout.headVerso).toBe('volume');
        expect(out.layout.headRecto).toBeUndefined();
        expect(out.layout.headCustom).toBe('叢書');
        expect(out.layout.folio).toBe('top-inner');
        expect(out.layout.folioStyle).toBe('roman');
        expect(out.layout.folioPrefix).toBe('— ');
        expect(out.chapters[0].role).toBe('part');
        expect('role' in out.chapters[1]).toBe(false);
        const plain = JSON.parse(JSON.stringify({ ...it0, layout: { ...it0.layout, template: 'psg-fr-gallimard' } }));
        for (const k of ['folioPrefix', 'folioSuffix'])
            delete plain.layout[k];
        const old = parseInterior(plain, 'tc', 1);
        for (const k of ['headVerso', 'headRecto', 'headCustom', 'folioStyle', 'folioPrefix', 'folioSuffix'])
            expect(k in old.layout, k).toBe(false);
    });
});
