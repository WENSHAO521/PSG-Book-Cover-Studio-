import { describe, expect, it } from 'vitest';
import { parseChapter, runsText } from '../src/interior/markdown';
import { blockHTML, blockNoteIds } from '../src/interior/render';
import { prepareChapter, collectAnchors } from '../src/interior/engine';
import { createChapter, layoutFor } from '../src/core/interior';
describe('structured scholarly tables', () => {
    const md = '# 校樣\n\n::: 政策矩陣 政策分析 {#policy:a}\n| 問題 | 工具 | 執行 | 評估 |\n| --- | --- | --- | --- |\n| A | B | C | D[^a] |\n| E | F | G | H |\n:::\n\n[^a]: 證據。';
    it('retains semantic table identity, author labels, source order and ordinary table references', () => {
        const raw = createChapter(md, 0, 'body'), layout = layoutFor('psg-wenheng', 'tc');
        const prepared = prepareChapter(raw, 1, layout, []);
        const b = prepared.blocks.find(b => b.type === 'table');
        if (!b || b.type !== 'table')
            throw Error('Missing matrix');
        expect(b.structured).toBe('policy-matrix');
        expect(b.rows.map(row => runsText(row[0]))).toEqual(['A', 'E']);
        expect(b.head?.map(runsText)).toEqual(['問題', '工具', '執行', '評估']);
        expect(blockNoteIds(b, 0, 1)).toEqual(['a']);
        const ctx = { images: [], script: 'tc', en: false, label: () => '1', vertical: false };
        const first = blockHTML(b, ctx, 0, 1, false, true);
        const next = blockHTML(b, ctx, 1, 2, true, false);
        expect(first).toContain('id="policy:a"');
        expect(first).toContain('scope="col"');
        expect(first).toContain('scope="row"');
        expect(next).toContain('<thead>');
        expect(next).not.toContain('id="policy:a"');
        expect(collectAnchors([raw], new Map([[raw.id, 1]]), layout).has('policy:a')).toBe(true);
    });
    it('recognizes chronology and variant schemas without sorting or fabricating data', () => {
        const p = parseChapter('# Test\n\n::: timeline Chronology\n| Date | Event | Source |\n| --- | --- | --- |\n| 2000 | Later | B |\n| 1900 | Earlier | A |\n:::\n\n::: 異文表 版本\n| 位置 | 甲本 | 乙本 | 校記 |\n| --- | --- | --- | --- |\n| 卷一 | 治 | 理 | 未定 |\n:::');
        const tables = p.blocks.filter(b => b.type === 'table');
        expect(tables.map(t => t.structured)).toEqual(['timeline', 'variants']);
        expect(tables[0].rows.map(r => runsText(r[0]))).toEqual(['2000', '1900']);
        expect(runsText(tables[1].rows[0][3])).toBe('未定');
    });
    it('preserves extra cells of malformed structured tables as visible text', () => {
        const p = parseChapter('# Test\n\n::: timeline\n| Date | Event | Source |\n| --- | --- | --- |\n| A | B | C | EXTRA |\n:::\n\nAfter.');
        expect(p.blocks.some(b => b.type === 'table')).toBe(false);
        expect(p.blocks.filter(b => b.type === 'para').map(b => runsText(b.runs)).join(' ')).toContain('EXTRA');
    });
});
describe('research paths and bibliographic records', () => {
    it('preserves authored hypotheses, unknown metadata, and provenance notes', () => {
        const p = parseChapter('# Test\n\n::: 研究模型 路徑 {#model:a}\n| 假設 | 解釋變量 | 結果變量 | 方向 |\n| --- | --- | --- | --- |\n| H2 | M | Y | 待檢驗 |\n| H1 | X | M | 正向 |\n:::\n\n::: artwork-record Object\n| Field | Value |\n| --- | --- |\n| Rights | Unknown |\n| Dimensions | |\n:::\n\n::: 版本资料 版本記錄\n| 欄目 | 記錄 | 依據 |\n| --- | --- | --- |\n| 來源 | 甲本 | 待考 |\n:::');
        const tables = p.blocks.filter(b => b.type === 'table');
        expect(tables.map(t => t.structured)).toEqual(['research-model', 'artwork-record', 'edition-record']);
        expect(tables[0].rows.map(row => runsText(row[0]))).toEqual(['H2', 'H1']);
        expect(tables[0].id).toBe('model:a');
        expect(runsText(tables[1].rows[0][1])).toBe('Unknown');
        expect(runsText(tables[1].rows[1][1])).toBe('');
        expect(runsText(tables[2].rows[0][2])).toBe('待考');
    });
    it('retains invalid metadata rows without silently removing fields', () => {
        const p = parseChapter('# Test\n\n::: 作品資料\n| 項目 | 內容 |\n| --- | --- |\n| A | B | EXTRA |\n:::');
        expect(p.blocks.some(b => b.type === 'table')).toBe(false);
        expect(p.blocks.filter(b => b.type === 'para').map(b => runsText(b.runs)).join(' ')).toContain('EXTRA');
    });
});
