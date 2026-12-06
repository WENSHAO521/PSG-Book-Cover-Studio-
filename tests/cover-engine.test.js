import { describe, expect, it } from 'vitest';
import { bookOf, createProject } from '../src/core/project';
import { DEFAULT_HARDCOVER } from '../src/core/hardcover';
import { coverTextFromBook, designScale, firstSentence, geoForBook, geoFromSpec, sampleSpec } from '../src/cover/engine';
describe('Cover-05 引擎幾何', () => {
    it('勒口平裝：前後勒口可不同，總寬與各面起點正確', () => {
        const spec = { ...sampleSpec('flapped'), backFlap: 70, frontFlap: 90 };
        const g = geoFromSpec(spec, 'flapped');
        expect(g).toMatchObject({ W: 170, H: 240, S: 28, F: 70, Ff: 90, b: 3 });
        expect(g.x).toEqual({ bf: 0, back: 70, spine: 240, front: 268, ff: 438 });
        expect(g.total).toBe(70 + 2 * 170 + 28 + 90);
    });
    it('無勒口平裝不計勒口', () => {
        const g = geoFromSpec({ ...sampleSpec('paperback'), frontFlap: 80, backFlap: 80 }, 'paperback');
        expect([g.F, g.Ff, g.total]).toEqual([0, 0, 368]);
    });
    it('精裝書殼與護封走正式 effectiveSpec', () => {
        expect(geoFromSpec(sampleSpec('case'), 'case')).toMatchObject({ W: 178, H: 246, S: 33, F: 0, Ff: 0, b: 15, hinge: 8 });
        expect(geoFromSpec(sampleSpec('jacket'), 'jacket')).toMatchObject({ W: 178, H: 246, S: 33, F: 80, Ff: 80, b: 3 });
        expect(geoFromSpec(sampleSpec('case', 148, 210, 12), 'case')).toMatchObject({ W: 156, H: 216, S: 17 });
    });
    it('正式書稿的每一冊與精裝部件', () => {
        const p = createProject('sample', 'classic');
        expect(geoForBook(bookOf(p)).part).toBe(p.volumes[0].spec.binding === 'flapped' ? 'flapped' : 'paperback');
        p.volumes[0].spec = { ...p.volumes[0].spec, binding: 'flapped', hardcover: { ...DEFAULT_HARDCOVER, enabled: true } };
        expect(geoForBook(bookOf(p, 0, 'case'))).toMatchObject({ part: 'case', b: 15, hinge: 8, F: 0 });
        expect(geoForBook(bookOf(p, 0, 'jacket'))).toMatchObject({ part: 'jacket', b: 3 });
    });
    it('字級係數以 170×240 為 1，限制在 0.8–1.2', () => {
        expect(designScale({ W: 170, H: 240 })).toBe(1);
        expect(designScale({ W: 148, H: 210 })).toBeCloseTo(0.871, 3);
        expect(designScale({ W: 100, H: 150 })).toBe(0.8);
        expect(designScale({ W: 300, H: 400 })).toBe(1.2);
    });
});
describe('Cover-05 書稿資料 → 母版文字', () => {
    it('書名、作者、書號、出版社、定價都來自書稿', () => {
        const p = createProject('sample', 'classic');
        const book = bookOf(p);
        const t = coverTextFromBook(book);
        const c = p.content;
        expect(t.title).toBe(`${c.titleLine1}${c.titleConnector}${c.titleLine2}`.trim());
        expect(t.authors).toEqual(c.contributors.map((a) => a.name.trim()).filter(Boolean));
        expect(t.isbn).toMatch(/^\d{13}$/);
        expect(t.publisher).toBe(c.publisherZh.trim());
        expect(t.price).toBe(book.price.trim());
        expect(t.spineTitle).toBeTruthy();
    });
    it('引言取內容提要第一句', () => {
        expect(firstSentence('第一句。第二句。')).toBe('第一句。');
        expect(firstSentence('沒有句號')).toBe('沒有句號');
    });
});
