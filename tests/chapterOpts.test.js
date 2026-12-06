import { describe, expect, it } from 'vitest';
import { createChapter, ensureInterior, parseInterior } from '../src/core/interior';
import { createProject } from '../src/core/project';
import { chapterLayout } from '../src/interior/engine';
describe('單章例外設定', () => {
    it('讀回時只留認得的欄位', () => {
        const p = createProject('blank');
        const it = ensureInterior(p);
        const c = createChapter('# 附錄');
        it.chapters = [{ ...c, opts: { columns: 2, noHead: true, recto: false, bogus: 1 } }, createChapter('# 一')];
        const back = parseInterior(JSON.parse(JSON.stringify(p.interior)), 'sc', 1);
        expect(back.chapters[0].opts).toEqual({ columns: 2, noHead: true, recto: false });
        expect(back.chapters[1].opts).toBeUndefined();
    });
    it('直排書不套用欄數例外並說明原因', () => {
        const p = createProject('blank');
        const layout = { ...ensureInterior(p).layout, direction: 'vertical', columns: 1 };
        const r = chapterLayout(layout, { width: 148, height: 210 }, { columns: 2 });
        expect(r.layout).toBe(layout);
        expect(r.refused).toBeTruthy();
    });
    it('沒有例外時沿用全書版式', () => {
        const p = createProject('blank');
        const layout = ensureInterior(p).layout;
        expect(chapterLayout(layout, { width: 148, height: 210 }, undefined).layout).toBe(layout);
        expect(chapterLayout(layout, { width: 148, height: 210 }, { columns: layout.columns }).layout).toBe(layout);
    });
});
