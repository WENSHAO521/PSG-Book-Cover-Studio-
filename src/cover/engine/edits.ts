/**
 * 專業編輯（Cover-08）：新母版的逐元素調整。
 *
 * 母版排版不變，使用者的調整疊在上面：位移（毫米）、字級（百分比）、顏色、字體、隱藏。
 * 調整依母版分開存（style.coverEdits[母版 ID][元素鍵]），換母版再換回來時保留。
 * 元素鍵＝面板＋書稿欄位，例如 front.title、back.abstract、spine.authors；
 * 與書稿欄位對不上的固定文字（例如「內容提要」小標）用 label: 加文字。
 */

export type EditFont = 'serif' | 'sans' | 'kai';

export interface ElemEdit {
  /** 水平、垂直位移（毫米，向右、向下為正） */
  dx?: number;
  dy?: number;
  /** 字級百分比（100 為母版原值） */
  size?: number;
  color?: string;
  font?: EditFont;
  hidden?: boolean;
}

export type ElemEdits = Record<string, ElemEdit>;
export type CoverEdits = Record<string, ElemEdits>;

export const EDIT_LIMITS = { d: 200, size: { min: 40, max: 250 } } as const;
const HEX = /^#[0-9a-f]{6}$/i;
const FONTS: EditFont[] = ['serif', 'sans', 'kai'];
const KEY = /^(front|back|spine|frontFlap|backFlap)\.[^\s]{1,60}$/;

const clamp = (n: unknown, lo: number, hi: number) => (typeof n === 'number' && Number.isFinite(n) ? Math.round(Math.min(hi, Math.max(lo, n)) * 100) / 100 : undefined);

/** 清理一筆調整；沒有任何有效值時回傳 undefined。 */
export function cleanEdit(raw: unknown): ElemEdit | undefined {
  if (!raw || typeof raw !== 'object') return undefined;
  const r = raw as Record<string, unknown>;
  const e: ElemEdit = {};
  const dx = clamp(r.dx, -EDIT_LIMITS.d, EDIT_LIMITS.d);
  const dy = clamp(r.dy, -EDIT_LIMITS.d, EDIT_LIMITS.d);
  const size = clamp(r.size, EDIT_LIMITS.size.min, EDIT_LIMITS.size.max);
  if (dx) e.dx = dx;
  if (dy) e.dy = dy;
  if (size !== undefined && size !== 100) e.size = size;
  if (typeof r.color === 'string' && HEX.test(r.color)) e.color = r.color.toLowerCase();
  if (FONTS.includes(r.font as EditFont)) e.font = r.font as EditFont;
  if (r.hidden === true) e.hidden = true;
  return Object.keys(e).length ? e : undefined;
}

/** 讀檔：只留 pcm- 母版、格式正確的元素鍵與有效調整。 */
export function parseCoverEdits(raw: unknown): CoverEdits | undefined {
  if (!raw || typeof raw !== 'object') return undefined;
  const out: CoverEdits = {};
  for (const [id, els] of Object.entries(raw as Record<string, unknown>)) {
    if (!/^pcm-[a-z]+$/.test(id) || !els || typeof els !== 'object') continue;
    const m: ElemEdits = {};
    for (const [k, v] of Object.entries(els as Record<string, unknown>)) {
      const e = KEY.test(k) ? cleanEdit(v) : undefined;
      if (e) m[k] = e;
    }
    if (Object.keys(m).length) out[id] = m;
  }
  return Object.keys(out).length ? out : undefined;
}

/** 元素的書稿欄位 → 編輯器欄位（畫布點選時跳到對應的輸入框）。 */
export const EDITOR_FIELD: Record<string, string> = {
  title: 'titleLine1',
  spineTitle: 'spineTitle',
  subtitle: 'subtitle',
  titleEn: 'pinyin',
  authors: 'authors',
  publisher: 'publisher',
  abstract: 'abstract',
  quote: 'abstract',
  bios: 'authors',
  isbn: 'isbn',
  price: 'price',
  volume: 'volumeLabel',
};

export const FIELD_LABEL: Record<string, string> = {
  title: '書名',
  spineTitle: '書脊書名',
  subtitle: '副書名',
  titleEn: '外文書名',
  authors: '作者',
  publisher: '出版社',
  abstract: '內容提要',
  quote: '引言',
  bios: '作者簡介',
  isbn: '書號',
  price: '定價',
  volume: '冊次',
  series: '叢書名',
};

export const PANEL_LABEL: Record<string, string> = { front: '封面', back: '封底', spine: '書脊', frontFlap: '前勒口', backFlap: '後勒口' };

/** 元素鍵的顯示名稱，例如「封面・書名」「封底・小標『內容提要』」。 */
export function elemLabel(key: string): string {
  const [panel, ...rest] = key.split('.');
  const f = rest.join('.');
  const name = f.startsWith('label:') ? `「${f.slice(6)}」` : FIELD_LABEL[f] ?? f;
  return `${PANEL_LABEL[panel!] ?? panel}・${name}`;
}
