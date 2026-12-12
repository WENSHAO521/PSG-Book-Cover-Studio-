import { DEFAULT_HARDCOVER, effectiveSpec } from '../../core/hardcover';
import type { Book, Spec } from '../../core/types';
import type { Geo, Part } from '../masters/types';

/** 母版設計基準開本（毫米）。 */
export const DESIGN_TRIM = { W: 170, H: 240 } as const;

/** 樣張庫與測試常用開本。 */
export const TRIMS: { id: string; label: string; W: number; H: number }[] = [
  { id: '16k', label: '16 開 170×240', W: 170, H: 240 },
  { id: 'd16k', label: '大 16 開 185×260', W: 185, H: 260 },
  { id: 'a5', label: 'A5 148×210', W: 148, H: 210 },
  { id: '32k', label: '大 32 開 140×203', W: 140, H: 203 },
  { id: 'b5', label: 'B5 176×250', W: 176, H: 250 },
];

export const SPINES: { id: string; label: string; S: number }[] = [
  { id: 'thin', label: '薄 12 mm', S: 12 },
  { id: 'std', label: '標準 28 mm', S: 28 },
  { id: 'thick', label: '厚 48 mm', S: 48 },
];

/**
 * 把排版開本（書稿 Book.spec，精裝時已由 effectiveSpec 換成護封或書殼尺寸）轉成母版展開面幾何。
 * x 由後勒口左裁切線起算，不含出血；精裝書殼的出血欄位即包邊寬。
 */
export function geoFromSpec(spec: Spec, part: Part): Geo {
  const flaps = part === 'flapped' || part === 'jacket';
  const F = flaps ? spec.backFlap : 0;
  const Ff = flaps ? spec.frontFlap : 0;
  const W = spec.trimWidth;
  const S = spec.spine;
  // 右翻：書脊在封面右側，展開面由左到右是前勒口、封面、書脊、封底、後勒口；各面板內容照原樣，只換位置
  const rtl = spec.bindingSide === 'right';
  const x = rtl
    ? { ff: 0, front: Ff, spine: Ff + W, back: Ff + W + S, bf: Ff + 2 * W + S }
    : { bf: 0, back: F, spine: F + W, front: F + W + S, ff: F + 2 * W + S };
  return { W, H: spec.trimHeight, S, F, Ff, b: spec.bleed, total: F + 2 * W + S + Ff, x, part, hinge: part === 'case' ? spec.caseHinge : undefined, ...(rtl ? { rtl: true } : {}) };
}

/** 書稿某一冊（含精裝部件）的展開面幾何。 */
export function geoForBook(book: Book): Geo {
  const part: Part = book.part ?? (book.spec.binding === 'flapped' ? 'flapped' : 'paperback');
  return geoFromSpec(book.spec, part);
}

/** 樣張庫用：以基準參數組出一份書芯開本，精裝部件走正式的 effectiveSpec（一般精裝預設）。 */
export function sampleSpec(part: Part, W: number = DESIGN_TRIM.W, H: number = DESIGN_TRIM.H, S = 28, F = 80, side: Spec['bindingSide'] = 'left'): Spec {
  const hard = part === 'case' || part === 'jacket';
  const block: Spec = {
    trimWidth: W, trimHeight: H, spine: S, frontFlap: F, backFlap: F, bleed: 3,
    binding: part === 'flapped' || part === 'jacket' ? 'flapped' : 'paperback',
    pages: 0, paperThickness: 0, bindingAllowance: 0, autoSpine: false,
    ...(side === 'right' ? { bindingSide: 'right' as const } : {}),
    ...(hard ? { hardcover: { ...DEFAULT_HARDCOVER, enabled: true } } : {}),
  };
  return hard ? effectiveSpec(block, part) : block;
}

/**
 * 字級適配係數：開本與 170×240 的比例（取寬高較小者），限制在 0.8–1.2。
 * 自動縮字欄（Fit）的最大字級乘上此係數，版面位置則由各母版以開本比例或固定邊距決定。
 */
export function designScale(g: Pick<Geo, 'W' | 'H'>): number {
  const k = Math.min(g.W / DESIGN_TRIM.W, g.H / DESIGN_TRIM.H);
  return Math.round(Math.min(1.2, Math.max(0.8, k)) * 1000) / 1000;
}
