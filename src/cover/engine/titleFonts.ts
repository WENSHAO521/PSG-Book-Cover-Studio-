/**
 * 封面書名字體目錄。
 *
 * 前三款（宋、黑、楷）跟著書籍語言換字族（見 kit.coverFontVars）；其餘是各語言的特色書名字體，
 * 全部為 SIL OFL 1.1 開源字型，可商用、可內嵌於 PDF，來源與授權列在 README「第三方素材」。
 * 字型檔在 src/styles/fonts.css 載入（Fontsource 按字元切片，只下載書名用到的字）。
 *
 * langs：這款字體做給哪些書籍語言用。面板把本書語言的字體排在最前面，其他語言的收在後面。
 * side：書名用這款字時，同一區塊的副書名、作者等小字改用哪個字族（毛筆、裝飾字小字讀不清楚）。
 * weights：字型實際有的字重；書名字重滑桿會吸附到最接近的一個，避免瀏覽器假加粗。
 */
import type { BookLanguage } from '../../interior/language';
import { libraryFontByFamily } from '../../core/fontLibrary';

export interface TitleFontDef {
  key: string;
  /** 面板上的名稱 */
  label: string;
  /** 字型原名（附在名稱後面，方便對照） */
  native?: string;
  /** CSS 字族名稱；空白表示跟著書籍語言的宋、黑、楷 */
  family?: string;
  /** 缺字時退回的字族：serif → 書籍語言的宋體，sans → 黑體 */
  base: 'serif' | 'sans';
  langs: BookLanguage[] | 'all';
  side?: 'serif' | 'sans';
  weights?: number[];
  note?: string;
  /** 對應的字體庫 ID（core/fontLibrary.ts）；授權、來源與載入方式以字體庫為準 */
  lib?: string;
}

const ZH_T: BookLanguage[] = ['zh-Hant'];
const ZH: BookLanguage[] = ['zh-Hant', 'zh-Hans'];
const LATIN: BookLanguage[] = ['en', 'de', 'fr'];

export const TITLE_FONTS = [
  // 跟著書籍語言
  { key: 'serif', label: '宋體', base: 'serif', langs: 'all' },
  { key: 'sans', label: '黑體', base: 'sans', langs: 'all' },
  { key: 'kai', label: '楷體', base: 'serif', langs: 'all' },
  // 繁體中文
  { key: 'chironsung', label: '昭源宋體', native: 'Chiron Sung HK', family: 'Chiron Sung HK Variable', base: 'serif', langs: ZH_T, weights: [200, 300, 400, 500, 600, 700, 800, 900], note: '香港字形標準的可變宋體，字重 200–900', lib: 'chiron-sung-hk' },
  { key: 'chironhei', label: '昭源黑體', native: 'Chiron Hei HK', family: 'Chiron Hei HK Variable', base: 'sans', langs: ZH_T, weights: [200, 300, 400, 500, 600, 700, 800, 900], note: '香港字形標準的可變黑體，字重 200–900', lib: 'chiron-hei-hk' },
  { key: 'iming', label: '傳承明體', native: '一點明體派生', family: 'QJ Chuanming', base: 'serif', langs: ZH, weights: [400], note: '傳承字形明體，收字六萬', lib: 'iming' },
  { key: 'cactus', label: '明體', native: '仙人掌明體', family: 'Cactus Classical Serif', base: 'serif', langs: ZH, weights: [400], note: '古典刻本明體，繁簡都有' },
  { key: 'masa', label: '行書', native: '正風毛筆', family: 'QJ Xingshu', base: 'serif', langs: ZH_T, side: 'serif', weights: [400], note: '流暢的行書毛筆字' },
  { key: 'bakudai', label: '毛筆', native: '莫大毛筆', family: 'QJ Maobi', base: 'serif', langs: ZH_T, side: 'serif', weights: [400], note: '粗獷的大字毛筆' },
  { key: 'iansui', label: '芫荽', native: 'Iansui', family: 'Iansui', base: 'serif', langs: ZH_T, side: 'serif', weights: [400], note: '手寫楷書風，溫和、適合人文與散文' },
  { key: 'chocolate', label: '朱古力黑體', native: 'Chocolate Classical Sans', family: 'Chocolate Classical Sans', base: 'sans', langs: ZH_T, weights: [400], note: '帶古籍筆意的黑體，正式而不呆板' },
  { key: 'marker', label: '漫黑', native: '霞鶩漫黑', family: 'LXGW Marker Gothic', base: 'sans', langs: ZH, side: 'sans', weights: [400], note: '麥克筆手寫黑體，活潑' },
  { key: 'huninn', label: '粉圓', native: 'Huninn', family: 'Huninn', base: 'sans', langs: ZH_T, side: 'sans', weights: [400], note: '圓體，親切，適合大眾讀物' },
  // 簡體中文
  { key: 'xiaowei', label: '站酷小薇', native: 'ZCOOL XiaoWei', family: 'ZCOOL XiaoWei', base: 'serif', langs: ['zh-Hans'], weights: [400], note: '纖細的文藝宋體（簡體）' },
  { key: 'mashanzheng', label: '馬善政楷', native: 'Ma Shan Zheng', family: 'Ma Shan Zheng', base: 'serif', langs: ['zh-Hans'], side: 'serif', weights: [400], note: '毛筆楷書（簡體）' },
  { key: 'qingke', label: '慶科黃油', native: 'ZCOOL QingKe HuangYou', family: 'ZCOOL QingKe HuangYou', base: 'sans', langs: ['zh-Hans'], side: 'sans', weights: [400], note: '方正的設計感黑體（簡體）' },
  // 日文
  { key: 'zenmincho', label: '禪舊明朝', native: 'Zen Old Mincho', family: 'Zen Old Mincho', base: 'serif', langs: ['ja'], weights: [400, 700, 900], note: '古典明朝體' },
  { key: 'shippori', label: 'しっぽり明朝', native: 'Shippori Mincho B1', family: 'Shippori Mincho B1', base: 'serif', langs: ['ja'], weights: [400, 700], note: '活字風明朝，筆畫有墨暈' },
  { key: 'kaisei', label: '解星裝飾', native: 'Kaisei Decol', family: 'Kaisei Decol', base: 'serif', langs: ['ja'], weights: [400, 700], note: '柔和的裝飾明朝' },
  { key: 'yujisyuku', label: '佑字肅', native: 'Yuji Syuku', family: 'Yuji Syuku', base: 'serif', langs: ['ja'], side: 'serif', weights: [400], note: '端正的毛筆楷書' },
  // 韓文
  { key: 'nanummj', label: '나눔명조', native: 'Nanum Myeongjo', family: 'Nanum Myeongjo', base: 'serif', langs: ['ko'], weights: [400, 700, 800], note: '韓文明朝（宋體）' },
  { key: 'gowun', label: '고운바탕', native: 'Gowun Batang', family: 'Gowun Batang', base: 'serif', langs: ['ko'], weights: [400, 700], note: '溫潤的韓文書體' },
  { key: 'nanumbrush', label: '나눔붓', native: 'Nanum Brush Script', family: 'Nanum Brush Script', base: 'serif', langs: ['ko'], side: 'serif', weights: [400], note: '韓文毛筆手寫' },
  { key: 'plexkr', label: 'IBM Plex Sans KR', native: 'IBM Plex Sans KR', family: 'IBM Plex Sans KR', base: 'sans', langs: ['ko'], weights: [300, 400, 500, 600, 700], note: '理性的現代韓文無襯線', lib: 'plex-sans-kr' },
  { key: 'blackhan', label: '검은고딕', native: 'Black Han Sans', family: 'Black Han Sans', base: 'sans', langs: ['ko'], side: 'sans', weights: [400], note: '粗黑標題體' },
  // 西文（英、德、法）
  { key: 'cormorant', label: 'Cormorant', native: 'Cormorant Garamond', family: 'Cormorant Garamond', base: 'serif', langs: LATIN, weights: [400, 700], note: '優雅的 Garamond 標題款' },
  { key: 'playfair', label: 'Playfair', native: 'Playfair Display', family: 'Playfair Display', base: 'serif', langs: LATIN, weights: [400, 700, 900], note: '高反差的現代襯線' },
  { key: 'baskerville', label: 'Baskerville', native: 'Libre Baskerville', family: 'Libre Baskerville', base: 'serif', langs: LATIN, weights: [400, 700], note: '經典書籍襯線' },
  { key: 'cinzel', label: 'Cinzel', native: 'Cinzel', family: 'Cinzel', base: 'serif', langs: LATIN, weights: [400, 700, 900], note: '羅馬碑刻大寫' },
  { key: 'dmserif', label: 'DM Serif', native: 'DM Serif Display', family: 'DM Serif Display', base: 'serif', langs: LATIN, weights: [400], note: '粗壯的展示襯線' },
  { key: 'literata', label: 'Literata', native: 'Literata', family: 'Literata Variable', base: 'serif', langs: LATIN, weights: [200, 300, 400, 500, 600, 700, 800, 900], note: '現代書籍襯線，可變字重與光學尺寸', lib: 'literata' },
  { key: 'crimson', label: 'Crimson Pro', native: 'Crimson Pro', family: 'Crimson Pro Variable', base: 'serif', langs: LATIN, weights: [200, 300, 400, 500, 600, 700, 800, 900], note: '舊式書籍襯線，可變字重', lib: 'crimson-pro' },
  { key: 'amiri', label: 'Amiri', native: 'أميري', family: 'Amiri', base: 'serif', langs: LATIN, weights: [400, 700], note: '阿拉伯文書籍字體（含西文字母）', lib: 'amiri' },
] as const satisfies readonly TitleFontDef[];

export type TypeFont = (typeof TITLE_FONTS)[number]['key'];
export const TITLE_FONT_KEYS: TypeFont[] = TITLE_FONTS.map((f) => f.key);
const BY_KEY = new Map<string, TitleFontDef>(TITLE_FONTS.map((f) => [f.key, f]));
export const titleFontDef = (k: TypeFont): TitleFontDef => BY_KEY.get(k)!;
/** 書名字體對應的字體庫 ID（宋、黑、楷跟著書籍語言，沒有固定字族） */
export function libIdOf(k: TypeFont): string | undefined {
  const d = BY_KEY.get(k);
  if (!d?.family) return undefined;
  return d.lib ?? libraryFontByFamily(d.family)?.id;
}
/** 字體庫 ID 對應的書名字體鍵（字體瀏覽器選書名時用） */
export const typeFontOfLib = (id: string): TypeFont | undefined => TITLE_FONTS.find((f) => 'family' in f && libIdOf(f.key) === id)?.key;
export const isTypeFont = (v: unknown): v is TypeFont => typeof v === 'string' && BY_KEY.has(v);

/** 字型實際有的字重中最接近 w 的一個；宋、黑、楷不限 */
export function snapWeight(k: TypeFont, w: number): number {
  const ws = BY_KEY.get(k)?.weights;
  if (!ws?.length) return w;
  return ws.reduce((a, b) => (Math.abs(b - w) < Math.abs(a - w) ? b : a));
}

/** 書名用這款字時，同區小字用的字族 */
export const sideFontOf = (k: TypeFont): TypeFont => (BY_KEY.get(k)?.side as TypeFont | undefined) ?? k;

/** 這款字體是否做給該書籍語言 */
export const fitsLanguage = (k: TypeFont, lang: BookLanguage) => {
  const l = BY_KEY.get(k)?.langs;
  return l === 'all' || !!l?.includes(lang);
};
