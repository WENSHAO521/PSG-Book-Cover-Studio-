import { describe, expect, it } from 'vitest';
import { defaultBib, defaultInterior, parseInterior } from '../src/core/interior';
import { applyCitations, BIB_CHAPTER_ID, findCitations, htmlToMd, parseCitation, parseReferences } from '../src/interior/cite';
import { volumeChapters } from '../src/interior/useTypeset';
const BIBTEX = `@book{zhang2020, author={张三 and 李四}, title={中国发展战略研究}, publisher={社会科学文献出版社}, address={北京}, year={2020}}
@article{smith2019, author={Smith, John and Doe, Jane}, title={Policy and growth}, journal={Journal of Policy}, volume={12}, number={3}, pages={45--67}, year={2019}}`;
const book = async (style, md, extra = {}) => {
    const it = defaultInterior('sc');
    it.chapters = md.map((m, i) => ({ id: `c${i}`, kind: 'body', volume: 0, md: m }));
    it.bib = { ...defaultBib('sc'), style, entries: await parseReferences(BIBTEX, 'sc') };
    return { ...it, ...extra };
};
describe('citation syntax', () => {
    const known = (id) => ['a', 'b'].includes(id);
    it('parses keys, locators, prefixes and suppressed authors', () => {
        expect(parseCitation('@a', known)).toEqual([{ id: 'a' }]);
        expect(parseCitation('@a, 第12页; -@b, p. 3', known)).toEqual([{ id: 'a', locator: '12', label: 'page' }, { id: 'b', locator: '3', label: 'page', suppressAuthor: true }]);
        expect(parseCitation('见 @a, 尤其第三部分', known)).toEqual([{ id: 'a', prefix: '见 ', suffix: ', 尤其第三部分' }]);
        expect(parseCitation('@fig1', known)).toBeNull();
    });
    it('skips code, footnotes, images and index marks', () => {
        const md = '正文[@a]，`[@a]`，[^1]，![x](y.png)，[[@a]]，[看 @b](http://x)';
        expect(findCitations(md, known).map((f) => md.slice(f.start, f.end))).toEqual(['[@a]']);
    });
    it('converts citeproc HTML to the Markdown subset', () => {
        expect(htmlToMd('<i>Journal</i> 12&#38;3 <sup>[1]</sup> <span style="font-variant:small-caps">x</span>')).toBe('<i>Journal</i> 12&3 <sup>\\[1\\]</sup> x');
    });
});
describe('CSL bibliography', () => {
    it('imports BibTeX and marks Chinese entries', async () => {
        const e = await parseReferences(BIBTEX, 'sc');
        expect(e.map((x) => [x.id, x.language])).toEqual([['zhang2020', 'zh-CN'], ['smith2019', 'en-US']]);
    });
    it('numbers GB/T 7714 citations by first use and appends the bibliography chapter', async () => {
        const it = await book('gb2025-numeric', ['# 一\n\n见[@smith2019]与[@zhang2020; @smith2019, 第45页]。', '# 二\n\n图见[@fig]。']);
        const r = await applyCitations(it, 1, 'sc', new Set(), volumeChapters);
        const c0 = r.interior.chapters.find((c) => c.id === 'c0').md;
        expect(c0).toContain('<sup>\\[1\\]</sup>');
        expect(c0).toMatch(/<sup>\\\[1(,|-)2|<sup>\\\[2/);
        expect(r.interior.chapters.find((c) => c.id === 'c1').md).toContain('[@fig]');
        const bib = r.interior.chapters.find((c) => c.id === BIB_CHAPTER_ID);
        expect(bib.kind).toBe('back');
        expect(bib.md.split('\n\n')[1]).toMatch(/^\\\[1\\\] Smith J/);
        expect(bib.md).toContain('张三，李四. 中国发展战略研究\\[M\\]');
    });
    it('turns note-style citations into inline notes and honours the {{參考文獻}} placeholder', async () => {
        const it = await book('chicago-notes', ['# One\n\nText[@smith2019, p. 50].', '# 參考文獻\n\n{{參考文獻}}']);
        const r = await applyCitations(it, 1, 'sc', new Set(), volumeChapters);
        expect(r.interior.chapters.find((c) => c.id === 'c0').md).toMatch(/Text\^\[John Smith and Jane Doe, .*50/);
        expect(r.interior.chapters.some((c) => c.id === BIB_CHAPTER_ID)).toBe(false);
        expect(r.interior.chapters.find((c) => c.id === 'c1').md).toContain('Smith, John, and Jane Doe.');
    });
    it('puts a citation inside an existing footnote straight into that note', async () => {
        const it = await book('chicago-notes', ['# One\n\nText[^a] and more^[See [@zhang2020].].\n\n[^a]: See [@smith2019, p. 50].']);
        const md = (await applyCitations(it, 1, 'sc', new Set(), volumeChapters)).interior.chapters.find((c) => c.id === 'c0').md;
        expect(md).toMatch(/\[\^a\]: See John Smith and Jane Doe, .*50/);
        expect(md).toMatch(/more\^\[See 张三/);
        expect(md).not.toContain('^[^[');
        expect(md).not.toMatch(/See \^\[/);
    });
    it('applies citeproc updates to earlier citations (same author, same year)', async () => {
        const it = defaultInterior('sc');
        it.chapters = [{ id: 'c0', kind: 'body', volume: 0, md: '# A\n\nFirst [@w1].' }, { id: 'c1', kind: 'body', volume: 0, md: '# B\n\nSecond [@w2].' }];
        const refs = `@book{w1, author={Wang, Li}, title={Alpha}, publisher={P}, year={2020}}\n@book{w2, author={Wang, Li}, title={Beta}, publisher={P}, year={2020}}`;
        it.bib = { ...defaultBib('sc'), style: 'apa', entries: await parseReferences(refs, 'sc') };
        const out = (await applyCitations(it, 1, 'sc', new Set(), volumeChapters)).interior.chapters;
        expect(out.find((c) => c.id === 'c0').md).toMatch(/2020a/);
        expect(out.find((c) => c.id === 'c1').md).toMatch(/2020b/);
    });
    it('keeps bibliography settings through save and load', async () => {
        const it = await book('apa', ['# A']);
        const back = parseInterior(JSON.parse(JSON.stringify(it)), 'sc', 1);
        expect(back.bib?.style).toBe('apa');
        expect(back.bib?.entries).toHaveLength(2);
    });
});
