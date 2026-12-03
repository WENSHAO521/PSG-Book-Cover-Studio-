import type { Palette, VolumeMarkId } from '../core/types';

export interface TemplateDef {
  id: string;
  name: string;
  note: string;
  palette: Palette;
  /** 是否顯示書法水印 */
  watermark: boolean;
  /** 書脊底部是否有色帶（列印時延伸到出血） */
  spineBand: boolean;
}

const t = (
  id: string,
  name: string,
  note: string,
  [paper, ink, text, accent, band, price]: [string, string, string, string, string, string],
  opts: Partial<Pick<TemplateDef, 'watermark' | 'spineBand'>> = {},
): TemplateDef => ({ id, name, note, palette: { paper, ink, text, accent, band, price }, watermark: false, spineBand: false, ...opts });

/**
 * 文衡（classic）的模板資料：原版《中国发展战略与政策实践》的版式與配色。
 * 其餘 19 款舊模板已於 2026-12-03 刪除，舊書稿讀檔時換成 A–E 新款（masters/registry.ts LEGACY_UPGRADE）。
 */
export const TEMPLATES: TemplateDef[] = [
  t('classic', '經典學術', '原版版式：留白、書法水印、雙色書名與書脊色帶', ['#FFFFFF', '#33251E', '#333333', '#A0713A', '#6E4423', '#A62B26'], { watermark: true, spineBand: true }),
];

export const DEFAULT_TEMPLATE = 'classic';

export const templateDef = (id: string) => TEMPLATES.find((x) => x.id === id) ?? TEMPLATES[0]!;

export interface VolumeMarkDef {
  id: VolumeMarkId;
  name: string;
  note: string;
  /** inline 排在書名下方；edge 貼在封面書口 */
  placement: 'inline' | 'edge';
  /** 冊次前加上序號 */
  number?: 'arabic' | 'roman';
}

/** 12 種冊次標示樣式，封面與書脊同步變化。 */
export const VOLUME_MARKS: VolumeMarkDef[] = [
  { id: 'text', name: '字距', note: '強調色文字，字距放寬', placement: 'inline' },
  { id: 'seal', name: '圓章', note: '強調色圓底反白', placement: 'inline' },
  { id: 'stamp', name: '方印', note: '朱色方框，宋體', placement: 'inline' },
  { id: 'tag', name: '色塊', note: '色帶色底反白標籤', placement: 'inline' },
  { id: 'rules', name: '雙線', note: '上下兩條細線夾住冊次', placement: 'inline' },
  { id: 'bracket', name: '括號', note: '〔上册〕六角括號', placement: 'inline' },
  { id: 'numeral', name: '大號數字', note: '大號序號 01、02 加冊次', placement: 'inline', number: 'arabic' },
  { id: 'roman', name: '羅馬數字', note: 'VOL. I、VOL. II 加冊次', placement: 'inline', number: 'roman' },
  { id: 'underline', name: '粗底線', note: '冊次下方一條粗線', placement: 'inline' },
  { id: 'outline', name: '線框', note: '細線方框', placement: 'inline' },
  { id: 'ribbon', name: '書口飄帶', note: '封面右上角垂下的書籤帶', placement: 'edge' },
  { id: 'tab', name: '側標', note: '封面右緣的直排色標', placement: 'edge' },
];

export const DEFAULT_VOLUME_MARK: VolumeMarkId = 'text';
export const volumeMarkDef = (id: string) => VOLUME_MARKS.find((v) => v.id === id) ?? VOLUME_MARKS[0]!;

const ROMAN: [number, string][] = [[10, 'X'], [9, 'IX'], [5, 'V'], [4, 'IV'], [1, 'I']];
export function toRoman(n: number): string {
  let out = '';
  for (const [v, r] of ROMAN) while (n >= v) { out += r; n -= v; }
  return out;
}

/** 冊次的序號部分，例如 02 或 VOL. II；不需要序號時為空字串。 */
export function volumeNumber(mark: VolumeMarkDef, index: number): string {
  if (mark.number === 'arabic') return String(index + 1).padStart(2, '0');
  if (mark.number === 'roman') return `VOL. ${toRoman(index + 1)}`;
  return '';
}

