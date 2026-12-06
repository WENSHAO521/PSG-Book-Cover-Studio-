import { describe, expect, it } from 'vitest';
import { geometry } from '../src/core/geometry';
import { caseDims, DEFAULT_HARDCOVER, effectiveSpec } from '../src/core/hardcover';
import { bookOf, createProject, parseProject, serializeProject } from '../src/core/project';
import { checkContent } from '../src/core/preflight';
import { specSheet } from '../src/core/specsheet';
import { colophonText } from '../src/core/colophon';
const hardcoverProject = (binding) => {
    const p = createProject('sample');
    const v = p.volumes[0];
    v.spec = { ...v.spec, trimWidth: 170, trimHeight: 240, spine: 20, binding, hardcover: { ...DEFAULT_HARDCOVER, enabled: true } };
    return p;
};
describe('hardcover case', () => {
    it('colophon reports the book trim size, not the case panels', () => {
        const p = hardcoverProject('paperback');
        expect(colophonText(p).rows.find(([k]) => k === '成品尺寸')[1]).toMatch(/^170 mm × 240 mm/);
    });
    it('computes boards, spine board and the case spread', () => {
        const p = hardcoverProject('paperback');
        const d = caseDims(p.volumes[0].spec, p.volumes[0].spec.hardcover);
        expect(d.boardWidth).toBe(170); // 170 − 3 + 3
        expect(d.boardHeight).toBe(246);
        expect(d.spine).toBe(25); // 20 + 2 × 2.5
        expect(d.width).toBe(2 * (170 + 8) + 25);
        expect(d.sheetWidth).toBe(d.width + 30);
    });
    it('lays out the case with the wrap as bleed and hinge marks', () => {
        const p = hardcoverProject('paperback');
        const b = bookOf(p, 0);
        expect(b.part).toBe('case');
        expect(b.block.spine).toBe(20);
        const g = geometry(b.spec, 'proof');
        expect(g.trim).toEqual({ width: 381, height: 246 });
        expect(g.bleed).toBe(15);
        expect(g.hinge).toBe(8);
    });
    it('treats a flapped design as the dust jacket and can still output the case', () => {
        const p = hardcoverProject('flapped');
        const jacket = bookOf(p, 0);
        expect(jacket.part).toBe('jacket');
        expect(geometry(jacket.spec, 'print').trim.width).toBe(80 + 178 + 25 + 178 + 80);
        expect(jacket.spec.bleed).toBe(3);
        const c = bookOf(p, 0, 'case');
        expect(c.part).toBe('case');
        expect(c.spec.frontFlap).toBe(0);
        expect(effectiveSpec(p.volumes[0].spec, 'case').bleed).toBe(15);
    });
    it('checks spine against pages using the book block, and survives save and load', () => {
        const p = hardcoverProject('flapped');
        p.volumes[0].spec.pages = 320;
        p.volumes[0].spec.paperThickness = 0.1;
        p.volumes[0].spec.bindingAllowance = 1;
        p.volumes[0].spec.spine = 17;
        expect(checkContent(p, 'print').some((f) => f.id === 'spine-calc')).toBe(false);
        const back = parseProject(serializeProject(p));
        expect(back.volumes[0].spec.hardcover?.enabled).toBe(true);
        expect(specSheet(back)).toContain('書脊板');
    });
    it('leaves paperbacks untouched', () => {
        const p = createProject('sample');
        expect(bookOf(p, 0).spec).toBe(p.volumes[0].spec);
        expect(bookOf(p, 0).part).toBeNull();
    });
});
