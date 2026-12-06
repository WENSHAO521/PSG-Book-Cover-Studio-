import { describe, expect, it } from 'vitest';
import { CATALOG } from '../src/interior/masters/catalog';
import { SPECS } from '../src/interior/masters/specs';
import { resolveEditorialGrid, resolveModularGrid, moduleSpanRect, baselineAdvance, spreadImageGeometry, resolveVerticalGrid } from '../src/interior/masters/gridGeometry';
const input = {
    width: 170, height: 240, margins: { t: 20, b: 25, i: 22, o: 18 },
    outerEdge: 'right', direction: 'horizontal', lineHeightPt: 18,
};
function valid(result) {
    if (!result.ok)
        throw new Error(result.reason);
    return result.grid;
}
describe('Editorial 2.0 physical grid geometry (not runtime pagination)', () => {
    it('preserves all catalog IDs and declared grid kinds at recommended trim and fixed comparison trim', () => {
        expect(CATALOG).toHaveLength(10);
        expect(new Set(CATALOG.map(c => c.id)).size).toBe(10);
        for (const c of CATALOG) {
            const spec = SPECS[c.id];
            expect(spec.id).toBe(c.id);
            for (const [width, height] of [spec.trim, [170, 240]]) {
                for (const outerEdge of ['left', 'right']) {
                    const grid = valid(resolveEditorialGrid(spec, {
                        ...input, width, height, outerEdge, margins: spec.m, lineHeightPt: spec.body.lead,
                    }));
                    expect(grid.kind).toBe(spec.cols);
                    expect(grid.body).toHaveLength(spec.cols === 2 ? 2 : 1);
                    const frames = [...grid.body, ...(grid.side ? [grid.side.rect] : [])].sort((a, b) => a.x - b.x);
                    expect(frames[0].x).toBeCloseTo(grid.content.x);
                    expect(frames.at(-1).x + frames.at(-1).width).toBeCloseTo(grid.content.x + grid.content.width);
                    for (let i = 0; i < frames.length; i++) {
                        const frame = frames[i];
                        expect(frame.width).toBeGreaterThan(0);
                        expect(frame.height).toBeCloseTo(grid.content.height);
                        if (i > 0)
                            expect(frame.x - (frames[i - 1].x + frames[i - 1].width)).toBeCloseTo(grid.gutterMm);
                    }
                    if (spec.cols === 'side' || spec.cols === 'aside') {
                        expect(grid.side?.kind).toBe(spec.cols);
                        expect(grid.side?.rect.width).toBe(spec.sideW);
                    }
                    else
                        expect(grid.side).toBeUndefined();
                }
            }
        }
    });
    it('mirrors side and aside to the actual outer edge without adding a body column', () => {
        for (const cols of ['side', 'aside']) {
            const spec = { cols, sideW: 30, gutter: 5 };
            const recto = valid(resolveEditorialGrid(spec, input));
            const verso = valid(resolveEditorialGrid(spec, { ...input, outerEdge: 'left' }));
            expect(recto.body[0]).toEqual({ x: 22, y: 20, width: 95, height: 195 });
            expect(recto.side?.rect.x).toBe(122);
            expect(verso.side?.rect.x).toBe(18);
            expect(verso.body[0]?.x).toBe(53);
            expect(recto.body[0].width).toBe(verso.body[0].width);
        }
    });
    it('respects effective margins and nonstandard trim and uses the declared 7 mm gutter', () => {
        const grid = valid(resolveEditorialGrid({ cols: 2, gutter: 7 }, {
            ...input, width: 180, margins: { ...input.margins, i: 25 },
        }));
        expect(grid.content.width).toBe(137);
        expect(grid.body.map(r => r.width)).toEqual([65, 65]);
        expect(grid.gutterMm).toBe(7);
        expect(grid.baselineStepMm).toBeCloseTo(6.35);
    });
    it('returns explicit errors rather than silently changing grid or direction', () => {
        expect(resolveEditorialGrid({ cols: 1 }, { ...input, direction: 'vertical' })).toEqual({ ok: false, reason: 'unsupported-direction' });
        expect(resolveEditorialGrid({ cols: 2 }, input)).toEqual({ ok: false, reason: 'invalid-gutter' });
        expect(resolveEditorialGrid({ cols: 'side', gutter: 5 }, input)).toEqual({ ok: false, reason: 'invalid-side-width' });
        expect(resolveEditorialGrid({ cols: 'aside', gutter: 5, sideW: 150 }, input)).toEqual({ ok: false, reason: 'insufficient-body-width' });
        expect(resolveEditorialGrid({ cols: 2, gutter: 5 }, { ...input, minBodyWidthMm: 70 })).toEqual({ ok: false, reason: 'insufficient-body-width' });
        expect(resolveEditorialGrid({ cols: 1 }, { ...input, width: 40 })).toEqual({ ok: false, reason: 'invalid-dimensions' });
        expect(resolveEditorialGrid({ cols: 1 }, { ...input, lineHeightPt: NaN })).toEqual({ ok: false, reason: 'invalid-line-height' });
    });
});
describe('proportional modular flow', () => {
    it('resolves 7:5 with a single physical gutter and preserves reading order across binding parity', () => {
        const spec = { cols: 2, gutter: 6, modules: [7, 5] };
        const right = valid(resolveEditorialGrid(spec, input));
        const left = valid(resolveEditorialGrid(spec, { ...input, outerEdge: 'left' }));
        expect(right.body[0].width).toBeCloseTo(124 * 7 / 12);
        expect(right.body[1].width).toBeCloseTo(124 * 5 / 12);
        expect(left.body.map(r => r.width)).toEqual(right.body.map(r => r.width));
        expect(right.body[1].x - right.body[0].x - right.body[0].width).toBeCloseTo(6);
        expect(resolveEditorialGrid({ ...spec, modules: [8, 5] }, input)).toEqual({ ok: false, reason: 'invalid-modules' });
        expect(resolveEditorialGrid(spec, { ...input, minBodyWidthMm: 55 })).toEqual({ ok: false, reason: 'insufficient-body-width' });
    });
});
describe('twelve independent physical tracks', () => {
    it('has eleven physical gutters and resolves arbitrary contiguous spans', () => {
        const result = resolveModularGrid(input, 3, [8, 4]);
        if (!result.ok)
            throw new Error(result.reason);
        const { tracks, body, content } = result.grid;
        expect(tracks).toHaveLength(12);
        for (let i = 1; i < tracks.length; i++)
            expect(tracks[i].x - tracks[i - 1].x - tracks[i - 1].width).toBeCloseTo(3);
        expect(tracks[11].x + tracks[11].width).toBeCloseTo(content.x + content.width);
        expect(body[1].x - body[0].x - body[0].width).toBeCloseTo(3);
        expect(moduleSpanRect(tracks, { start: 0, count: 12 })?.width).toBeCloseTo(content.width);
        expect(moduleSpanRect(tracks, { start: 2, count: 6 })?.width).toBeCloseTo(6 * tracks[0].width + 15);
        expect(moduleSpanRect(tracks, { start: 10, count: 3 })).toBeUndefined();
        expect(moduleSpanRect(tracks, { start: 0, count: 0 })).toBeUndefined();
        const verso = resolveModularGrid({ ...input, outerEdge: 'left' }, 3, [8, 4]);
        if (!verso.ok)
            throw new Error(verso.reason);
        expect(verso.grid.body[0].width).toBeCloseTo(body[0].width);
        expect(verso.grid.body[0].x).toBe(input.margins.o);
    });
    it('rejects excessive gutters, invalid spans and narrow body tracks', () => {
        expect(resolveModularGrid(input, 12, [8, 4])).toEqual({ ok: false, reason: 'insufficient-body-width' });
        expect(resolveModularGrid(input, -1, [8, 4])).toEqual({ ok: false, reason: 'invalid-gutter' });
        expect(resolveModularGrid(input, 3, [8, 5])).toEqual({ ok: false, reason: 'invalid-modules' });
        expect(resolveModularGrid({ ...input, minBodyWidthMm: 50 }, 3, [8, 4])).toEqual({ ok: false, reason: 'insufficient-body-width' });
    });
});
describe('baseline line-box rhythm', () => {
    it('advances only to the next grid line and tolerates rounding', () => {
        expect(baselineAdvance(0, 24)).toBe(0);
        expect(baselineAdvance(24, 24)).toBe(0);
        expect(baselineAdvance(48.03, 24)).toBe(0);
        expect(baselineAdvance(25, 24)).toBe(23);
        expect(baselineAdvance(47.5, 24)).toBeCloseTo(.5);
        expect(baselineAdvance(12, 0)).toBe(0);
        expect(baselineAdvance(-1, 24)).toBe(0);
    });
});
describe('continuous spread image geometry', () => {
    it('preserves scale and complementary offsets across two body panels', () => {
        const g = spreadImageGeometry(140, 120, { width: 2800, height: 1000 });
        expect(g.width).toBeCloseTo(280);
        expect(g.height).toBeCloseTo(100);
        expect(g.left - g.right).toBeCloseTo(140);
        const narrow = spreadImageGeometry(140, 60, { width: 2800, height: 1000 });
        expect(narrow.width).toBeCloseTo(168);
        expect(narrow.height).toBeCloseTo(60);
        expect(narrow.left).toBeCloseTo(56);
        expect(spreadImageGeometry(140, 60, { width: 0, height: 1000 })).toBeUndefined();
    });
});
describe('vertical-rl physical geometry', () => {
    it('uses upper/lower panels and mirrors binding margins without reversing flow', () => {
        const a = resolveVerticalGrid({ ...input, direction: 'vertical', outerEdge: 'left' }, 2, 6);
        const b = resolveVerticalGrid({ ...input, direction: 'vertical', outerEdge: 'right' }, 2, 6);
        if (!a.ok || !b.ok)
            throw Error('Missing vertical geometry');
        expect(a.grid.body).toHaveLength(2);
        expect(a.grid.content.x).toBe(input.margins.o);
        expect(b.grid.content.x).toBe(input.margins.i);
        expect(a.grid.body[0].width).toBeCloseTo(130);
        expect(a.grid.body[0].height).toBeCloseTo(94.5);
        expect(a.grid.body[1].y - a.grid.body[0].y - a.grid.body[0].height).toBeCloseTo(6);
        expect(a.grid.body.map(p => p.y)).toEqual(b.grid.body.map(p => p.y));
        expect(resolveVerticalGrid({ ...input, direction: 'vertical', minBodyWidthMm: 100 }, 2, 6)).toEqual({ ok: false, reason: 'insufficient-body-width' });
    });
});
