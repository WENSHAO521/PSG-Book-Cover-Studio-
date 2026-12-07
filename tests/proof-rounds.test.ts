import { describe, expect, it } from 'vitest';
import { compareRounds, htmlText, nextRoundNumber, proofPage, roundName, type ProofPage } from '../src/interior/proofRounds';
import { parseRound } from '../src/core/storage';
import type { ComposedPage } from '../src/interior/compose';

const page = (folio: string, text: string, chapter = 'c1', look = 'L'): ProofPage => ({ folio, chapter, text, look });

describe('校次名稱', () => {
  it('一校到十校，之後用數字', () => {
    expect(roundName(1)).toBe('一校');
    expect(roundName(3)).toBe('三校');
    expect(roundName(10)).toBe('十校');
    expect(roundName(11)).toBe('第 11 校');
    expect(nextRoundNumber([])).toBe(1);
    expect(nextRoundNumber([{ n: 1 }, { n: 3 }])).toBe(4);
  });
});

describe('頁面文字', () => {
  it('拿掉標籤、注音與實體，中文之間的斷行空白不算字', () => {
    expect(htmlText('<p>天地<ruby>玄<rt>xuán</rt></ruby>黃\n宇宙</p><p>A &amp; B&nbsp;C</p>')).toBe('天地玄黃宇宙 A & B C');
  });
  it('版面指紋只看結構、書眉與頁碼', () => {
    const base = { kind: 'body', recto: true, folio: '3', head: '第一章', showHead: true, showFolio: true, frames: [['<p class="a">甲</p>']], notes: [] } as unknown as ComposedPage;
    const a = proofPage(base);
    expect(a.text).toBe('甲');
    expect(proofPage({ ...base, frames: [['<p class="a">乙</p>']] }).look).toBe(a.look);
    expect(proofPage({ ...base, frames: [['<p class="b">甲</p>']] }).look).not.toBe(a.look);
    expect(proofPage({ ...base, head: '第二章' }).look).not.toBe(a.look);
  });
});

describe('逐頁對紅', () => {
  it('改字標在那一頁，其餘頁未改', () => {
    const old = [page('1', '天地玄黃宇宙洪荒'), page('2', '日月盈昃辰宿列張')];
    const next = [page('1', '天地玄黃宇宙洪荒'), page('2', '日月盈虧辰宿列張')];
    const r = compareRounds(old, next);
    expect(r.pages.map((p) => p.status)).toEqual(['same', 'text']);
    expect(r.pages[1]!.marks).toEqual([{ kind: 'text', before: '昃', after: '虧', context: '日月盈虧辰宿列張' }]);
    expect(r.pages[1]!.segs).toEqual([{ t: '=', s: '日月盈' }, { t: '-', s: '昃' }, { t: '+', s: '虧' }, { t: '=', s: '辰宿列張' }]);
  });
  it('前頁加字讓後頁走版：後頁標走版，不算改字', () => {
    const old = [page('1', '甲乙丙丁'), page('2', '戊己庚辛')];
    const next = [page('1', '甲乙丙丙'), page('2', '丁戊己庚辛')];
    // 第一頁加了一個「丙」，「丁」被擠到第二頁
    const r = compareRounds(old, next);
    expect(r.pages[0]!.status).toBe('text');
    expect(r.pages[0]!.marks[0]!.after).toBe('丙');
    expect(r.pages[1]!.status).toBe('reflow');
    expect(r.pages[1]!.marks).toEqual([]);
  });
  it('只改標點算改標點；只差空白不算改', () => {
    const r = compareRounds([page('1', '天地，玄黃'), page('2', 'a b')], [page('1', '天地；玄黃'), page('2', 'a  b')]);
    expect(r.pages.map((p) => p.status)).toEqual(['punct', 'reflow']);
    expect(r.pages[1]!.marks).toEqual([]);
  });
  it('文字分頁都同、只有版式變了', () => {
    const r = compareRounds([page('1', '天地')], [page('1', '天地', 'c1', 'M')]);
    expect(r.pages[0]!.status).toBe('style');
  });
  it('多出的頁與少掉的頁、刪去的整章', () => {
    const old = [page('1', '甲'), page('2', '乙', 'c2'), page('3', '丙', 'c2')];
    const next = [page('1', '甲'), page('2', '丁', 'c3'), page('3', '戊', 'c3'), page('4', '己', 'c3')];
    const r = compareRounds(old, next);
    expect(r.pages.map((p) => p.status)).toEqual(['same', 'text', 'text', 'text']);
    expect(r.removedChapters).toEqual(['c2']);
    const shorter = compareRounds(next, old.slice(0, 2));
    expect(shorter.pages.filter((p) => p.status === 'removed').map((p) => p.folio)).toEqual(['3', '4']);
  });
  it('刪字標在原位置的那一頁', () => {
    const r = compareRounds([page('1', '天地玄'), page('2', '黃宇宙')], [page('1', '天地玄'), page('2', '黃宙')]);
    expect(r.pages[1]!.status).toBe('text');
    expect(r.pages[1]!.marks[0]).toMatchObject({ before: '宇', after: '' });
  });
});

describe('校次資料讀回', () => {
  it('格式不對就當一般快照', () => {
    expect(parseRound(undefined)).toBeUndefined();
    expect(parseRound({ n: 0, name: 'x', pages: {} })).toBeUndefined();
    expect(parseRound({ n: 2, name: '二校', note: '', pages: { v1: [page('1', '甲')], bad: [{ folio: 1 }] } })).toEqual({ n: 2, name: '二校', pages: { v1: [page('1', '甲')] } });
  });
});

describe('整章比對', () => {
  it('改很多處的長章也只標改過的字', async () => {
    const { diffText } = await import('../src/interior/proofRounds');
    const base = Array.from({ length: 3000 }, (_, i) => `第${i}句話說的是事情。`).join('');
    const changed = base.replace(/話/g, (m, off: number) => (off % 7 === 0 ? '語' : m));
    const ops = diffText(base, changed);
    expect(ops.filter((o) => o.t === '=').map((o) => o.c).join('').length).toBeGreaterThan(base.length * 0.9);
    expect(ops.filter((o) => o.t !== '-').map((o) => o.c).join('')).toBe(changed);
    expect(ops.filter((o) => o.t !== '+').map((o) => o.c).join('')).toBe(base);
  });
  it('句子切開後原樣接回', async () => {
    const { diffText } = await import('../src/interior/proofRounds');
    const a = '他說：「好。」然後走了！Is it ok? Yes. 「嗯」';
    const ops = diffText(a, a + '又來了。');
    expect(ops.filter((o) => o.t !== '+').map((o) => o.c).join('')).toBe(a);
    expect(ops.filter((o) => o.t === '+').map((o) => o.c).join('')).toBe('又來了。');
  });
});

describe('注釋與頁碼', () => {
  it('注釋隨正文換頁算走版；每頁重起的注號、目錄頁碼變動另列', () => {
    const old: ProofPage[] = [
      { folio: 'i', text: '第一章 1 第二章 5', look: 'L' },
      { folio: '1', chapter: 'c1', text: '甲乙①丙丁', notes: '①注一', look: 'L' },
      { folio: '2', chapter: 'c1', text: '戊己②庚辛', notes: '②注二', look: 'L' },
    ];
    const next: ProofPage[] = [
      { folio: 'i', text: '第一章 1 第二章 6', look: 'L' },
      { folio: '1', chapter: 'c1', text: '甲乙①丙丁戊己', notes: '①注一', look: 'L' },
      { folio: '2', chapter: 'c1', text: '①庚辛', notes: '①注二', look: 'L' },
    ];
    const r = compareRounds(old, next);
    expect(r.pages.map((p) => p.status)).toEqual(['number', 'reflow', 'number']);
    expect(r.pages[2]!.marks.map((m) => [m.kind, m.before, m.after, !!m.note])).toEqual([['number', '②', '①', false], ['number', '②', '①', true]]);
  });
  it('正文裡改數字仍算改字', () => {
    const r = compareRounds([page('1', '二〇二四年 2024 年')], [page('1', '二〇二四年 2025 年')]);
    expect(r.pages[0]!.status).toBe('text');
  });
});

describe('Codex 審查修正', () => {
  it('新增很長的一章不會超過函式參數上限', async () => {
    const { diffText } = await import('../src/interior/proofRounds');
    const ops = diffText('', '新增一句。'.repeat(30000));
    expect(ops.length).toBe(150000);
    const r = compareRounds([], [page('1', '新增一句。'.repeat(30000))]);
    expect(r.pages[0]!.status).toBe('text');
  });
  it('全書版式改了、分頁沒變，也標成版式', () => {
    const base = { kind: 'body', recto: true, folio: '3', head: '', showHead: false, showFolio: true, frames: [['<p>甲</p>']], notes: [] } as unknown as ComposedPage;
    const a = proofPage(base, 'font-A');
    const b = proofPage(base, 'font-B');
    expect(compareRounds([a], [b]).pages[0]!.status).toBe('style');
  });
});
