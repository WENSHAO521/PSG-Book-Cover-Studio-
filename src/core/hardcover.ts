import { round } from './geometry';
import type { Hardcover, Spec } from './types';

/**
 * 精裝書殼（硬皮）的尺寸模型。
 *
 * 書殼展開：包邊｜封底板｜書槽｜書脊板｜書槽｜封面板｜包邊。
 * - 書殼板（灰板）高 = 成品高 + 上下飄口；寬 = 成品寬 − 書槽退讓 + 切口飄口
 * - 書脊板寬 = 書芯厚 + 兩片灰板厚（圓脊再加弧度補償）
 * - 包邊折到灰板背面
 * 封面設計的「封面／封底」面寬為書槽加灰板寬，書脊面為書脊板寬；
 * 護封（帶勒口）用同一組尺寸包在書殼外。實際尺寸一律以印廠的刀模與打樣為準。
 */

export const DEFAULT_HARDCOVER: Hardcover = { enabled: false, board: 2.5, square: 3, hinge: 8, wrap: 15, setback: 3, shape: 'square', roundExtra: 0 };

/** 常規與 PSG 專業精裝：印廠打樣的起始值，並非通用交印標準。 */
export interface HardcoverPreset {
  id: string;
  label: string;
  labelEn: string;
  values: Omit<Hardcover, 'enabled'>;
}

export const HARDCOVER_PRESET_GROUPS: { id: string; label: string; presets: HardcoverPreset[] }[] = [
  { id: 'general', label: '常規精裝', presets: [
    { id: 'light', label: '輕型精裝（1.5 mm 灰板）', labelEn: 'Lightweight Hardcover', values: { board: 1.5, square: 2, hinge: 6, wrap: 15, setback: 2, shape: 'square', roundExtra: 0 } },
    { id: 'thin', label: '薄板精裝（2 mm 灰板）', labelEn: 'Thin-board Hardcover', values: { board: 2, square: 3, hinge: 7, wrap: 15, setback: 3, shape: 'square', roundExtra: 0 } },
    { id: 'std', label: '標準精裝（2.5 mm 灰板，方脊）', labelEn: 'Standard Hardcover', values: { board: 2.5, square: 3, hinge: 8, wrap: 15, setback: 3, shape: 'square', roundExtra: 0 } },
    { id: 'heavy', label: '厚板精裝（3 mm 灰板）', labelEn: 'Heavy-board Hardcover', values: { board: 3, square: 3, hinge: 9, wrap: 18, setback: 3, shape: 'square', roundExtra: 0 } },
    { id: 'round', label: '標準圓脊精裝（3 mm 灰板）', labelEn: 'Rounded Hardcover', values: { board: 3, square: 3, hinge: 10, wrap: 18, setback: 3, shape: 'round', roundExtra: 3 } },
  ] },
  { id: 'psg', label: 'PSG · 專業出版精裝', presets: [
    { id: 'academic', label: '學術精裝（2.5 mm 灰板）', labelEn: 'Academic Hardcover', values: { board: 2.5, square: 3, hinge: 8, wrap: 18, setback: 3, shape: 'square', roundExtra: 0 } },
    { id: 'collector', label: '典藏圓脊精裝（3.5 mm 灰板）', labelEn: 'Collector’s Hardcover', values: { board: 3.5, square: 4, hinge: 11, wrap: 20, setback: 4, shape: 'round', roundExtra: 4 } },
    { id: 'art', label: '大型畫冊精裝（3 mm 灰板）', labelEn: 'Large-format Hardcover', values: { board: 3, square: 4, hinge: 10, wrap: 20, setback: 4, shape: 'square', roundExtra: 0 } },
  ] },
];

export const HARDCOVER_PRESETS = HARDCOVER_PRESET_GROUPS.flatMap(g => g.presets);

/** 由現行有效參數推導預設；不新增持久化欄位。方脊不使用圓脊弧度補償。 */
export function matchHardcoverPreset(hc: Hardcover): (typeof HARDCOVER_PRESETS)[number] | undefined {
  return HARDCOVER_PRESETS.find(({ values: v }) =>
    hc.board === v.board && hc.square === v.square && hc.hinge === v.hinge &&
    hc.wrap === v.wrap && hc.setback === v.setback && hc.shape === v.shape &&
    (hc.shape === 'square' || hc.roundExtra === v.roundExtra));
}

export interface CaseDims {
  boardWidth: number;
  boardHeight: number;
  /** 書脊板（書殼外側書脊）寬 */
  spine: number;
  /** 設計面寬：書槽＋灰板 */
  panel: number;
  /** 書殼展開（不含包邊） */
  width: number;
  height: number;
  /** 含包邊 */
  sheetWidth: number;
  sheetHeight: number;
}

export const hardcoverOf = (spec: Spec): Hardcover | null => (spec.hardcover?.enabled ? spec.hardcover : null);

/** 圓脊建議的弧度補償：書芯越厚弧越長，約書芯厚的 8% 加 1 mm。 */
export const suggestedRoundExtra = (blockSpine: number) => round(blockSpine * 0.08 + 1, 1);

export function caseDims(spec: Spec, hc: Hardcover): CaseDims {
  const boardWidth = round(spec.trimWidth - hc.setback + hc.square, 2);
  const boardHeight = round(spec.trimHeight + 2 * hc.square, 2);
  const spine = round(spec.spine + 2 * hc.board + (hc.shape === 'round' ? hc.roundExtra : 0), 2);
  const panel = round(boardWidth + hc.hinge, 2);
  const width = round(2 * panel + spine, 2);
  return { boardWidth, boardHeight, spine, panel, width, height: boardHeight, sheetWidth: round(width + 2 * hc.wrap, 2), sheetHeight: round(boardHeight + 2 * hc.wrap, 2) };
}

/**
 * 精裝時實際排版用的開本：
 * jacket 為護封（保留勒口與出血），case 為書殼（無勒口，出血改為包邊寬）。
 * 平裝直接回傳原開本。
 */
export function effectiveSpec(spec: Spec, part: 'jacket' | 'case' = spec.binding === 'flapped' ? 'jacket' : 'case'): Spec {
  const hc = hardcoverOf(spec);
  if (!hc) return spec;
  const d = caseDims(spec, hc);
  const base = { ...spec, trimWidth: d.panel, trimHeight: d.boardHeight, spine: d.spine, hardcover: undefined, autoSpine: false };
  // 此為由書芯推算的書殼／護封尺寸，不是原開本預設。
  delete base.trimPresetId;
  if (part === 'jacket' && spec.binding === 'flapped') return { ...base, caseHinge: undefined };
  return { ...base, binding: 'paperback', frontFlap: 0, backFlap: 0, bleed: hc.wrap, caseHinge: hc.hinge, caseBoard: hc.board };
}

export function parseHardcover(raw: unknown): Hardcover | undefined {
  if (typeof raw !== 'object' || raw === null) return undefined;
  const r = raw as Record<string, unknown>;
  const d = DEFAULT_HARDCOVER;
  const n = (v: unknown, def: number, min: number, max: number) => (typeof v === 'number' && Number.isFinite(v) && v >= min && v <= max ? v : def);
  return {
    enabled: r.enabled === true,
    board: n(r.board, d.board, 0.5, 6),
    square: n(r.square, d.square, 0, 8),
    hinge: n(r.hinge, d.hinge, 0, 20),
    wrap: n(r.wrap, d.wrap, 5, 30),
    setback: n(r.setback, d.setback, 0, 10),
    shape: r.shape === 'round' ? 'round' : 'square',
    roundExtra: n(r.roundExtra, d.roundExtra, 0, 20),
  };
}
