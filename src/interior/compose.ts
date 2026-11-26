/** 把各章排好的頁面組成一冊：扉頁、版權頁、目錄、書前章節、正文與書後，配上頁碼與書眉。 */
import { colophonText } from '../core/colophon';
import { authorNames, bookOf, fullTitle } from '../core/project';
import type { Interior, Project } from '../core/types';
import type { ChapterLayout, Measurer, PageData, PreparedChapter } from './engine';
import { flowAtoms } from './engine';
import { esc, roman } from './render';

export interface ComposedPage extends PageData {
  recto: boolean;
  folio: string;
  head: string;
  showFolio: boolean;
  showHead: boolean;
}

export interface TocEntry {
  level: 1 | 2 | 3;
  num: string;
  text: string;
  folio: string;
  page: number;
  chapter: string;
}

export interface ComposedVolume {
  pages: ComposedPage[];
  /** 正文第一頁與最後一頁的頁碼（沒有正文時 last = first - 1） */
  bodyFirst: number;
  bodyLast: number;
  /** 書前頁（羅馬數字頁碼）頁數 */
  frontCount: number;
  toc: TocEntry[];
  /** 各章第一頁在本冊的位置（0 起） */
  chapterStart: Record<string, number>;
  warnings: string[];
}

export function titlePageHTML(project: Project, volume: number): string {
  const c = project.content;
  const book = bookOf(project, volume);
  const line2 = c.titleLine2.trim() ? `<span class="ip-t-l2">${c.titleConnector.trim() ? `${esc(c.titleConnector.trim())}` : ''}${esc(c.titleLine2.trim())}</span>` : '';
  const title = c.titleLine1.trim() || c.titleLine2.trim() ? `<span class="ip-t-l1">${esc(c.titleLine1.trim())}</span>${line2}` : esc(project.name);
  const names = authorNames(c);
  return `<div class="ip-title">
<h1 class="ip-t-main">${title}</h1>
${c.subtitle.trim() ? `<p class="ip-t-sub">${esc(c.subtitle.trim())}</p>` : ''}
${book.volumeLabel ? `<p class="ip-t-vol">${esc(book.volumeLabel)}</p>` : ''}
<p class="ip-t-authors">${names.map(esc).join('\u3000')}${names.length ? `<span class="ip-t-role">${esc(c.authorRole.trim())}</span>` : ''}</p>
<p class="ip-t-pub">${esc(c.publisherZh.trim())}</p>
</div>`;
}

export function colophonPageHTML(project: Project, volume: number): string {
  const t = colophonText(project, volume);
  return `<div class="ip-colophon">
<div class="ip-cip">${t.cip.map((l, i) => `<p${i === 0 ? ' class="ip-cip-head"' : ''}>${esc(l)}</p>`).join('')}</div>
<dl class="ip-crows">${t.rows.map(([k, v]) => `<div><dt>${esc(k)}</dt><dd>${esc(v)}</dd></div>`).join('')}</dl>
${t.notice ? `<p class="ip-cnotice">${esc(t.notice)}</p>` : ''}
</div>`;
}

const tocHTML = (e: Omit<TocEntry, 'page' | 'chapter'>) =>
  `<p class="ip-toc l${e.level}">${e.num ? `<span class="ip-toc-n">${esc(e.num)}</span>` : ''}<span class="ip-toc-t">${esc(e.text)}</span><span class="ip-toc-d"></span><span class="ip-toc-p">${esc(e.folio)}</span></p>`;

export interface ComposeInput {
  project: Project;
  interior: Interior;
  volume: number;
  chapters: PreparedChapter[];
  layouts: Map<string, ChapterLayout>;
  /** 正文起始頁碼 */
  startPage: number;
  measurer: Measurer;
}

export function composeVolume({ project, interior, volume, chapters, layouts, startPage, measurer }: ComposeInput): ComposedVolume {
  const { layout, front } = interior;
  const bookTitle = fullTitle(project.content) || project.name;
  const fronts = chapters.filter((c) => c.kind === 'front');
  const mains = chapters.filter((c) => c.kind !== 'front');
  const warnings = chapters.flatMap((c) => layouts.get(c.id)?.warnings ?? []);

  const build = (tocPages: PageData[]) => {
    const pages: (PageData & { title?: string })[] = [];
    const blank = (): PageData => ({ kind: 'blank', frames: [], notes: [] });
    const toRecto = () => {
      if (pages.length % 2 === 1) pages.push(blank());
    };
    if (front.titlePage) {
      pages.push({ kind: 'title', frames: [], notes: [], html: titlePageHTML(project, volume) });
      pages.push(front.colophon ? { kind: 'colophon', frames: [], notes: [], html: colophonPageHTML(project, volume) } : blank());
    } else if (front.colophon) {
      pages.push(blank());
      pages.push({ kind: 'colophon', frames: [], notes: [], html: colophonPageHTML(project, volume) });
    }
    const chapterStart: Record<string, number> = {};
    const placeChapter = (c: PreparedChapter) => {
      if (layout.chapterRecto) toRecto();
      chapterStart[c.id] = pages.length;
      for (const p of layouts.get(c.id)?.pages ?? []) pages.push({ ...p, title: c.title });
    };
    let tocStart = -1;
    if (tocPages.length) {
      toRecto();
      tocStart = pages.length;
      for (const p of tocPages) pages.push({ ...p, title: front.tocTitle });
    }
    fronts.forEach(placeChapter);
    toRecto();
    const bodyStart = pages.length;
    mains.forEach(placeChapter);
    return { pages, chapterStart, bodyStart, tocStart };
  };

  const folioAt = (idx: number, bodyStart: number) => (idx < bodyStart ? roman(idx + 1) : String(startPage + idx - bodyStart));

  const entriesFor = (r: ReturnType<typeof build>): TocEntry[] => {
    const out: TocEntry[] = [];
    for (const c of chapters) {
      const l = layouts.get(c.id);
      const start = r.chapterStart[c.id];
      if (!l || start === undefined) continue;
      for (const h of l.headings) {
        if (h.level > front.tocDepth) continue;
        const page = start + h.page;
        out.push({ level: h.level, num: h.num, text: h.text, folio: folioAt(page, r.bodyStart), page, chapter: c.id });
      }
    }
    return out;
  };

  const tocSpan = `<header class="ip-chead kind-toc"><h1 class="ip-ctitle">${esc(front.tocTitle)}</h1><span class="ip-corn" aria-hidden="true"></span></header>`;
  let tocPages: PageData[] = [];
  let r = build([]);
  let toc: TocEntry[] = [];
  if (front.toc && chapters.length) {
    // 目錄頁數會影響後面的頁碼，排兩到三輪直到穩定
    for (let pass = 0; pass < 3; pass++) {
      toc = entriesFor(r);
      const next = flowAtoms(measurer, 'toc-first', 'toc', tocSpan, toc.map(tocHTML));
      const changed = next.length !== tocPages.length;
      tocPages = next;
      r = build(tocPages);
      if (!changed) break;
    }
    toc = entriesFor(r);
    tocPages = flowAtoms(measurer, 'toc-first', 'toc', tocSpan, toc.map(tocHTML));
    r = build(tocPages);
  }

  const pages: ComposedPage[] = r.pages.map((p, idx) => {
    const recto = idx % 2 === 0;
    const isBody = p.kind === 'body' || p.kind === 'toc';
    let head = '';
    if (isBody && layout.runningHead !== 'none') head = !recto && layout.runningHead === 'both' ? bookTitle : (p.title ?? '');
    const special = p.kind === 'title' || p.kind === 'colophon' || p.kind === 'blank';
    const opening = p.kind === 'opening' || p.kind === 'toc-first';
    return {
      ...p,
      recto,
      folio: folioAt(idx, r.bodyStart),
      head,
      showHead: !!head,
      showFolio: !special && !(opening && layout.folio === 'top-outer'),
    };
  });
  const bodyCount = pages.length - r.bodyStart;
  return {
    pages,
    bodyFirst: startPage,
    bodyLast: startPage + bodyCount - 1,
    frontCount: r.bodyStart,
    toc,
    chapterStart: r.chapterStart,
    warnings,
  };
}

/** 一頁的最終 HTML（預覽與列印共用）。 */
export function pageHTML(p: ComposedPage, index: number): string {
  const cls = `ip-page ${p.recto ? 'is-recto' : 'is-verso'} kind-${p.kind}${p.overflow ? ' is-overflow' : ''}`;
  const head = p.showHead ? `<div class="ip-rh"><span class="ip-rh-t">${esc(p.head)}</span></div>` : '';
  const folio = p.showFolio ? `<div class="ip-folio"><span>${esc(p.folio)}</span></div>` : '';
  const body = p.html
    ? `<div class="ip-body ip-special">${p.html}</div>`
    : p.kind === 'blank'
      ? ''
      : `<div class="ip-body"><div class="ip-span">${p.span ?? ''}</div><div class="ip-cols">${p.frames.map((f) => `<div class="ip-frame">${f.join('')}</div>`).join('')}</div><div class="ip-notes">${p.notes.join('')}</div></div>`;
  return `<div class="${cls}" data-index="${index}"${p.chapter ? ` data-chapter="${esc(p.chapter)}"` : ''}>${head}${body}${folio}</div>`;
}

/** 依輸入的頁碼找頁：先比對頁面上印的頁碼（12、iii），找不到再當成第幾張（#12 或純數字超出頁碼範圍時）。 */
export function findPageIndex(pages: { folio: string }[], query: string): number {
  const q = query.trim().toLowerCase().replace(/^(第|p\.?\s*)/, '').replace(/頁$|页$/, '').trim();
  if (!q) return -1;
  if (q.startsWith('#')) {
    const n = Number(q.slice(1));
    return Number.isInteger(n) && n >= 1 && n <= pages.length ? n - 1 : -1;
  }
  const exact = pages.findIndex((p) => p.folio.toLowerCase() === q);
  if (exact >= 0) return exact;
  const n = Number(q);
  return Number.isInteger(n) && n >= 1 && n <= pages.length ? n - 1 : -1;
}
