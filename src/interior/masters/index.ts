/**
 * PSG Editorial Masters：組版引擎用的母版介面。
 *
 * - 48 款母版取代原有 40 款正文模板（使用者 2026-11-27 決定）。
 * - 舊書稿記錄的舊模板 ID 由 LEGACY_TO_MASTER 對應到新母版，開啟時改用新母版的預設值。
 * - 章首構圖：每款一種構圖（樣張庫同一套參數），插畫按頁面比例縮放，換開本也不變形。
 */
import type { InteriorLayout } from '../../core/types';
import { CATALOG, SERIES, type CatalogEntry, type SeriesId } from './catalog';
import { SPECS, type Layout, type MasterSpec } from './specs';
import { ARTS } from './arts';
import { ARTWORK_PILOTS, renderEditorialArtwork } from './editorialArtwork';
import { approvedArtworkFor } from './approvedArtwork';
import { UNIVERSAL_R2_ART, isUniversalMaster } from './universalR2';

export { CATALOG, SERIES, SPECS, ARTS };
export type { CatalogEntry, SeriesId, MasterSpec, Layout };

/** 特色母版（41–48）與第一批的三款在樣張庫是逐款手排的章首；引擎用最接近的參數構圖重現。 */
const SIGNATURE_OPENINGS: Record<string, Layout> = {
  'psg-wenheng': { kind: 'bottom-art', art: 'A01-wenheng-landscape', size: 96 },
  'psg-jingwei': { kind: 'giant', numFont: 'sans', size: 0 },
  'psg-qingxu': { kind: 'corner', art: 'A17-qingxu-plum' },
  'psg-ink-landscape': { kind: 'top-art', art: 'A41-ink-landscape-opening', size: 0 },
  'psg-huizhou': { kind: 'top-art', art: 'V42-huizhou-elevation' },
  'psg-dunhuang': { kind: 'object', art: 'V43-dunhuang-caisson', size: 96, dark: true },
  'psg-maritime': { kind: 'top-art', art: 'V44-maritime-rose', size: 0 },
  'psg-cosmic': { kind: 'bottom-art', art: 'V45-cosmic-stars', size: 150, dark: true },
  'psg-urban': { kind: 'bottom-art', art: 'A46-urban-skyline', size: 138 },
  'psg-creative-arts': { kind: 'bottom-art', art: 'V47-arts-composition', size: 150 },
  'psg-natural-sciences': { kind: 'bottom-art', art: 'A48-natural-leaf', size: 140 },
};

const ENTRY = new Map(CATALOG.map((c) => [c.id, c]));

export const MASTER_IDS = CATALOG.map((c) => c.id);
export const isMasterId = (id: string) => ENTRY.has(id);
export const masterEntry = (id: string): CatalogEntry | undefined => ENTRY.get(id);
export const masterSpec = (id: string): MasterSpec | undefined => SPECS[id];

/** 母版雙欄欄距。 */
export function masterColumnGap(layout: Pick<InteriorLayout, 'template' | 'masterRevision' | 'columns'>): number {
  if (layout.template === 'psg-wenheng' && layout.columns === 2) return 5;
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

/** 舊模板 ID → 新母版：取總目錄裡第一個列出該舊 ID 的母版。 */
export const LEGACY_TO_MASTER: Record<string, string> = (() => {
  const out: Record<string, string> = {};
  for (const c of CATALOG) for (const old of c.legacy) out[old] ??= c.id;
  return out;
})();

/** 英文書（章號 Chapter 1、西文字族在前、彎引號） */
export const ENGLISH_MASTERS = new Set(['psg-collegiate']);

/**
 * 正文細部（表格、程式碼、方框、直排規則）沿用的排印底層。
 * 新版橫排母版不再載入舊底版視覺規則；直排使用共用直排排印底層。
 */
export function masterBase(id: string, vertical: boolean): string {
  const legacy = ENTRY.get(id)?.legacy ?? [];
  if (vertical) return legacy.find((l) => l.startsWith('v-')) ?? 'v-classic';
  if (isUniversalMaster(id)) return 'universal';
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
  // A01 4.2: the stable slot is upload-only. Missing images must remain blank.
  if (slot.art === 'A01-wenheng-landscape' && (set?.mode !== 'custom' || !image)) return '';
  const custom = set?.mode === 'custom' && image;
  const approved = custom || UNIVERSAL_R2_ART[slot.art] ? undefined : approvedArtworkFor(slot.art);
  const box = { ...slot.box };
  if (slot.art === 'A01-wenheng-landscape' && custom) box.opacity = String(set.opacity / 100);
  if (set && (set.scale !== 100 || set.x || set.y)) box.transform = `translate(${set.x}%, ${set.y}%) scale(${set.scale / 100})`;
  const style = Object.entries(box).map(([k, v]) => `${k}:${v}`).join(';');
  const inner = custom
    ? `<img src="${escAttr(image.src)}" alt="" style="width:100%;height:100%;display:block;object-fit:${set.fit}">`
    : approved
      ? `<img src="${escAttr(approved.url)}" alt="" data-source-object="${approved.candidate.objectId}" style="width:100%;height:100%;display:block;object-fit:${approved.candidate.fit}">`
      : renderEditorialArtwork(slot.art);
  // New chapter openings must never silently substitute a legacy plate.
  // Keep a diagnostic slot when an asset is missing; the catalogue audit fails it.
  if (!inner) return `<div class="psg-art ${slot.cls}" data-art="${slot.art}" data-medium="missing" style="${style}" aria-hidden="true"></div>`;
  return `<div class="psg-art ${slot.cls}${custom ? ' is-custom' : ''}" data-art="${custom ? 'custom' : slot.art}" data-medium="${custom ? 'image' : approved ? 'museum-image' : ARTWORK_PILOTS[slot.art]?.medium ?? 'missing'}" style="${style}">${inner}</div>`;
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
export const TYPOGRAPHIC_OPENINGS: Readonly<Partial<Record<string, { motif: string; top: number; align: 'left'|'center'; pieces: number }>>> = {
  'psg-jingshi': { motif:'edict', top:.36, align:'left', pieces:8 },
  'psg-jingwei': { motif:'module', top:.42, align:'left', pieces:3 },
  'psg-lixing': { motif:'silence', top:.44, align:'left', pieces:1 },
  'psg-shuju': { motif:'register', top:.23, align:'left', pieces:4 },
  'psg-lunzheng': { motif:'argument', top:.34, align:'left', pieces:2 },
  'psg-collegiate': { motif:'collegiate', top:.27, align:'center', pieces:2 },
  'psg-english-theory': { motif:'thesis', top:.40, align:'left', pieces:1 },
  'psg-comparative': { motif:'parallel', top:.22, align:'left', pieces:3 },
  'psg-fengya': { motif:'stillness', top:.52, align:'center', pieces:1 },
  'psg-yanxiu': { motif:'workbook', top:.25, align:'left', pieces:3 },
};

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
    'psg-wenheng': {top:71/240,outer:out,inner:inn,align:'left'},
    'psg-yunzhang': {top:.16,outer:43/170,inner:inn,align:'left'},
    'psg-shuyuan': {top:.60,outer:out,inner:inn,align:'center'},
    'psg-jinshi': {top:.22,outer:72/170,inner:inn,align:'left'},
    'psg-gezhi': {top:.10,outer:out,inner:inn,align:'left'},
    'psg-modian': {top:27/240,outer:26/170,inner:30/170,align:'left'},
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
  if(id==='psg-wenheng'){
    art(L.art,{left:'12%',right:'12%',bottom:'12%',height:'35%'},W*.76,H*.35);return parts;
  }
  if(id==='psg-yunzhang'){
    art(L.art,{inset:'0'},W,H,'u-yunzhang-page');return parts;
  }
  if(id==='psg-shuyuan'){
    art(L.art,{left:'16.5%',right:'16.5%',top:'12%',height:'42%'},W*.67,H*.42);return parts;
  }
  if(id==='psg-jinshi'){
    art(L.art,{top:'0',bottom:'0',width:'36.47%'},W*.3647,H,'at-outer');return parts;
  }
  if(id==='psg-modian'){
    art(L.art,{left:'18%',right:'16%',bottom:'16%',height:'37.92%'},W*.66,H*.3792);return parts;
  }
  if(id==='psg-gezhi'){
    art(L.art,{left:'12%',right:'12%',bottom:'12%',height:'36%'},W*.76,H*.36);return parts;
  }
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
      if (id === 'psg-jingwei') parts.push(`<div class="psg-foot" style="height:${pct(40, H)}"></div>`);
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

/** Approved source for the default opening, if a locally reviewed image exists. */
export const approvedOpeningArtwork = (id: string) => {
  const slot = openingOf(id)?.art;
  return slot && slot !== 'A01-wenheng-landscape' && !UNIVERSAL_R2_ART[slot] ? approvedArtworkFor(slot) : undefined;
};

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
  // 一 經典學術：宋體、對稱、莊重
  'psg-wenheng': T(14, 24, 700, 0.015),
  'psg-yunzhang': T(11, 25, 600, 0.11),
  'psg-shuyuan': T(10, 23, 600, 0.1, 1.25, 1.08),
  'psg-jinshi': T(9, 26, 700, 0.04, 1.2, 1.05),
  'psg-jingshi': T(10, 25, 700, 0.035),
  'psg-gezhi': T(10, 24, 600, 0.06),
  'psg-boya-research': T(10.5, 25, 700, 0.06),
  'psg-xueyuan': T(10.5, 24, 700, 0.04),
  // 二 現代理性：黑體、緊字距、網格
  'psg-jingwei': T(7.5, 21, 700, 0.02),
  'psg-lixing': T(8, 20, 300, 0, 1.25, 1.05),
  'psg-shuju': T(8, 24, 700, 0, 1.35, 1.1),
  'psg-guancha': T(8.5, 26, 700, 0, 1.35, 1.1),
  'psg-lunzheng': T(9, 22, 700, 0.02),
  'psg-celue': T(8.5, 26, 800, 0, 1.35, 1.1),
  'psg-pinggu': T(9, 23, 700, 0.02),
  'psg-moxing': T(9, 22, 500, 0.04),
  // 三 人文典藏：疏朗、輕字重、寬字距
  'psg-qingxu': T(9.5, 19, 500, 0.22, 1.2, 1.05),
  'psg-modian': T(15, 23, 700, 0.035, 1.5, 1.4),
  'psg-yaji': T(10, 20, 400, 0.25, 1.2, 1.05),
  'psg-cangshu': T(10.5, 24, 700, 0.15),
  'psg-fengwu': T(10, 26, 600, 0.1),
  'psg-boya-humanities': T(10, 22, 500, 0.12, 1.25, 1.08),
  'psg-shiyi': T(10, 20, 400, 0.35, 1.2, 1.05),
  'psg-shilun': T(10.5, 26, 700, 0.08),
  // 四 國際學術：西文襯線章名、斜體 Chapter
  'psg-collegiate': T(13, 26, 400, 0),
  'psg-english-humanities': T(12, 25, 400, 0),
  'psg-english-theory': T(11, 24, 400, 0),
  'psg-modern-academic': T(9, 24, 700, 0),
  'psg-comparative': T(12, 24, 400, 0, 1.25, 1.08),
  'psg-global-studies': T(9, 25, 700, 0.02),
  'psg-interdisciplinary': T(9, 24, 600, 0.02),
  'psg-international': T(12, 26, 400, 0, 1.25, 1.08),
  // 五 東亞精排：小開本、留白、字距
  'psg-hexu': T(9, 19, 600, 0.15, 1.2, 1.05),
  'psg-dongya': T(10, 22, 500, 0.18, 1.25, 1.08),
  'psg-fengya': T(8.5, 17, 400, 0.3, 1.15, 1.05),
  'psg-chosonhak': T(10, 23, 600, 0.1),
  // 六 專業應用：大開本、粗黑體
  'psg-yanxiu': T(9, 26, 800, 0, 1.35, 1.12),
  'psg-keji': T(8.5, 28, 300, 0.02, 1.35, 1.1),
  'psg-shengtai': T(9, 26, 700, 0.02, 1.35, 1.1),
  'psg-zonghe': T(9, 25, 700, 0.02, 1.35, 1.1),
  // 特色出版：構圖主導，章名隨插畫放大
  'psg-ink-landscape': T(11, 26, 400, 0.3),
  'psg-huizhou': T(10.5, 24, 600, 0.12),
  'psg-dunhuang': T(11, 26, 500, 0.2),
  'psg-maritime': T(10, 26, 700, 0.06),
  'psg-cosmic': T(8, 28, 300, 0.04),
  'psg-urban': T(9, 30, 800, 0),
  'psg-creative-arts': T(9, 32, 900, -0.01),
  'psg-natural-sciences': T(10, 26, 600, 0.04),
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
