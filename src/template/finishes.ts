import type { FinishProcess, FinishTarget, Style } from '../core/types';
import { isEngineTemplate } from './coverTemplates';

/**
 * 特殊工藝（燙金、燙銀、局部 UV、擊凸、壓凹）。
 * 每個工藝輸出一張與封面同尺寸、同位置的版：要加工的元素印成 100% 黑，其餘留白；
 * 另有刀模版（裁切、折線、書槽、出血）給印廠核對。
 */

export const FINISH_PROCESSES: { id: FinishProcess; label: string; file: string; color: string }[] = [
  { id: 'gold', label: '燙金', file: 'Foil_Gold', color: '#C9A227' },
  { id: 'silver', label: '燙銀', file: 'Foil_Silver', color: '#9AA4AE' },
  { id: 'uv', label: '局部 UV', file: 'Spot_UV', color: '#3BA3D0' },
  { id: 'emboss', label: '擊凸', file: 'Emboss', color: '#8D6E63' },
  { id: 'deboss', label: '壓凹', file: 'Deboss', color: '#5D4037' },
];

/** 可加工的封面元素與對應的選擇器（Jacket 的結構）。 */
export const FINISH_TARGETS: { id: FinishTarget; label: string; selector: string }[] = [
  { id: 'title', label: '封面書名', selector: '.face .title' },
  { id: 'subtitle', label: '副書名', selector: '.face .subline' },
  { id: 'author', label: '封面作者', selector: '.face .author' },
  { id: 'pinyin', label: '書名拼音', selector: '.face .pinyin' },
  { id: 'volume', label: '冊次標示', selector: '[data-field="volumeLabel"]' },
  { id: 'watermark', label: '書法水印', selector: '.face .wm' },
  { id: 'ornament', label: '封面裝飾（大字、印章、飾線）', selector: '.face .big-char, .face .seal, .face .orn' },
  { id: 'image', label: '封面圖片', selector: '.face .cover-img, .face .panel-art' },
  { id: 'frontPress', label: '封面出版社標誌', selector: '.face .press-wrap' },
  { id: 'spineTitle', label: '書脊書名', selector: '.spine .s-title' },
  { id: 'spineAuthor', label: '書脊作者', selector: '.spine .s-author' },
  { id: 'spinePress', label: '書脊出版社標誌', selector: '.spine .spine-press' },
];

export type Plate = FinishProcess | 'dieline';

export const plateLabel = (p: Plate) => (p === 'dieline' ? '刀模版' : `${FINISH_PROCESSES.find((x) => x.id === p)?.label ?? p}版`);
export const plateFile = (p: Plate) => (p === 'dieline' ? 'Dieline' : FINISH_PROCESSES.find((x) => x.id === p)?.file ?? p);

export const finishesOf = (style: Style) => style.finishes ?? {};

/** 這本書用到哪些工藝（依固定順序）。新母版的工藝版尚未接入（加工範圍的選擇器只對 Jacket 版面有效），一律不輸出。 */
export const usedProcesses = (style: Style): FinishProcess[] => {
  if (isEngineTemplate(style.template)) return [];
  const used = new Set(Object.values(finishesOf(style)).flat());
  return FINISH_PROCESSES.map((p) => p.id).filter((id) => used.has(id));
};

export function selectorsFor(style: Style, process: FinishProcess): string[] {
  const f = finishesOf(style);
  return FINISH_TARGETS.filter((t) => f[t.id]?.includes(process)).map((t) => t.selector);
}

/** 工藝版的樣式：只留下要加工的元素並一律印成 100% 黑。 */
export function plateCss(style: Style, plate: Plate, scope = '.psg-sheet[data-plate]'): string {
  const base = `${scope}{background:#fff!important}${scope} .psg-bleed-band{display:none!important}${scope} .psg-jacket,${scope} .psg-jacket *,${scope} .psg-cover-engine,${scope} .psg-cover-engine *{visibility:hidden!important;box-shadow:none!important}`;
  if (plate === 'dieline') return base;
  const sel = selectorsFor(style, plate).flatMap((s) => s.split(',').map((x) => `${scope} ${x.trim()}`));
  if (!sel.length) return base;
  const all = sel.join(',');
  const deep = sel.map((s) => `${s} *`).join(',');
  return `${base}${all},${deep}{visibility:visible!important}${all}{filter:brightness(0)!important;opacity:1!important}`;
}

/** 編輯畫面上標出加工範圍的虛線框。 */
export function finishPreviewCss(style: Style, scope: string): string {
  return usedProcesses(style).map((p) => {
    const color = FINISH_PROCESSES.find((x) => x.id === p)!.color;
    const sel = selectorsFor(style, p).flatMap((s) => s.split(',').map((x) => `${scope} ${x.trim()}`)).join(',');
    return sel ? `${sel}{outline:1.5px dashed ${color};outline-offset:1px}` : '';
  }).join('');
}
