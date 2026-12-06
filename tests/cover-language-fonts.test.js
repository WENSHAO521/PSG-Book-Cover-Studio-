import { jsx as _jsx } from "react/jsx-runtime";
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { MasterCover } from '../src/cover/engine';
import { sampleBook } from '../src/cover/masters/content';
import { coverFontVars } from '../src/cover/masters/kit';
const first = (stack) => stack.split(',').map((s) => s.trim().replace(/'/g, ''));
describe('封面字體跟著書籍語言', () => {
    it('日文、韓文書：漢字用該語言字形的字族排在中文前面', () => {
        const ja = coverFontVars({ language: 'ja', script: 'tc' });
        expect(first(ja['--cm-serif']).slice(0, 2)).toEqual(['QJ Latin Serif', 'Noto Serif JP']);
        expect(first(ja['--cm-sans'])[1]).toBe('Noto Sans JP');
        const ko = coverFontVars({ language: 'ko', script: 'tc' });
        expect(first(ko['--cm-serif'])[1]).toBe('Noto Serif KR');
    });
    it('西文書：正文選的西文字族整個排在最前面', () => {
        const en = coverFontVars({ language: 'en', script: 'tc', fontFaces: { serifLatin: 'EB Garamond' } });
        expect(first(en['--cm-serif'])[0]).toBe('EB Garamond');
        expect(first(coverFontVars({ language: 'fr', script: 'tc' })['--cm-sans'])[0]).toBe('Noto Sans');
    });
    it('中文書另選西文字體：西文字母用該字體的西文切片', () => {
        const zh = coverFontVars({ language: 'zh-Hant', script: 'tc', fontFaces: { serifLatin: 'Source Serif 4' } });
        expect(first(zh['--cm-serif']).slice(0, 2)).toEqual(['QJ Latin Source Serif 4', 'Noto Serif TC']);
    });
    it('版式母版與文衡都套用書籍語言的字族與 lang', () => {
        for (const id of ['pcm-f-tiba', 'pcm-a-sujian', 'pcm-wenheng']) {
            const book = { ...sampleBook({ masterId: id, preset: 'std', part: 'jacket' }), lang: { language: 'ja' } };
            const html = renderToStaticMarkup(_jsx(MasterCover, { book: book, palette: "book" }));
            expect(html, id).toContain('lang="ja"');
            expect(html, id).toMatch(/Noto Serif JP/);
        }
        const zh = renderToStaticMarkup(_jsx(MasterCover, { book: sampleBook({ masterId: 'pcm-a-sujian', preset: 'std', part: 'jacket' }), palette: "book" }));
        expect(zh).not.toMatch(/--cm-serif:'QJ Latin Serif', 'Noto Serif JP'/);
    });
});
