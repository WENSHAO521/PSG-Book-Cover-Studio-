import { describe, expect, it } from 'vitest';
import { defaultInterior, parseInterior } from '../src/core/interior';
import { createProject } from '../src/core/project';
import type { FrontMatter } from '../src/core/types';
import { pageFindings } from '../src/interior/check';
import { composeVolume, endLeafActive } from '../src/interior/compose';
import type { ChapterLayout, Measurer, PageData, PreparedChapter } from '../src/interior/engine';
import { typesetSignature } from '../src/interior/signature';
import { suggestedSpine } from '../src/core/geometry';
import { checkTypesetPages } from '../src/core/preflight';
import { signatureFill } from '../src/core/specsheet';
import { printPages } from '../src/ui/pageSync';

const measurer = { specialOverflow: () => false, fitTitle: (html: string) => ({ html, scale: 1, overflow: false }), openingOverflow: () => false } as unknown as Measurer;

const chapter = (id: string, kind: PreparedChapter['kind'] = 'body'): PreparedChapter => ({
  id, kind, number: kind === 'body' ? 1 : 0, label: '', title: id, titleRuns: [], blocks: [], notes: new Map(), warnings: [], text: '', fixes: 0,
});
const bodyPages = (n: number, id: string): PageData[] =>
  Array.from({ length: n }, (_, i) => ({ kind: i ? 'body' : 'opening', frames: [[`<p>${id} ${i + 1}</p>`]], notes: [], chapter: id }));

/** 排一冊：正扉頁＋版權頁兩頁書前，正文 bodyCount 頁（可再加一章書後資料） */
function compose(bodyCount: number, front: Partial<FrontMatter> = {}, medium: 'print' | 'pdf' | 'epub' = 'print', back = 0) {
  const project = createProject('blank');
  project.content.titleLine1 = '書名';
  const base = defaultInterior('tc');
  const interior = { ...base, front: { ...base.front, toc: false, colophon: false, ...front } };
  const chapters = [chapter('c1'), ...(back ? [chapter('b1', 'back')] : [])];
  const layouts = new Map<string, ChapterLayout>([
    ['c1', { pages: bodyPages(bodyCount, 'c1'), headings: [], warnings: [] }],
    ...(back ? [['b1', { pages: bodyPages(back, 'b1'), headings: [], warnings: [] }] as [string, ChapterLayout]] : []),
  ]);
  return composeVolume({ project, interior, volume: 0, chapters, layouts, startPage: 1, measurer, medium });
}

describe('書末空白紙', () => {
  it('舊專案沒有這一項時視為要加；關掉的設定可往返', () => {
    const it = defaultInterior('tc');
    expect(it.front.endLeaf).toBeUndefined();
    expect(endLeafActive(it.front, 'print')).toBe(true);
    expect(parseInterior(JSON.parse(JSON.stringify({ ...it, front: { ...it.front, endLeaf: false } })), 'tc', 1)?.front.endLeaf).toBe(false);
    expect(parseInterior(JSON.parse(JSON.stringify({ ...it, front: { ...it.front, endLeaf: 'x' } })), 'tc', 1)?.front).not.toHaveProperty('endLeaf');
  });

  it('只加在印刷版，電子 PDF 與 EPUB 不加', () => {
    expect(endLeafActive({}, 'print')).toBe(true);
    expect(endLeafActive({ endLeaf: false }, 'print')).toBe(false);
    expect(endLeafActive({}, 'pdf')).toBe(false);
    expect(endLeafActive({}, 'epub')).toBe(false);
    expect(compose(4, {}, 'pdf').endBlank).toBe(0);
    expect(compose(4, {}, 'pdf').pages.length).toBe(compose(4, { endLeaf: false, frontLeaf: false }).pages.length);
  });

  it('最後一頁在偶數頁（左）時，直接加兩頁空白', () => {
    const off = compose(4, { endLeaf: false });
    const on = compose(4);
    expect(off.pages.length % 2).toBe(0);
    expect(on.pages.length - off.pages.length).toBe(2);
    expect(on.endBlank).toBe(2);
    const tail = on.pages.slice(-2);
    expect(tail.map((p) => p.kind)).toEqual(['blank', 'blank']);
    expect(tail.every((p) => p.endLeaf && !p.showFolio && !p.showHead)).toBe(true);
    expect(tail[0]!.recto).toBe(true);
  });

  it('最後一頁在奇數頁（右）時，先補背面，再加一整張，總頁數仍是偶數', () => {
    const off = compose(3, { endLeaf: false });
    const on = compose(3);
    expect(off.pages.length % 2).toBe(1);
    expect(on.pages.length).toBe(printPages(off.pages.length) + 2);
    expect(on.pages.length % 2).toBe(0);
    expect(on.endBlank).toBe(3);
    // 最後一頁印字的頁之後有三頁空白：它的背面，加上一整張空白紙
    const lastPrinted = on.pages.map((p) => p.kind).lastIndexOf('opening') + 2;
    expect(on.pages.length - 1 - lastPrinted).toBe(3);
  });

  it('排在書後資料之後；正文頁碼範圍不含空白紙，下一冊接續頁碼不變', () => {
    const off = compose(4, { endLeaf: false }, 'print', 3);
    const on = compose(4, {}, 'print', 3);
    expect(on.pages.map((p) => p.chapter ?? '').lastIndexOf('b1')).toBe(off.pages.length - 1);
    expect(on.bodyLast).toBe(off.bodyLast);
    expect(on.bodyFirst).toBe(off.bodyFirst);
  });

  it('品質檢查不把書末空白紙當成連續空白頁', () => {
    const on = compose(3);
    expect(pageFindings(on).filter((f) => f.id.startsWith('blank-'))).toEqual([]);
    const manual = { ...on, pages: [...on.pages.slice(0, 2), { ...on.pages.at(-1)!, endLeaf: undefined }, { ...on.pages.at(-1)!, endLeaf: undefined }, ...on.pages.slice(2)] };
    expect(pageFindings(manual).some((f) => f.id.startsWith('blank-'))).toBe(true);
  });

  it('寫入開本的頁數多兩頁：書脊多一張紙、預檢與印製規格單用新頁數', () => {
    const off = printPages(compose(4, { endLeaf: false }).pages.length);
    const on = printPages(compose(4).pages.length);
    expect(on - off).toBe(2);
    const paper = { paperThickness: 0.1, bindingAllowance: 0 };
    expect(suggestedSpine({ ...paper, pages: on })! - suggestedSpine({ ...paper, pages: off })!).toBeCloseTo(0.1, 5);
    const spec = createProject('blank').volumes[0]!.spec;
    expect(checkTypesetPages({ ...spec, pages: on }, compose(4).pages.length, 'print')).toBeNull();
    expect(checkTypesetPages({ ...spec, pages: off }, compose(4).pages.length, 'print')?.title).toContain(`內文排出 ${on} 頁`);
    expect(signatureFill(on, 16).signatures * 16).toBeGreaterThanOrEqual(on);
  });

  it('開關改變時排版指紋跟著變，舊的排版結果視為過期', () => {
    const p = createProject('blank');
    p.interior = defaultInterior('tc');
    const a = typesetSignature(p, 0);
    p.interior.front = { ...p.interior.front, endLeaf: false };
    expect(typesetSignature(p, 0)).not.toBe(a);
  });
});
