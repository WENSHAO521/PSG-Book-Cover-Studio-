import { describe, expect, it } from 'vitest';
import { createChapter, defaultInterior, layoutFor } from '../src/core/interior';
import { prepareChapter } from '../src/interior/engine';
import { applyStyle, renderLayout } from '../src/interior/styles';
import { styleSampleHTML, layoutWithPreset } from '../src/interior/styles/thumb';
const book = () => {
    const it = defaultInterior('tc');
    it.layout = layoutFor('psg-cn-gb', 'tc');
    it.chapters = [createChapter('# 第一編 總論', 0, 'body'), createChapter('# 方法\n\n## 問題\n\n正文', 0, 'body'), createChapter('# 結果\n\n正文', 0, 'body')];
    return it;
};
const prep = (it, i) => prepareChapter(it.chapters[i], i, renderLayout(it), []);
describe('樣式落到排版', () => {
    it('沒選過樣式的書：章首、編首、標題都不加樣式 class（外觀與以前相同）', () => {
        const it = book();
        for (const i of [0, 1, 2])
            expect(prep(it, i).es ?? {}).toEqual({});
    });
    it('單章換章首：只有那一章帶樣式與自己的章首設定', () => {
        const it = book();
        applyStyle(it, { level: 'chapter', id: it.chapters[1].id }, 'chapter', 'CH-05');
        expect(prep(it, 1).es?.head).toContain('es-CH-05');
        expect(prep(it, 1).es?.chapterStyle?.kind).toBe('left');
        expect(prep(it, 2).es?.head).toBeUndefined();
        expect(it.layout.chapterStyle).toBeUndefined();
    });
    it('全書選了編首樣式（含舊版有對應的款）就落成元素 class', () => {
        const it = book();
        applyStyle(it, { level: 'book' }, 'part', 'PART-05');
        expect(it.layout.partStyle).toBe('number');
        expect(prep(it, 0).es?.head).toBe('es-part es-PART-05');
    });
    it('節標題、次級標題 class 進到標題 HTML', () => {
        const it = book();
        applyStyle(it, { level: 'book' }, 'section', 'SEC-03');
        applyStyle(it, { level: 'book' }, 'subhead', 'SUB-02');
        expect(prep(it, 1).es).toMatchObject({ section: 'es-sec es-SEC-03', subhead: 'es-sub es-SUB-02' });
    });
    it('縮圖用真的引擎排出示範頁，不改動原書稿', () => {
        const it = book();
        const before = JSON.stringify(it);
        for (const [kind, id, cls] of [['chapter', 'CH-10', 'es-CH-10'], ['part', 'PART-06', 'es-PART-06'], ['section', 'SEC-04', 'es-SEC-04'], ['subhead', 'SUB-04', 'es-SUB-04']]) {
            const html = styleSampleHTML(layoutWithPreset(it, kind, id), kind);
            expect(html, id).toContain(cls);
            expect(html).toContain('ip-page');
        }
        expect(JSON.stringify(it)).toBe(before);
    });
    it('直排書不套用新樣式（改用母版直排設計並提出警告）', () => {
        const it = book();
        it.layout.direction = 'vertical';
        applyStyle(it, { level: 'book' }, 'section', 'SEC-03');
        expect(prep(it, 1).es?.section).toBeUndefined();
    });
});
describe('Phase 4：書前書後頁與全書層樣式', () => {
    it('書前頁套特殊頁面樣式；通用章首已套到書前書後時不加', () => {
        const it = book();
        it.chapters.push(createChapter('# 序言\n\n正文', 0, 'front'));
        applyStyle(it, { level: 'book' }, 'matter', 'FM-03');
        expect(prep(it, 3).es?.head).toContain('es-fm es-FM-03');
        expect(prep(it, 1).es?.head).toBeUndefined();
        // 版式在程式裡是不可變更新（renderLayout 依物件快取），這裡也換新物件
        it.layout = { ...it.layout, chapterStyle: { ...(it.layout.chapterStyle ?? { kind: 'center', align: 'center', top: 30, rule: true, dedicated: false, imageSize: 40, opacity: 100, fit: 'cover' }), matter: true } };
        expect(prep(it, 3).es?.head ?? '').not.toContain('es-fm');
    });
    it('頁眉頁腳、引文、強調、表格樣式加在書本根節點', async () => {
        const { bookClass } = await import('../src/interior/engine');
        const it = book();
        applyStyle(it, { level: 'book' }, 'running', 'RUN-03');
        applyStyle(it, { level: 'book' }, 'object', 'OBJ-02');
        const cls = bookClass(renderLayout(it));
        expect(cls).toContain('es-running-RUN-03');
        expect(cls).toContain('es-object-OBJ-02');
    });
});
