import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import { checkTextFonts, parseUnicodeRange } from '../src/core/fonts';
import { WATERMARKS } from '../src/core/project';
import { isLatinText, WORLD_SANS, WORLD_SERIF } from '../src/core/worldFonts';
const read = (f) => readFileSync(resolve(process.cwd(), f), 'utf8');
const fontsCss = read('src/styles/fonts.css');
const html = read('index.html');
const pkg = (family) => family.toLowerCase().replace(/\s+/g, '-');
describe('self-hosted fonts', () => {
    it('loads every font from the site itself, not Google Fonts', () => {
        expect(html).not.toMatch(/fonts\.(googleapis|gstatic)\.com/);
    });
    it('bundles every watermark font at the weight the cover uses', () => {
        for (const w of WATERMARKS) {
            if (!w.family)
                continue;
            expect(fontsCss).toContain(`@fontsource/${pkg(w.family)}/${w.weight}.css`);
        }
    });
    it('bundles the cover and interface families', () => {
        const css = ['src/template/jacket.css', 'src/styles/tokens.css'].map(read).join('\n');
        for (const family of ['Noto Sans SC', 'Noto Sans TC', 'Noto Serif TC', 'Noto Serif SC', 'Noto Serif', 'IBM Plex Mono']) {
            expect(css).toContain(`"${family}"`);
            expect(fontsCss).toContain(`@fontsource/${pkg(family)}/`);
        }
    });
});
describe('font loading check', () => {
    const face = (family, weight, unicodeRange, status) => ({ family, weight, style: 'normal', unicodeRange, status });
    const run = (faces, families, weight, text) => {
        const report = { notLoaded: new Set(), uncovered: new Set() };
        checkTextFonts(faces, families, weight, 'normal', text, report);
        return report;
    };
    it('parses unicode ranges', () => {
        expect(parseUnicodeRange('U+0020, U+4E00-4E7F, U+30??')).toEqual([[0x20, 0x20], [0x4e00, 0x4e7f], [0x3000, 0x30ff]]);
    });
    it('passes when one of two overlapping slices is loaded', () => {
        const faces = [face('Noto Sans SC', '500', 'U+0030-0039', 'loaded'), face('Noto Sans SC', '500', 'U+0030-0039, U+4E00', 'unloaded')];
        expect(run(faces, ['Noto Sans SC'], 500, '128 0').notLoaded.size).toBe(0);
        expect([...run(faces, ['Noto Sans SC'], 500, '一').notLoaded]).toEqual(['Noto Sans SC']);
    });
    it('follows the stack to the family that has the glyph and reports uncovered characters', () => {
        const faces = [face('Noto Sans SC', '400', 'U+4E00-9FFF', 'loaded'), face('Noto Sans KR', '400', 'U+AC00-D7AF', 'unloaded')];
        const r = run(faces, ['Noto Sans SC', 'Noto Sans KR'], 400, '中한ก');
        expect([...r.notLoaded]).toEqual(['Noto Sans KR']);
        expect([...r.uncovered]).toEqual(['ก']);
    });
    it('uses the nearest weight and skips fonts that are not web fonts', () => {
        const faces = [face('Long Cang', '400', '', 'loaded')];
        expect(run(faces, ['Long Cang'], 500, '中').notLoaded.size).toBe(0);
        expect(run(faces, ['serif'], 400, '中').uncovered.size).toBe(0);
    });
    it('bundles a font for each extra script', () => {
        for (const pkg of ['noto-sans-jp', 'noto-sans-kr', 'noto-sans-arabic', 'noto-sans-thai', 'noto-serif-tibetan', 'noto-sans-mongolian']) {
            expect(fontsCss).toContain(`@fontsource/${pkg}/`);
        }
    });
});
describe('world scripts', () => {
    it('bundles every family in the shared world stacks', () => {
        for (const family of new Set([...WORLD_SANS, ...WORLD_SERIF]))
            expect(fontsCss).toContain(`@fontsource/${pkg(family)}/`);
    });
    it('keeps jacket.css in step with the shared world stacks', () => {
        const css = read('src/template/jacket.css');
        expect(css).toContain(`--psg-world-sans: ${WORLD_SANS.map((f) => `"${f}"`).join(', ')};`);
        expect(css).toContain(`--psg-world-serif: ${WORLD_SERIF.map((f) => `"${f}"`).join(', ')};`);
    });
    it('gives the Latin-only families Greek, Cyrillic and Vietnamese', () => {
        for (const sub of ['greek', 'cyrillic', 'vietnamese']) {
            expect(fontsCss).toContain(`noto-serif-${sub}-400-normal.woff2`);
            expect(fontsCss).toContain(`noto-sans-${sub}-400-normal.woff2`);
        }
    });
    it('tells Latin paragraphs from Chinese ones', () => {
        expect(isLatinText('Panorama Scholarly Group Limited is an independent publisher')).toBe(true);
        expect(isLatinText('Publishing House')).toBe(true);
        expect(isLatinText('全景學術集團（Panorama Scholarly Group Limited）是一家')).toBe(false);
        expect(isLatinText('出版機構')).toBe(false);
        expect(isLatinText('ISBN')).toBe(true);
        expect(isLatinText('12')).toBe(false);
    });
});
