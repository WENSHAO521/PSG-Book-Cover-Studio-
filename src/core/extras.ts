import type { Colophon, CoverArt, CoverImage, ImagePlacement, QrSettings, SpineArt, SpineArtSource, TextureId } from './types';

/** 書稿的延伸設定：封面圖片與底紋、套書書脊連圖、封底 QR Code、版權頁。 */

export const TEXTURES: { id: TextureId; label: string }[] = [
  { id: 'none', label: '無' },
  { id: 'paper', label: '紙紋' },
  { id: 'linen', label: '布紋' },
  { id: 'kraft', label: '牛皮紙' },
  { id: 'grid', label: '細格' },
  { id: 'dots', label: '網點' },
  { id: 'hatch', label: '斜線' },
  { id: 'waves', label: '水波' },
  { id: 'cloud', label: '雲紋' },
];

export const PLACEMENTS: { id: ImagePlacement; label: string }[] = [
  { id: 'front', label: '封面滿版' },
  { id: 'frontTop', label: '封面上半' },
  { id: 'frontBottom', label: '封面下半' },
  { id: 'spread', label: '整張展開疊印' },
];

export const SPINE_SOURCES: { id: SpineArtSource; label: string }[] = [
  { id: 'none', label: '不使用' },
  { id: 'gradient', label: '漸層' },
  { id: 'mountains', label: '山巒' },
  { id: 'waves', label: '海浪' },
  { id: 'image', label: '上傳長圖' },
];

/** 上傳圖片的長邊上限：170 mm 封面在 300 ppi 約需 2000 px，展開圖約 6300 px。 */
export const MAX_IMAGE_EDGE = 7000;
/** 單張圖片 data URL 的大小上限（約 12 MB），避免瀏覽器儲存空間被吃滿。 */
export const MAX_IMAGE_BYTES = 12 * 1024 * 1024;

export const defaultArt = (): CoverArt => ({ image: null, placement: 'front', opacity: 100, focusY: 50, texture: 'none', textureStrength: 50 });
export const defaultSpineArt = (): SpineArt => ({ source: 'none', image: null, opacity: 100 });
export const defaultQr = (url = ''): QrSettings => ({ show: false, url, caption: '掃碼瞭解本書' });

export const defaultColophon = (sample = false): Colophon => ({
  place: '香港',
  date: sample ? '2026.1' : '',
  clc: sample ? 'D601' : '',
  subjects: sample ? ['发展战略—研究—中国', '经济政策—研究—中国'] : [],
  cipNumber: '',
  editor: '',
  designer: sample ? '全景印務' : '',
  printer: '',
  mark: true,
  sheetsPerSheet: 16,
  wordCount: '',
  edition: sample ? '2026 年 1 月第 1 版' : '',
  printing: sample ? '2026 年 1 月第 1 次印刷' : '',
  notice: '版权所有 侵权必究',
});

// ---------- 讀檔驗證 ----------
const isObj = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v);
const str = (v: unknown, fb = '') => (typeof v === 'string' ? v : fb);
const num = (v: unknown, fb: number, min: number, max: number) => (typeof v === 'number' && Number.isFinite(v) && v >= min && v <= max ? v : fb);
const pick = <T extends string>(v: unknown, list: { id: T }[], fb: T): T => (list.some((x) => x.id === v) ? (v as T) : fb);

/** 只接受點陣圖 data URL，擋掉 SVG 與外部網址（避免載入外部資源或執行腳本）。 */
const IMAGE_URL = /^data:image\/(png|jpeg|webp);base64,[A-Za-z0-9+/=]+$/;
export function parseImage(v: unknown): CoverImage | null {
  if (!isObj(v) || typeof v.src !== 'string' || !IMAGE_URL.test(v.src) || v.src.length > MAX_IMAGE_BYTES * 1.4) return null;
  const img: CoverImage = { src: v.src, width: num(v.width, 1, 1, 20000), height: num(v.height, 1, 1, 20000) };
  if (typeof v.bottomLuma === 'number' && v.bottomLuma >= 0 && v.bottomLuma <= 1) img.bottomLuma = v.bottomLuma;
  return img;
}

export function parseArt(v: unknown): CoverArt {
  const d = defaultArt();
  if (!isObj(v)) return d;
  return {
    image: parseImage(v.image),
    placement: pick(v.placement, PLACEMENTS, d.placement),
    opacity: num(v.opacity, d.opacity, 0, 100),
    focusY: num(v.focusY, d.focusY, 0, 100),
    texture: pick(v.texture, TEXTURES, d.texture),
    textureStrength: num(v.textureStrength, d.textureStrength, 0, 100),
  };
}

export function parseSpineArt(v: unknown): SpineArt {
  const d = defaultSpineArt();
  if (!isObj(v)) return d;
  const image = parseImage(v.image);
  const source = pick(v.source, SPINE_SOURCES, d.source);
  return { source: source === 'image' && !image ? 'none' : source, image, opacity: num(v.opacity, d.opacity, 0, 100) };
}

export function parseQr(v: unknown, fbUrl: string): QrSettings {
  const d = defaultQr(fbUrl);
  if (!isObj(v)) return d;
  return { show: v.show === true, url: str(v.url, d.url).slice(0, 300), caption: str(v.caption, d.caption) };
}

export function parseColophon(v: unknown): Colophon {
  const d = defaultColophon();
  if (!isObj(v)) return d;
  return {
    place: str(v.place, d.place),
    date: str(v.date),
    clc: str(v.clc),
    subjects: Array.isArray(v.subjects) ? v.subjects.filter((x): x is string => typeof x === 'string') : [],
    cipNumber: str(v.cipNumber),
    editor: str(v.editor),
    designer: str(v.designer),
    printer: str(v.printer),
    mark: v.mark !== false,
    sheetsPerSheet: num(v.sheetsPerSheet, d.sheetsPerSheet, 1, 128),
    wordCount: str(v.wordCount),
    edition: str(v.edition),
    printing: str(v.printing),
    notice: str(v.notice, d.notice),
  };
}
