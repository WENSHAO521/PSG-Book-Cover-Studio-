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
 * 20 種封面模板。第一種是原版《中国发展战略与政策实践》的版式；
 * 其餘共用同一套書稿資料，只改變構圖、字體層級、色塊與裝飾。
 */
export const TEMPLATES: TemplateDef[] = [
  t('classic', '經典學術', '原版版式：留白、書法水印、雙色書名與書脊色帶', ['#FFFFFF', '#33251E', '#333333', '#A0713A', '#6E4423', '#A62B26'], { watermark: true, spineBand: true }),
  t('rule', '墨線', '襯線大標題，上下雙線框住書名', ['#FBFAF7', '#1B1B1B', '#2E2E2E', '#8C1C13', '#1B1B1B', '#8C1C13']),
  t('band', '色帶', '上方滿版色塊承載反白書名', ['#FFFFFF', '#12355B', '#2F3640', '#C8A24A', '#12355B', '#B23A2E'], { spineBand: true }),
  t('night', '深色通版', '深色滿版，金色書名與細框', ['#14213D', '#F3E9D2', '#D9D4C7', '#D4AF37', '#0B1426', '#E9C46A']),
  t('axis', '中軸', '置中對稱，書名上下各一條直線', ['#F7F3EC', '#2B2420', '#3A332E', '#7A1E1E', '#7A1E1E', '#7A1E1E'], { spineBand: true }),
  t('vertical', '直排', '書名直排於右側，旁附朱印', ['#FFFDF8', '#1F1A17', '#333333', '#B22222', '#1F1A17', '#B22222'], { watermark: true }),
  t('sidebar', '側欄', '書口一側色條，書名橫排於留白處', ['#FFFFFF', '#0F3D3E', '#2F3B3B', '#E07A5F', '#0F3D3E', '#E07A5F']),
  t('framed', '方框', '雙線內框，書名置中', ['#FAF7F0', '#3B2F2F', '#3B3535', '#9C7A3C', '#3B2F2F', '#9C2F2F']),
  t('foot', '下沉', '上方大片留白，書名壓在下緣', ['#EDEBE6', '#191919', '#333333', '#5B6C5D', '#191919', '#AA3333'], { spineBand: true }),
  t('seal', '圓章', '強調色大圓與書名交疊', ['#FFFFFF', '#222222', '#333333', '#C0392B', '#C0392B', '#C0392B']),
  t('grid', '網格', '瑞士網格，粗黑體書名與分欄細線', ['#F2F2EE', '#111111', '#222222', '#E63946', '#111111', '#E63946'], { spineBand: true }),
  t('diagonal', '斜切', '右下斜切色塊', ['#FFFFFF', '#1D3557', '#2B2D42', '#E9C46A', '#1D3557', '#C1121F']),
  t('guji', '古籍題簽', '米色書衣，左上直排題簽', ['#E9DFC7', '#2A2118', '#3D3326', '#8E2C1F', '#4A3B2A', '#8E2C1F'], { watermark: true }),
  t('split', '上下分割', '上半色塊、下半留白，書名跨在分界', ['#F4F1EA', '#1E2A38', '#2E3440', '#B5483B', '#3E5C76', '#B5483B']),
  t('oversize', '大字', '書名首字放大成底紋', ['#FFFFFF', '#222222', '#333333', '#2A9D8F', '#E1EEEB', '#D62828']),
  t('journal', '期刊', '刊頭橫條與欄線，像學報封面', ['#FFFFFF', '#0B2545', '#1F2933', '#8DA9C4', '#0B2545', '#C0392B'], { spineBand: true }),
  t('minimal', '留白', '極簡，小字書名靠左上', ['#FFFFFF', '#222222', '#444444', '#8A8A8A', '#222222', '#B33333']),
  t('gilded', '燙金精裝', '深色書衣、金線與四角飾', ['#2F3E2E', '#E8D9A8', '#DAD3BE', '#C9A227', '#1F2A1F', '#E8C468']),
  t('stripes', '條紋', '上方細條紋色帶', ['#FFFFFF', '#2D3142', '#3A3F52', '#EF8354', '#4F5D75', '#EF8354']),
  t('window', '窗格', '色塊開窗，書名在窗內反白', ['#F3EFE6', '#263238', '#37474F', '#B08D57', '#263238', '#A0522D']),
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

/** 書脊是滿版色塊（色帶色）的模板。 */
export const SPINE_SOLID = new Set(['band', 'night', 'sidebar', 'grid', 'gilded', 'window', 'journal', 'split']);
/** 封面出版社標誌壓在色塊上的模板。 */
export const PRESS_ON_BAND = new Set(['diagonal', 'journal']);
