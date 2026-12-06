import { describe, expect, it } from 'vitest';
import { chapterTitle, createChapter, defaultInterior, layoutFor } from '../src/core/interior';
import { parseChapter } from '../src/interior/markdown';
import { applyStyle, PRESETS, setStyleProp } from '../src/interior/styles';
import { tocStyleOf } from '../src/interior/styles/toc';
const book = () => {
    const it = defaultInterior('tc');
    it.layout = layoutFor('psg-cn-gb', 'tc');
    it.chapters = [createChapter('# 第一章 方法\n\n正文', 0, 'body')];
    return it;
};
describe('目錄樣式與雙語標題', () => {
    it('12 款目錄樣式都已登錄', () => {
        expect(PRESETS.filter((p) => p.kind === 'toc').map((p) => p.id)).toEqual(Array.from({ length: 12 }, (_, i) => `TOC-${String(i + 1).padStart(2, '0')}`));
    });
    it('標題後的 {= 副語言標題} 與 {#錨點} 可任意先後，不進章名', () => {
        for (const md of ['# 轉化鏈分析 {= The Delivery Chain} {#ch1}', '# 轉化鏈分析 {#ch1} {= The Delivery Chain}']) {
            const p = parseChapter(md + '\n\n## 問題 {= The Question}\n\n正文');
            expect(p.titleText).toBe('轉化鏈分析');
            expect(p.titleId).toBe('ch1');
            expect(p.titleAlt).toBe('The Delivery Chain');
            expect(p.blocks.find((b) => b.type === 'heading')).toMatchObject({ alt: 'The Question' });
            expect(chapterTitle(md)).toBe('轉化鏈分析');
        }
    });
    it('沒有設定時目錄不加任何 class（與以前相同）', () => {
        expect(tocStyleOf(book(), 'volume')).toEqual({ entry: '', head: '', cols: 1, bilingual: false });
    });
    it('總目錄與分冊目錄可以各自設定', () => {
        const it = book();
        applyStyle(it, { level: 'book' }, 'toc', 'TOC-02');
        applyStyle(it, { level: 'pageType', id: 'setToc' }, 'toc', 'TOC-07');
        expect(tocStyleOf(it, 'volume').entry).toContain('es-TOC-02');
        expect(tocStyleOf(it, 'volume').entry).toContain('toc-leader-line');
        const set = tocStyleOf(it, 'set');
        expect(set.entry).toContain('es-TOC-07');
        expect(set.cols).toBe(2);
    });
    it('沿用母版設計時也可以只改引導線或開雙語', () => {
        const it = book();
        setStyleProp(it, { level: 'book' }, 'toc', 'leader', { m: 'set', v: 'none' });
        setStyleProp(it, { level: 'book' }, 'toc', 'bilingual', { m: 'set', v: true });
        const st = tocStyleOf(it, 'volume');
        expect(st.entry).toBe('toc-leader-none');
        expect(st.bilingual).toBe(true);
    });
    it('直排書不套用目錄樣式，也不排雙欄', () => {
        const it = book();
        it.layout.direction = 'vertical';
        applyStyle(it, { level: 'book' }, 'toc', 'TOC-07');
        expect(tocStyleOf(it, 'volume')).toMatchObject({ head: '', cols: 1 });
    });
});
