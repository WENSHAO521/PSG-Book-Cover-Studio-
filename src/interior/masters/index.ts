/**
 * 正文模板：組版引擎用的模板介面。
 *
 * - 2026-12-03 起為「全球 10 大出版國」十款；參考板 A–E 六款與更早的 48 款刪除，舊書開啟時換成新模板（使用者決定）。
 * - 舊書稿記錄的舊模板 ID 由 LEGACY_TO_MASTER 對應到新模板，開啟時改用新模板的預設值。
 * - 章首構圖：每款一種構圖，圖版按頁面比例縮放，換開本也不變形。
 */
import type { InteriorLayout } from '../../core/types';
import { CATALOG, RETIRED_MASTERS, SERIES, type CatalogEntry, type SeriesId } from './catalog';
import { SPECS, type Layout, type MasterSpec } from './specs';
import { ARTS } from './arts';

/** 章首圖版的預設圖（目前十款都沒有預設圖：韓式留白的章首上方留白可放使用者自己的圖）。 */
export const DEFAULT_PLATES: Record<string, { url: string; objectId: number; width: number; height: number; credit: string }> = {};

/** 這款模板章首的預設圖版（沒有的話 undefined） */
export const defaultPlateOf = (id: string) => { const a = openingOf(id)?.art; return a ? DEFAULT_PLATES[a] : undefined; };

export { CATALOG, RETIRED_MASTERS, SERIES, SPECS, ARTS };
export type { CatalogEntry, SeriesId, MasterSpec, Layout };

/** 逐款手排的章首構圖（目前沒有；各款的構圖寫在 SPECS.layout）。 */
const SIGNATURE_OPENINGS: Record<string, Layout> = {};

const ENTRY = new Map(CATALOG.map((c) => [c.id, c]));

export const MASTER_IDS = CATALOG.map((c) => c.id);
export const isMasterId = (id: string) => ENTRY.has(id);
export const masterEntry = (id: string): CatalogEntry | undefined => ENTRY.get(id);
export const masterSpec = (id: string): MasterSpec | undefined => SPECS[id];

/** 母版雙欄欄距。 */
export function masterColumnGap(layout: Pick<InteriorLayout, 'template' | 'masterRevision' | 'columns'>): number {
  const spec = SPECS[layout.template];
  return layout.columns === 2 && spec?.cols === 2 ? spec.gutter ?? 6 : 6;
}

/** 手動換成黑體／楷體時使用所選字族的常規字重。 */
export function masterBodyWeight(layout: Pick<InteriorLayout, 'template' | 'masterRevision' | 'bodyFont'>): 300 | 400 {
  return layout.bodyFont === 'serif' && SPECS[layout.template]?.body.font === 'serif-light' ? 300 : 400;
}

/** 章首構圖參數 */
export function openingOf(id: string): Layout | undefined {
  const s = SPECS[id];
  if (!s) return undefined;
  return s.layout ? { ...s.layout, ...(s.layout.kind === 'dark' ? { dark: true } : {}) } : SIGNATURE_OPENINGS[id];
}

/** 舊模板 ID → 新模板：2026-11 以前的 40 款取總目錄裡第一個列出該舊 ID 的模板；2026-12-02 刪除的 48 款依 RETIRED_MASTERS。 */
export const LEGACY_TO_MASTER: Record<string, string> = (() => {
  const out: Record<string, string> = {};
  for (const c of CATALOG) for (const old of c.legacy) out[old] ??= c.id;
  return { ...out, ...RETIRED_MASTERS };
})();

/**
 * 引擎的特殊網格與版面功能，各掛在適合的模板上：
 * baseline 基線網格（法式、英倫純字排）、verticalGrid 直排網格（和式縱書）、facing／parallel 左右對照（國標政經的雙語對照）、
 * spread 跨頁圖版（韓式留白）。asymmetric、modular 兩種雙欄網格目前沒有模板使用。
 */
export const PILOT: Record<'baseline' | 'verticalGrid' | 'facing' | 'spread' | 'asymmetric' | 'modular', readonly string[]> = {
  baseline: ['psg-fr-gallimard', 'psg-uk-penguin'],
  verticalGrid: ['psg-jp-bunko'],
  facing: ['psg-cn-gb'],
  spread: ['psg-kr-essay'],
  asymmetric: [],
  modular: [],
};

/** 英文書（章號 Chapter 1、西文字族在前、彎引號）：十款都是中文書版式，目前沒有英文母版。 */
export const ENGLISH_MASTERS = new Set<string>([]);

/**
 * 正文細部（表格、程式碼、方框、直排規則）沿用的排印底層。
 * 新版橫排母版不再載入舊底版視覺規則；直排使用共用直排排印底層。
 */
export function masterBase(id: string, vertical: boolean): string {
  const legacy = ENTRY.get(id)?.legacy ?? [];
  if (vertical) return legacy.find((l) => l.startsWith('v-')) ?? 'v-classic';
  return legacy.find((l) => !l.startsWith('v-')) ?? 'classic';
}

/* ---------------- 章首構圖：裝飾層 HTML ---------------- */

const artCache = new Map<string, string>();
/** 生成裝飾（舊 API 名保留；新版 ID 僅回傳目前的 CSS 圖案）。 */
export function artSVG(id: string): string {
  let v = artCache.get(id);
  if (v === undefined) {
    const a = ARTS[id];
    v = a ? a.make(a.w, a.h) : '';
    artCache.set(id, v);
  }
  return v;
}

const pct = (v: number, of: number) => `${+((v / of) * 100).toFixed(3)}%`;

/** 插畫框：位置以設計開本的百分比表示；w、h 是設計開本上的毫米數（算解析度用） */
interface ArtSlot {
  art: string;
  box: Record<string, string>;
  cls: string;
  w: number;
  h: number;
}

/** 自訂插畫：圖片庫裡的圖 */
export interface ArtImage {
  src: string;
  width: number;
  height: number;
}

/** 插畫設定（與 core/types 的 OpeningArt 同形，這裡只取用到的欄位，避免循環引用） */
export interface ArtSetting {
  mode: 'default' | 'off' | 'custom';
  opacity: number;
  scale: number;
  x: number;
  y: number;
  fit: 'cover' | 'contain';
}

const escAttr = (t: string) => t.replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;');

function slotHTML(slot: ArtSlot, set?: ArtSetting, image?: ArtImage): string {
  if (set?.mode === 'off') return '';
  const custom = set?.mode === 'custom' && image;
  const box = { ...slot.box };
  if (set && (set.scale !== 100 || set.x || set.y)) box.transform = `translate(${set.x}%, ${set.y}%) scale(${set.scale / 100})`;
  const style = Object.entries(box).map(([k, v]) => `${k}:${v}`).join(';');
  const plate = custom ? undefined : DEFAULT_PLATES[slot.art];
  if (plate) return `<div class="psg-art ${slot.cls}" data-art="${slot.art}" data-medium="museum-image" data-source-object="${plate.objectId}" style="${style}"><img src="${escAttr(plate.url)}" alt="" style="width:100%;height:100%;display:block;object-fit:cover"></div>`;
  // 沒有預設圖、也沒有自訂圖：留空（不印任何替代插畫）
  if (!custom) return '';
  return `<div class="psg-art ${slot.cls} is-custom" data-art="custom" data-medium="image" style="${style}"><img src="${escAttr(image.src)}" alt="" style="width:100%;height:100%;display:block;object-fit:${set.fit}"></div>`;
}

export interface OpeningPlacement {
  /** 章名區塊頂端距頁頂（佔頁高比例） */
  top: number;
  /** 章名區塊距切口、訂口（佔頁寬比例） */
  outer: number;
  inner: number;
  align: 'left' | 'center';
}

/** Pure typographic designs are independent of the artwork registry.
 * Coordinates use the recommended trim and scale with the actual page.
 * Marks carry no invented manuscript text or data. */
export const TYPOGRAPHIC_OPENINGS: Readonly<Partial<Record<string, { motif: string; top: number; align: 'left'|'center'; pieces: number }>>> = {};

/** Formal opening placement; the production gallery uses the same engine. */
export function openingPlacement(id: string): OpeningPlacement | undefined {
  const s = SPECS[id];
  const L = openingOf(id);
  if (!s || !L) return undefined;
  const [W, H] = s.trim;
  const sz = L.size ?? 60;
  const out = s.m.o / W;
  const inn = s.m.i / W;
  const A = L.art ? ARTS[L.art] : undefined;
  // Universal proof geometry. Title and art occupy separate normalized regions.
  const universal: Record<string, OpeningPlacement> = {
  };

  if(universal[id])return universal[id];
  const type = TYPOGRAPHIC_OPENINGS[id];
  if(type) return {top:type.top,outer:L.kind==='band'||L.kind==='split'?(sz+14)/W:out,inner:inn,align:type.align};
  switch (L.kind) {
    case 'bottom-art':
    case 'english':
    case 'dark':
      return { top: (L.dark && L.kind === 'bottom-art' ? 40 : 34) / H, outer: out, inner: inn, align: 'left' };
    case 'band':
      return { top: 40 / H, outer: (sz + 14) / W, inner: inn, align: 'left' };
    case 'giant':
      return { top: 84 / H, outer: out, inner: inn, align: 'left' };
    case 'object':
      return { top: (42 + sz + 14) / H, outer: out, inner: inn, align: 'center' };
    case 'split':
      return { top: 0.42, outer: (sz + 12) / W, inner: inn, align: 'left' };
    case 'corner':
      return { top: Math.max((A?.h ?? 0) + 8, H * 0.5) / H, outer: out + 0.06, inner: inn, align: 'left' };
    case 'circle':
      return { top: 36 / H, outer: out, inner: inn, align: 'center' };
    case 'disc':
      return { top: (34 + sz + 16) / H, outer: out, inner: inn, align: 'center' };
    case 'top-art': {
      const h = A ? Math.min(A.h, (A.h * W) / A.w) : 0;
      const top = L.size === 0 ? 0 : 22;
      return { top: (top + h + 20) / H, outer: out, inner: inn, align: 'left' };
    }
    case 'torii':
      return { top: 36 / H, outer: out, inner: inn, align: 'left' };
  }
}

/**
 * 章首頁的裝飾層（插畫、色帶、大數字、深色底）。
 * 放在頁面座標（.ip-page）上；`.at-outer` 由 CSS 依奇偶頁放到切口一側。
 */
function layoutDeco(id: string, num: number, label = ''): (string | ArtSlot)[] {
  const s = SPECS[id];
  const L = openingOf(id);
  if (!s || !L) return [];
  const [W, H] = s.trim;
  const sz = L.size ?? 60;
  const A = L.art ? ARTS[L.art] : undefined;
  const no = num > 0 ? String(num).padStart(2, '0') : '';
  const parts: (string | ArtSlot)[] = [];
  const art = (id: string | undefined, box: Record<string, string>, w: number, h: number, cls = '') => {
    if (id && ARTS[id]) parts.push({ art: id, box, cls, w, h });
  };
  // Reuse stable art IDs and the same slot API for custom art, opacity and PPI.
  // The new slots follow the approved Universal R2 compositions.
  if (L.dark) parts.push('<div class="psg-bg"></div>');
  switch (L.kind) {
    case 'bottom-art':
    case 'dark':
    case 'english':
      art(L.art, { left: '0', right: '0', bottom: '0', height: pct(sz, H) }, W, sz);
      break;
    case 'band':
      if (L.band === 'art') art(L.art, { top: '0', bottom: '0', width: pct(sz, W) }, sz, H, 'at-outer');
      else parts.push(`<div class="psg-band at-outer" style="width:${pct(sz, W)}">${L.bandText || sz < 15 || !no ? '' : `<span class="psg-band-no">${no}</span>`}</div>`);
      // 樣張上的直書文字是示意書名；正式排版改印本章章號（第一章）
      if (L.bandText && label) parts.push(`<div class="psg-vtext at-outer" style="width:${pct(sz, W)}">${label.replace(/&/g, '&amp;').replace(/</g, '&lt;')}</div>`);
      if (L.band === 'solid' && A) art(L.art, { bottom: '0', width: pct(A.w, W), height: pct(A.h, H) }, A.w, A.h, 'at-inner');
      break;
    case 'giant':
      if (sz > 0 && sz < 10) parts.push(`<div class="psg-strip at-outer" style="width:${pct(sz, W)}"></div>`);
      if (no) parts.push(`<div class="psg-num nf-${L.numFont ?? 'serif'}" style="top:${pct(30, H)}">${no}</div>`);
      break;
    case 'object':
      art(L.art, { left: `calc(50% - ${pct(sz / 2, W)})`, top: pct(42, H), width: pct(sz, W), 'aspect-ratio': '1' }, sz, sz);
      break;
    case 'split':
      parts.push(`<div class="psg-split at-outer" style="width:${pct(sz, W)}">${no ? `<span>${no}</span>` : ''}</div>`);
      break;
    case 'corner':
      if (A) art(L.art, { top: '0', width: pct(A.w, W), height: pct(A.h, H) }, A.w, A.h, 'at-outer');
      break;
    case 'circle':
      art(L.art, { left: `calc(50% - ${pct(sz / 2, W)})`, top: pct(H - sz - 46, H), width: pct(sz, W), 'aspect-ratio': '1' }, sz, sz, 'psg-circle');
      break;
    case 'disc':
      parts.push(`<div class="psg-disc" style="left:calc(50% - ${pct(sz / 2, W)});top:${pct(34, H)};width:${pct(sz, W)}"></div>`);
      break;
    case 'top-art':
      if (A) {
        const full = L.size === 0;
        const w = Math.min(A.w, W);
        if (full) art(L.art, { left: '0', right: '0', top: '0', height: pct((A.h * W) / A.w, H) }, W, (A.h * W) / A.w);
        else art(L.art, { left: `calc(50% - ${pct(w / 2, W)})`, top: pct(22, H), width: pct(w, W), height: pct((A.h * w) / A.w, H) }, w, (A.h * w) / A.w);
      }
      break;
    case 'torii':
      if (A) art(L.art, { left: `calc(50% - ${pct(A.w / 2, W)})`, bottom: pct(22, H), width: pct(A.w, W), height: pct(A.h, H) }, A.w, A.h);
      break;
  }
  const type=TYPOGRAPHIC_OPENINGS[id];
  if(type)parts.push(`<div class="psg-type-mark type-${type.motif}" data-composition="${type.motif}">${'<i></i>'.repeat(type.pieces)}</div>`);
  return parts;
}

/**
 * 章首頁的裝飾層（插畫、色帶、大數字、深色底）。
 * 放在頁面座標（.ip-page）上；`.at-outer` 由 CSS 依奇偶頁放到切口一側。
 * set 是使用者的插畫設定：關閉、換成自訂圖片、透明度、大小與位移。
 */
export function openingDecoHTML(id: string, num: number, label = '', set?: ArtSetting, image?: ArtImage): string {
  const L = openingOf(id);
  if (!L) return '';
  const html = layoutDeco(id, num, label).map((p) => (typeof p === 'string' ? p : slotHTML(p, set, image))).join('');
  return `<div class="psg-deco k-${L.kind}" aria-hidden="true">${html}</div>`;
}

export const hasOpeningArt = (id: string): boolean => layoutDeco(id, 1).some((part) => typeof part !== 'string');


/** 主插畫框在實際開本上的大小（毫米）；沒有插畫的構圖返回 undefined */
export function openingArtFrame(id: string, page: { width: number; height: number }, scale = 100): { w: number; h: number } | undefined {
  const s = SPECS[id];
  if (!s) return undefined;
  const slot = layoutDeco(id, 1).find((p): p is ArtSlot => typeof p !== 'string');
  if (!slot) return undefined;
  const [W, H] = s.trim;
  // 寬度按頁寬比例、高度按頁高比例（與 CSS 百分比定位一致）；正方形框跟寬度
  const w = (slot.w / W) * page.width * (scale / 100);
  const h = (slot.box['aspect-ratio'] ? (slot.w / W) * page.width : (slot.h / H) * page.height) * (scale / 100);
  return { w, h };
}

/** 自訂插畫在印刷尺寸上的有效解析度（ppi）。cover 以填滿插畫框計算，contain 以整張放進框計算。 */
export function artPPI(img: { width: number; height: number }, frame: { w: number; h: number }, fit: 'cover' | 'contain'): number {
  const mmPerPx = fit === 'cover' ? Math.max(frame.w / img.width, frame.h / img.height) : Math.min(frame.w / img.width, frame.h / img.height);
  return Math.round(25.4 / mmPerPx);
}


/** 書眉、標題語氣等細部 class（.ip-book 上） */
export function masterClasses(id: string): string {
  const s = SPECS[id];
  const L = openingOf(id);
  if (!s || !L) return '';
  const tone = (s.tone ?? '').split(/\s+/).filter(Boolean).map((t) => `tn-${t}`);
  return ['psg', `mk-${L.kind}`, L.dark ? 'mk-dark-page' : '', `rhs-${s.rh}`, `hf-${s.head}`, ...tone].filter(Boolean).join(' ');
}

/**
 * 各母版的標題字級（pt）、章名字重與字距（em）、節與小節標題（正文字號的倍數）。
 *
 * 定字號的原則：
 * - 章名約為正文的 2–2.6 倍；開本越大、構圖越疏，倍數越高（185×260 以上 26–32 pt，148×210 以下 17–20 pt）。
 * - 章號是章名上方的標籤，約為章名的 0.35–0.5 倍；黑體與西文標籤更小，字距拉開。
 * - 宋體學術用 600–700 字重；文學、東亞與小開本用 400–500，靠字距撐出氣韻；楷體只有常規字重。
 * - 現代、應用系列用粗黑體、字距收緊；深色章首頁用細字重（300）反白，避免墨色擴散。
 * - 節標題（##）1.2–1.4 倍、小節（###）1.05–1.12 倍，密排與小開本取低值。
 */
export interface HeadType {
  label: number;
  title: number;
  weight: number;
  /** 章名字距（em） */
  track: number;
  h2: number;
  h3: number;
}

const T = (label: number, title: number, weight: number, track: number, h2 = 1.3, h3 = 1.1): HeadType => ({ label, title, weight, track, h2, h3 });

const HEAD_TYPE: Record<string, HeadType> = {
  // A 東亞學術
  'psg-cn-gb': T(10.5, 20, 700, 0.06, 1.2, 1.06),
  'psg-tw-wenku': T(10, 22, 400, 0.14, 1.22, 1.06),
  'psg-jp-bunko': T(9, 20, 700, 0.1, 1.2, 1.05),
  'psg-kr-essay': T(9.5, 24, 700, 0, 1.25, 1.08),
  // B 歐美人文：中軸、細字重
  'psg-uk-penguin': T(9, 22, 500, 0.04, 1.2, 1.06),
  'psg-us-chicago': T(9, 22, 800, 0, 1.25, 1.08),
  'psg-fr-gallimard': T(9, 21, 400, 0.08, 1.18, 1.05),
  // C 現代網格：粗黑體
  'psg-de-bauhaus': T(10, 22, 800, 0, 1.3, 1.1),
  'psg-ch-swiss': T(10, 24, 800, -0.01, 1.3, 1.1),
  'psg-se-nordic': T(9, 22, 700, 0, 1.25, 1.08),
};

/** 母版的標題字級設定 */
export const masterHeadType = (id: string): HeadType => HEAD_TYPE[id] ?? T(10, 22, 700, 0.08);

/** 章首頁的章號與章名字號（pt）：每款母版的預設值，可在版式設定裡改 */
export function masterHeadSizes(id: string): { label: number; title: number } {
  const t = masterHeadType(id);
  return { label: t.label, title: t.title };
}

/** 母版 CSS 變數（顏色、章名位置、章首字號） */
export function masterVars(id: string): Record<string, string> {
  const s = SPECS[id];
  const p = openingPlacement(id);
  if (!s || !p) return {};
  return {
    '--accent': s.accent,
    '--accent2': s.accent2 ?? s.accent,
    '--ink': s.ink,
    '--c-top': String(+p.top.toFixed(4)),
    '--c-out': String(+p.outer.toFixed(4)),
    '--c-in': String(+p.inner.toFixed(4)),
    '--c-align': p.align,
    '--c-label': `${masterHeadType(id).label}pt`,
    '--c-title': `${masterHeadType(id).title}pt`,
    '--c-weight': String(masterHeadType(id).weight),
    '--c-track': `${masterHeadType(id).track}em`,
    '--h2': `${masterHeadType(id).h2}em`,
    '--h3': `${masterHeadType(id).h3}em`,
  };
}
