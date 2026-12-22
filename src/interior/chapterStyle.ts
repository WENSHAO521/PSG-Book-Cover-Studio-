import type { ChapterStyle, InteriorImage } from '../core/types';
import { esc } from './render';

/**
 * 通用章首樣式：與母版無關的章首構圖，任何母版都能套用（直排書不套用）。
 * 章名區塊的位置寫在 header 的 inline style 上，量測頁與成品頁一致；圖片、色帶畫在頁面座標的裝飾層。
 */

/** 有圖片框的構圖 */
export const IMAGE_STYLES = new Set<ChapterStyle['kind']>(['image-top', 'image-bottom', 'image-side', 'background']);
/** 色帶或圖片會蓋到正文的構圖，一律獨佔一頁 */
const ALWAYS_DEDICATED = new Set<ChapterStyle['kind']>(['band', 'image-bottom', 'image-side', 'block']);

export const chapterStyleDedicated = (cs: ChapterStyle) => cs.dedicated || ALWAYS_DEDICATED.has(cs.kind);
export const chapterStyleForcesDedicated = (kind: ChapterStyle['kind']) => ALWAYS_DEDICATED.has(kind);

/** 這本書的正文章首用通用樣式（直排書沿用母版章首）。 */
export { genericOpening } from './openingRule';

/** 章名區塊的 class 與 style（加在 .ip-chead 上）。 */
export function chapterStyleHead(cs: ChapterStyle, titlePt?: number, labelPt?: number): { cls: string; style: string } {
  // 頂部圖片：章名至少排在圖片下方
  const top = cs.kind === 'image-top' ? Math.max(cs.top, cs.imageSize + 5) : cs.top;
  const vars = [
    `--cs-top:${top / 100}`,
    `--cs-align:${cs.align}`,
    `--cs-size:${cs.imageSize / 100}`,
    ...(cs.color ? [`--cs-color:${cs.color}`] : []),
    ...(titlePt ? [`--cs-title:${titlePt}pt`] : []),
    ...(labelPt ? [`--cs-label:${labelPt}pt`] : []),
  ];
  return { cls: `cs cs-${cs.kind} cs-a-${cs.align}${cs.rule ? '' : ' cs-norule'}`, style: vars.join(';') };
}

/** 章首頁的裝飾層：圖片框或色帶。 */
export function chapterStyleDeco(cs: ChapterStyle, num: number, images: InteriorImage[]): string {
  const color = cs.color ? `--cs-color:${cs.color};` : '';
  const img = cs.imageId ? images.find((i) => i.id === cs.imageId) : undefined;
  const pic = img ? `<img src="${esc(img.src)}" alt="" style="object-fit:${cs.fit};opacity:${cs.opacity / 100}">` : '';
  const size = `${cs.imageSize}%`;
  let inner: string;
  switch (cs.kind) {
    case 'image-top': inner = pic && `<div class="cs-img" style="left:0;right:0;top:0;height:${size}">${pic}</div>`; break;
    case 'image-bottom': inner = pic && `<div class="cs-img" style="left:0;right:0;bottom:0;height:${size}">${pic}</div>`; break;
    case 'image-side': inner = pic && `<div class="cs-img cs-outer" style="top:0;bottom:0;width:${size}">${pic}</div>`; break;
    case 'background': inner = pic && `<div class="cs-img" style="inset:0">${pic}</div>`; break;
    case 'block': inner = `<div class="cs-block" style="left:0;right:0;top:0;height:${size}">${pic}</div>`; break;
    case 'band': inner = `<div class="cs-band cs-outer" style="width:${size}">${pic}${num > 0 ? `<span class="cs-band-no">${String(num).padStart(2, '0')}</span>` : ''}</div>`; break;
    default: inner = '';
  }
  return `<div class="ip-csdeco cs-deco-${cs.kind}" style="${color}" aria-hidden="true">${inner}</div>`;
}

/** 章首圖片框的印刷尺寸（mm），算解析度用；沒有圖片框回傳 undefined。 */
export function chapterStyleFrame(cs: ChapterStyle, page: { width: number; height: number }): { w: number; h: number } | undefined {
  const s = cs.imageSize / 100;
  switch (cs.kind) {
    case 'image-top':
    case 'image-bottom': return { w: page.width, h: page.height * s };
    case 'image-side':
    case 'band': return { w: page.width * s, h: page.height };
    case 'background': return { w: page.width, h: page.height };
    case 'block': return { w: page.width, h: page.height * s };
    default: return undefined;
  }
}
