import { describe, expect, it } from 'vitest';
import { createChapter, defaultInterior, layoutFor } from '../src/core/interior';
import { stylePreflight } from '../src/interior/check';
import { applyStyle, renderLayout, setStyleProp } from '../src/interior/styles';
const book = (md = ['# 第一章\n\n正文', '# 第二章\n\n正文']) => {
    const it = defaultInterior('tc');
    it.layout = layoutFor('psg-cn-gb', 'tc');
    it.chapters = md.map((m, i) => createChapter(m, i, 'body'));
    return it;
};
const small = { width: 128, height: 188 };
const large = { width: 210, height: 285 };
const ids = (it, size = large) => stylePreflight(renderLayout(it), it.chapters, size).map((f) => f.id);
describe('樣式交印前檢查', () => {
    it('沒有樣式設定時不報任何問題（舊書不受影響）', () => {
        expect(ids(book(), small)).toEqual([]);
    });
    it('雙欄目錄：小開本報太窄，大開本不報；直排書另外提示', () => {
        const it = book();
        setStyleProp(it, { level: 'book' }, 'toc', 'columns', { m: 'set', v: '2' });
        expect(ids(it, small)).toContain('toc-cols-narrow-volume');
        expect(ids(it, large)).not.toContain('toc-cols-narrow-volume');
        it.layout = { ...it.layout, direction: 'vertical' };
        expect(ids(it, large)).toContain('toc-cols-vertical-volume');
    });
    it('雙語目錄：沒有副語言標題時提醒；有標題但沒設副語言時提醒；都有就不報', () => {
        const it = book();
        setStyleProp(it, { level: 'book' }, 'toc', 'bilingual', { m: 'set', v: true });
        expect(ids(it)).toContain('toc-bilingual-empty');
        const it2 = book(['# 轉化鏈 {= The Delivery Chain}\n\n正文']);
        setStyleProp(it2, { level: 'book' }, 'toc', 'bilingual', { m: 'set', v: true });
        expect(ids(it2)).toEqual(['toc-bilingual-lang2']);
        it2.layout = { ...it2.layout, language2: 'en' };
        expect(ids(it2)).toEqual([]);
    });
    it('只設在某一冊或只設在總目錄的目錄選項也會檢查', () => {
        const it = book();
        setStyleProp(it, { level: 'volume', id: 'v2' }, 'toc', 'columns', { m: 'set', v: '2' });
        expect(ids(it, small)).toContain('toc-cols-narrow-volume');
        const it2 = book();
        setStyleProp(it2, { level: 'pageType', id: 'setToc' }, 'toc', 'bilingual', { m: 'set', v: true });
        expect(ids(it2)).toContain('toc-bilingual-empty');
    });
    it('自訂章號格式沒有數字代號時提醒', () => {
        const it = book();
        setStyleProp(it, { level: 'book' }, 'numbering', 'format', { m: 'set', v: 'custom' });
        setStyleProp(it, { level: 'book' }, 'numbering', 'pattern', { m: 'set', v: '講' });
        expect(ids(it).some((x) => x.startsWith('num-pattern'))).toBe(true);
        setStyleProp(it, { level: 'book' }, 'numbering', 'pattern', { m: 'set', v: '第{cn}講' });
        expect(ids(it).some((x) => x.startsWith('num-pattern'))).toBe(false);
    });
    it('只有全書一層的樣式設在單章時提醒', () => {
        const it = book();
        applyStyle(it, { level: 'chapter', id: it.chapters[0].id }, 'running', 'RUN-03');
        expect(ids(it)).toContain('style-book-only');
    });
});
