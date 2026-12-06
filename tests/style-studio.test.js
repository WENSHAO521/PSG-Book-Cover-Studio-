import { describe, expect, it } from 'vitest';
import { createChapter, defaultInterior, layoutFor } from '../src/core/interior';
import { bookClass } from '../src/interior/engine';
import { applyStyle, createCustomStyle, deleteCustomStyle, exportCustomStyles, importCustomStyles, markRecent, renameCustomStyle, renderLayout, resolveSlot, saveAsCustomStyle, setStyleProp, styleReferences, toggleFavorite, } from '../src/interior/styles';
import { tocStyleOf } from '../src/interior/styles/toc';
const book = () => {
    const it = defaultInterior('tc');
    it.layout = layoutFor('psg-cn-gb', 'tc');
    it.chapters = [createChapter('# 第一章\n\n正文', 0, 'body'), createChapter('# 第二章\n\n正文', 1, 'body')];
    return it;
};
describe('樣式工作室：另存、改名、收藏', () => {
    it('另存目錄樣式：底樣式＋改過的屬性存進自訂樣式，該範圍改用它，外觀不變', () => {
        const it0 = book();
        applyStyle(it0, { level: 'book' }, 'toc', 'TOC-02');
        setStyleProp(it0, { level: 'book' }, 'toc', 'leader', { m: 'set', v: 'none' });
        setStyleProp(it0, { level: 'book' }, 'toc', 'bilingual', { m: 'set', v: true });
        const before = tocStyleOf(it0, 'volume');
        const c = saveAsCustomStyle(it0, { level: 'book' }, 'toc', '我的細界');
        expect(c).toMatchObject({ kind: 'toc', base: 'TOC-02', name: '我的細界' });
        expect(c.props).toMatchObject({ leader: 'none', bilingual: true });
        expect(it0.styles?.book?.toc).toEqual({ preset: c.id });
        expect(tocStyleOf(it0, 'volume')).toEqual(before);
        expect(styleReferences(it0.styles, c.id)).toEqual(['全書・目錄']);
    });
    it('從自訂樣式再另存：底樣式沿用原來的內建樣式', () => {
        const it0 = book();
        const a = createCustomStyle(it0, 'section', 'SEC-03', 'A');
        applyStyle(it0, { level: 'chapter', id: it0.chapters[0].id }, 'section', a.id);
        const b = saveAsCustomStyle(it0, { level: 'chapter', id: it0.chapters[0].id }, 'section', 'B');
        expect(b.base).toBe('SEC-03');
        expect(resolveSlot(it0, 'section', { chapterId: it0.chapters[0].id }).preset).toBe(b.id);
    });
    it('沿用母版設計時沒有東西可另存', () => {
        const it0 = book();
        expect(saveAsCustomStyle(it0, { level: 'book' }, 'section', 'x')).toBeUndefined();
        expect(it0.styles).toBeUndefined();
    });
    it('改名不接受空白；收藏可來回切換；最近使用最多 12 款且不重複', () => {
        const it0 = book();
        const c = createCustomStyle(it0, 'part', 'PART-02', '舊名');
        expect(renameCustomStyle(it0, c.id, '  ')).toBe(false);
        expect(renameCustomStyle(it0, c.id, '新名')).toBe(true);
        expect(it0.styles.custom[0].name).toBe('新名');
        toggleFavorite(it0, c.id);
        expect(it0.styles.favorites).toEqual([c.id]);
        toggleFavorite(it0, c.id);
        expect(it0.styles.favorites).toBeUndefined();
        for (let i = 1; i <= 14; i++)
            markRecent(it0, `CH-${String(i).padStart(2, '0')}`);
        markRecent(it0, 'CH-14');
        expect(it0.styles.recent).toHaveLength(12);
        expect(it0.styles.recent[0]).toBe('CH-14');
        expect(new Set(it0.styles.recent).size).toBe(12);
    });
    it('全書層的自訂頁眉頁腳、表格樣式：根節點 class 用底樣式的外觀', () => {
        const it0 = book();
        const run = createCustomStyle(it0, 'running', 'RUN-03', '我的書眉');
        const obj = createCustomStyle(it0, 'object', 'OBJ-02', '我的表格');
        applyStyle(it0, { level: 'book' }, 'running', run.id);
        applyStyle(it0, { level: 'book' }, 'object', obj.id);
        const cls = bookClass(renderLayout(it0)).split(' ');
        expect(cls).toContain('es-running-RUN-03');
        expect(cls).toContain('es-object-OBJ-02');
        expect(cls.some((c) => c.includes('custom-'))).toBe(false);
    });
    it('匯出、匯入、刪除一輪：另一本書可以直接使用，用完可刪', () => {
        const a = book();
        applyStyle(a, { level: 'book' }, 'chapter', 'CH-05');
        const c = saveAsCustomStyle(a, { level: 'book' }, 'chapter', '經界・本社');
        const b = book();
        const { added, errors } = importCustomStyles(b, exportCustomStyles(a.styles.custom));
        expect(errors).toEqual([]);
        expect(added.map((x) => x.name)).toEqual(['經界・本社']);
        applyStyle(b, { level: 'book' }, 'chapter', added[0].id);
        expect(resolveSlot(b, 'chapter').preset).toBe(added[0].id);
        expect(deleteCustomStyle(a, c.id)).toMatchObject({ ok: false });
    });
});
