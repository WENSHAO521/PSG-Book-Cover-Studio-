import { colophonText } from '../src/core/colophon';
import { describe, expect, it } from 'vitest';
import { createChapter, defaultInterior, parseInterior } from '../src/core/interior';
import { createProject, parseProject, serializeProject } from '../src/core/project';
import { composeVolume } from '../src/interior/compose';
import type { ComposedVolume } from '../src/interior/compose';
import { flowAtoms, prepareChapter } from '../src/interior/engine';
import type { ChapterLayout, Measurer } from '../src/interior/engine';
import { namedTocRole, structureToc } from '../src/interior/toc';
import type { RawTocEntry } from '../src/interior/toc';
import { chapterNumbers, hasSetToc, setTocGroups } from '../src/interior/useTypeset';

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
    const vol = (text: string, folio: string) => ({ contents: [{ level: 1, num: '第一章', text, folio, page: 9, chapter: 'x', role: 'chapter', inPart: false }] }) as unknown as ComposedVolume;
    expect(setTocGroups(p, [vol('開端', '1'), vol('結局', '201')])).toEqual([
      { label: '上冊', entries: [{ level: 1, num: '第一章', text: '開端', folio: '1', role: 'chapter', inPart: false }] },
      { label: '第 2 冊', entries: [{ level: 1, num: '第一章', text: '結局', folio: '201', role: 'chapter', inPart: false }] },
    ]);
  });
});

describe('目錄語意結構', () => {
  const raw = (text: string, level: 1 | 2 | 3, extra: Partial<RawTocEntry> = {}): RawTocEntry => ({
    text, level, num: '', folio: '1', page: 0, chapter: text, key: level === 1 ? 'title' : text, kind: 'body', ...extra,
  });
  it('recognises parts and chapters at the same or different Markdown levels', () => {
    const entries = structureToc([
      raw('前言', 1, { kind: 'front', folio: 'ix' }), raw('導論：問題', 1),
      raw('第一編 國家治理', 1), raw('編首語 制度', 2), raw('第一章 治理', 1),
      raw('第一節 政策', 2), raw('第二章 法治', 2), raw('第一節 法律', 3), raw('參考文獻', 1, { kind: 'back' }), raw('索引', 1, { kind: 'back', key: 'index' }),
    ]);
    expect(entries.map((e) => [e.role, e.level, e.inPart])).toEqual([
      ['standalone', 1, false], ['standalone', 1, false], ['part', 1, false], ['partIntro', 2, true],
      ['chapter', 1, true], ['section', 2, true], ['chapter', 1, true], ['section', 2, true], ['standalone', 1, false], ['standalone', 1, false],
    ]);
    expect(entries.filter((e) => e.level <= 1).map((e) => e.text)).toEqual(['前言', '導論：問題', '第一編 國家治理', '第一章 治理', '第二章 法治', '參考文獻', '索引']);
    expect(entries[0]!.folio).toBe('ix');
  });
  it('does not turn ordinary chapters into parts merely because they have sections', () => {
    const entries = structureToc([raw('第一章 導讀', 1), raw('第一節 背景', 2)]);
    expect(entries.map((e) => [e.role, e.inPart])).toEqual([['chapter', false], ['section', false]]);
    expect(namedTocRole('第一编治理')).toBe('part');
  });
  it('honours and preserves manual roles and separate depth settings', () => {
    const p = createProject('blank');
    const it1 = defaultInterior('tc');
    it1.front.setTocDepth = 1;
    it1.front.tocDepth = 3;
    const c = createChapter('# 治理篇\n\n## 方法', 0, 'body');
    c.tocRoles = { title: 'part', 'text:2:方法:0': 'chapter' };
    it1.chapters = [c];
    p.interior = it1;
    const reopened = parseProject(serializeProject(p)).interior!;
    expect(reopened.chapters[0]!.tocRoles).toEqual(c.tocRoles);
    expect(reopened.front).toMatchObject({ setTocDepth: 1, tocDepth: 3 });
    expect(structureToc([raw('治理篇', 1, { override: 'part' }), raw('方法', 2, { override: 'chapter' })]).map((e) => e.role)).toEqual(['part', 'chapter']);
  });
  it('does not count parts or a titled introduction as automatically numbered chapters', () => {
    const it1 = defaultInterior('tc');
    it1.chapters = [createChapter('# 導論：研究問題'), createChapter('# 第一編 治理'), createChapter('# 制度'), createChapter('# 第二編 發展'), createChapter('# 經濟')];
    const nums = chapterNumbers(it1, 1);
    expect(it1.chapters.map((c) => nums.get(c.id))).toEqual([undefined, undefined, 1, undefined, 2]);
    it1.chapters[2]!.tocRoles = { title: 'part' };
    expect(chapterNumbers(it1, 1).get(it1.chapters[4]!.id)).toBe(1);
  });
});

function fakeMeasurer(capacity: number, vertical = false): Measurer {
  const m = { sig: `toc-test-${capacity}-${vertical}`, vertical, frames: [] as HTMLElement[], reset() {
    const frame = document.createElement('div');
    Object.defineProperty(frame, 'clientHeight', { value: capacity * 10 });
    m.frames = [frame];
  } };
  return m as unknown as Measurer;
}

describe('目錄分頁', () => {
  it.each([false, true])('keeps a volume and part with the first chapter (vertical=%s)', (vertical) => {
    const top = Object.getOwnPropertyDescriptor(HTMLElement.prototype, 'offsetTop');
    const left = Object.getOwnPropertyDescriptor(HTMLElement.prototype, 'offsetLeft');
    const height = Object.getOwnPropertyDescriptor(HTMLElement.prototype, 'offsetHeight');
    const index = (el: HTMLElement) => Array.from(el.parentElement!.children).indexOf(el);
    Object.defineProperty(HTMLElement.prototype, 'offsetTop', { configurable: true, get() { return index(this) * 10; } });
    Object.defineProperty(HTMLElement.prototype, 'offsetLeft', { configurable: true, get() { return 20 - index(this) * 10; } });
    Object.defineProperty(HTMLElement.prototype, 'offsetHeight', { configurable: true, get() { return 10; } });
    try {
      const pages = flowAtoms(fakeMeasurer(3, vertical), 'toc-first', 'toc', '', [
        '<p>前文</p>', { html: '<p>上冊</p>', keep: true }, { html: '<p>第一編</p>', keep: true }, '<p>第一章</p>',
      ]);
      expect(pages.map((p) => p.frames[0])).toEqual([['<p>前文</p>'], ['<p>上冊</p>', '<p>第一編</p>', '<p>第一章</p>']]);
    } finally {
      if (top) Object.defineProperty(HTMLElement.prototype, 'offsetTop', top);
      if (left) Object.defineProperty(HTMLElement.prototype, 'offsetLeft', left);
      if (height) Object.defineProperty(HTMLElement.prototype, 'offsetHeight', height);
    }
  });
  it('keeps the actual folios in the set and individual contents', () => {
    const p = createProject('blank');
    p.volumes = [{ ...p.volumes[0]!, id: 'a', label: '上冊' }, { ...p.volumes[0]!, id: 'b', label: '下冊' }];
    const it1 = defaultInterior('tc');
    it1.front.titlePage = false; it1.front.colophon = false;
    it1.layout.chapterRecto = false;
    it1.chapters = [createChapter('# 前言', 0, 'front'), createChapter('# 第一編 治理', 0), createChapter('# 第一章 制度\n\n## 第一節 政策', 0)];
    const prepared = it1.chapters.map((c, i) => prepareChapter(c, i === 2 ? 1 : 0, it1.layout, []));
    const layouts = new Map<string, ChapterLayout>(prepared.map((c, i) => [c.id, {
      pages: [{ kind: 'body', frames: [[]], notes: [] }], warnings: [],
      headings: [{ level: 1, text: c.title, num: c.label, page: 0 }, ...(i === 2 ? [{ level: 2 as const, text: '第一節 政策', num: '', page: 0 }] : [])],
    }]));
    const other = { label: '下冊', entries: [{ level: 1 as const, num: '第四編', text: '健康', folio: '432', role: 'part' as const, inPart: false }] };
    const r = composeVolume({ project: p, interior: it1, volume: 0, chapters: prepared, layouts, startPage: 1, measurer: fakeMeasurer(100), setToc: { groups: [{ label: '上冊', entries: [] }, other] } });
    const set = r.pages[r.setTocStart]!.frames.flat().join('');
    for (const e of r.toc.filter((x) => x.level === 1)) expect(set).toContain(`>${e.folio}</span>`);
    expect(set).toContain('432</span>');
    expect(set).not.toContain('第一節 政策');
    expect(r.toc.some((e) => e.text === '第一節 政策')).toBe(true);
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
