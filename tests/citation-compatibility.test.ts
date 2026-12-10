/**
 * Product-owned compatibility fixtures for any future citation dependency change.
 * No live DOI requests, upstream test files, or dependency source code are used.
 */
import { describe, expect, it } from 'vitest';
import { defaultBib } from '../src/core/interior';
import { CSL_STYLES, citeBook, parseReferences } from '../src/interior/cite';

const bibtex = [
  '@article{psg2024,',
  '  author = {Rivera, Elena and Kim, Minseo},',
  '  title = {A study of public institutions},',
  '  journal = {Institutional Studies},',
  '  year = {2024}, volume = {8}, number = {2}, pages = {11--29},',
  '  doi = {10.1234/example.2024}',
  '}',
].join('\n');

const ris = [
  'TY  - JOUR',
  'AU  - Rivera, Elena',
  'AU  - Kim, Minseo',
  'TI  - A study of public institutions',
  'JO  - Institutional Studies',
  'PY  - 2024',
  'VL  - 8',
  'IS  - 2',
  'SP  - 11',
  'EP  - 29',
  'DO  - 10.1234/example.2024',
  'ER  - ',
].join('\n');

const structured = [
  { id: 'psg-alpha', type: 'book', title: '公共治理研究',
    author: [{ family: '王', given: '明' }, { literal: '公共政策研究中心' }],
    issued: { 'date-parts': [[2024, 2, 29]] }, publisher: '研究出版社', language: 'zh-CN' },
  { id: 'psg-beta', type: 'article-journal', title: 'Administrative capacity',
    author: [{ family: 'Rivera', given: 'Elena' }, { family: 'Kim', given: 'Minseo' }],
    issued: { 'date-parts': [[2023]] }, 'container-title': 'Institutional Studies',
    volume: '8', issue: '2', page: '11-29', language: 'en-US' },
];

describe('citation dependency migration contract', () => {
  it('preserves bibliographic identity, author order, and year in BibTeX and RIS', async () => {
    for (const input of [bibtex, ris]) {
      const rows = await parseReferences(input, 'sc');
      expect(rows).toHaveLength(1);
      const item = rows[0]!;
      expect(item.title).toBe('A study of public institutions');
      expect(item.type).toBe('article-journal');
      expect(item.author?.map(a => [a.family, a.given])).toEqual([
        ['Rivera', 'Elena'], ['Kim', 'Minseo'],
      ]);
      expect(item.issued?.['date-parts']?.[0]?.[0]).toBe(2024);
      expect(item.DOI).toBe('10.1234/example.2024');
    }
  });

  it('preserves CSL-JSON IDs, institutional authors, leap-day dates, and explicit language', async () => {
    const rows = await parseReferences(JSON.stringify(structured), 'tc');
    expect(rows.map(x => x.id)).toEqual(['psg-alpha', 'psg-beta']);
    expect(rows[0]?.author?.[1]?.literal).toBe('公共政策研究中心');
    expect(rows[0]?.issued?.['date-parts']).toEqual([[2024, 2, 29]]);
    expect(rows[0]?.language).toBe('zh-CN');
    expect(rows[1]?.language).toBe('en-US');
  });

  it('imports BibLaTeX with structured date and multilingual author', async () => {
    const input = '@book{psg-date, author={Rivera, Elena and 김민서}, title={Public administration}, date={2024-02-29}, publisher={Example Press}}';
    const [row] = await parseReferences(input, 'sc');
    expect(row?.id).toBe('psg-date');
    expect(row?.issued?.['date-parts']?.[0]?.[0]).toBe(2024);
    expect(row?.author).toHaveLength(2);
    expect(row?.author?.[0]?.family).toBe('Rivera');
  });

  for (const style of CSL_STYLES) {
    it('formats both known entries using ' + style.id, async () => {
      const entries = await parseReferences(JSON.stringify(structured), 'tc');
      const result = await citeBook(
        [{ id: 'chapter', md: 'Evidence [@psg-beta, p. 15] and [@psg-alpha].' }],
        { ...defaultBib('tc'), style: style.id, entries, include: 'all' }, 'tc',
      );
      const md = result.chapters.get('chapter') ?? '';
      expect(md).toContain('Evidence ');
      expect(md).not.toContain('[@psg-beta');
      expect(md).not.toContain('[@psg-alpha');
      expect(result.bibliography).toHaveLength(2);
      expect(result.bibliography.join(' ')).toContain('公共治理研究');
      expect(result.bibliography.join(' ')).toMatch(/Administrative capacity/i);
    });
  }
});
