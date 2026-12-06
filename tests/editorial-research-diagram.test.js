import { describe, expect, it } from 'vitest';
import { parseResearchDiagram, diagramSVG, diagramText } from '../src/interior/researchDiagram';
import { parseChapter } from '../src/interior/markdown';
import { prepareChapter, collectAnchors } from '../src/interior/engine';
import { createChapter, layoutFor } from '../src/core/interior';
const lines = ['node | X | 1 | 1 | 解釋變量', 'node | M | 2 | 1 | 中介變量', 'node | Y | 3 | 1 | 結果變量', 'edge | X | M | H1：待檢驗', 'edge | M | Y | H2：待檢驗'];
describe('author-controlled research diagrams', () => {
    it('preserves explicit node and edge identities and escapes XML', () => {
        const graph = parseResearchDiagram(lines);
        expect(graph.nodes).toHaveLength(3);
        expect(graph.edges.map(e => [e.from, e.to])).toEqual([['X', 'M'], ['M', 'Y']]);
        expect(diagramText(graph).join(' ')).toContain('H2：待檢驗');
        const svg = diagramSVG(graph);
        expect(svg).toContain('xmlns="http://www.w3.org/2000/svg"');
        expect(svg).toContain('中介變量');
        const escaped = parseResearchDiagram(['node | A | 1 | 1 | <X&Y>', 'node | B | 2 | 1 | Y', 'edge | A | B | test']);
        expect(diagramSVG(escaped)).toContain('&lt;X&amp;Y&gt;');
    });
    it('rejects duplicate positions, unknown nodes and edges crossing unrelated boxes', () => {
        expect(parseResearchDiagram([...lines, 'node | Q | 1 | 1 | duplicate'])).toBeUndefined();
        expect(parseResearchDiagram([...lines, 'edge | X | Z | unknown'])).toBeUndefined();
        expect(parseResearchDiagram([...lines, 'edge | X | Y | obstructed'])).toBeUndefined();
    });
    it('uses ordinary figure numbering and preserves malformed source', () => {
        const md = '# Test\n\n::: model-diagram Model {#model:one}\n' + lines.join('\n') + '\n:::';
        const raw = createChapter(md, 0, 'body'), layout = layoutFor('psg-wenheng', 'tc');
        const b = prepareChapter(raw, 1, layout, []).blocks.find(b => b.type === 'diagram');
        expect(b?.id).toBe('model:one');
        expect(collectAnchors([raw], new Map([[raw.id, 1]]), layout).has('model:one')).toBe(true);
        const bad = parseChapter('# Test\n\n::: 研究路徑圖\nnode | X | 1 | 1 | X\nedge | X | Z | INVALID\n:::');
        expect(bad.blocks.some(b => b.type === 'diagram')).toBe(false);
        expect(JSON.stringify(bad.blocks)).toContain('INVALID');
    });
});
