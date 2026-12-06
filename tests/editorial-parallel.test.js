import { describe, expect, it } from 'vitest';
import { parseChapter, runsText } from '../src/interior/markdown';
import { blockNoteIds } from '../src/interior/render';
describe('explicit parallel text', () => {
    it('keeps original and translated runs separate and preserves footnote references', () => {
        const chapter = parseChapter('# Test\n\n::: parallel\nOriginal text.[^a]\n::: translation\n譯文內容。\n:::\n\nAfter.\n\n[^a]: Note.');
        const pair = chapter.blocks.find(b => b.type === 'parallel');
        if (!pair || pair.type !== 'parallel')
            throw new Error('Missing parallel pair');
        expect(runsText(pair.left)).toContain('Original text.');
        expect(runsText(pair.right)).toContain('譯文內容');
        expect(blockNoteIds(pair)).toEqual(['a']);
        expect(chapter.notes.has('a')).toBe(true);
    });
    it('does not consume incomplete source content', () => {
        const chapter = parseChapter('# Test\n\n::: parallel\nOriginal remains.\n\nAfter remains.');
        const prose = chapter.blocks.filter(b => b.type === 'para').map(b => runsText(b.runs)).join(' ');
        expect(chapter.blocks.some(b => b.type === 'parallel')).toBe(false);
        expect(prose).toContain('Original remains.');
        expect(prose).toContain('After remains.');
    });
});
