import type { OutputMode, Spec } from './types';

/** 封面模板的設計比例：240 mm 高對應 593 px。所有字號、間距都在這個比例下設計。 */
export const PX_PER_MM = 593 / 240;
/** CSS 1 mm = 96 / 25.4 px；列印時把設計畫布放大到物理尺寸所需的倍率。 */
export const PRINT_SCALE = 96 / 25.4 / PX_PER_MM;
/** 校樣版在出血外再留 10 mm 放裁切線與標註。 */
export const PROOF_SLUG = 10;

export const round = (n: number, digits = 2) => {
  const f = 10 ** digits;
  return Math.round(n * f) / f;
};

export interface PanelBox {
  key: 'backFlap' | 'back' | 'spine' | 'front' | 'frontFlap';
  label: string;
  x: number;
  width: number;
}

export interface Geometry {
  mode: OutputMode;
  panels: PanelBox[];
  /** 展開淨尺寸 */
  trim: { width: number; height: number };
  /** 含出血尺寸 */
  bleedBox: { width: number; height: number };
  /** 輸出頁面尺寸 */
  page: { width: number; height: number };
  /** 淨尺寸左上角在頁面上的位置 */
  offset: number;
  bleed: number;
  /** 精裝書殼：書槽寬與灰板厚（其他情況沒有） */
  hinge?: number;
  board?: number;
}

export function flaps(spec: Spec) {
  const has = spec.binding === 'flapped';
  return { back: has ? spec.backFlap : 0, front: has ? spec.frontFlap : 0 };
}

export function geometry(spec: Spec, mode: OutputMode = 'print'): Geometry {
  const f = flaps(spec);
  const order: [PanelBox['key'], string, number][] = [
    ['backFlap', '後勒口', f.back],
    ['back', '封底', spec.trimWidth],
    ['spine', '書脊', spec.spine],
    ['front', '封面', spec.trimWidth],
    ['frontFlap', '前勒口', f.front],
  ];
  let x = 0;
  const panels: PanelBox[] = [];
  for (const [key, label, width] of order) {
    if (width <= 0) continue;
    panels.push({ key, label, x: round(x, 4), width });
    x += width;
  }
  const trim = { width: round(x, 4), height: spec.trimHeight };
  const bleed = mode === 'digital' ? 0 : spec.bleed;
  const slug = mode === 'proof' ? PROOF_SLUG : 0;
  const offset = bleed + slug;
  return {
    mode,
    panels,
    trim,
    bleedBox: { width: round(trim.width + 2 * spec.bleed, 4), height: round(trim.height + 2 * spec.bleed, 4) },
    page: { width: round(trim.width + 2 * offset, 4), height: round(trim.height + 2 * offset, 4) },
    offset,
    bleed,
    ...(spec.caseHinge !== undefined ? { hinge: spec.caseHinge, board: spec.caseBoard } : {}),
  };
}

/** 書脊試算：頁數 ÷ 2 × 每張紙厚 + 裝訂預留。實際厚度仍以印廠打樣為準。 */
/** 書脊可接受的厚度範圍（毫米），編輯、試算與讀檔共用。 */
export const SPINE_RANGE = { min: 2, max: 120 } as const;

/** 常用內文紙每張（兩頁）的厚度，約值；實際以紙廠或印廠提供的數據為準。 */
export const PAPERS: { id: string; label: string; thickness: number }[] = [
  { id: 'offset60', label: '60g 雙膠紙', thickness: 0.075 },
  { id: 'offset70', label: '70g 雙膠紙', thickness: 0.085 },
  { id: 'offset80', label: '80g 雙膠紙', thickness: 0.1 },
  { id: 'offset100', label: '100g 雙膠紙', thickness: 0.12 },
  { id: 'light60', label: '60g 輕型紙', thickness: 0.1 },
  { id: 'light70', label: '70g 輕型紙', thickness: 0.115 },
  { id: 'light80', label: '80g 輕型紙', thickness: 0.13 },
  { id: 'coated105', label: '105g 銅版紙', thickness: 0.09 },
  { id: 'coated128', label: '128g 銅版紙', thickness: 0.11 },
];

/** 依目前頁數與紙張算出可直接套用的書脊；算不出或超出範圍時回傳 null。 */
export function autoSpineValue(spec: Pick<Spec, 'pages' | 'paperThickness' | 'bindingAllowance'>): number | null {
  const v = suggestedSpine(spec);
  return v !== null && v >= SPINE_RANGE.min && v <= SPINE_RANGE.max ? v : null;
}

export function suggestedSpine(spec: Pick<Spec, 'pages' | 'paperThickness' | 'bindingAllowance'>): number | null {
  if (!(spec.pages > 0) || !(spec.paperThickness > 0)) return null;
  return round((Math.ceil(spec.pages / 2) * spec.paperThickness) + Math.max(0, spec.bindingAllowance || 0), 1);
}

export const mmToPx = (mm: number) => round(mm * PX_PER_MM, 3);

export const formatMm = (n: number) => `${round(n, 2)}`;

/**
 * 書脊內容隨書脊寬度縮放：窄於 20 mm 縮小（最小 55%），20–26 mm 照原版，
 * 更厚的書脊放大書名、作者與出版社組合（每毫米 2.5%，最大 140%），不會在寬書脊上縮成一條細線。
 * 書名太長時再由 classicFit 縮字到放得下。
 */
export const spineK = (spine: number) => (spine < 20 ? Math.max(0.55, spine / 22) : spine > 26 ? Math.min(1.4, 1 + (spine - 26) * 0.025) : 1);
