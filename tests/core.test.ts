import { describe, expect, it } from 'vitest';
import { geometry, PRINT_SCALE, PX_PER_MM, suggestedSpine } from '../src/core/geometry';
import { ean13Modules, humanReadable, validateIsbn } from '../src/core/isbn';
import { checkContent } from '../src/core/preflight';
import { createProject, DEFAULT_SPEC, parseProject, ProjectFileError, serializeProject } from '../src/core/project';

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

describe('isbn', () => {
  it('validates ISBN-13 structure and check digit', () => {
    expect(validateIsbn('978-7-01-026815-6').status).toBe('valid');
    expect(validateIsbn('979-1-2345-6789-6').status).toBe('valid');
    expect(validateIsbn('9787010268157')).toMatchObject({ status: 'checksum', expected: 6 });
    expect(validateIsbn('4006381333931').status).toBe('format');
    expect(validateIsbn('  ').status).toBe('empty');
  });
  it('encodes EAN-13 with 11/7 module quiet zones (113 modules)', () => {
    const m = ean13Modules('9787010268156')!;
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
    raw.project.spec.spine = -5;
    raw.project.style.palette.ink = 'red; background:url(x)';
    raw.project.style.watermark = 'comic-sans';
    const fixed = parseProject(raw);
    expect(fixed.spec.spine).toBe(DEFAULT_SPEC.spine);
    expect(fixed.style.palette.ink).toBe('#33251E');
    expect(fixed.style.watermark).toBe('longcang');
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
    p.content.isbn = '9787010268157';
    p.spec.bleed = 1;
    p.spec.pages = 600;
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

describe('font names', () => {
  it('names each font in its own script', async () => {
    const { fontName, WATERMARKS } = await import('../src/core/project');
    expect(WATERMARKS.map((w) => w.label)).toEqual(['龙藏体', '志莽行书', '刘建毛草', '霞鶩文楷', '思源宋体', '不用水印']);
    expect(fontName('Noto Serif TC')).toBe('思源宋體');
    expect(fontName('Noto Sans SC')).toBe('思源黑体');
    expect(fontName('IBM Plex Mono')).toBe('IBM Plex Mono');
  });
});
