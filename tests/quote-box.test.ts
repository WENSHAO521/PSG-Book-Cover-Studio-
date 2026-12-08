import { describe, expect, it } from 'vitest';
import { parseChapter, quoteAsBox } from '../src/interior/markdown';

describe('引文寫成的區塊', () => {
  it('粗體首行「規劃原文0-1　標題」排成規劃原文框，保留作者編號', () => {
    const md = '# 導論\n\n> **规划原文0-1　历史方位**\n>\n> 《建议》（1）节录\n>\n> ……\n>\n> 原文段落。\n';
    const blocks = parseChapter(md).blocks.filter((b) => b.type === 'para');
    expect(blocks.map((b) => b.type === 'para' && b.box?.kind)).toEqual(['plan-text', 'plan-text', 'plan-text']);
    const first = blocks[0]!;
    expect(first.type === 'para' && first.box).toMatchObject({ word: '规划原文0-1', first: true, authoredGap: true });
    expect(first.type === 'para' && first.box?.title?.map((r) => r.t).join('')).toBe('　历史方位');
  });

  it('整段只有一段粗體的引文排成論點框，取消粗體', () => {
    const blocks = parseChapter('# T\n\n> **随着发展，判断。**\n').blocks;
    expect(blocks[0]).toMatchObject({ type: 'para', runs: [{ t: '随着发展，判断。' }], box: { kind: 'thesis', first: true, last: true } });
  });

  it('一般引文不變', () => {
    expect(quoteAsBox(['普通引文。'])).toBeNull();
    expect(quoteAsBox(['**粗體**開頭的引文。'])).toBeNull();
    expect(quoteAsBox(['**第一段**', '', '**第二段**'])).toBeNull();
    expect(parseChapter('# T\n\n正文。\n\n> 普通引文。\n').blocks[1]).toMatchObject({ role: 'quote' });
  });
});
