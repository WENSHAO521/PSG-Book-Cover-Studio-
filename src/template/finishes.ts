import type { FinishProcess, FinishTarget, LegacyFinishTarget, Style } from '../core/types';
import { isEngineRendered, isEngineTemplate } from './coverTemplates';
import { filterChain } from '../finish/filters';
import { finishSettingsOf } from '../finish/model';

/**
 * 特殊工藝（燙金、燙銀、局部 UV、擊凸、壓凹）的加工對象、選擇器與各種輸出樣式。
 *
 * 加工對象有兩種：
 *   - 逐元素加工鍵 el:<元素鍵>：元素鍵就是封面 DOM 上的 data-el（出版元素、圖像）或 data-fx（框線、色塊、紋樣、點題字等結構元素）。
 *     同一圖層裡的元素各自獨立加工，加工範圍是元素實際畫出來的字形、線條或圖形（不含外框矩形）。
 *   - 舊版分類（title、ornament、image…）：歷史書稿與舊模板沿用；新母版讀取時展開成逐元素選擇器，不再整層上版。
 *
 * 每個工藝輸出一張與封面同尺寸、同位置的版：要加工的元素印成 100% 黑，其餘留白；另有刀模版給印廠核對。
 */

export const FINISH_PROCESSES: { id: FinishProcess; label: string; file: string; color: string }[] = [
  { id: 'gold', label: '燙金', file: 'Foil_Gold', color: '#C9A227' },
  { id: 'silver', label: '燙銀', file: 'Foil_Silver', color: '#9AA4AE' },
  { id: 'uv', label: '局部 UV', file: 'Spot_UV', color: '#3BA3D0' },
  { id: 'emboss', label: '擊凸', file: 'Emboss', color: '#8D6E63' },
  { id: 'deboss', label: '壓凹', file: 'Deboss', color: '#5D4037' },
];

export const processLabel = (p: FinishProcess) => FINISH_PROCESSES.find((x) => x.id === p)?.label ?? p;

/**
 * 舊版分類與對應的選擇器：selector 用於文衡與舊模板（Jacket 的結構），engine 用於新母版（展開成逐元素選擇器）。
 */
export const FINISH_TARGETS: { id: LegacyFinishTarget; label: string; selector: string; engine?: string; engineLabel?: string }[] = [
  { id: 'title', label: '封面書名', selector: '.face .title', engine: '[data-el="front.title"]' },
  { id: 'subtitle', label: '副書名', selector: '.face .subline', engine: '[data-el="front.subtitle"]' },
  { id: 'author', label: '封面作者', selector: '.face .author', engine: '[data-el="front.authors"]' },
  { id: 'pinyin', label: '書名拼音', selector: '.face .pinyin', engine: '[data-el="front.pinyin"]' },
  { id: 'volume', label: '冊次標示', selector: '[data-field="volumeLabel"]', engine: '[data-el="front.volume"], [data-el="spine.volume"]' },
  { id: 'watermark', label: '書法水印', selector: '.face .wm' },
  {
    id: 'ornament', label: '封面裝飾（大字、印章、飾線）', selector: '.face .big-char, .face .seal, .face .orn',
    // 逐元素：框線、色塊、飾線、紋樣、幾何圖形、書系色塊、巨字、點題字（各自一個加工範圍，不再整層壓黑）
    engine: '[data-fx^="base."], [data-fx$=".frame"], [data-fx="front.title.hi"], [data-fx="front.slip"], [data-el^="front.shape"], [data-el="front.seriesMark"], [data-el^="front.big"], [data-el^="deco:"]',
    engineLabel: '框線、色塊、飾線與幾何圖形（逐元素）',
  },
  {
    id: 'image', label: '封面圖片', selector: '.face .cover-img, .face .panel-art',
    engine: '[data-el^="art."]:not([data-layer], [data-el="art.texture"])', engineLabel: '圖像（逐張）',
  },
  { id: 'frontPress', label: '封面出版社標誌', selector: '.face .press-wrap', engine: '[data-panel="front"] .cm-logo, [data-el="front.publisher"]', engineLabel: '封面出版社標誌與社名' },
  { id: 'spineTitle', label: '書脊書名', selector: '.spine .cm-s-title', engine: '[data-el="spine.title"], [data-el="spine.spineTitle"]' },
  { id: 'spineAuthor', label: '書脊作者', selector: '.spine .cm-s-author', engine: '[data-el="spine.authors"]' },
  { id: 'spinePress', label: '書脊出版社標誌', selector: '.spine :is(.cm-logo, .cm-press-zh, .cm-press-en)', engine: '[data-panel="spine"] .cm-logo, [data-el="spine.publisher"]', engineLabel: '書脊出版社標誌與社名' },
];

export const LEGACY_TARGET_IDS = FINISH_TARGETS.map((t) => t.id);
export const isLegacyTarget = (t: string): t is LegacyFinishTarget => (LEGACY_TARGET_IDS as string[]).includes(t);
export const isElTarget = (t: string): t is `el:${string}` => t.startsWith('el:');
export const elTarget = (key: string) => `el:${key}` as FinishTarget;
export const elKeyOf = (t: string) => (isElTarget(t) ? t.slice(3) : null);
/** 元素鍵：出版元素、圖像、結構元素的永久 ID（例如 front.title、art.main、base.frame、art.main.cut）。 */
export const ELEMENT_KEY = /^[A-Za-z0-9][A-Za-z0-9._:#-]{0,80}$/;

const q = (k: string) => k.replace(/["\\]/g, '\\$&');
/** 一個元素鍵的選擇器（含疊印副本：金石書名的反白半截跟原元素上同一塊版）。 */
export const elSelector = (key: string) => `[data-el="${q(key)}"], [data-fx="${q(key)}"], [data-ghost-of="${q(key)}"]`;

/** 元素的疊印副本（data-ghost-of）跟原元素上同一塊版。 */
const withGhosts = (sel: string) => sel.replace(/\[data-el="([^"]+)"\]/g, (m, k: string) => `${m}, [data-ghost-of="${k}"]`);

/** 這款模板可用的舊版分類加工對象（歷史書稿相容；新母版的設定面板改用逐元素）。 */
export function finishTargets(template: string): { id: LegacyFinishTarget; label: string; selector: string }[] {
  // 文衡：封面與書脊的文字沿用原版結構，書稿圖片改由引擎畫在 .face 之外（art.user）
  if (isEngineRendered(template) && !isEngineTemplate(template)) return FINISH_TARGETS.map((t) => (t.id === 'image' ? { ...t, selector: '[data-el="art.user"]' } : t));
  if (!isEngineTemplate(template)) return FINISH_TARGETS;
  return FINISH_TARGETS.filter((t) => t.engine).map((t) => ({ id: t.id, label: t.engineLabel ?? t.label, selector: withGhosts(t.engine!) }));
}

/** 這款模板支援逐元素加工（引擎渲染：新母版與文衡）。舊模板只有分類。 */
export const supportsElements = (template: string) => isEngineRendered(template);

/** 加工對象的選擇器；這款模板沒有的對象回傳 null。 */
export function targetSelector(template: string, t: string): string | null {
  const k = elKeyOf(t);
  if (k) return supportsElements(template) && ELEMENT_KEY.test(k) ? elSelector(k) : null;
  return finishTargets(template).find((x) => x.id === t)?.selector ?? null;
}

export type Plate = FinishProcess | 'dieline';

export const plateLabel = (p: Plate) => (p === 'dieline' ? '刀模版' : `${processLabel(p)}版`);
export const plateFile = (p: Plate) => (p === 'dieline' ? 'Dieline' : FINISH_PROCESSES.find((x) => x.id === p)?.file ?? p);

export const finishesOf = (style: Style) => style.finishes ?? {};

/** 生效的加工設定：每個對象的選擇器與工藝（依固定順序）；這款模板沒有的對象略過。 */
export function finishEntries(style: Style): { target: FinishTarget; selector: string; processes: FinishProcess[]; blind: boolean }[] {
  const f = finishesOf(style);
  const blind = new Set(style.finishSettings?.blind ?? []);
  const order = FINISH_PROCESSES.map((p) => p.id);
  return (Object.keys(f) as FinishTarget[]).flatMap((t) => {
    const list = f[t];
    const selector = list?.length ? targetSelector(style.template, t) : null;
    if (!selector || !list) return [];
    return [{ target: t, selector, processes: order.filter((p) => list.includes(p)), blind: blind.has(t) }];
  });
}

/** 這本書用到哪些工藝（依固定順序）；這款模板沒有的加工元素不算。 */
export const usedProcesses = (style: Style): FinishProcess[] => {
  const used = new Set(finishEntries(style).flatMap((e) => e.processes));
  return FINISH_PROCESSES.map((p) => p.id).filter((id) => used.has(id));
};

export function selectorsFor(style: Style, process: FinishProcess): string[] {
  return finishEntries(style).filter((e) => e.processes.includes(process)).map((e) => e.selector);
}

const parts = (sels: string[]) => sels.flatMap((s) => s.split(/,(?![^(]*\))/).map((x) => x.trim())).filter(Boolean);
/** 隱藏的元素（含被隱藏的整個圖層裡的元素）不上版、不做效果。 */
const visible = (x: string) => `${x}:not([data-hidden], [data-hidden] *)`;

/** 工藝版的樣式：只留下要加工的元素，以遮罩濾鏡把實際輪廓印成 100% 黑。需要畫面裡有 FinishDefs（psgfx-mask）。 */
export function plateCss(style: Style, plate: Plate, scope = '.psg-sheet[data-plate]'): string {
  const base = `${scope}{background:#fff!important}${scope} .psg-bleed-band{display:none!important}${scope} .psg-jacket,${scope} .psg-jacket *,${scope} .psg-cover-engine,${scope} .psg-cover-engine *{visibility:hidden!important;box-shadow:none!important}`;
  if (plate === 'dieline') return base;
  const sel = parts(selectorsFor(style, plate)).map((x) => `${scope} ${visible(x)}`);
  if (!sel.length) return base;
  const all = sel.join(',');
  const deep = sel.map((s) => `${s} *`).join(',');
  return `${base}${all},${deep}{visibility:visible!important}${all}{filter:url(#psgfx-mask)!important;opacity:1!important;mix-blend-mode:normal!important}`;
}

/** 一個選擇器在兩種座標系（新母版的毫米、文衡與舊模板的設計像素）各一條規則。 */
function unitRules(scope: string, sel: string, body: (u: 'e' | 'j') => string): string {
  const e = parts([sel]).map((x) => `${scope} ${x}`).join(',');
  const j = parts([sel]).map((x) => `${scope} .psg-jacket ${x}`).join(',');
  return `${e}{${body('e')}}${j}{${body('j')}}`;
}

/**
 * 工藝效果預覽（螢幕模擬）：每個加工元素套上材質與凹凸濾鏡鏈。需要畫面裡有 FinishDefs。
 * 巢狀的同組加工（例如書名與其中一段都設燙金）只在外層套一次，避免重複疊加。
 */
export function effectCss(style: Style, scope: string): string {
  const s = finishSettingsOf(style).sim;
  const entries = finishEntries(style);
  return entries.map((e) => {
    const same = entries.filter((x) => x.processes.join() === e.processes.join() && x.blind === e.blind).flatMap((x) => parts([x.selector]));
    const guard = `:not(:is(${same.join(',')}) *)`;
    const sel = parts([e.selector]).map((x) => visible(x) + guard).join(',');
    const foil = e.processes.includes('gold') || e.processes.includes('silver');
    return unitRules(scope, sel, (u) => `filter:var(--fx-pre,) ${filterChain(s, e.processes, e.blind, u)}!important;${foil ? 'opacity:1!important;' : ''}`)
      + parts([e.selector]).filter((x) => x.includes('.cut')).map((x) => `${scope} ${visible(x)}{opacity:1!important;mix-blend-mode:normal!important}`).join('');
  }).join('');
}

/**
 * 正式印刷主印版：設定為「鏤空」的工藝，加工處印成紙白（各分色都不上墨）；無色擊凸／壓凹的元素不印墨。
 * 預設保留（與舊版輸出相同），主印版不含任何模擬像素。
 */
export function knockoutCss(style: Style, scope: string): string {
  const st = finishSettingsOf(style);
  const entries = finishEntries(style);
  const ko = entries.filter((e) => e.processes.some((p) => st.prod.underprint[p] === 'knockout'));
  const blind = entries.filter((e) => e.blind && !e.processes.some((p) => p === 'gold' || p === 'silver' || p === 'uv') && !ko.includes(e));
  const a = parts(ko.map((e) => e.selector)).map((x) => `${scope} ${visible(x)}`).join(',');
  const b = parts(blind.map((e) => e.selector)).map((x) => `${scope} ${x}`).join(',');
  return (a ? `${a}{filter:brightness(0) invert(1)!important;opacity:1!important;mix-blend-mode:normal!important}` : '') + (b ? `${b}{visibility:hidden!important}` : '');
}

/** 編輯畫面上標出加工範圍的虛線框（屬於「輔助線」，與工藝效果預覽各自獨立）。 */
export function finishPreviewCss(style: Style, scope: string): string {
  return usedProcesses(style).map((p) => {
    const color = FINISH_PROCESSES.find((x) => x.id === p)!.color;
    const sel = parts(selectorsFor(style, p)).map((x) => `${scope} ${x}:not([data-fx$=".cut"])`).join(',');
    return sel ? `${sel}{outline:1.5px dashed ${color};outline-offset:1px}` : '';
  }).join('');
}

/* ---------------- 相容與衝突規則 ---------------- */

/** 同一元素上不能同時設定的工藝（擊凸與壓凹互斥）。 */
export function excludes(current: FinishProcess[], p: FinishProcess): FinishProcess | null {
  if (p === 'emboss' && current.includes('deboss')) return 'deboss';
  if (p === 'deboss' && current.includes('emboss')) return 'emboss';
  return null;
}

export interface FinishIssue {
  id: string;
  severity: 'error' | 'warning' | 'info';
  target?: FinishTarget;
  message: string;
}

/** 單一元素上的工藝組合檢查（不需版面量測）：互斥、金銀同處、UV 疊在燙金燙銀上、無色凹凸配上有色工藝。 */
export function comboIssues(style: Style): FinishIssue[] {
  const out: FinishIssue[] = [];
  for (const e of finishEntries(style)) {
    const has = (p: FinishProcess) => e.processes.includes(p);
    if (has('emboss') && has('deboss')) out.push({ id: 'combo-relief', severity: 'error', target: e.target, message: '同一元素不能同時擊凸與壓凹，請擇一。' });
    if (has('gold') && has('silver')) out.push({ id: 'combo-foils', severity: 'warning', target: e.target, message: '同一元素同時設定燙金與燙銀，兩次燙印會互相覆蓋；預覽只顯示燙金，請與印廠確認或擇一。' });
    if (has('uv') && (has('gold') || has('silver'))) out.push({ id: 'combo-uv-foil', severity: 'info', target: e.target, message: '局部 UV 疊在燙印上，請與印廠確認工序與附著性。' });
    if (e.blind && (has('gold') || has('silver') || has('uv'))) out.push({ id: 'combo-blind', severity: 'info', target: e.target, message: '已設定燙印或 UV，「無色凹凸」不適用，照有色凹凸處理。' });
  }
  return out;
}

/**
 * 舊版整層分類轉成逐元素鍵（第一次逐元素修改時進行，設定的效果不變）。
 * 加工方式合併到各元素；整層設了「無色凹凸」時，原本沒有自己設定的元素也一併設為無色，
 * 已有自己設定的元素保留原本的無色與否。
 * `keysFor` 回傳該分類在封面上對應的元素鍵；回傳空陣列時，該分類直接移除。
 */
export function expandLegacyFinishes(
  finishes: Partial<Record<FinishTarget, FinishProcess[]>>,
  blind: readonly string[] | undefined,
  keysFor: (t: LegacyFinishTarget) => string[],
): { finishes: Partial<Record<FinishTarget, FinishProcess[]>>; blind: string[] } {
  const cur = { ...finishes };
  const b = new Set(blind ?? []);
  for (const t of Object.keys(cur) as FinishTarget[]) {
    if (!isLegacyTarget(t)) continue;
    const list = cur[t] ?? [];
    const wasBlind = b.has(t);
    delete cur[t];
    b.delete(t);
    for (const k of keysFor(t)) {
      const kt = elTarget(k);
      const own = cur[kt];
      const merged = [...new Set([...(own ?? []), ...list])];
      cur[kt] = merged.includes('emboss') && merged.includes('deboss') ? merged.filter((p) => p !== 'deboss') : merged;
      if (wasBlind && !own?.length) b.add(kt);
    }
  }
  return { finishes: cur, blind: [...b] };
}
