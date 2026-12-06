import { describe, expect, it } from 'vitest';
import { geometry, PRINT_SCALE, PX_PER_MM, suggestedSpine } from '../src/core/geometry';
import { ean13Modules, humanReadable, validateIsbn } from '../src/core/isbn';
import { checkContent } from '../src/core/preflight';
import { bookOf, createProject, createVolume, DEFAULT_SPEC, parseProject, ProjectFileError, serializeProject, volumeName } from '../src/core/project';
import { TEMPLATES } from '../src/template/templates';
describe('geometry', () => {
    it('matches the original jacket sizes in all three modes', () => {
        expect(geometry(DEFAULT_SPEC, 'print').page).toEqual({ width: 534, height: 246 });
        expect(geometry(DEFAULT_SPEC, 'proof').page).toEqual({ width: 554, height: 266 });
        expect(geometry(DEFAULT_SPEC, 'digital').page).toEqual({ width: 528, height: 240 });
        expect(geometry(DEFAULT_SPEC).trim).toEqual({ width: 528, height: 240 });
    });
    it('lays out panels left to right and drops flaps for paperback', () => {
        const g = geometry({ ...DEFAULT_SPEC, frontFlap: 60, backFlap: 55 });
        expect(g.panels.map((p) => [p.key, p.x, p.width])).toEqual([
            ['backFlap', 0, 55], ['back', 55, 170], ['spine', 225, 28], ['front', 253, 170], ['frontFlap', 423, 60],
        ]);
        const pb = geometry({ ...DEFAULT_SPEC, binding: 'paperback' });
        expect(pb.panels.map((p) => p.key)).toEqual(['back', 'spine', 'front']);
        expect(pb.page.width).toBe(374);
    });
    it('scales the 593 px design canvas to physical millimetres', () => {
        expect(PX_PER_MM * 240).toBeCloseTo(593, 6);
        expect(PRINT_SCALE).toBeCloseTo(1.529657, 5);
    });
    it('estimates spine thickness from pages and paper', () => {
        expect(suggestedSpine({ pages: 400, paperThickness: 0.1, bindingAllowance: 1 })).toBe(21);
        expect(suggestedSpine({ pages: 0, paperThickness: 0.1, bindingAllowance: 1 })).toBeNull();
    });
});
describe('spine calculator', () => {
    it('only offers an automatic spine inside the supported range', async () => {
        const { autoSpineValue, PAPERS } = await import('../src/core/geometry');
        expect(autoSpineValue({ pages: 400, paperThickness: 0.1, bindingAllowance: 1 })).toBe(21);
        expect(autoSpineValue({ pages: 16, paperThickness: 0.1, bindingAllowance: 1 })).toBeNull();
        expect(autoSpineValue({ pages: 5000, paperThickness: 0.13, bindingAllowance: 1 })).toBeNull();
        expect(PAPERS.length).toBeGreaterThanOrEqual(6);
    });
    it('keeps the auto-spine switch through save and load', () => {
        const p = createProject('blank');
        p.volumes[0].spec.autoSpine = true;
        expect(parseProject(serializeProject(p)).volumes[0].spec.autoSpine).toBe(true);
    });
});
describe('isbn', () => {
    it('validates ISBN-13 structure and check digit', () => {
        expect(validateIsbn('978-7-01-026815-6').status).toBe('valid');
        expect(validateIsbn('979-1-2345-6789-6').status).toBe('valid');
        expect(validateIsbn('9787010268157')).toMatchObject({ status: 'checksum', expected: 6 });
        expect(validateIsbn('4006381333931').status).toBe('format');
        expect(validateIsbn('  ').status).toBe('empty');
    });
    it('encodes EAN-13 with 11/7 module quiet zones (113 modules)', () => {
        const m = ean13Modules('9787010268156');
        expect(m).toHaveLength(113);
        expect(m.slice(0, 11).every((x) => !x.bar)).toBe(true);
        expect(m.slice(-7).every((x) => !x.bar)).toBe(true);
        expect(m.slice(11, 14).map((x) => x.bar)).toEqual([true, false, true]);
        expect(m.filter((x) => x.guard)).toHaveLength(11);
        expect(humanReadable('9787010268156')).toBe('9 787010 268156 ＞');
    });
});
describe('project files', () => {
    it('round-trips through the .psg.json format', () => {
        const p = createProject('sample');
        const back = parseProject(serializeProject(p));
        expect(back).toEqual(p);
    });
    it('rejects foreign files and repairs invalid fields', () => {
        expect(() => parseProject('not json')).toThrow(ProjectFileError);
        expect(() => parseProject('{"hello":1}')).toThrow(ProjectFileError);
        const p = createProject('blank');
        const raw = JSON.parse(serializeProject(p));
        raw.project.volumes[0].spec.spine = -5;
        raw.project.style.palette.ink = 'red; background:url(x)';
        raw.project.style.watermark = 'comic-sans';
        raw.project.style.template = 'no-such-template';
        raw.project.style.volumeMark = 'sparkles';
        const fixed = parseProject(raw);
        expect(fixed.volumes[0].spec.spine).toBe(DEFAULT_SPEC.spine);
        expect(fixed.style.palette.ink).toBe('#33251E');
        expect(fixed.style.watermark).toBe('longcang');
        expect(fixed.style.template).toBe('classic');
        expect(fixed.style.volumeMark).toBe('text');
        expect(fixed.style.wm).toEqual({ show: true, position: 'auto', strength: 100, size: 100 });
    });
    it('keeps watermark settings, clamps them, and maps the old "none" font to hidden', () => {
        const p = createProject('sample', 'pcm-b-wenku');
        expect(p.style.wm.show).toBe(false);
        p.style.wm = { show: true, position: 'bottom', strength: 999, size: 120 };
        const back = parseProject(serializeProject(p));
        expect(back.style.wm).toEqual({ show: true, position: 'bottom', strength: 100, size: 120 });
        const raw = JSON.parse(serializeProject(createProject('sample')));
        raw.project.style.watermark = 'none';
        delete raw.project.style.wm;
        const old = parseProject(raw);
        expect(old.style.wm.show).toBe(false);
        expect(old.style.watermark).toBe('longcang');
    });
    it('migrates schema 1 files into a single volume', () => {
        const p = createProject('sample');
        const { volumes, ...rest } = p;
        const v1 = { ...rest, schema: 1, spec: { ...volumes[0].spec, spine: 31 }, content: { ...p.content, isbn: volumes[0].isbn, price: volumes[0].price }, style: { watermark: 'zhimang', palette: { ink: '#112233', accent: '#445566', band: '#778899', price: '#AA0000' } } };
        const m = parseProject({ app: 'psg-book-cover-studio', schema: 1, project: v1 });
        expect(m.schema).toBe(2);
        expect(m.volumes).toHaveLength(1);
        expect(m.volumes[0]).toMatchObject({ isbn: '978-7-01-026815-6', price: '定价 128.00 元', label: '' });
        expect(m.volumes[0].spec.spine).toBe(31);
        expect(m.style).toMatchObject({ template: 'classic', watermark: 'zhimang' });
        expect(m.style.palette.ink).toBe('#112233');
        expect(m.style.palette.paper).toBe('#FFFFFF');
    });
    it('gives imported copies a new id when asked', () => {
        const p = createProject('sample');
        expect(parseProject(serializeProject(p), { keepId: false }).id).not.toBe(p.id);
    });
});
describe('preflight', () => {
    it('passes the original sample', () => {
        const f = checkContent(createProject('sample'), 'print');
        expect(f.filter((x) => x.severity === 'error')).toEqual([]);
    });
    it('flags a wrong check digit, thin bleed and a spine that disagrees with the page count', () => {
        const p = createProject('sample');
        p.volumes[0].isbn = '9787010268157';
        p.volumes[0].spec.bleed = 1;
        p.volumes[0].spec.pages = 600;
        const f = checkContent(p, 'print');
        expect(f.find((x) => x.id === 'isbn')?.severity).toBe('error');
        expect(f.find((x) => x.id === 'bleed')?.severity).toBe('warning');
        expect(f.find((x) => x.id === 'spine-calc')?.severity).toBe('warning');
        expect(checkContent(p, 'digital').some((x) => x.id === 'bleed')).toBe(false);
    });
    it('requires a title', () => {
        const f = checkContent(createProject('blank'), 'print');
        expect(f.find((x) => x.id === 'title')?.severity).toBe('error');
    });
});
describe('volumes', () => {
    it('shares text and style but keeps ISBN, price and spec per volume', () => {
        const p = createProject('sample');
        p.volumes.push({ ...createVolume({ ...DEFAULT_SPEC, spine: 18 }, '下册'), isbn: '978-7-01-026816-3' });
        p.volumes[0].label = '上册';
        const b = bookOf(p, 1);
        expect(b).toMatchObject({ isbn: '978-7-01-026816-3', volumeLabel: '下册', volumeIndex: 1, volumeCount: 2 });
        expect(b.spec.spine).toBe(18);
        expect(b.content).toBe(p.content);
        expect(bookOf(p, 9).volumeIndex).toBe(1);
        expect(volumeName(p, 0)).toBe('上册');
    });
    it('names unlabelled volumes and flags duplicate ISBNs and missing labels', () => {
        const p = createProject('sample');
        p.volumes.push({ ...createVolume(), isbn: p.volumes[0].isbn });
        expect(volumeName(p, 1)).toBe('第 2 冊');
        const f = checkContent(p, 'print', 1);
        expect(f.find((x) => x.id === 'isbn-dup')?.severity).toBe('error');
        expect(f.find((x) => x.id === 'vol-label')?.severity).toBe('warning');
    });
    it('round-trips multi-volume projects', () => {
        const p = createProject('blank');
        p.volumes.push(createVolume(DEFAULT_SPEC, '第二卷'));
        expect(parseProject(serializeProject(p))).toEqual(p);
    });
});
describe('templates', () => {
    it('keeps only the 文衡 (classic) template with a complete palette', () => {
        expect(TEMPLATES).toHaveLength(1);
        for (const t of TEMPLATES) {
            expect(Object.values(t.palette).every((c) => /^#[0-9A-F]{6}$/i.test(c))).toBe(true);
        }
        expect(TEMPLATES[0].id).toBe('classic');
    });
    it('switches palette with the template', () => {
        const p = createProject('sample', 'classic');
        expect(p.style.template).toBe('classic');
        expect(p.style.palette).toEqual(TEMPLATES[0].palette);
        // 已刪除的舊模板 ID 讀檔時換成 A–E 新款，配色一併換成新款預設色
        const raw = JSON.parse(serializeProject(p));
        raw.project.style.template = 'night';
        expect(parseProject(raw).style.template).toBe('pcm-a-yedu');
    });
});
describe('font names', () => {
    it('names each font in its own script', async () => {
        const { fontName, WATERMARKS } = await import('../src/core/project');
        expect(WATERMARKS.map((w) => w.label)).toEqual(['龙藏体', '志莽行书', '刘建毛草', '霞鶩文楷', '思源宋体', '不用水印']);
        expect(fontName('Noto Serif TC')).toBe('思源宋體');
        expect(fontName('Noto Sans SC')).toBe('思源黑体');
        expect(fontName('IBM Plex Mono')).toBe('IBM Plex Mono');
    });
});
