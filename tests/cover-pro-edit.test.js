import { jsx as _jsx } from "react/jsx-runtime";
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { bookOf, createProject, parseProject } from '../src/core/project';
import { MasterCover } from '../src/cover/engine';
import { cleanEdit, elemLabel, parseCoverEdits } from '../src/cover/engine/edits';
import { cleanCustom } from '../src/ui/customMasters';
describe('Cover-08 逐元素調整資料', () => {
    it('清理調整值：夾在範圍內、去掉預設值與無效值', () => {
        expect(cleanEdit({ dx: 500, dy: -0.004, size: 100, color: '#ABCDEF', font: 'kai', hidden: 'yes' })).toEqual({ dx: 200, color: '#abcdef', font: 'kai' });
        expect(cleanEdit({ size: 10 })).toEqual({ size: 40 });
        expect(cleanEdit({ color: 'red', font: 'comic' })).toBeUndefined();
        expect(cleanEdit(null)).toBeUndefined();
    });
    it('館藏圖庫換畫：只收正整數編號，上傳圖片優先', () => {
        expect(cleanEdit({ met: 45780 })).toEqual({ met: 45780 });
        expect(cleanEdit({ met: -3 })).toBeUndefined();
        expect(cleanEdit({ met: '45780' })).toBeUndefined();
        expect(cleanEdit({ met: 45780, src: { url: 'data:image/png;base64,AAAA', w: 10, h: 10 } })).toEqual({ src: { url: 'data:image/png;base64,AAAA', w: 10, h: 10 } });
    });
    it('讀檔只留新母版與正確的元素鍵', () => {
        expect(parseCoverEdits({
            'pcm-d-chuangjing': { 'front.title': { dx: 3 }, 'side.title': { dx: 1 }, 'back.abstract': { size: 100 } },
            classic: { 'front.title': { dx: 3 } },
            'pcm-e-sejie': 'x',
        })).toEqual({ 'pcm-d-chuangjing': { 'front.title': { dx: 3 } } });
        // A–E 版式母版的 ID 帶兩段（pcm-a-yedu）
        expect(parseCoverEdits({ 'pcm-a-yedu': { 'front.title': { dx: 5 } } })).toEqual({ 'pcm-a-yedu': { 'front.title': { dx: 5 } } });
        expect(parseCoverEdits({})).toBeUndefined();
        const p = createProject('sample', 'pcm-d-chuangjing');
        const raw = JSON.parse(JSON.stringify(p));
        raw.style.coverEdits = { 'pcm-d-chuangjing': { 'front.title': { dy: 4, hidden: true } } };
        raw.style.coverNoArt = true;
        const back = parseProject(JSON.stringify(raw));
        expect(bookOf(back).style.coverEdits).toEqual({ 'pcm-d-chuangjing': { 'front.title': { dy: 4, hidden: true } } });
        expect(bookOf(back).style.coverNoArt).toBe(true);
    });
    it('每個可編輯元素都帶固定 ID 與對應書稿欄位', () => {
        const html = renderToStaticMarkup(_jsx(MasterCover, { book: bookOf(createProject('sample', 'pcm-d-chuangjing')), palette: "book" }));
        for (const [el, field] of [['front.title1', 'titleLine1'], ['front.subtitle', 'subtitle'], ['front.pinyin', 'pinyin'], ['back.abstract', 'abstract'], ['back.isbn', 'isbn'], ['spine.publisher', 'publisher'], ['frontFlap.intro', 'intro'], ['backFlap.bios', 'authors']])
            expect(html, el).toContain(`data-el="${el}" data-field="${field}"`);
        expect(elemLabel('front.title')).toBe('封面・主書名');
    });
    it('編輯器裡的新母版標出可調整元素並套用調整，樣張庫不受影響', () => {
        const book = bookOf(createProject('sample', 'pcm-d-chuangjing'));
        const plain = renderToStaticMarkup(_jsx(MasterCover, { book: book, palette: "book" }));
        expect(plain).toContain('data-el="front.title"');
        expect(plain).not.toContain('data-el="front.title" data-field="titleLine1" data-hidden');
        book.style.coverEdits = { 'pcm-d-chuangjing': { 'front.title': { dx: 5, dy: -2, color: '#123456', hidden: true } } };
        const html = renderToStaticMarkup(_jsx(MasterCover, { book: book, palette: "book" }));
        const tag = html.match(/<[^>]*data-el="front\.title"[^>]*>/)[0];
        expect(tag).toContain('data-hidden');
        expect(tag).toContain('translate:5mm -2mm');
        expect(tag).toContain('#123456');
        book.style.coverNoArt = true;
        expect(renderToStaticMarkup(_jsx(MasterCover, { book: book, palette: "book" })).length).toBeLessThan(html.length);
    });
    it('幾何圖形（色階色條、書系色塊）可逐個調整大小、顏色與隱藏', () => {
        const book = bookOf(createProject('sample', 'pcm-e-sejie'));
        const plain = renderToStaticMarkup(_jsx(MasterCover, { book: book, palette: "book" }));
        expect(plain).toContain('data-el="front.shape1"');
        expect(plain).toContain('data-el="front.shape2"');
        book.style.coverEdits = { 'pcm-e-sejie': { 'front.shape1': { size: 50, color: '#123456' }, 'front.shape2': { hidden: true } } };
        const html = renderToStaticMarkup(_jsx(MasterCover, { book: book, palette: "book" }));
        const tag = (k) => html.match(new RegExp(`<[^>]*data-el="front\\.${k}"[^>]*>`))[0];
        expect(tag('shape1')).toContain('background:#123456');
        expect(tag('shape1')).not.toBe(plain.match(/<[^>]*data-el="front\.shape1"[^>]*>/)[0]);
        expect(tag('shape2')).toContain('data-hidden');
        expect(elemLabel('front.shape1')).toBe('封面・圖形一');
        expect(renderToStaticMarkup(_jsx(MasterCover, { book: bookOf(createProject('sample', 'pcm-e-sejie')), palette: "book" }))).toContain('data-el="front.shape6"');
        expect(renderToStaticMarkup(_jsx(MasterCover, { book: bookOf(createProject('sample', 'pcm-b-wenku')), palette: "book" }))).toContain('data-el="front.seriesMark"');
    });
    it('文衡也走母版引擎：封面、書脊、封底與勒口元素都可逐個調整', () => {
        const book = bookOf(createProject('sample', 'classic'));
        const plain = renderToStaticMarkup(_jsx(MasterCover, { book: book, palette: "book" }));
        for (const k of ['front.title1', 'front.title2', 'front.connector', 'front.authors', 'front.publisher', 'spine.spineTitle', 'spine.publisher', 'back.abstract', 'back.isbn', 'frontFlap.intro', 'backFlap.bios'])
            expect(plain, k).toContain(`data-el="${k}"`);
        expect(plain).toContain('psg-jacket tpl-classic');
        book.style.coverEdits = { 'pcm-wenheng': { 'front.title1': { dx: 5, color: '#123456' }, 'spine.publisher': { hidden: true } } };
        const html = renderToStaticMarkup(_jsx(MasterCover, { book: book, palette: "book" }));
        const tag = html.match(/<[^>]*data-el="front\.title1"[^>]*>/)[0];
        expect(tag).toMatch(/translate:\d+(\.\d+)?px 0px/);
        expect(tag).toContain('#123456');
        expect(html.match(/<[^>]*data-el="spine\.publisher"[^>]*>/)[0]).toContain('data-hidden');
    });
    it('自訂母版只收啟用中的新母版與有效配色', () => {
        const pal = { paper: '#ffffff', ink: '#111111', text: '#222222', accent: '#aa0000', band: '#cccccc', price: '#333333' };
        const c = cleanCustom({ name: '  我的題簽  ', base: 'pcm-c-tiqian', palette: pal, edits: { 'front.title': { dx: 2 }, 'x.y': { dx: 1 }, 'back.isbn': {} }, noArt: true });
        expect(c).toMatchObject({ name: '我的題簽', base: 'pcm-c-tiqian', edits: { 'front.title': { dx: 2 } }, noArt: true });
        // 以退役母版存的自訂款換成對應新款
        expect(cleanCustom({ name: 'a', base: 'pcm-moyun', palette: pal })?.base).toBe('pcm-d-chuangjing');
        expect(cleanCustom({ name: 'a', base: 'pcm-wenheng', palette: pal })).toBeNull();
        expect(cleanCustom({ name: 'a', base: 'grid', palette: pal })?.base).toBe('pcm-e-zibiao');
        expect(cleanCustom({ name: 'a', base: 'pcm-c-tiqian', palette: { ...pal, ink: 'black' } })).toBeNull();
    });
});
