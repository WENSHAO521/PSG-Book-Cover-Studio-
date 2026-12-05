import { describe, expect, it } from 'vitest';
import { createChapter, ensureInterior } from '../src/core/interior';
import { createProject } from '../src/core/project';
import { applySeries, fromSeries, seriesSeed } from '../src/core/series';

describe('書系範本', () => {
  it('保留模板、開本、出版社與內文版式，去掉書名、作者、書號與稿件', () => {
    const p = createProject('sample', 'classic');
    p.style.palette.band = '#123456';
    p.volumes[0]!.spec.trimWidth = 155;
    p.volumes[0]!.isbn = '9787010268163';
    p.content.publisherZh = '某某出版社';
    const it = ensureInterior(p);
    it.layout.fontSize = 10.5;
    it.chapters.push(createChapter('# 一', 0));
    const n = fromSeries(seriesSeed(p), '新書');
    expect(n.id).not.toBe(p.id);
    expect(n.name).toBe('新書');
    expect(n.style.palette.band).toBe('#123456');
    expect(n.volumes).toHaveLength(1);
    expect(n.volumes[0]!.spec.trimWidth).toBe(155);
    expect(n.volumes[0]!.isbn).toBe('');
    expect(n.content.publisherZh).toBe('某某出版社');
    expect(n.content.titleLine1).toBe('');
    expect(n.content.contributors.every((a) => !a.name)).toBe(true);
    expect(n.interior?.layout.fontSize).toBe(10.5);
    expect(n.interior?.chapters).toEqual([]);
  });

  it('套用到既有的書：換上樣式、開本、出版社與版式，保留書名、書號、頁數與稿件', () => {
    const src = createProject('sample', 'classic');
    src.style.palette.band = '#654321';
    src.volumes[0]!.spec.trimWidth = 148;
    src.content.publisherZh = '書系出版社';
    ensureInterior(src).layout.fontSize = 11;
    const seed = seriesSeed(src);

    const book = createProject('sample');
    book.volumes.push({ ...structuredClone(book.volumes[0]!), id: 'v2', isbn: '9787010268170' });
    book.volumes[0]!.spec.pages = 320;
    const it = ensureInterior(book);
    it.chapters.push(createChapter('# 第一章\n\n正文', 0));
    it.index.terms = '轉化鏈';
    const title = book.content.titleLine1;
    applySeries(book, seed);
    expect(book.style.palette.band).toBe('#654321');
    expect(book.volumes.map((v) => v.spec.trimWidth)).toEqual([148, 148]);
    expect(book.volumes[0]!.spec.pages).toBe(320);
    expect(book.volumes[1]!.isbn).toBe('9787010268170');
    expect(book.content.publisherZh).toBe('書系出版社');
    expect(book.content.titleLine1).toBe(title);
    expect(book.interior!.layout.fontSize).toBe(11);
    expect(book.interior!.chapters).toHaveLength(1);
    expect(book.interior!.index.terms).toBe('轉化鏈');
  });

  it('書系來源書是手動頁數時，套用後這本書仍維持自動同步頁數', () => {
    const src = createProject('sample', 'classic');
    src.volumes[0]!.spec.pagesManual = true;
    const book = createProject('sample');
    delete book.volumes[0]!.spec.pagesManual;
    applySeries(book, seriesSeed(src));
    expect(book.volumes[0]!.spec.pagesManual).toBeUndefined();
  });
});
