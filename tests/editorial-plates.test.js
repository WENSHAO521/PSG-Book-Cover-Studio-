import { describe, expect, it } from 'vitest';
import { parseChapter, runsText } from '../src/interior/markdown';
import { blockHTML, blockNoteIds } from '../src/interior/render';
import { prepareChapter, collectAnchors } from '../src/interior/engine';
import { createChapter, layoutFor } from '../src/core/interior';
describe('paired editorial plates', () => {
    const md = '# Test\n\n::: 藝術圖版 作品 {#art:a}\n![替代文字](art.jpg "作者圖說")\n| 權利 | 未確認[^a] |\n| 尺寸 | |\n:::\n\n[^a]: 作者提供。';
    it('preserves source, caption, anchor, fields and their note references', () => {
        const raw = createChapter(md, 0, 'body'), layout = layoutFor('psg-wenheng', 'tc');
        const b = prepareChapter(raw, 1, layout, []).blocks.find(b => b.type === 'figure');
        if (!b || b.type !== 'figure')
            throw Error('Missing plate');
        expect(b.record?.kind).toBe('artwork');
        expect(b.src).toBe('art.jpg');
        expect(b.alt).toBe('替代文字');
        expect(runsText(b.caption)).toContain('作者圖說');
        expect(b.id).toBe('art:a');
        expect(blockNoteIds(b)).toEqual(['a']);
        expect(runsText(b.record.rows[1][1])).toBe('');
        const html = blockHTML(b, { images: [], script: 'tc', en: false, label: () => '1', vertical: false });
        expect(html).toContain('ip-plate-artwork');
        expect(html).toContain('id="art:a"');
        expect(html).toContain('<dt>');
        expect(html).toContain('未確認');
        expect(html).toContain('is-missing');
        expect(collectAnchors([raw], new Map([[raw.id, 1]]), layout).has('art:a')).toBe(true);
    });
    it('recognizes facsimile records and retains all malformed rows', () => {
        const p = parseChapter('# Test\n\n::: facsimile-plate Source\n![Image](source.jpg)\n| Version | A |\n:::\n\n::: 史料圖版\n![Image](bad.jpg)\n| A | B | EXTRA |\n:::');
        const b = p.blocks.find(b => b.type === 'figure');
        expect(b?.record?.kind).toBe('facsimile');
        expect(JSON.stringify(p.blocks)).toContain('EXTRA');
        expect(JSON.stringify(p.blocks)).toContain('bad.jpg');
    });
});
