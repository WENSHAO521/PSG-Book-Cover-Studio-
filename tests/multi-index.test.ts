import { describe, expect, it } from 'vitest';
import { createChapter, defaultInterior, parseInterior } from '../src/core/interior';
import { combinedTerms, indexList, mapOriginalPage, newIndex, parseOriginalEntries, resolveIndexKey, splitHits, MAIN_INDEX } from '../src/interior/indexes';
import { markRuns, termMatcher } from '../src/interior/indexer';
import { parseChapter } from '../src/interior/markdown';
import { prepareChapter } from '../src/interior/engine';
import { wordCount } from '../src/core/interior';

describe('多索引集合', () => {
  it('舊專案無損遷移：只有主索引，ID 為 main、種類為主題', () => {
    const old = parseInterior({ index: { enabled: true, title: '索引', sort: 'stroke', columns: 2, scope: 'book', terms: '孔子' } }, 'tc', 1)!;
    expect(old.indexes).toBeUndefined();
    expect(old.index).not.toHaveProperty('kind');
    expect(indexList(old).map((d) => [d.id, d.kind, d.terms])).toEqual([[MAIN_INDEX, 'subject', '孔子']]);
  });

  it('其他索引各有獨立 ID 與設定，存檔讀回不丟失；重複或不合法 ID 重新編號', () => {
    const it0 = defaultInterior('tc');
    it0.indexes = [newIndex('person', 'tc', 'p1'), { ...newIndex('place', 'tc', 'p1'), placement: 'before-back', columns: 1 }, newIndex('original', 'tc', 'main')];
    const back = parseInterior(JSON.parse(JSON.stringify(it0)), 'tc', 1)!;
    const ids = back.indexes!.map((x) => x.id);
    expect(ids[0]).toBe('p1');
    expect(new Set([MAIN_INDEX, ...ids]).size).toBe(4);
    expect(back.indexes!.map((x) => [x.kind, x.title])).toEqual([['person', '人名索引'], ['place', '地名索引'], ['original', '原著索引']]);
    expect(back.indexes![1]).toMatchObject({ placement: 'before-back', columns: 1 });
    expect(back.indexes![2]).toMatchObject({ entries: '', mapNew: true });
  });

  it('詞表合併：各索引的詞帶前綴；同一詞可同時進兩個索引', () => {
    const it0 = defaultInterior('tc');
    it0.index.terms = '孔子\n仁';
    it0.indexes = [{ ...newIndex('person', 'tc', 'p'), terms: '孔丘 = 孔子' }, { ...newIndex('original', 'tc', 'o'), terms: '不收' }];
    const { rules } = combinedTerms(indexList(it0));
    expect(rules).toEqual([{ text: '孔子', key: '孔子' }, { text: '仁', key: '仁' }, { text: '孔丘', key: 'p::孔子' }]);
    const both = termMatcher([{ text: '孔子', key: '孔子' }, { text: '孔子', key: 'p::孔子' }])!;
    const runs = markRuns([{ t: '孔子曰' }], both);
    expect(runs.filter((r) => r.ix).map((r) => r.ix)).toEqual(['孔子', 'p::孔子']);
  });

  it('手動標記指定索引與原書頁碼標記；字數不算標記', () => {
    const p = parseChapter('# 甲\n\n[[人名::孔子]]說[[原頁::12]]仁。');
    const para = p.blocks[0]!;
    expect(para.type === 'para' && para.runs.map((r) => r.ix ?? r.t)).toEqual(['人名::孔子', '孔子說', '__orig::12', '仁。']);
    const it0 = defaultInterior('tc');
    it0.indexes = [newIndex('person', 'tc', 'p')];
    const defs = indexList(it0);
    expect(resolveIndexKey('人名::孔子', defs)).toEqual({ id: 'p', key: '孔子' });
    expect(resolveIndexKey('人名索引::孔子', defs)).toEqual({ id: 'p', key: '孔子' });
    expect(resolveIndexKey('不明::孔子', defs)).toEqual({ id: MAIN_INDEX, key: '不明::孔子' });
    expect(resolveIndexKey('__orig::12', defs)).toEqual({ orig: '12' });
    expect(wordCount('[[人名::孔子]]說[[原頁::12]]仁')).toBe(4);
    const pc = prepareChapter(createChapter('# 甲\n\n孔子[[原頁::12]]曰'), 1, it0.layout, []);
    expect(pc.text).not.toContain('原頁');
  });

  it('原著索引：原版頁碼照錄，新版頁碼只用明確標記對照，不猜', () => {
    const e = parseOriginalEntries('# 備註\n孔子　12, 45–47\n　論語　13\n陶潛 88-90\n無頁碼條目');
    expect(e).toEqual([
      { term: '孔子', pages: ['12', '45–47'], depth: 0 },
      { term: '論語', pages: ['13'], depth: 1 },
      { term: '陶潛', pages: ['88–90'], depth: 0 },
      { term: '無頁碼條目', pages: [], depth: 0 },
    ]);
    const hit = (folio: string) => [{ volume: 0, page: Number(folio), folio }];
    const { orig, byIndex } = splitHits(new Map([['__orig::12', hit('35')], ['__orig::45', hit('60')], ['__orig::47', hit('62')], ['孔子', hit('35')]]), indexList(defaultInterior('tc')));
    expect(byIndex.get(MAIN_INDEX)?.has('孔子')).toBe(true);
    expect(mapOriginalPage('12', orig)).toBe('35');
    expect(mapOriginalPage('45–47', orig)).toBe('60–62');
    expect(mapOriginalPage('13', orig)).toBe('');
    expect(mapOriginalPage('45–46', orig)).toBe('');
  });

  it('單章獨立頁碼設定可存檔讀回', () => {
    const back = parseInterior({ chapters: [{ id: 'a', kind: 'back', volume: 0, md: '# 附錄一', opts: { folioStyle: 'arabic', folioStart: 1, folioPrefix: '附' } }, { id: 'b', kind: 'body', volume: 0, md: '# x', opts: { folioStyle: 'bogus', folioStart: -3 } }] }, 'tc', 1)!;
    expect(back.chapters[0]!.opts).toEqual({ folioStyle: 'arabic', folioStart: 1, folioPrefix: '附' });
    expect(back.chapters[1]!.opts).toBeUndefined();
  });
});
