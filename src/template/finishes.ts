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

/**
 * 可加工的封面元素與對應的選擇器：selector 用於文衡與舊模板（Jacket 的結構），
 * engine 用於新母版（逐元素鍵 data-el 與母版的結構層、圖像層）；沒有 engine 的項目新母版不提供。
 */
export const FINISH_TARGETS: { id: FinishTarget; label: string; selector: string; engine?: string; engineLabel?: string }[] = [
  { id: 'title', label: '封面書名', selector: '.face .title', engine: '[data-el="front.title"]' },
  { id: 'subtitle', label: '副書名', selector: '.face .subline', engine: '[data-el="front.subtitle"]' },
  { id: 'author', label: '封面作者', selector: '.face .author', engine: '[data-el="front.authors"]' },
  { id: 'pinyin', label: '書名拼音', selector: '.face .pinyin', engine: '[data-el="front.pinyin"]' },
  { id: 'volume', label: '冊次標示', selector: '[data-field="volumeLabel"]', engine: '[data-el="front.volume"], [data-el="spine.volume"]' },
  { id: 'watermark', label: '書法水印', selector: '.face .wm' },
  { id: 'ornament', label: '封面裝飾（大字、印章、飾線）', selector: '.face .big-char, .face .seal, .face .orn', engine: '.cm-base', engineLabel: '框線、色塊與飾線（母版結構層，整個展開面）' },
  { id: 'image', label: '封面圖片', selector: '.face .cover-img, .face .panel-art', engine: '.cm-deco', engineLabel: '圖像與裝飾層（館藏圖像、資料圖形，整個展開面）' },
  { id: 'frontPress', label: '封面出版社標誌', selector: '.face .press-wrap', engine: '[data-panel="front"] .cm-logo, [data-el="front.publisher"]', engineLabel: '封面出版社標誌與社名' },
  { id: 'spineTitle', label: '書脊書名', selector: '.spine .s-title', engine: '[data-el="spine.title"], [data-el="spine.spineTitle"]' },
  { id: 'spineAuthor', label: '書脊作者', selector: '.spine .s-author', engine: '[data-el="spine.authors"]' },
  { id: 'spinePress', label: '書脊出版社標誌', selector: '.spine .spine-press', engine: '[data-panel="spine"] .cm-logo, [data-el="spine.publisher"]', engineLabel: '書脊出版社標誌與社名' },
];

/** 元素的疊印副本（data-ghost-of，例如金石書名的反白半截）跟原元素上同一塊版。 */
const withGhosts = (sel: string) => sel.replace(/\[data-el="([^"]+)"\]/g, (m, k: string) => `${m}, [data-ghost-of="${k}"]`);

/** 這款模板可加工的元素（新母版用 engine 選擇器）。 */
export function finishTargets(template: string): { id: FinishTarget; label: string; selector: string }[] {
  if (!isEngineTemplate(template)) return FINISH_TARGETS;
  return FINISH_TARGETS.filter((t) => t.engine).map((t) => ({ id: t.id, label: t.engineLabel ?? t.label, selector: withGhosts(t.engine!) }));
}

export type Plate = FinishProcess | 'dieline';

export const plateLabel = (p: Plate) => (p === 'dieline' ? '刀模版' : `${FINISH_PROCESSES.find((x) => x.id === p)?.label ?? p}版`);
export const plateFile = (p: Plate) => (p === 'dieline' ? 'Dieline' : FINISH_PROCESSES.find((x) => x.id === p)?.file ?? p);

export const finishesOf = (style: Style) => style.finishes ?? {};

/** 這本書用到哪些工藝（依固定順序）；這款模板沒有的加工元素不算。 */
export const usedProcesses = (style: Style): FinishProcess[] => {
  const f = finishesOf(style);
  const used = new Set(finishTargets(style.template).flatMap((t) => f[t.id] ?? []));
  return FINISH_PROCESSES.map((p) => p.id).filter((id) => used.has(id));
};

export function selectorsFor(style: Style, process: FinishProcess): string[] {
  const f = finishesOf(style);
  return finishTargets(style.template).filter((t) => f[t.id]?.includes(process)).map((t) => t.selector);
}

/** 工藝版的樣式：只留下要加工的元素並一律印成 100% 黑。 */
export function plateCss(style: Style, plate: Plate, scope = '.psg-sheet[data-plate]'): string {
  const base = `${scope}{background:#fff!important}${scope} .psg-bleed-band{display:none!important}${scope} .psg-jacket,${scope} .psg-jacket *,${scope} .psg-cover-engine,${scope} .psg-cover-engine *{visibility:hidden!important;box-shadow:none!important}`;
  if (plate === 'dieline') return base;
  const raw = selectorsFor(style, plate).flatMap((s) => s.split(',').map((x) => x.trim()));
  // 專業編輯隱藏的元素不上版
  const sel = raw.map((x) => `${scope} ${x}:not([data-hidden])`);
  if (!sel.length) return base;
  const all = sel.join(',');
  const deep = sel.map((s) => `${s} *`).join(',');
  // 新母版的結構層與圖像層畫在 SVG 裡，SVG 內部元素不吃 CSS 濾鏡，改在外層的 SVG 與 HTML 圖層上整層壓黑（其餘內容已隱藏）
  const layers = raw.some((x) => x === '.cm-base' || x === '.cm-deco') ? `${scope} .cm-svg,${scope} .cm-layer{filter:brightness(0)!important}` : '';
  return `${base}${all},${deep}{visibility:visible!important}${all}{filter:brightness(0)!important;opacity:1!important}${layers}`;
}

/** 編輯畫面上標出加工範圍的虛線框。 */
export function finishPreviewCss(style: Style, scope: string): string {
  return usedProcesses(style).map((p) => {
    const color = FINISH_PROCESSES.find((x) => x.id === p)!.color;
    const sel = selectorsFor(style, p).flatMap((s) => s.split(',').map((x) => `${scope} ${x.trim()}`)).join(',');
    return sel ? `${sel}{outline:1.5px dashed ${color};outline-offset:1px}` : '';
  }).join('');
}

/**
 * 母版設計規格建議的工藝（例如「書名壓凹」「章徽與書名燙金」）中能直接對應的部分：
 * 只認五種工藝，元素只對應書名；框線、紋樣、圖像等落在哪一層因母版而異，由使用者在表格裡勾選。
 * 「A 或 B」只取第一種；規格寫「無」、燙色、紙張或布面等沒有對應版的不轉。
 */
export function craftSuggestion(craft: string): { target: FinishTarget; process: FinishProcess }[] {
  const text = craft.split(/[；;]/)[0] ?? '';
  const PROC: [RegExp, FinishProcess][] = [[/燙金/, 'gold'], [/燙銀/, 'silver'], [/局部\s*UV/i, 'uv'], [/壓凸|擊凸/, 'emboss'], [/壓凹/, 'deboss']];
  const first = PROC.map(([re, p]) => ({ p, at: text.search(re) })).filter((x) => x.at >= 0).sort((a, b) => a.at - b.at)[0];
  return first && /書名/.test(text) ? [{ target: 'title', process: first.p }] : [];
}
