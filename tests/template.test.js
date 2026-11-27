import { jsx as _jsx } from "react/jsx-runtime";
import { render } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { bookOf, createProject, createVolume, DEFAULT_SPEC } from '../src/core/project';
import { Jacket } from '../src/template/Jacket';
import { Sheet } from '../src/template/Sheet';
import { pageRules } from '../src/template/output';
import { TEMPLATES, toRoman, VOLUME_MARKS } from '../src/template/templates';
describe('jacket template', () => {
    it('renders every panel and the project text', () => {
        const p = createProject('sample');
        const { container } = render(_jsx(Jacket, { book: bookOf(p) }));
        expect([...container.querySelectorAll('[data-panel]')].map((e) => e.getAttribute('data-panel'))).toEqual([
            'backFlap', 'back', 'spine', 'front', 'frontFlap',
        ]);
        expect(container.querySelector('.line1')?.textContent).toBe('中国发展战略');
        expect(container.querySelector('.circ')?.textContent).toBe('与');
        expect(container.querySelectorAll('.bio-list li')).toHaveLength(5);
        expect(container.querySelectorAll('.bars rect').length).toBeGreaterThan(25);
        expect(container.querySelector('.vol')).toBeNull();
    });
    it('omits flaps for paperback and the barcode for an invalid ISBN', () => {
        const p = createProject('sample');
        p.volumes[0].spec.binding = 'paperback';
        p.volumes[0].isbn = '123';
        const { container } = render(_jsx(Jacket, { book: bookOf(p) }));
        expect(container.querySelector('.flap')).toBeNull();
        expect(container.querySelector('.bars')).toBeNull();
    });
    it('shows the volume label on the cover and spine', () => {
        const p = createProject('sample');
        p.volumes[0].label = '上册';
        p.volumes.push(createVolume(DEFAULT_SPEC, '下册'));
        const { container } = render(_jsx(Jacket, { book: bookOf(p, 1) }));
        expect(container.querySelector('.vol')?.textContent).toBe('下册');
        expect(container.querySelector('.s-vol')?.textContent).toBe('下册');
    });
    it('renders all 20 templates and the watermark wherever it is switched on', () => {
        const p = createProject('sample');
        p.style.wm.show = false;
        for (const t of TEMPLATES) {
            p.style.template = t.id;
            const { container, unmount } = render(_jsx(Jacket, { book: bookOf(p) }));
            const root = container.querySelector('.psg-jacket');
            expect(root.classList.contains(`tpl-${t.id}`)).toBe(true);
            expect(!!container.querySelector('.wm')).toBe(false);
            unmount();
        }
        p.style.template = 'night';
        p.style.wm = { show: true, position: 'center', strength: 200, size: 80 };
        const wm = render(_jsx(Jacket, { book: bookOf(p) })).container.querySelector('.wm');
        expect(wm.dataset.pos).toBe('center');
        expect(wm.style.fontSize).toBe('69px');
        expect(Number(wm.style.opacity)).toBeCloseTo(0.124, 3);
    });
    it('offers at least 10 volume mark styles that render on cover and spine', () => {
        expect(VOLUME_MARKS.length).toBeGreaterThanOrEqual(10);
        expect(new Set(VOLUME_MARKS.map((m) => m.id)).size).toBe(VOLUME_MARKS.length);
        const p = createProject('sample');
        p.volumes[0].label = '上册';
        p.volumes.push(createVolume(DEFAULT_SPEC, '下册'));
        for (const m of VOLUME_MARKS) {
            p.style.volumeMark = m.id;
            const { container, unmount } = render(_jsx(Jacket, { book: bookOf(p, 1) }));
            const front = container.querySelector(m.placement === 'edge' ? '.vol-edge' : '.vol');
            expect(front?.textContent).toContain('下册');
            expect(container.querySelector('.s-vol')?.textContent).toContain('下册');
            expect(container.querySelector('.psg-jacket')?.getAttribute('data-vol')).toBe(m.id);
            unmount();
        }
        p.style.volumeMark = 'numeral';
        expect(render(_jsx(Jacket, { book: bookOf(p, 1) })).container.querySelector('.vol .vol-num')?.textContent).toBe('02');
        expect(toRoman(4)).toBe('IV');
        expect(toRoman(24)).toBe('XXIV');
    });
    it('only draws proof marks on the proof sheet', () => {
        const b = bookOf(createProject('sample'));
        expect(render(_jsx(Sheet, { book: b, mode: "print" })).container.querySelector('.psg-proof')).toBeNull();
        expect(render(_jsx(Sheet, { book: b, mode: "proof" })).container.querySelector('.psg-proof')).not.toBeNull();
    });
    it('gives each volume a named page at its exact sheet size', () => {
        const p = createProject('sample');
        expect(pageRules(p, 'print', [0])).toBe('@page vol0{size:534mm 246mm;margin:0}');
        p.volumes.push(createVolume({ ...DEFAULT_SPEC, spine: 20 }));
        expect(pageRules(p, 'proof', [0, 1])).toBe('@page vol0{size:554mm 266mm;margin:0}\n@page vol1{size:546mm 266mm;margin:0}');
    });
});
