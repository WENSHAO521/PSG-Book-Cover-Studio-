import { useEffect } from 'react';
import type { CSSProperties } from 'react';
import type { InteriorLayout, Project } from '../../core/types';
import { interiorOf } from '../../core/interior';
import { pageHTML } from '../../interior/compose';
import type { ComposedPage } from '../../interior/compose';
import { bookClass, bookLang, bookVars, PX_PER_MM } from '../../interior/engine';
import type { PageSize } from '../../interior/engine';
import { paperColorOf } from '../../interior/paperColor';
import { renderLayout } from '../../interior/styles';
import { useTypeset } from '../../interior/useTypeset';
import { pageFromArt } from '../coverArtStore';
import type { PageArt } from '../coverArtStore';
import { renderToCanvas } from '../snapshot';

/** 立體翻頁要用的內頁：正文排版的同一份結果，不另外排。 */
export interface InteriorPages {
  pages: ComposedPage[];
  layout: InteriorLayout;
  size: PageSize;
  paper: string;
}

/** 需要內頁時才掛上：排好後回報一次；稿件、開本或分冊改變、還在重排時回報 null，舊的內頁不能再用。 */
export function InteriorFeed({ project, volume, onPages }: { project: Project; volume: number; onPages: (p: InteriorPages | null) => void }) {
  const ts = useTypeset(project, volume);
  const result = ts.fresh ? ts.result : null;
  useEffect(() => {
    if (!result) { onPages(null); return; }
    const layout = renderLayout(interiorOf(project));
    onPages({ pages: result.pages, layout, size: ts.size, paper: paperColorOf(layout) });
    // 只在排版結果更新時回報
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [result]);
  return null;
}

/** 把一頁畫成影像（與正文預覽同一套樣式），寬約 width 像素；有匯入的內頁圖時改用那張圖。 */
export async function renderPage(p: InteriorPages, index: number, { width = 1200, art = null, bleed = 0 }: { width?: number; art?: PageArt | null; bleed?: number } = {}): Promise<HTMLCanvasElement> {
  const file = art?.files[index - (art.start - 1)];
  if (file) return pageFromArt(file, { ...p.size, bleed }, width);
  const w = p.size.width * PX_PER_MM, h = p.size.height * PX_PER_MM;
  const node = (
    <div className={bookClass(p.layout)} lang={bookLang(p.layout)} style={bookVars(p.layout, p.size) as CSSProperties}>
      <div className="stage-page" style={{ position: 'relative', overflow: 'hidden', width: w, height: h, background: p.paper }} dangerouslySetInnerHTML={{ __html: pageHTML(p.pages[index]!, index) }} />
    </div>
  );
  return renderToCanvas(node, { pixelRatio: Math.min(4, width / w), background: p.paper, select: (host) => host.querySelector<HTMLElement>('.stage-page') });
}

/** 內頁影像的快取：一次畫一頁，最近要看的先畫，太久沒用的丟掉。 */
export class PageStore {
  private readonly done = new Map<number, HTMLCanvasElement>();
  private readonly failed = new Set<number>();
  /** 最近一次畫不出來的原因；那一頁會保持空白 */
  error: string | null = null;
  private queue: number[] = [];
  private current: Promise<void> | null = null;
  private alive = true;

  constructor(private readonly count: number, private readonly draw: (index: number) => Promise<HTMLCanvasElement>, private readonly onChange: () => void, private readonly limit = 14) {}

  get(index: number | null): HTMLCanvasElement | undefined {
    if (index === null) return undefined;
    const c = this.done.get(index);
    // 移到最後，表示剛用過
    if (c) { this.done.delete(index); this.done.set(index, c); }
    return c;
  }

  /** 這幾頁是不是都畫好了（畫不出來的也算，會保持空白） */
  ready(pages: (number | null)[]) { return !pages.some((i) => i !== null && this.missing(i)); }

  private missing = (i: number) => i >= 0 && i < this.count && !this.done.has(i) && !this.failed.has(i);

  /** 排入要用的頁：這次要的排在最前面，之前排的往後。 */
  want(pages: number[]) {
    const next = pages.filter(this.missing);
    this.queue = [...new Set([...next, ...this.queue])].slice(0, this.limit);
    this.run();
  }

  /** 等這幾頁都備好（畫不出來的頁保持空白，不會卡住）。 */
  async load(pages: number[], signal?: AbortSignal) {
    this.want(pages);
    while (this.alive && !signal?.aborted && pages.some(this.missing)) {
      this.want(pages);
      await (this.current ?? Promise.resolve());
    }
  }

  private run() {
    if (this.current || !this.alive) return;
    const index = this.queue.shift();
    if (index === undefined) return;
    if (!this.missing(index)) { this.run(); return; }
    this.current = this.draw(index)
      .then((c) => {
        this.done.set(index, c);
        while (this.done.size > this.limit) this.done.delete(this.done.keys().next().value!);
      }, (e: unknown) => { this.failed.add(index); this.error = e instanceof Error ? e.message : '內頁影像產生失敗'; console.warn('立體翻頁：內頁影像產生失敗', index, e); })
      .then(() => { this.current = null; if (this.alive) { this.onChange(); this.run(); } });
  }

  dispose() { this.alive = false; this.queue = []; this.done.clear(); }
}
