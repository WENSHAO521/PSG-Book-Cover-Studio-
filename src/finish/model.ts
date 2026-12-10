import { current, isDraft } from 'immer';
import type { FinishProcess } from '../core/types';

/**
 * PSG Print Finish Engine：特殊工藝設定。
 *
 * 設定分兩組，互不混用：
 *   sim  螢幕模擬參數：材質（金屬預設、自訂色、反光度）、局部 UV 光澤、凹凸深度、光源方向。只影響「工藝效果」預覽與效果校樣，
 *        不進入任何正式印刷檔。
 *   prod 生產參數：專色名稱、色調、疊印、主印版在加工處保留或鏤空、工序順序、印前檢查門檻。進入正式分版與交付包。
 * 預檢門檻是可依印廠要求調整的建議值，不是印刷標準。
 */

export type GoldPreset = 'bright' | 'matte' | 'champagne' | 'antique' | 'old' | 'custom';
export type SilverPreset = 'bright' | 'matte' | 'custom';
export type SpotPlate = FinishProcess | 'dieline';

export interface MetalSim<P extends string> {
  preset: P;
  /** 自訂金屬色（preset 為 custom 時使用） */
  color?: string;
  /** 反光度／鏡面程度 0–100 */
  reflect: number;
}

export interface FinishSim {
  gold: MetalSim<GoldPreset>;
  silver: MetalSim<SilverPreset>;
  /** 局部 UV 光澤 0–100 */
  uvGloss: number;
  /** 擊凸、壓凹深度 0–100 */
  relief: number;
  /** 光源方向：從哪個方向照來，0 = 正上、90 = 右、180 = 下、270 = 左（預設 315 左上） */
  lightAngle: number;
  /** 光源高度（仰角）15–75 度 */
  lightElevation: number;
}

export interface SpotSpec {
  /** 分版與 PDF 專色名稱（Separation 色名） */
  name: string;
  /** 專色版色調 0–100（%） */
  tint: number;
  /** 疊印（印在主印版之上，不鏤空主印版的分色） */
  overprint: boolean;
}

export interface PreflightThresholds {
  /** 燙金、燙銀、局部 UV 最小字級（pt） */
  minTextPt: number;
  /** 燙金、燙銀、局部 UV 最細線寬（mm） */
  minLineMm: number;
  /** 擊凸、壓凹最小字級（pt） */
  reliefMinTextPt: number;
  /** 擊凸、壓凹最細線寬（mm） */
  reliefMinLineMm: number;
  /** 加工元素距裁切線最少（mm） */
  trimMm: number;
  /** 加工元素距折線、書槽最少（mm） */
  foldMm: number;
  /** 加工範圍內點陣圖最低有效解析度（dpi） */
  minDpi: number;
}

export interface FinishProd {
  spot: Record<SpotPlate, SpotSpec>;
  /** 主印版在加工處：keep 照印（預設，與舊版輸出相同）、knockout 鏤空留白 */
  underprint: Partial<Record<FinishProcess, 'keep' | 'knockout'>>;
  /** 印廠工序順序（也決定預覽時的疊加次序） */
  order: FinishProcess[];
  thresholds: PreflightThresholds;
}

export interface FinishSettings {
  v: 1;
  sim: FinishSim;
  prod: FinishProd;
  /** 無色擊凸／壓凹（不印墨，只有凹凸）的加工對象（同 style.finishes 的鍵） */
  blind?: string[];
}

export const PROCESS_ORDER: FinishProcess[] = ['gold', 'silver', 'uv', 'emboss', 'deboss'];

export const DEFAULT_SPOT: Record<SpotPlate, SpotSpec> = {
  gold: { name: 'Foil_Gold', tint: 100, overprint: true },
  silver: { name: 'Foil_Silver', tint: 100, overprint: true },
  uv: { name: 'Spot_UV', tint: 100, overprint: true },
  emboss: { name: 'Emboss', tint: 100, overprint: true },
  deboss: { name: 'Deboss', tint: 100, overprint: true },
  dieline: { name: 'Dieline', tint: 100, overprint: true },
};

export const DEFAULT_THRESHOLDS: PreflightThresholds = { minTextPt: 6, minLineMm: 0.2, reliefMinTextPt: 8, reliefMinLineMm: 0.5, trimMm: 3, foldMm: 3, minDpi: 300 };

export const DEFAULT_FINISH_SETTINGS: FinishSettings = {
  v: 1,
  sim: {
    gold: { preset: 'bright', reflect: 70 },
    silver: { preset: 'bright', reflect: 75 },
    uvGloss: 65,
    relief: 55,
    lightAngle: 315,
    lightElevation: 42,
  },
  prod: { spot: DEFAULT_SPOT, underprint: {}, order: PROCESS_ORDER, thresholds: DEFAULT_THRESHOLDS },
};

const clamp = (n: unknown, lo: number, hi: number, d: number) => (typeof n === 'number' && Number.isFinite(n) ? Math.min(hi, Math.max(lo, n)) : d);
const isObj = (x: unknown): x is Record<string, unknown> => !!x && typeof x === 'object' && !Array.isArray(x);
const hex = (x: unknown) => (typeof x === 'string' && /^#[0-9a-f]{6}$/i.test(x) ? x.toLowerCase() : undefined);
/** 專色名稱：英數與底線，字母開頭，最多 31 字（PDF 名稱與印廠 RIP 都能辨識）。 */
export const SPOT_NAME = /^[A-Za-z][A-Za-z0-9_]{0,30}$/;

function metal<P extends string>(raw: unknown, presets: readonly P[], d: MetalSim<P>): MetalSim<P> {
  if (!isObj(raw)) return d;
  const preset = presets.includes(raw.preset as P) ? (raw.preset as P) : d.preset;
  const color = hex(raw.color);
  return { preset, ...(color ? { color } : {}), reflect: clamp(raw.reflect, 0, 100, d.reflect) };
}

/** 讀取書稿裡的工藝設定：缺漏、型別錯誤或超出範圍的值一律補預設，舊書稿沒有這組設定時回傳 undefined（不寫入）。 */
export function parseFinishSettings(raw: unknown): FinishSettings | undefined {
  if (!isObj(raw)) return undefined;
  const d = DEFAULT_FINISH_SETTINGS;
  const s = isObj(raw.sim) ? raw.sim : {};
  const p = isObj(raw.prod) ? raw.prod : {};
  const spotRaw = isObj(p.spot) ? p.spot : {};
  const spot = Object.fromEntries((Object.keys(DEFAULT_SPOT) as SpotPlate[]).map((k) => {
    const r = isObj(spotRaw[k]) ? spotRaw[k] : {};
    const dd = DEFAULT_SPOT[k];
    return [k, {
      name: typeof r.name === 'string' && SPOT_NAME.test(r.name) ? r.name : dd.name,
      tint: clamp(r.tint, 1, 100, dd.tint),
      overprint: typeof r.overprint === 'boolean' ? r.overprint : dd.overprint,
    }];
  })) as Record<SpotPlate, SpotSpec>;
  const up = isObj(p.underprint) ? p.underprint : {};
  const underprint = Object.fromEntries(PROCESS_ORDER.flatMap((k) => (up[k] === 'knockout' || up[k] === 'keep' ? [[k, up[k]]] : []))) as FinishProd['underprint'];
  const ord = Array.isArray(p.order) ? (p.order as unknown[]).filter((x): x is FinishProcess => PROCESS_ORDER.includes(x as FinishProcess)) : [];
  const order = [...new Set([...ord, ...PROCESS_ORDER])];
  const th = isObj(p.thresholds) ? p.thresholds : {};
  const T = DEFAULT_THRESHOLDS;
  const thresholds: PreflightThresholds = {
    minTextPt: clamp(th.minTextPt, 2, 24, T.minTextPt), minLineMm: clamp(th.minLineMm, 0.05, 3, T.minLineMm),
    reliefMinTextPt: clamp(th.reliefMinTextPt, 2, 36, T.reliefMinTextPt), reliefMinLineMm: clamp(th.reliefMinLineMm, 0.05, 5, T.reliefMinLineMm),
    trimMm: clamp(th.trimMm, 0, 20, T.trimMm), foldMm: clamp(th.foldMm, 0, 20, T.foldMm), minDpi: clamp(th.minDpi, 72, 2400, T.minDpi),
  };
  const blind = Array.isArray(raw.blind) ? [...new Set((raw.blind as unknown[]).filter((x): x is string => typeof x === 'string' && x.length <= 90))] : [];
  return {
    v: 1,
    sim: {
      gold: metal(s.gold, ['bright', 'matte', 'champagne', 'antique', 'old', 'custom'] as const, d.sim.gold),
      silver: metal(s.silver, ['bright', 'matte', 'custom'] as const, d.sim.silver),
      uvGloss: clamp(s.uvGloss, 0, 100, d.sim.uvGloss),
      relief: clamp(s.relief, 0, 100, d.sim.relief),
      lightAngle: ((clamp(s.lightAngle, -720, 720, d.sim.lightAngle) % 360) + 360) % 360,
      lightElevation: clamp(s.lightElevation, 15, 75, d.sim.lightElevation),
    },
    prod: { spot, underprint, order, thresholds },
    ...(blind.length ? { blind } : {}),
  };
}

/** 書稿的工藝設定（沒有時用預設值；不寫回書稿）。 */
export const finishSettingsOf = (style: { finishSettings?: FinishSettings }): FinishSettings => style.finishSettings ?? DEFAULT_FINISH_SETTINGS;

/* ---------------- 材質 ---------------- */

/** 金屬材質的明暗色階（暗部 → 主色 → 高光），五段，供濾鏡做多段漸層。 */
export interface MetalRamp {
  ramp: [string, string, string, string, string];
  /** 鏡面高光強度與集中度 */
  specular: number;
  exponent: number;
  /** 表面粗糙度 0–1（啞面較大：高光較散、拉絲紋較淡） */
  roughness: number;
}

const GOLD: Record<Exclude<GoldPreset, 'custom'>, MetalRamp> = {
  bright: { ramp: ['#4a3007', '#8d6514', '#c8a03a', '#ecd27f', '#fff6d2'], specular: 1.5, exponent: 26, roughness: 0.18 },
  matte: { ramp: ['#5a4421', '#8b7038', '#b39553', '#cfb67b', '#e2cfa0'], specular: 0.55, exponent: 7, roughness: 0.68 },
  champagne: { ramp: ['#5f5038', '#9c8763', '#c9b38b', '#e6d7b4', '#fbf2dc'], specular: 1.2, exponent: 22, roughness: 0.28 },
  antique: { ramp: ['#33200c', '#64421b', '#93682f', '#bd914f', '#dcbd83'], specular: 0.85, exponent: 12, roughness: 0.45 },
  // 古金：偏暖紅、暗部更深、反光收斂，近舊器描金
  old: { ramp: ['#2a1408', '#5c3413', '#8f5f22', '#b98a3c', '#d8b26a'], specular: 0.75, exponent: 10, roughness: 0.55 },
};
const SILVER: Record<Exclude<SilverPreset, 'custom'>, MetalRamp> = {
  bright: { ramp: ['#34393f', '#717a84', '#b6bec7', '#e3e8ed', '#ffffff'], specular: 1.7, exponent: 30, roughness: 0.14 },
  matte: { ramp: ['#4e5359', '#80868d', '#a8adb3', '#c9cdd1', '#dfe2e5'], specular: 0.55, exponent: 7, roughness: 0.66 },
};

export const GOLD_PRESETS: { id: GoldPreset; label: string }[] = [
  { id: 'bright', label: '亮金' }, { id: 'matte', label: '啞金' }, { id: 'champagne', label: '香檳金' }, { id: 'antique', label: '古銅金' }, { id: 'old', label: '古金' }, { id: 'custom', label: '自訂' },
];
export const SILVER_PRESETS: { id: SilverPreset; label: string }[] = [{ id: 'bright', label: '亮銀' }, { id: 'matte', label: '啞銀' }, { id: 'custom', label: '自訂' }];

function rgb(h: string): [number, number, number] {
  const n = parseInt(h.slice(1), 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}
const toHex = (c: number[]) => '#' + c.map((v) => Math.round(Math.min(255, Math.max(0, v))).toString(16).padStart(2, '0')).join('');
/** 由一個金屬主色推出五段色階：往黑壓兩段、往白提兩段（高光帶一點主色）。 */
export function rampFrom(base: string): MetalRamp['ramp'] {
  const c = rgb(base);
  const mix = (t: number, to: number) => c.map((v) => v + (to - v) * t);
  return [toHex(mix(0.68, 0)), toHex(mix(0.36, 0)), toHex(c), toHex(mix(0.45, 255)), toHex(mix(0.85, 255))];
}

/** 這個工藝實際用的金屬材質（含反光度換算）；非金屬工藝回傳 null。 */
export function metalOf(process: FinishProcess, s: FinishSim): MetalRamp | null {
  if (process !== 'gold' && process !== 'silver') return null;
  const m = process === 'gold' ? s.gold : s.silver;
  const fallback = process === 'gold' ? GOLD.bright : SILVER.bright;
  const base: MetalRamp = m.preset === 'custom'
    ? { ...fallback, ramp: rampFrom(m.color ?? (process === 'gold' ? '#c8a03a' : '#b6bec7')) }
    : process === 'gold' ? GOLD[m.preset as Exclude<GoldPreset, 'custom'>] : SILVER[m.preset as Exclude<SilverPreset, 'custom'>];
  const k = m.reflect / 70;
  return { ...base, specular: +(base.specular * k).toFixed(3), exponent: Math.max(4, Math.round(base.exponent * (0.6 + 0.4 * k))) };
}

/** 光源方向向量（螢幕座標，x 向右、y 向下，指向光源）與 SVG feDistantLight 的方位角。 */
export function lightVector(s: FinishSim): { x: number; y: number; azimuth: number; elevation: number } {
  const a = (s.lightAngle * Math.PI) / 180;
  const x = Math.sin(a);
  const y = -Math.cos(a);
  const az = ((Math.atan2(y, x) * 180) / Math.PI + 360) % 360;
  return { x: +x.toFixed(4), y: +y.toFixed(4), azimuth: +az.toFixed(2), elevation: s.lightElevation };
}

/**
 * 在 immer 草稿裡改設定時取得可改的副本：草稿是 Proxy，structuredClone 會丟出 DataCloneError，
 * 所以先用 current() 取出一般物件。沒有設定時用預設值。
 */
export function draftSettings(raw: FinishSettings | undefined): FinishSettings {
  if (!raw) return structuredClone(DEFAULT_FINISH_SETTINGS);
  return structuredClone(isDraft(raw) ? current(raw) : raw);
}
