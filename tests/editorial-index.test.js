import { describe, expect, it } from 'vitest';
import { buildIndex, folioList, indexAtoms, indexReferenceIssues, parseTerms, consecutiveFolios } from '../src/interior/indexer';
const hit = (volume, page, folio) => ({ volume, page, folio });
describe('R6 professional index hierarchy', () => {
    it('retains deep paths, direct locators and related references', () => {
        const terms = parseTerms('制度!治理!責任\n制度 ⇒ 政策\n別名 → 制度!治理\n制度!治理!責任 => 政策');
        expect(terms.rules).toEqual([{ text: '責任', key: '制度!治理!責任' }]);
        expect(terms.refs).toEqual(['制度⇒政策', '別名→制度!治理', '制度!治理!責任⇒政策']);
        const groups = buildIndex(new Map([
            ['制度', [hit(0, 3, '5')]],
            ['制度!治理!責任', [hit(0, 4, '6'), hit(0, 4, '6')]],
            ['政策', [hit(0, 5, '7')]],
        ]), terms.refs, 'pinyin', 'tc');
        const entries = groups.flatMap(g => g.entries);
        const main = entries.find(e => e.term === '制度');
        expect(main.hits).toHaveLength(1);
        expect(main.seeAlso).toEqual(['政策']);
        expect(main.subs[0].subs?.[0]?.term).toBe('責任');
        expect(main.subs[0].subs?.[0]?.hits).toHaveLength(1);
        expect(main.subs[0].subs?.[0]?.seeAlso).toEqual(['政策']);
        expect(indexReferenceIssues(groups)).toEqual([]);
        const atoms = indexAtoms(groups, { en: false, script: 'tc', vertical: false });
        expect(atoms.some(a => a.html.includes('data-index-depth="3"') && a.html.includes('另見政策'))).toBe(true);
        expect(atoms.some(a => a.html.includes('參見制度／治理'))).toBe(true);
    });
    it('does not erase locators when a see directive conflicts with a substantive entry', () => {
        const groups = buildIndex(new Map([['甲', [hit(0, 0, '1')]]]), ['甲→乙'], 'pinyin', 'tc');
        const e = groups[0].entries[0];
        expect(e.see).toBeUndefined();
        expect(e.seeAlso).toEqual(['乙']);
        expect(e.hits).toHaveLength(1);
        expect(indexReferenceIssues(groups).some(w => w.includes('不存在'))).toBe(true);
    });
    it('warns about self references and redirect cycles', () => {
        const g = buildIndex(new Map(), ['甲→乙', '乙→甲', '丙⇒丙'], 'pinyin', 'tc');
        expect(indexReferenceIssues(g).some(w => w.includes('循環'))).toBe(true);
        expect(indexReferenceIssues(g).some(w => w.includes('自身'))).toBe(true);
    });
    it('combines only physically and numerically consecutive folios within a volume', () => {
        expect(consecutiveFolios('iv', 'v')).toBe(true);
        expect(consecutiveFolios('ix', '1')).toBe(false);
        expect(consecutiveFolios('4', '8')).toBe(false);
        expect(folioList([hit(0, 1, 'iv'), hit(0, 2, 'v'), hit(0, 3, '1'), hit(0, 4, '3'), hit(0, 5, '4'), hit(1, 0, '5')], { en: true, volumeLabel: v => 'Vol ' + (v + 1) })).toBe('Vol 1 iv–v, 1, 3–4; Vol 2 5');
    });
});
