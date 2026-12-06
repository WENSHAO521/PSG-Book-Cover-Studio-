import { describe, expect, it } from 'vitest';
import { defaultInterior, layoutFor, parseInterior } from '../src/core/interior';
import { bookLang, bookVars, fontStack, isEnglishLayout, prepareChapter } from '../src/interior/engine';
import { createChapter } from '../src/core/interior';
import { applyBookLanguage, BOOK_LANGUAGES, bookLanguage, TERMS } from '../src/interior/language';
import { chapterLabel } from '../src/interior/render';
import { FONT_FACES, parseFontFaces } from '../src/interior/fontFaces';
describe('書籍語言', () => {
    it('舊書稿沒有語言設定：依字形視為簡體或繁體中文，排版結果不變', () => {
        const tc = layoutFor('psg-cn-gb', 'tc');
        expect(bookLanguage(tc)).toBe('zh-Hant');
        expect(bookLang(tc)).toBe('zh-Hant');
        expect(bookLang(layoutFor('psg-cn-gb', 'sc'))).toBe('zh-Hans');
        expect(isEnglishLayout(tc)).toBe(false);
        // 中文章號、圖表字樣與舊版完全相同
        expect(chapterLabel(3, 'cn', TERMS['zh-Hant'])).toBe(chapterLabel(3, 'cn'));
        expect(chapterLabel(3, 'arabic', TERMS['zh-Hans'])).toBe(chapterLabel(3, 'arabic'));
        expect(fontStack('serif', tc)[0]).toBe('QJ Latin Serif');
        expect(fontStack('serif', tc).slice(1, 3)).toEqual(['Noto Serif TC', 'Noto Serif SC']);
    });
    it('七種語言都有完整的固定用語', () => {
        for (const { id } of BOOK_LANGUAGES) {
            const t = TERMS[id];
            for (const k of ['toc', 'setToc', 'lof', 'lot', 'index', 'figure', 'table', 'continued'])
                expect(t[k], `${id}.${k}`).toBeTruthy();
            expect(t.chapter(2, 'cn', '二')).toBeTruthy();
        }
        expect(chapterLabel(2, 'cn', TERMS.ko)).toBe('제2장');
        expect(chapterLabel(2, 'arabic', TERMS.ja)).toBe('第2章');
        expect(chapterLabel(2, 'cn', TERMS.en)).toBe('Chapter 2');
        expect(chapterLabel(2, 'arabic', TERMS.de)).toBe('Kapitel 2');
        expect(chapterLabel(2, 'en', TERMS.fr)).toBe('Chapitre 2');
    });
    it('西文書走西文路徑：西文字族在前、頁面 lang 用該語言（斷行與連字號）', () => {
        for (const lang of ['en', 'de', 'fr']) {
            const l = { ...layoutFor('psg-uk-penguin', 'sc'), language: lang };
            expect(isEnglishLayout(l)).toBe(true);
            expect(bookLang(l)).toBe(lang);
            expect(fontStack('serif', l)[0]).toBe('Noto Serif');
        }
        const ko = { ...layoutFor('psg-kr-essay', 'tc'), language: 'ko' };
        expect(isEnglishLayout(ko)).toBe(false);
        expect(bookLang(ko)).toBe('ko');
        expect(fontStack('serif', ko)[1]).toBe('Noto Serif KR');
        expect(fontStack('sans', { ...ko, language: 'ja' })[1]).toBe('Noto Sans JP');
    });
    it('章號與圖表字樣依語言', () => {
        const md = '# 研究方法\n\n正文。\n\n![](a.png "說明")\n\n| a | b |\n| - | - |\n| 1 | 2 |\n\n: 表說明';
        const de = prepareChapter(createChapter(md, 0, 'body'), 4, { ...layoutFor('psg-ch-swiss', 'sc'), language: 'de' }, []);
        expect(de.label).toBe('Kapitel 4');
        const ko = prepareChapter(createChapter(md, 0, 'body'), 4, { ...layoutFor('psg-kr-essay', 'sc'), language: 'ko' }, []);
        expect(ko.label).toBe('제4장');
        expect(JSON.stringify(ko.blocks)).toContain('표 4-1');
    });
    it('換語言：只替換仍是預設字樣的標題，使用者改過的保留；中文同步字形', () => {
        const it0 = defaultInterior('tc');
        it0.front.setTocTitle = '全套書目';
        applyBookLanguage(it0, 'en');
        expect(it0.front.tocTitle).toBe('Contents');
        expect(it0.front.setTocTitle).toBe('全套書目');
        expect(it0.index.title).toBe('Index');
        expect(it0.layout.script).toBe('tc');
        applyBookLanguage(it0, 'zh-Hans');
        expect(it0.front.tocTitle).toBe('目录');
        expect(it0.layout.script).toBe('sc');
        applyBookLanguage(it0, 'ko');
        expect(it0.front.tocTitle).toBe('차례');
    });
    it('讀檔保留語言與字體，丟掉不認得的值', () => {
        const raw = { layout: { template: 'psg-uk-penguin', language: 'de', language2: 'de', fontFaces: { serif: 'Comic Sans', serifLatin: 'EB Garamond', sans: 'Noto Sans KR', sansLatin: 'Noto Sans TC' } }, chapters: [] };
        const it0 = parseInterior(raw, 'sc', 1);
        expect(it0.layout.language).toBe('de');
        expect(it0.layout.language2).toBeUndefined();
        expect(it0.layout.fontFaces).toEqual({ serifLatin: 'EB Garamond', sans: 'Noto Sans KR' });
        expect(parseInterior({ layout: { language: 'xx' }, chapters: [] }, 'sc', 1).layout.language).toBeUndefined();
    });
});
describe('字體選擇', () => {
    it('選定的字族排在該角色最前面；中文書的西文用限定西文的版本，全形標點仍歸中文字族', () => {
        const l = { ...layoutFor('psg-cn-gb', 'tc'), fontFaces: { serif: 'LXGW WenKai TC', serifLatin: 'EB Garamond', sans: 'Noto Sans KR' } };
        expect(fontStack('serif', l).slice(0, 2)).toEqual(['QJ Latin EB Garamond', 'LXGW WenKai TC']);
        expect(fontStack('serif', l)).toContain('EB Garamond');
        expect(fontStack('sans', l)[1]).toBe('Noto Sans KR');
        expect(bookVars(l, { width: 148, height: 210 })['--f-body']).toContain('"QJ Latin EB Garamond"');
    });
    it('只列已內建的開源字型，字檔與西文限定版本都在 fonts.css', async () => {
        const { readFileSync } = await import('node:fs');
        const css = readFileSync('src/styles/fonts.css', 'utf8');
        const { libraryFontByFamily } = await import('../src/core/fontLibrary');
        for (const f of FONT_FACES) {
            // 字體庫第一批新增的字體用到才載入（src/fonts/library、src/fonts/chuanming），不在 fonts.css
            const lib = libraryFontByFamily(f.family);
            const sheet = lib.load === 'lazy' ? readFileSync(lib.id === 'iming' ? 'src/fonts/chuanming/chuanming.css' : `src/fonts/library/${lib.id}.css`, 'utf8') : css;
            if (lib.load === 'lazy')
                expect(sheet, f.family).toContain(`font-family: '${f.family}'`);
            else
                expect(css, f.family).toContain(`@fontsource/${f.family.toLowerCase().replace(/\s+/g, '-')}/`);
            if (f.group === 'latin' && !f.family.startsWith('Noto'))
                expect(sheet).toContain(`'QJ Latin ${f.family}'`);
        }
        expect(parseFontFaces({ serif: 'Arial' })).toBeUndefined();
    });
});
