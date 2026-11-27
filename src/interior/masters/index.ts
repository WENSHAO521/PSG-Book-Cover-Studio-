/**
 * PSG Editorial Masters：組版引擎用的母版介面。
 *
 * - 48 款母版取代原有 40 款正文模板（使用者 2026-11-27 決定）。
 * - 舊書稿記錄的舊模板 ID 由 LEGACY_TO_MASTER 對應到新母版，開啟時改用新母版的預設值。
 * - 章首構圖：每款一種構圖（樣張庫同一套參數），插畫按頁面比例縮放，換開本也不變形。
 */
import { CATALOG, SERIES, type CatalogEntry, type SeriesId } from './catalog';
import { SPECS, type Layout, type MasterSpec } from './specs';
import { ARTS } from './arts';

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
 * 直排書一律用直排底層；橫排書用母版最接近的舊模板。
 */
export function masterBase(id: string, vertical: boolean): string {
  const legacy = ENTRY.get(id)?.legacy ?? [];
  if (vertical) return legacy.find((l) => l.startsWith('v-')) ?? 'v-classic';
  return legacy.find((l) => !l.startsWith('v-')) ?? 'classic';
}

/* ---------------- 章首構圖：裝飾層 HTML ---------------- */

const artCache = new Map<string, string>();
/** 生成插畫（同一編號只生成一次） */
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

/** 插畫層：位置以設計開本的百分比表示，換開本時等比縮放 */
function artBox(id: string | undefined, box: Record<string, string>, cls = ''): string {
  if (!id || !ARTS[id]) return '';
  const style = Object.entries(box).map(([k, v]) => `${k}:${v}`).join(';');
  return `<div class="psg-art ${cls}" data-art="${id}" style="${style}">${artSVG(id)}</div>`;
}

export interface OpeningPlacement {
  /** 章名區塊頂端距頁頂（佔頁高比例） */
  top: number;
  /** 章名區塊距切口、訂口（佔頁寬比例） */
  outer: number;
  inner: number;
  align: 'left' | 'center';
}

/** 章名在章首頁上的位置；與樣張庫 genericOpening 同一組數字 */
export function openingPlacement(id: string): OpeningPlacement | undefined {
  const s = SPECS[id];
  const L = openingOf(id);
  if (!s || !L) return undefined;
  const [W, H] = s.trim;
  const sz = L.size ?? 60;
  const out = s.m.o / W;
  const inn = s.m.i / W;
  const A = L.art ? ARTS[L.art] : undefined;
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
export function openingDecoHTML(id: string, num: number, label = ''): string {
  const s = SPECS[id];
  const L = openingOf(id);
  if (!s || !L) return '';
  const [W, H] = s.trim;
  const sz = L.size ?? 60;
  const A = L.art ? ARTS[L.art] : undefined;
  const no = num > 0 ? String(num).padStart(2, '0') : '';
  const parts: string[] = [];
  if (L.dark) parts.push('<div class="psg-bg"></div>');
  switch (L.kind) {
    case 'bottom-art':
    case 'dark':
    case 'english':
      if (L.art) parts.push(artBox(L.art, { left: '0', right: '0', bottom: '0', height: pct(sz, H) }));
      break;
    case 'band':
      if (L.band === 'art') parts.push(artBox(L.art, { top: '0', bottom: '0', width: pct(sz, W) }, 'at-outer'));
      else parts.push(`<div class="psg-band at-outer" style="width:${pct(sz, W)}">${L.bandText || sz < 15 || !no ? '' : `<span class="psg-band-no">${no}</span>`}</div>`);
      // 樣張上的直書文字是示意書名；正式排版改印本章章號（第一章）
      if (L.bandText && label) parts.push(`<div class="psg-vtext at-outer" style="width:${pct(sz, W)}">${label.replace(/&/g, '&amp;').replace(/</g, '&lt;')}</div>`);
      if (L.band === 'solid' && A) parts.push(artBox(L.art, { bottom: '0', width: pct(A.w, W), height: pct(A.h, H) }, 'at-inner'));
      break;
    case 'giant':
      if (sz > 0 && sz < 10) parts.push(`<div class="psg-strip at-outer" style="width:${pct(sz, W)}"></div>`);
      if (no) parts.push(`<div class="psg-num nf-${L.numFont ?? 'serif'}" style="top:${pct(30, H)}">${no}</div>`);
      if (id === 'psg-jingwei') parts.push(`<div class="psg-foot" style="height:${pct(40, H)}"></div>`);
      break;
    case 'object':
      parts.push(artBox(L.art, { left: `calc(50% - ${pct(sz / 2, W)})`, top: pct(42, H), width: pct(sz, W), 'aspect-ratio': '1' }));
      break;
    case 'split':
      parts.push(`<div class="psg-split at-outer" style="width:${pct(sz, W)}">${no ? `<span>${no}</span>` : ''}</div>`);
      break;
    case 'corner':
      if (A) parts.push(artBox(L.art, { top: '0', width: pct(A.w, W), height: pct(A.h, H) }, 'at-outer'));
      break;
    case 'circle':
      parts.push(artBox(L.art, { left: `calc(50% - ${pct(sz / 2, W)})`, top: pct(H - sz - 46, H), width: pct(sz, W), 'aspect-ratio': '1' }, 'psg-circle'));
      break;
    case 'disc':
      parts.push(`<div class="psg-disc" style="left:calc(50% - ${pct(sz / 2, W)});top:${pct(34, H)};width:${pct(sz, W)}"></div>`);
      break;
    case 'top-art':
      if (A) {
        const full = L.size === 0;
        const w = Math.min(A.w, W);
        parts.push(artBox(L.art, full ? { left: '0', right: '0', top: '0', height: pct((A.h * W) / A.w, H) } : { left: `calc(50% - ${pct(w / 2, W)})`, top: pct(22, H), width: pct(w, W), height: pct((A.h * w) / A.w, H) }));
      }
      break;
    case 'torii':
      if (A) parts.push(artBox(L.art, { left: `calc(50% - ${pct(A.w / 2, W)})`, bottom: pct(22, H), width: pct(A.w, W), height: pct(A.h, H) }));
      break;
  }
  return `<div class="psg-deco k-${L.kind}" aria-hidden="true">${parts.join('')}</div>`;
}

/** 書眉、標題語氣等細部 class（.ip-book 上） */
export function masterClasses(id: string): string {
  const s = SPECS[id];
  const L = openingOf(id);
  if (!s || !L) return '';
  const tone = (s.tone ?? '').split(/\s+/).filter(Boolean).map((t) => `tn-${t}`);
  return ['psg', `mk-${L.kind}`, L.dark ? 'mk-dark-page' : '', `rhs-${s.rh}`, `hf-${s.head}`, ...tone].filter(Boolean).join(' ');
}

/** 母版 CSS 變數（顏色、章名位置） */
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
  };
}
