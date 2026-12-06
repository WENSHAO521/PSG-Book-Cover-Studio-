import { describe, expect, it } from 'vitest';
import { layoutFor } from '../src/core/interior';
import { makeLabeler } from '../src/interior/engine';
import { boxOpen, parseChapter } from '../src/interior/markdown';
import { blockHTML } from '../src/interior/render';
describe('學術區塊', () => {
    it('辨識中文名稱、英文類名與標題', () => {
        expect(boxOpen('::: 定理 中值定理')).toEqual({ kind: 'theorem', word: '定理', title: '中值定理' });
        expect(boxOpen('::: 政策案例：深圳前海')).toEqual({ kind: 'case', word: '政策案例', title: '深圳前海' });
        expect(boxOpen('::: {.hypothesis} H1')).toEqual({ kind: 'hypothesis', word: '', title: 'H1' });
        expect(boxOpen('::: 本章小結')).toMatchObject({ kind: 'summary', word: '本章小結' });
        expect(boxOpen('::: right')).toBeNull();
        expect(boxOpen('::: 定理型的說法')).toBeNull();
        expect(boxOpen(':::')).toBeNull();
    });
    it('區塊裡每段帶著區塊資訊，首段有標題、末段標記結束；區塊外不受影響', () => {
        const p = parseChapter('# 章\n\n前文。\n\n::: 定理 標題\n第一段。\n\n第二段。\n:::\n\n後文。');
        const paras = p.blocks.filter((b) => b.type === 'para');
        expect(paras.map((b) => (b.type === 'para' ? b.box?.kind ?? '' : ''))).toEqual(['', 'theorem', 'theorem', '']);
        const [, a, b] = paras;
        expect(a.box).toMatchObject({ first: true, word: '定理' });
        expect(a.box.title?.map((r) => r.t).join('')).toBe('標題');
        expect(b.box).toMatchObject({ last: true });
        expect(b.box.first).toBeUndefined();
    });
    it('定理、定義等依章編號，案例只印名稱；名稱分開計數', () => {
        const l = layoutFor('classic', 'tc');
        const label = makeLabeler('body', 2, l);
        const blocks = parseChapter('# 章\n\n::: 定理\n甲\n:::\n\n::: 定義\n乙\n:::\n\n::: 定理\n丙\n:::\n\n::: 案例\n丁\n:::\n\n::: {.proof}\n戊\n:::').blocks.map(label);
        expect(blocks.map((b) => (b.type === 'para' ? b.box?.label : ''))).toEqual(['定理 2.1', '定義 2.1', '定理 2.2', '案例', '證明']);
        const sc = makeLabeler('body', 0, layoutFor('classic', 'sc'));
        const [d] = parseChapter('# 章\n\n::: {.definition}\n甲\n:::').blocks.map(sc);
        expect(d.type === 'para' && d.box?.label).toBe('定义 1');
    });
    it('輸出的段落帶區塊類名；跨頁接續的部分不重複印名稱', () => {
        const [b] = parseChapter('# 章\n\n::: 定理 T\n內容文字\n:::').blocks.map(makeLabeler('body', 1, layoutFor('classic', 'tc')));
        const ctx = { images: [], script: 'tc', en: false, vertical: false };
        const whole = blockHTML(b, ctx);
        expect(whole).toContain('ip-box ip-box-theorem is-box-first is-box-last');
        expect(whole).toContain('<span class="ip-box-l">定理 1.1</span>');
        const rest = blockHTML(b, ctx, 2, undefined, true);
        expect(rest).not.toContain('ip-box-l');
        expect(rest).not.toContain('is-box-first');
    });
});
