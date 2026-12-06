import { describe, expect, it } from 'vitest';
import { createChapter, defaultInterior, layoutFor, parseInterior, splitMarkdown } from '../src/core/interior';
import { isPartIntroTitle, chapterRole } from '../src/core/structure';
import { prepareChapter } from '../src/interior/engine';
import { chaptersInParts, tocEntryAtoms } from '../src/interior/compose';
import { chapterNumbers, setTocGroups } from '../src/interior/useTypeset';
import { createProject } from '../src/core/project';
describe('Contents 3 semantic hierarchy', () => {
    it('recognizes both scripts and the author title without numbering part introductions', () => {
        for (const title of ['編首語', '编首语 文化：研究背景', '編首語：研究背景', 'Part Introduction: Methods'])
            expect(isPartIntroTitle(title), title).toBe(true);
        expect(isPartIntroTitle('編首語言的演變')).toBe(false);
        const interior = defaultInterior('tc');
        interior.chapters = splitMarkdown('# 第三編 文化\n\n## 编首语 文化：研究背景\n\n正文。\n\n# 編首語：導讀\n\n正文。\n\n# 第七章 文化自信\n\n## 第一節 文化基礎\n\n正文。').map(md => createChapter(md));
        const numbers = chapterNumbers(interior, 1), layout = { ...layoutFor('psg-wenheng', 'tc'), headingNumbers: true };
        expect(interior.chapters.map(c => chapterRole(c))).toEqual(['part', 'chapter', 'chapter']);
        expect(interior.chapters.map(c => numbers.get(c.id) ?? 0)).toEqual([0, 0, 1]);
        const prepared = interior.chapters.map(c => prepareChapter(c, numbers.get(c.id) ?? 0, layout, []));
        const h = prepared[0].blocks.find(b => b.type === 'heading');
        expect(h?.type).toBe('heading');
        if (h?.type === 'heading')
            expect(h.num).toBeUndefined();
        expect(prepared[1].specialRole).toBe('part-intro');
        expect(prepared[1].label).toBe('');
        expect(prepared[2].label).toBe('第七章');
        expect([...chaptersInParts(prepared)]).toEqual(prepared.map(c => c.id));
    });
    it('keeps independent persistent switches and semantic markers across volumes', () => {
        const front = parseInterior({ front: { tocPartIntro: true, setTocPartIntro: false, tocChapterBold: false, setTocChapterBold: true } }, 'tc', 2).front;
        expect(front).toMatchObject({ tocPartIntro: true, setTocPartIntro: false, tocChapterBold: false, setTocChapterBold: true });
        const p = createProject('blank');
        const entries = [{ level: 1, part: true, num: '第三編', text: '文化', folio: '307' }, { level: 2, partIntro: true, inPart: true, num: '', text: '編首語', folio: '309' }, { level: 1, inPart: true, num: '第七章', text: '文化自信', folio: '313' }];
        const v = { contents: entries.map((e, i) => ({ ...e, page: i, chapter: 'c' + i })) };
        const groups = setTocGroups(p, [v]);
        expect(groups[0].entries[1]).toMatchObject({ partIntro: true, num: '', folio: '309' });
        for (const vertical of [true, false]) {
            const a = tocEntryAtoms(entries, vertical, 'volume', false, true);
            expect(a[0].html).not.toContain('ip-toc-p');
            expect(a[1].html).toContain('is-part-intro');
            expect(a[1].html).not.toContain('ip-toc-n');
            expect(a[2].html).toContain('is-chapter-bold');
            expect(tocEntryAtoms(entries, vertical, 'set', true, false)[2].html).not.toContain('is-chapter-bold');
        }
    });
});
