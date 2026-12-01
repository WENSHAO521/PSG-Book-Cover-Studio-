import type { InteriorImage, PageOverlay } from '../core/types';
import { esc } from './render';

/** 判斷頁面圖片是否放在某一頁時需要的頁面資訊。 */
export interface OverlayPage {
  /** 本冊第幾張（0 起） */
  index: number;
  kind: string;
  chapter?: string;
  /** 印在頁面上的頁碼（目錄用的 folio，不含前後符號） */
  folio: string;
  recto: boolean;
  /** 書前（羅馬數字頁碼）的頁 */
  front: boolean;
  /** 編首頁 */
  part: boolean;
  /** 所在章節屬於書前、正文或書後 */
  matter?: 'front' | 'body' | 'back';
}

/** 解析「3, 12-15, iii, #5」：頁碼或頁碼區間（阿拉伯數字），羅馬數字只比對單頁，#n 表示第 n 張。 */
export function pageListMatcher(text: string): (page: Pick<OverlayPage, 'index' | 'folio'>) => boolean {
  const parts = text.split(/[,，、;；\s]+/).map((s) => s.trim().toLowerCase()).filter(Boolean);
  const singles = new Set<string>();
  const sheets = new Set<number>();
  const ranges: [number, number][] = [];
  for (const p of parts) {
    const sheet = /^#(\d+)$/.exec(p);
    if (sheet) { sheets.add(Number(sheet[1]) - 1); continue; }
    const range = /^(\d+)\s*[-–—~～至到]\s*(\d+)$/.exec(p);
    if (range) {
      const a = Number(range[1]);
      const b = Number(range[2]);
      ranges.push([Math.min(a, b), Math.max(a, b)]);
      continue;
    }
    singles.add(p);
  }
  return (page) => {
    if (sheets.has(page.index)) return true;
    const f = page.folio.toLowerCase();
    if (singles.has(f)) return true;
    const n = /^\d+$/.test(f) ? Number(f) : NaN;
    return Number.isFinite(n) && ranges.some(([a, b]) => n >= a && n <= b);
  };
}

/** 這張頁面圖片要不要放在這一頁。空白頁一律不放。 */
export function overlayOnPage(o: PageOverlay, page: OverlayPage): boolean {
  if (o.hidden || page.kind === 'blank') return false;
  if (o.side === 'recto' && !page.recto) return false;
  if (o.side === 'verso' && page.recto) return false;
  const opening = page.kind === 'opening';
  switch (o.scope) {
    case 'all': return true;
    case 'body': return page.kind === 'body';
    case 'opening': return opening && !page.part;
    case 'part': return opening && page.part;
    case 'front': return page.front;
    case 'title': return page.kind === 'title';
    case 'toc': return page.kind === 'toc' || page.kind === 'toc-first';
    case 'index': return page.kind === 'index' || page.kind === 'index-first';
    case 'front-opening': return opening && !page.part && page.matter === 'front';
    case 'back-opening': return opening && !page.part && page.matter === 'back';
    case 'chapter': return !!o.chapter && page.chapter === o.chapter && (o.chapterPages === 'all' || opening);
    case 'pages': return !!o.pages && pageListMatcher(o.pages)(page);
    default: return false;
  }
}

/** 頁面圖片的 HTML：絕對定位在成品頁上，以中心點與頁寬百分比放置；偶數頁可左右對調。 */
export function overlayHTML(o: PageOverlay, image: InteriorImage, recto: boolean): string {
  const flip = o.mirror && !recto;
  const x = flip ? 100 - o.x : o.x;
  const style = `left:${x}%;top:${o.y}%;width:${o.width}%;${o.opacity < 100 ? `opacity:${o.opacity / 100};` : ''}aspect-ratio:${image.width} / ${image.height}`;
  return `<div class="ip-ov is-${o.layer}" data-ov="${esc(o.id)}"${flip ? ' data-flip="1"' : ''} style="${style}"><img src="${esc(image.src)}" alt="" draggable="false"></div>`;
}

/** 某一頁的頁面圖片，分成文字下方與上方兩層。 */
export function pageOverlays(list: PageOverlay[] | undefined, images: InteriorImage[], page: OverlayPage): { below: string; above: string } {
  let below = '';
  let above = '';
  for (const o of list ?? []) {
    if (!overlayOnPage(o, page)) continue;
    const image = images.find((i) => i.id === o.imageId);
    if (!image) continue;
    const html = overlayHTML(o, image, page.recto);
    if (o.layer === 'above') above += html;
    else below += html;
  }
  return { below, above };
}

/** 頁面圖片印出來的有效解析度：寬度 = 頁寬 × 百分比。 */
export function overlayPPI(o: Pick<PageOverlay, 'width'>, image: Pick<InteriorImage, 'width'>, trimWidth: number): number {
  const mm = (trimWidth * o.width) / 100;
  return mm > 0 ? Math.round(image.width / (mm / 25.4)) : 0;
}

export const OVERLAY_SCOPES: [PageOverlay['scope'], string][] = [
  ['opening', '每章章首頁（含序、後記等）'],
  ['body', '正文頁'],
  ['all', '每一頁'],
  ['title', '扉頁'],
  ['part', '編首頁'],
  ['toc', '目錄頁'],
  ['front-opening', '書前章首頁（序、前言等）'],
  ['back-opening', '書後章首頁（後記、參考文獻等）'],
  ['index', '索引頁'],
  ['front', '書前所有頁'],
  ['chapter', '指定章節'],
  ['pages', '指定頁碼'],
];
