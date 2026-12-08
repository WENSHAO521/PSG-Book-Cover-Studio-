import { describe, expect, it } from 'vitest';
import { extractFootnoteDefinitions } from '../src/interior/footnoteDefinitions';
import { parseChapter, runsText } from '../src/interior/markdown';

const roles = (md: string) => parseChapter(md).blocks.map((b) => b.type === 'para' ? b.role ?? 'body' : b.type);

describe('footnote extraction and paragraph fidelity', () => {
  it('does not add a visible line when an editorial footnote separates paragraphs', () => {
    const md = '# 四\n\n所以「陷溺」於其中而不能自拔。[^n]\n\n[^n]: 整理者註：錢穆。\n\n顯然的，這樣好的政治理想或政治形態。';
    const chapter = parseChapter(md);
    expect(roles(md)).toEqual(['body', 'body']);
    expect(runsText(chapter.notes.get('n')!)).toBe('整理者註：錢穆。');
    expect(chapter.blocks[0]).toMatchObject({ type: 'para', runs: expect.arrayContaining([expect.objectContaining({ fn: 'n' })]) });
  });

  it.each([
    '甲\n\n[^a]: A\n\n[^b]: B\n\n乙',
    '甲\n\n[^a]: A\n[^b]: B\n\n乙',
    '甲\n\n[^a]: A\n乙',
    '甲\n[^a]: A\n\n乙',
  ])('does not create extra separators: %s', (body) => {
    expect(roles('# 題\n\n' + body)).toEqual(['body', 'body']);
  });

  it.each([
    '甲\n\n\n[^a]: A\n\n乙',
    '甲\n\n[^a]: A\n\n\n乙',
  ])('retains intentionally authored extra blank lines: %s', (body) => {
    expect(roles('# 題\n\n' + body)).toEqual(['body', 'blank', 'body']);
  });

  it('retains actual space and tab characters on otherwise blank lines', () => {
    const md = '# 題\n\n甲\n\n[^a]: A\n \t\n乙';
    const chapter = parseChapter(md);
    expect(roles(md)).toEqual(['body', 'blank', 'body']);
    const blank = chapter.blocks[1]!;
    expect(blank.type === 'para' && runsText(blank.runs)).toBe(' \t');
  });

  it('preserves real extra chapter and end-of-chapter whitespace', () => {
    expect(roles('# 題\n\n\n甲\n\n[^a]: A')).toEqual(['blank', 'body']);
    expect(roles('# 題\n\n甲\n\n\n[^a]: A')).toEqual(['body', 'blank']);
  });

  it('preserves multiline notes, fence contents and original input', () => {
    const lines = ['# 題', '', '甲', '', '[^a]: A', '  continuation', '', '~~~', '[^a]: literal', '~~~', '', '乙'];
    const original = [...lines];
    const extracted = extractFootnoteDefinitions(lines);
    expect(extracted.definitions).toEqual([{ id: 'a', parts: ['A', 'continuation'] }]);
    expect(extracted.body).toEqual(['# 題', '', '甲', '', '~~~', '[^a]: literal', '~~~', '', '乙']);
    expect(lines).toEqual(original);
  });

  it('preserves CRLF and CR source behavior', () => {
    const md = '# 題\n\n甲\n\n[^a]: A\n\n乙';
    expect(roles(md.replace(/\n/g, '\r\n'))).toEqual(['body', 'body']);
    expect(roles(md.replace(/\n/g, '\r'))).toEqual(['body', 'body']);
  });
});
