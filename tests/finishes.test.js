import { describe, expect, it } from 'vitest';
import { createProject, parseProject, serializeProject } from '../src/core/project';
import { plateCss, usedProcesses } from '../src/template/finishes';
import { fileTitle } from '../src/template/output';
describe('special finishes', () => {
    it('lists the processes in use and builds plate CSS that keeps only the finished elements', () => {
        const p = createProject('sample');
        p.style.finishes = { title: ['gold', 'emboss'], spineTitle: ['gold'], image: ['uv'] };
        expect(usedProcesses(p.style)).toEqual(['gold', 'uv', 'emboss']);
        const css = plateCss(p.style, 'gold');
        expect(css).toContain('.psg-sheet[data-plate] .face .title');
        expect(css).toContain('.psg-sheet[data-plate] .spine .s-title');
        expect(css).not.toContain('cover-img');
        expect(css).toContain('brightness(0)');
        expect(plateCss(p.style, 'dieline')).not.toContain('brightness');
    });
    it('keeps finishes through save and load and names plate files', () => {
        const p = createProject('sample');
        p.style.finishes = { title: ['silver'], author: ['bogus'] };
        const back = parseProject(serializeProject(p));
        expect(back.style.finishes).toEqual({ title: ['silver'] });
        expect(fileTitle(back, 'print', [0], undefined, 'silver')).toContain('_Foil_Silver_');
        expect(fileTitle(back, 'proof', [0], undefined, 'dieline')).toContain('_Dieline_');
    });
});
