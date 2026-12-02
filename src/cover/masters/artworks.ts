import provenance from './art/provenance.json';

/**
 * 封面母版樣張使用的館藏公有領域作品（大都會博物館開放資料，CC0）。
 * 每件登記物件編號、來源頁、原圖網址、原圖與裁切尺寸、預覽檔 SHA-256、
 * 各母版的放置尺寸與以原圖計算的有效解析度。visuallyReviewed 一律待人工審閱。
 * 樣張只用本地預覽檔，不在執行時抓遠端圖片；正式印刷須改用原圖並重新核對。
 */
export interface ArtworkRecord {
  id: string;
  objectId: number;
  title: string;
  artist: string | null;
  culture: string | null;
  date: string;
  medium: string;
  creditLine: string;
  accessionNumber: string;
  sourcePage: string;
  imageUrl: string;
  rights: 'CC0-1.0';
  rightsBasis: string;
  original: { width: number; height: number };
  crop: { x: number; y: number; width: number; height: number };
  preview: { file: string; width: number; height: number; sha256: string };
  uses: { master: string; use: string; placedMm: [number, number]; effectivePpiFromOriginal: number; printReady: boolean }[];
  visuallyReviewed: boolean;
}

export const ARTWORKS = provenance as ArtworkRecord[];

const files = import.meta.glob('./art/*.jpg', { eager: true, query: '?url', import: 'default' }) as Record<string, string>;

export interface Img {
  url: string;
  w: number;
  h: number;
}

/** 以 Met 物件編號取得預覽圖。 */
export function img(objectId: number): Img {
  const r = ARTWORKS.find((a) => a.objectId === objectId);
  if (!r) throw new Error('未登記的館藏作品：' + objectId);
  return { url: files['./art/' + r.preview.file]!, w: r.preview.width, h: r.preview.height };
}

// 縮圖（母版清單、書庫）用的小尺寸版本：原圖最大 4000 px，縮圖只顯示一兩百 px，解碼整張原圖很耗時。
const thumbs = import.meta.glob('./art/thumb/*.jpg', { eager: true, query: '?url', import: 'default' }) as Record<string, string>;
const thumbByUrl = new Map<string, string>(Object.entries(files).flatMap(([k, url]) => {
  const t = thumbs[k.replace('./art/', './art/thumb/')];
  return t ? [[url, t] as const] : [];
}));

/** 館藏圖的縮圖網址；不是館藏圖（例如書稿自己上傳的圖片）就原樣回傳。 */
export const thumbUrl = (url: string) => thumbByUrl.get(url) ?? url;
