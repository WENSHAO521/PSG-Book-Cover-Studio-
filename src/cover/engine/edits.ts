/**
 * 專業編輯：新母版的逐元素調整。
 *
 * 母版排版不變，使用者的調整疊在上面。調整依母版分開存（style.coverEdits[母版 ID][元素鍵]），換母版再換回來時保留。
 *
 * 元素鍵是永久的「面板．欄位」ID，由母版在程式裡明確指定，不由文字內容推斷：
 * - 文字：front.title、front.title1、back.abstract、spine.authors、backFlap.qr…（見 FIELD_LABEL）；
 * - 母版的固定裝飾字樣：<面板>.deco:<名稱>；
 * - 圖像：art.<名稱>（母版插畫、館藏圖像，以及 art.user 書稿自己的封面圖片）。
 */

import { isFontId } from '../../core/fontLibrary';
import {parsePinnedBookFamily} from '../../core/onlineFontReference';

export type EditFont = 'serif' | 'sans' | 'kai';
export type EditAlign = 'left' | 'center' | 'right' | 'justify';

/** 使用者替換的圖片（data URL 與原始像素尺寸）。 */
export interface EditImage {
  url: string;
  w: number;
  h: number;
  name?: string;
}

export interface ElemEdit {
  /** 水平、垂直位移（毫米，向右、向下為正） */
  dx?: number;
  dy?: number;
  /** 字級百分比（100 為母版原值） */
  size?: number;
  color?: string;
  /** 宋、黑、楷（跟著書籍語言），或字體庫／自訂字體 ID（core/fontLibrary.ts） */
  font?: EditFont | (string & {});
  /** 字重（100–900） */
  weight?: number;
  /** 字距（em） */
  tracking?: number;
  /** 行距（倍） */
  leading?: number;
  align?: EditAlign;
  /** 不透明度百分比（0–100，100 為母版原值） */
  opacity?: number;
  /** true 隱藏；false 顯示母版預設隱藏的元素；省略照母版預設 */
  hidden?: boolean;
  /* ---- 圖像 ---- */
  /** 圖框大小百分比（以圖框中心縮放） */
  scale?: number;
  /** 裁切：圖像在圖框裡的放大百分比（100 為剛好填滿） */
  zoom?: number;
  /** 裁切：焦點位置（0–100，50 為置中） */
  fx?: number;
  fy?: number;
  /** 替換圖片（使用者上傳） */
  src?: EditImage;
  /** 替換成館藏圖庫的作品（Met 物件編號）；與 src 擇一，src 優先 */
  met?: number;
  /** 圖層：移到最底層或最上層（省略照母版順序） */
  z?: 'bottom' | 'top';
}

export type ElemEdits = Record<string, ElemEdit>;
export type CoverEdits = Record<string, ElemEdits>;

export const EDIT_LIMITS = {
  d: 200,
  size: { min: 40, max: 250 },
  weight: { min: 100, max: 900 },
  opacity: { min: 0, max: 100 },
  scale: { min: 20, max: 400 },
  zoom: { min: 100, max: 400 },
  tracking: { min: -0.1, max: 0.6 },
  leading: { min: 0.8, max: 2.6 },
} as const;
const HEX = /^#[0-9a-f]{6}$/i;
const FONTS: EditFont[] = ['serif', 'sans', 'kai'];
const ALIGNS: EditAlign[] = ['left', 'center', 'right', 'justify'];
const KEY = /^(front|back|spine|frontFlap|backFlap|art)\.[^\s]{1,60}$/;
/** 替換圖片只收內嵌的點陣圖（與書稿封面圖片相同，存在書稿檔裡） */
const IMG_URL = /^data:image\/(png|jpe?g|webp|gif);base64,/;

const clamp = (n: unknown, lo: number, hi: number) => (typeof n === 'number' && Number.isFinite(n) ? Math.round(Math.min(hi, Math.max(lo, n)) * 100) / 100 : undefined);

/** 清理一筆調整；沒有任何有效值時回傳 undefined。 */
export function cleanEdit(raw: unknown): ElemEdit | undefined {
  if (!raw || typeof raw !== 'object') return undefined;
  const r = raw as Record<string, unknown>;
  const e: ElemEdit = {};
  const L = EDIT_LIMITS;
  const dx = clamp(r.dx, -L.d, L.d);
  const dy = clamp(r.dy, -L.d, L.d);
  const size = clamp(r.size, L.size.min, L.size.max);
  const weight = clamp(r.weight, L.weight.min, L.weight.max);
  const opacity = clamp(r.opacity, L.opacity.min, L.opacity.max);
  const scale = clamp(r.scale, L.scale.min, L.scale.max);
  const zoom = clamp(r.zoom, L.zoom.min, L.zoom.max);
  const tracking = clamp(r.tracking, L.tracking.min, L.tracking.max);
  const leading = clamp(r.leading, L.leading.min, L.leading.max);
  const fx = clamp(r.fx, 0, 100);
  const fy = clamp(r.fy, 0, 100);
  if (dx) e.dx = dx;
  if (dy) e.dy = dy;
  if (size !== undefined && size !== 100) e.size = size;
  if (typeof r.color === 'string' && HEX.test(r.color)) e.color = r.color.toLowerCase();
  if (FONTS.includes(r.font as EditFont) || isFontId(r.font) || parsePinnedBookFamily(r.font)) e.font = r.font as string;
  if (weight !== undefined) e.weight = Math.round(weight / 100) * 100;
  if (tracking !== undefined) e.tracking = tracking;
  if (leading !== undefined) e.leading = leading;
  if (ALIGNS.includes(r.align as EditAlign)) e.align = r.align as EditAlign;
  if (opacity !== undefined && opacity !== 100) e.opacity = opacity;
  if (typeof r.hidden === 'boolean') e.hidden = r.hidden;
  if (scale !== undefined && scale !== 100) e.scale = scale;
  if (zoom !== undefined && zoom !== 100) e.zoom = zoom;
  if (fx !== undefined && fx !== 50) e.fx = fx;
  if (fy !== undefined && fy !== 50) e.fy = fy;
  const src = r.src as Record<string, unknown> | undefined;
  if (src && typeof src.url === 'string' && IMG_URL.test(src.url) && typeof src.w === 'number' && typeof src.h === 'number' && src.w > 0 && src.h > 0) {
    e.src = { url: src.url, w: Math.round(src.w), h: Math.round(src.h), ...(typeof src.name === 'string' ? { name: src.name.slice(0, 120) } : {}) };
  }
  if (!e.src && typeof r.met === 'number' && Number.isInteger(r.met) && r.met > 0) e.met = r.met;
  if (r.z === 'top' || r.z === 'bottom') e.z = r.z;
  return Object.keys(e).length ? e : undefined;
}

/**
 * 舊版元素鍵（以文字推斷）→ 永久 ID。外文書名改稱拼音；以文字內容命名的固定字樣（label:…）無法對應，捨棄。
 */
export function migrateKey(key: string): string | undefined {
  const [panel, ...rest] = key.split('.');
  const f = rest.join('.');
  if (f.startsWith('label:')) return undefined;
  if (f === 'titleEn') return `${panel}.pinyin`;
  if (f === 'title' && panel === 'spine') return 'spine.spineTitle';
  if (f === 'bios' && panel === 'frontFlap') return 'frontFlap.intro';
  return key;
}

/** 讀檔：只留 pcm- 母版、格式正確的元素鍵與有效調整。 */
export function parseCoverEdits(raw: unknown): CoverEdits | undefined {
  if (!raw || typeof raw !== 'object') return undefined;
  const out: CoverEdits = {};
  for (const [id, els] of Object.entries(raw as Record<string, unknown>)) {
    if (!/^pcm-[a-z]+(?:-[a-z]+)?$/.test(id) || !els || typeof els !== 'object') continue;
    const m: ElemEdits = {};
    for (const [k0, v] of Object.entries(els as Record<string, unknown>)) {
      const k = KEY.test(k0) ? migrateKey(k0) : undefined;
      const e = k ? cleanEdit(v) : undefined;
      if (k && e) m[k] = { ...m[k], ...e };
    }
    if (Object.keys(m).length) out[id] = m;
  }
  return Object.keys(out).length ? out : undefined;
}

/** 元素的欄位 → 編輯器的輸入欄位（畫布點選時跳到對應的輸入框）。 */
export const EDITOR_FIELD: Record<string, string> = {
  pinyin: 'pinyin',
  title: 'titleLine1',
  title1: 'titleLine1',
  connector: 'titleConnector',
  title2: 'titleLine2',
  spineTitle: 'spineTitle',
  subtitle: 'subtitle',
  authors: 'authors',
  role: 'authors',
  byline2: 'authors',
  volume: 'volumeLabel',
  watermark: 'watermark',
  logo: 'publisher',
  publisher: 'publisher',
  publisherEn: 'publisherEn',
  quote: 'abstract',
  absHead: 'headings.abstract',
  abstract: 'abstract',
  keywords: 'keywords',
  meta: 'meta',
  booksLogo: 'booksLogo',
  isbn: 'isbn',
  price: 'price',
  introHead: 'headings.intro',
  intro: 'intro',
  valuesHead: 'headings.values',
  values: 'values',
  readersHead: 'headings.readers',
  readers: 'readers',
  biosHead: 'headings.authors',
  bios: 'authors',
  pressHead: 'headings.publisher',
  publisherIntro: 'publisherIntro',
  qr: 'qr',
  qrCaption: 'qr.caption',
  url: 'publisherUrl',
  user: 'art.image',
  texture: 'art.texture',
};

export const FIELD_LABEL: Record<string, string> = {
  pinyin: '拼音',
  title: '主書名',
  title1: '主書名第一行',
  connector: '連接字',
  title2: '主書名第二行',
  spineTitle: '書脊書名',
  subtitle: '副書名',
  authors: '作者',
  role: '署名',
  byline2: '次要署名',
  volume: '冊次',
  watermark: '書法水印',
  logo: '出版社標誌',
  publisher: '出版社中文名',
  publisherEn: '出版社英文名',
  quote: '引言',
  absHead: '內容提要標題',
  abstract: '內容提要',
  keywords: '關鍵詞',
  meta: '出版發行資訊',
  booksLogo: '品牌標誌',
  isbn: 'ISBN 與條碼',
  isbnSet: '全套 ISBN 與條碼',
  price: '定價',
  credits: '圖片來源',
  introHead: '著作簡介標題',
  intro: '著作簡介',
  valuesHead: '研究價值標題',
  values: '研究價值',
  readersHead: '讀者對象標題',
  readers: '讀者對象',
  biosHead: '作者簡介標題',
  bios: '作者簡介',
  pressHead: '出版機構標題',
  publisherIntro: '出版機構介紹',
  qr: 'QR Code',
  qrCaption: 'QR Code 說明',
  url: '官方網站',
  series: '叢書名',
  user: '書稿封面圖片',
  texture: '底紋',
  big: '巨大字樣',
  big2: '巨大字樣二',
  seriesMark: '書系色塊',
  shape1: '圖形一', shape2: '圖形二', shape3: '圖形三', shape4: '圖形四', shape5: '圖形五', shape6: '圖形六',
};

/** 幾何圖形元素（書系色塊、front.shape1…）：只有位置、大小、顏色與透明度。 */
export const isShapeKey = (key: string) => /\.(shape\d+|seriesMark)$/.test(key);

export const PANEL_LABEL: Record<string, string> = { front: '封面', back: '封底', spine: '書脊', frontFlap: '前勒口', backFlap: '後勒口', art: '圖像' };

/**
 * 母版畫的裝飾圖案（deco:<名稱>，不分面板；文字型的固定字樣則是 <面板>.deco:<名稱>）。
 * 新母版加了 deco: 元素就要在這裡補上名稱，tests/element-labels.test.tsx 會逐款母版檢查。
 */
export const DECO_LABEL: Record<string, string> = {
  bronze: '銘文帶',
  brush: '刷痕',
  cartouche: '題框',
  cloth: '布紋',
  contents: '本書要目',
  ghost: '書名影字',
  goldline: '金線山月',
  grain: '紙紋',
  hills: '層山',
  landscape: '山水',
  map: '古地圖',
  panel: '斜切色塊',
  pearl: '聯珠紋',
  pattern: '雲雷紋',
  print: '版畫山',
  quote: '引文框',
  ribbon: '綢帶',
  rubbing: '拓字巨字',
  shadow: '書影格線',
  ships: '帆船',
  gate: '城樓',
  caravan: '駝隊',
  pavilion: '山水亭台',
  skyline: '網點城影',
  slip: '直排題簽',
  stamp: '素白巨字',
  stone: '石刻線描',
  table: '表格',
  tear: '裂口',
  torn: '裂帛',
  vine: '卷草紋',
};

/** 封面上的結構元素（data-fx）名稱。 */
const FX_LABEL: Record<string, string> = {
  frame: '外框', slip: '題簽底框', 'title.hi': '點題字（印章塊）', orn1: '飾線一', orn2: '飾線二', orn3: '飾線三', bigChar: '大字', seal: '印章',
};

/**
 * 元素鍵的顯示名稱，例如「封面・主書名」「圖像・主圖」「裝飾・版畫山」「版面・飾線 2」。
 * 專業編輯的元素清單與工藝面板共用；不認得的鍵不把代碼原樣顯示出來。
 */
export function elemLabel(key: string): string {
  if (key.startsWith('deco:')) return `裝飾・${DECO_LABEL[key.slice(5)] ?? '圖案'}`;
  let m = /^base\.(panel|rule|pattern)(\d+)$/.exec(key);
  if (m) return `版面・${{ panel: '色塊', rule: '飾線', pattern: '紋樣' }[m[1] as 'panel']}${m[2] === '1' ? '' : ' ' + m[2]}`;
  if (key === 'base.frame') return '版面・外框';
  m = /^art\.([^.]+)\.(frame|cut)$/.exec(key);
  if (m) return `${elemLabel('art.' + m[1])}・${m[2] === 'frame' ? '圖框線' : '有效輪廓（去背）'}`;
  m = /^front\.(title\.hi|slip|orn\d|bigChar|seal)$/.exec(key);
  if (m && FX_LABEL[m[1]!]) return `封面・${FX_LABEL[m[1]!]}`;
  if (/^front\.big\d+$/.test(key) && !FIELD_LABEL[key.slice(6)]) return `封面・巨大字樣 ${key.slice(9)}`;
  const [panel, ...rest] = key.split('.');
  const f = rest.join('.');
  const deco = f.startsWith('deco:') ? DECO_LABEL[f.slice(5)] : undefined;
  const name = f.startsWith('deco:') ? `裝飾字樣${deco ? `（${deco}）` : ''}` : (panel === 'art' ? FIELD_LABEL[f] ?? ARTWORK_LABEL[f] : FIELD_LABEL[f]) ?? fallbackName(f);
  return `${PANEL_LABEL[panel!] ?? '版面'}・${name}`;
}

/** 沒有登記名稱的欄位：帶編號的同類元素（例如 title3）沿用類名，否則統稱「元素」，不顯示程式代碼。 */
function fallbackName(f: string): string {
  const m = /^([a-zA-Z]+?)(\d+)$/.exec(f);
  if (m && FIELD_LABEL[m[1]!]) return `${FIELD_LABEL[m[1]!]} ${m[2]}`;
  return '元素';
}

/** 母版圖像的通用名稱（art.<名稱>）。 */
const ARTWORK_LABEL: Record<string, string> = {
  main: '主圖',
  art2: '第二幅圖',
  art3: '第三幅圖',
  spineBand: '書脊色帶圖',
  spinePano: '書脊連圖',
  illus: '母版插畫',
  base: '版面底紋',
}

/** 是否為圖像元素。 */
export const isArtKey = (key: string) => key.startsWith('art.');
