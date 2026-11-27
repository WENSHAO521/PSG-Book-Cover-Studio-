import { colophonText } from '../src/core/colophon';
import { describe, expect, it } from 'vitest';
import { defaultInterior, parseInterior } from '../src/core/interior';
import { createProject } from '../src/core/project';
import type { ComposedVolume } from '../src/interior/compose';
import { hasSetToc, setTocGroups } from '../src/interior/useTypeset';

describe('總目錄 (set table of contents)', () => {
  it('defaults to the first volume and keeps the script of the title', () => {
    expect(defaultInterior('tc').front).toMatchObject({ setToc: 'first', setTocTitle: '總目錄', setTocDepth: 1 });
    expect(defaultInterior('sc').front.setTocTitle).toBe('总目录');
  });
  it('fills the new fields for old projects and rejects bad values', () => {
    const old = parseInterior({ front: { toc: true, tocTitle: '目錄' } }, 'tc', 2)!;
    expect(old.front).toMatchObject({ setToc: 'first', setTocTitle: '總目錄', setTocDepth: 1 });
    const bad = parseInterior({ front: { setToc: 'all', setTocDepth: 7, setTocTitle: '全書目錄' } }, 'tc', 2)!;
    expect(bad.front).toMatchObject({ setToc: 'first', setTocDepth: 1, setTocTitle: '全書目錄' });
    expect(parseInterior({ front: { setToc: 'every', setTocDepth: 2 } }, 'tc', 2)!.front).toMatchObject({ setToc: 'every', setTocDepth: 2 });
  });
  it('only applies to multi-volume books, in volume one or every volume', () => {
    const p = createProject('blank');
    const it1 = defaultInterior('tc');
    p.volumes = [p.volumes[0]!];
    expect(hasSetToc(p, it1, 0)).toBe(false);
    p.volumes = [{ ...p.volumes[0]!, id: 'a', label: '上冊' }, { ...p.volumes[0]!, id: 'b', label: '下冊' }];
    expect([hasSetToc(p, it1, 0), hasSetToc(p, it1, 1)]).toEqual([true, false]);
    it1.front.setToc = 'every';
    expect([hasSetToc(p, it1, 0), hasSetToc(p, it1, 1)]).toEqual([true, true]);
    it1.front.setToc = 'off';
    expect(hasSetToc(p, it1, 0)).toBe(false);
  });
  it('groups each volume’s headings under its label', () => {
    const p = createProject('blank');
    p.volumes = [{ ...p.volumes[0]!, id: 'a', label: '上冊' }, { ...p.volumes[0]!, id: 'b', label: '' }];
    const vol = (text: string, folio: string) => ({ contents: [{ level: 1, num: '第一章', text, folio, page: 9, chapter: 'x' }] }) as unknown as ComposedVolume;
    expect(setTocGroups(p, [vol('開端', '1'), vol('結局', '201')])).toEqual([
      { label: '上冊', entries: [{ level: 1, num: '第一章', text: '開端', folio: '1' }] },
      { label: '第 2 冊', entries: [{ level: 1, num: '第一章', text: '結局', folio: '201' }] },
    ]);
  });
});

describe('版權頁：分冊字數、全套字數與全套印張', () => {
  it('prints the volume’s own word count with set totals beside it', () => {
    const p = createProject('blank');
    p.content.colophon.sheetsPerSheet = 16;
    p.content.colophon.wordCount = '394 千字';
    p.volumes = [{ ...p.volumes[0]!, id: 'a', label: '上冊', spec: { ...p.volumes[0]!.spec, pages: 432 } }, { ...p.volumes[0]!, id: 'b', label: '下冊', spec: { ...p.volumes[0]!.spec, pages: 160 } }];
    const rows = (v: number) => Object.fromEntries(colophonText(p, v).rows);
    // 本冊沒有自己的字數時，只印全書字數
    expect(rows(0)['字数']).toBe('394 千字');
    expect(rows(0)['全套字数']).toBeUndefined();
    p.volumes[0]!.wordCount = '296 千字';
    expect(rows(0)).toMatchObject({ 字数: '296 千字', 全套字数: '394 千字', 印张: '27', 全套印张: '37' });
    p.volumes[1]!.spec.pages = 0;
    expect(rows(0)['全套印张']).toBeUndefined();
    // 刪到只剩一冊時，舊的分冊字數不再蓋過全書字數
    p.volumes = [p.volumes[0]!];
    expect(rows(0)['字数']).toBe('394 千字');
  });
});
