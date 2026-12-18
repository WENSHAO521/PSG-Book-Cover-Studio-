import { describe, expect, it } from 'vitest';
import { defaultInterior, parseInterior } from '../src/core/interior';
import { createProject } from '../src/core/project';
import type { FrontMatter, PageOverlay, PresentationPage } from '../src/core/types';
import { pageFindings } from '../src/interior/check';
import { composeVolume, frontLeafActive } from '../src/interior/compose';
import type { ChapterLayout, Measurer, PageData, PreparedChapter } from '../src/interior/engine';
import { typesetSignature } from '../src/interior/signature';
import { suggestedSpine } from '../src/core/geometry';
import { printPages } from '../src/ui/pageSync';

const measurer = { specialOverflow: () => false, fitTitle: (html: string) => ({ html, scale: 1, overflow: false }), openingOverflow: () => false } as unknown as Measurer;

const chapter = (id: string, kind: PreparedChapter['kind'] = 'body'): PreparedChapter => ({
  id, kind, number: kind === 'body' ? 1 : 0, label: '', title: id, titleRuns: [], blocks: [], notes: new Map(), warnings: [], text: '', fixes: 0,
});
const bodyPages = (n: number, id: string): PageData[] =>
  Array.from({ length: n }, (_, i) => ({ kind: i ? 'body' : 'opening', frames: [[`<p>${id} ${i + 1}</p>`]], notes: [], chapter: id }));

/** 排一冊：正扉頁＋版權頁，可加一章書前序言，正文 bodyCount 頁 */
function compose(bodyCount: number, front: Partial<FrontMatter> = {}, medium: 'print' | 'pdf' | 'epub' = 'print', preface = 0, overlays?: PageOverlay[]) {
  const project = createProject('blank');
  project.content.titleLine1 = '書名';
  const base = defaultInterior('tc');
  const interior = { ...base, front: { ...base.front, toc: false, colophon: false, ...front }, ...(overlays ? { overlays, images: [{ id: 'img', name: 'a.png', src: 'data:image/png;base64,', width: 1000, height: 1000 }] as never } : {}) };
  const chapters = [...(preface ? [chapter('p1', 'front')] : []), chapter('c1')];
  const layouts = new Map<string, ChapterLayout>([
    ...(preface ? [['p1', { pages: bodyPages(preface, 'p1'), headings: [], warnings: [] }] as [string, ChapterLayout]] : []),
    ['c1', { pages: bodyPages(bodyCount, 'c1'), headings: [], warnings: [] }],
  ]);
  return composeVolume({ project, interior, volume: 0, chapters, layouts, startPage: 1, measurer, medium });
}

describe('書前空白紙', () => {
  it('舊專案沒有這一項時視為要加；關掉的設定可往返', () => {
    const it = defaultInterior('tc');
    expect(it.front.frontLeaf).toBeUndefined();
    expect(frontLeafActive(it.front, 'print')).toBe(true);
    expect(parseInterior(JSON.parse(JSON.stringify({ ...it, front: { ...it.front, frontLeaf: false } })), 'tc', 1)?.front.frontLeaf).toBe(false);
    expect(parseInterior(JSON.parse(JSON.stringify({ ...it, front: { ...it.front, frontLeaf: 'x' } })), 'tc', 1)?.front).not.toHaveProperty('frontLeaf');
  });

  it('只加在印刷版，電子 PDF 與 EPUB 不加', () => {
    expect(frontLeafActive({}, 'print')).toBe(true);
    expect(frontLeafActive({ frontLeaf: false }, 'print')).toBe(false);
    expect(frontLeafActive({}, 'pdf')).toBe(false);
    expect(frontLeafActive({}, 'epub')).toBe(false);
    expect(compose(4, {}, 'pdf').frontBlank).toBe(0);
    expect(compose(4, {}, 'pdf').pages[0]!.kind).toBe('title');
  });

  it('放在全書最前面（扉頁之前），多兩頁，之後的單雙頁次序不變', () => {
    const off = compose(4, { frontLeaf: false });
    const on = compose(4);
    expect(on.pages.length - off.pages.length).toBe(2);
    expect(on.frontBlank).toBe(2);
    const head = on.pages.slice(0, 2);
    expect(head.map((p) => p.kind)).toEqual(['blank', 'blank']);
    expect(head.every((p) => p.frontLeaf && !p.showFolio && !p.showHead && p.folio === '')).toBe(true);
    expect(head[0]!.recto).toBe(true);
    expect(on.pages[2]!.kind).toBe('title');
    // 其後每一頁和沒加時同一側（左右頁）、同一個頁碼
    off.pages.forEach((p, i) => {
      const q = on.pages[i + 2]!;
      expect(q.kind).toBe(p.kind);
      expect(q.recto).toBe(p.recto);
      expect(q.folio).toBe(p.folio);
    });
  });

  it('不計書前頁碼：序言的羅馬數字頁碼、書前頁數與正文頁碼範圍都和沒加時一樣', () => {
    const off = compose(4, { frontLeaf: false }, 'print', 3);
    const on = compose(4, {}, 'print', 3);
    // frontCount 是正文第一頁的位置（含空白紙）；扣掉空白紙後的書前頁數不變
    expect(on.frontCount).toBe(off.frontCount + 2);
    expect(on.frontCount - on.frontBlank).toBe(off.frontCount);
    expect(on.pages[on.frontCount]!.chapter).toBe('c1');
    expect(on.bodyFirst).toBe(off.bodyFirst);
    expect(on.bodyLast).toBe(off.bodyLast);
    const folios = (v: typeof on) => v.pages.filter((p) => p.chapter === 'p1').map((p) => p.folio);
    expect(folios(on)).toEqual(folios(off));
    expect(folios(on)[0]).toMatch(/^[ivx]+$/);
  });

  it('和書末空白紙一起算：總頁數仍是偶數', () => {
    for (const n of [3, 4]) {
      const v = compose(n);
      expect(v.pages.length % 2).toBe(0);
      expect(v.frontBlank).toBe(2);
      expect(v.endBlank).toBeGreaterThanOrEqual(2);
      expect(v.pages.length).toBe(printPages(compose(n, { frontLeaf: false, endLeaf: false }).pages.length) + 4);
    }
  });

  it('有贈書頁時不加：贈書頁本來就是寫贈言的那一張', () => {
    const blank: PresentationPage = { on: true, mode: 'blank', place: 'first' };
    for (const place of ['first', 'after-title'] as const) {
      const v = compose(4, { presentation: { ...blank, place } });
      expect(v.frontBlank).toBe(0);
      expect(v.pages.some((p) => p.frontLeaf)).toBe(false);
    }
    // 贈書頁關著時照加
    expect(compose(4, { presentation: { ...blank, on: false } }).frontBlank).toBe(2);
  });

  it('整冊沒有內容時不留空白紙，頁碼範圍和沒加時一樣（下一冊接續頁碼不受影響）', () => {
    const project = createProject('blank');
    const base = defaultInterior('tc');
    const interior = { ...base, front: { ...base.front, toc: false, colophon: false, titlePage: false } };
    const empty = (front: Partial<FrontMatter>) => composeVolume({ project, interior: { ...interior, front: { ...interior.front, ...front } }, volume: 0, chapters: [], layouts: new Map(), startPage: 1, measurer, medium: 'print' });
    const on = empty({});
    const off = empty({ frontLeaf: false, endLeaf: false });
    expect(on.pages).toEqual([]);
    expect(on.frontBlank).toBe(0);
    expect(on.frontCount).toBe(0);
    expect(on.bodyLast).toBe(off.bodyLast);
    expect(on.bodyLast).toBe(0);
  });

  it('品質檢查不把書前空白紙當成連續空白頁', () => {
    const on = compose(4);
    expect(pageFindings(on).filter((f) => f.id.startsWith('blank-'))).toEqual([]);
  });

  it('頁面圖片的「#N 第幾張」不把書前空白紙算進去，和電子 PDF 一致', () => {
    const overlay = { id: 'o', imageId: 'img', scope: 'pages', pages: '#1', side: 'both', layer: 'below', x: 50, y: 50, width: 20, opacity: 1 } as unknown as PageOverlay;
    const pdf = compose(4, {}, 'pdf', 0, [overlay]);
    const print = compose(4, {}, 'print', 0, [overlay]);
    const marked = (v: typeof print) => v.pages.findIndex((p) => !!p.overlayBelow);
    expect(marked(pdf)).toBe(0);
    expect(marked(print)).toBe(2);
  });

  it('寫入開本的頁數多兩頁：書脊多一張紙', () => {
    const off = printPages(compose(4, { frontLeaf: false }).pages.length);
    const on = printPages(compose(4).pages.length);
    expect(on - off).toBe(2);
    const paper = { paperThickness: 0.1, bindingAllowance: 0 };
    expect(suggestedSpine({ ...paper, pages: on })! - suggestedSpine({ ...paper, pages: off })!).toBeCloseTo(0.1, 5);
  });

  it('開關改變時排版指紋跟著變，舊的排版結果視為過期', () => {
    const p = createProject('blank');
    p.interior = defaultInterior('tc');
    const a = typesetSignature(p, 0);
    p.interior.front = { ...p.interior.front, frontLeaf: false };
    expect(typesetSignature(p, 0)).not.toBe(a);
  });
});
