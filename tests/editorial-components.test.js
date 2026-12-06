import { describe, expect, it } from 'vitest';
import { parseChapter, runsText, boxOpen } from '../src/interior/markdown';
import { blockHTML, blockNoteIds } from '../src/interior/render';
import { collectAnchors, prepareChapter, resolveRefs } from '../src/interior/engine';
import { createChapter, layoutFor } from '../src/core/interior';
describe('semantic editorial components', () => {
    it('recognizes seven new component families and their localized aliases', () => {
        const names = [['政策摘要', 'policy-brief'], ['法条', 'legal-provision'], ['判例', 'judgment'], ['史料', 'historical-source'], ['校勘记', 'apparatus'], ['學習目標', 'learning-objective'], ['作品著錄', 'catalogue-entry']];
        for (const [name, kind] of names) {
            expect(boxOpen('::: ' + name)?.kind).toBe(kind);
            expect(boxOpen('::: {.' + kind + '}')?.kind).toBe(kind);
        }
    });
    it('numbers aliases by semantic family and resolves stable cross-references', () => {
        const md = '# 校樣\n\n::: 假設 第一項 {#h:a}\n第一項內容。\n:::\n\n::: 研究假設 第二項 {#h:b}\n第二項內容。\n:::\n\n::: 作品著錄 第一件 {#art:a}\n材料、尺寸。\n:::\n\n參見 [@h:b]。';
        const layout = layoutFor('psg-wenheng', 'tc');
        const chapter = createChapter(md, 0, 'body');
        const numbers = new Map([[chapter.id, 2]]);
        const anchors = collectAnchors([chapter], numbers, layout);
        expect(anchors.get('h:a')).toBe('假設 2.1');
        expect(anchors.get('h:b')).toBe('研究假設 2.2');
        expect(anchors.get('art:a')).toBe('作品著錄 2.1');
        expect(resolveRefs(md, anchors)).toContain('參見 研究假設 2.2');
        const parsed = prepareChapter(chapter, 2, layout, []);
        const first = parsed.blocks.find(b => b.type === 'para' && b.id === 'h:a');
        if (!first || first.type !== 'para')
            throw Error('Missing anchored block');
        expect(runsText(first.box?.title ?? [])).toBe('第一項');
    });
    it('includes title notes only on the initial fragment, and retains headings for list items', () => {
        const md = '# Test\n\n::: 學習目標 目標[^a] {#goal}\n- 認識制度分析。\n:::\n\n[^a]: 標題注釋。';
        const parsed = parseChapter(md);
        const first = parsed.blocks.find(b => b.type === 'para' && b.box?.first);
        if (!first || first.type !== 'para')
            throw Error('Missing objectives');
        expect(blockNoteIds(first)).toEqual(['a']);
        expect(blockNoteIds(first, 1, 2)).toEqual([]);
        const c = prepareChapter(createChapter(md, 0, 'body'), 1, layoutFor('psg-yanxiu', 'tc'), []);
        const b = c.blocks.find(b => b.type === 'para' && b.box?.first);
        if (!b)
            throw Error('Missing prepared block');
        const html = blockHTML(b, { images: [], script: 'tc', en: false, label: () => '1', vertical: false });
        expect(html).toContain('id="goal"');
        expect(html).toContain('ip-box-l');
        expect(html).toContain('ip-mk');
        expect(html).toContain('ip-fnref');
    });
});
