import { createStore, del, get, keys, set } from 'idb-keyval';
import { useEffect } from 'react';
import { create } from 'zustand';
import { geometry } from '../core/geometry';
import type { Book, Project } from '../core/types';
import { artZones, GUIDE_GROUP, guessFit, pageCrop } from '../finish/coverArt';
import type { ArtFit } from '../finish/coverArt';
import type { MockupFaces } from '../finish/mockup';
import { isPsd, readPsd } from '../finish/psd';
import { useEditor } from './store';

/**
 * 成品樣張用的外來設計檔：封面一張、內頁若干張。只存在這台電腦的瀏覽器裡，不寫進書稿、不進備份，也不影響交印檔。
 */

/** 讀進來的一張圖：過大的先縮小，存成 JPEG。 */
export interface ArtImage {
  name: string;
  image: Blob;
  /** 原檔的像素尺寸與解析度 */
  width: number;
  height: number;
  ppi: number | null;
  /** 需要提醒的事（例如模板的參考圖層還開著） */
  warnings: string[];
}
export interface CoverArt extends ArtImage { fit: ArtFit }
export interface PageArt {
  /** 從第幾個頁面開始放（1 起，照實際頁序） */
  start: number;
  files: ArtImage[];
}
interface Saved { cover: CoverArt | null; pages: PageArt | null }
const NONE: Saved = { cover: null, pages: null };

const db = typeof indexedDB === 'undefined' ? null : createStore('psg-mockup-art', 'art');
export const artKey = (p: Project, volume: number) => `${p.id}:${p.volumes[volume]?.id ?? volume}`;

const useArtState = create<Saved & { key: string | null }>(() => ({ ...NONE, key: null }));
/** 目前這一冊的設計檔；切換書稿或分冊時自動換，還沒讀回來之前當成沒有。 */
export function useCoverArt(): Saved {
  const key = useEditor((s) => (s.project ? artKey(s.project, s.volume) : null));
  const now = useArtState();
  useEffect(() => { if (key) void openCoverArt(key); }, [key]);
  return now.key === key ? now : NONE;
}

/** 讀回某一冊的設計檔；目前開著的那一冊直接用記憶體裡的。 */
export async function loadCoverArt(key: string): Promise<Saved> {
  const now = useArtState.getState();
  if (now.key === key) return { cover: now.cover, pages: now.pages };
  return (db ? await get<Saved>(key, db).catch(() => undefined) : undefined) ?? NONE;
}
let wanted: string | null = null;
async function openCoverArt(key: string) {
  wanted = key;
  if (useArtState.getState().key === key) return;
  const saved = await loadCoverArt(key);
  // 讀到一半又換了書稿時，只留最後要的那一冊
  // 讀的時候剛好匯入了新檔，就用新的，不要被讀到的舊資料蓋掉
  if (wanted === key && useArtState.getState().key !== key) useArtState.setState({ ...saved, key });
}
/** 刪除書稿時一併拿掉它的設計檔；回傳拿掉的內容，按「復原」時用 restoreCoverArt 放回去。 */
export async function takeCoverArt(projectId: string): Promise<[string, Saved][]> {
  const out: [string, Saved][] = [];
  if (!db) return out;
  for (const k of await keys(db)) if (String(k).startsWith(`${projectId}:`)) {
    const saved = await get<Saved>(k, db);
    if (saved) out.push([String(k), saved]);
    await del(k, db);
  }
  return out;
}
export async function restoreCoverArt(items: [string, Saved][]) {
  if (db) for (const [k, saved] of items) await set(k, saved, db);
}
export async function saveCoverArt(key: string, change: Partial<Saved>) {
  const now = await loadCoverArt(key);
  const next: Saved = { cover: now.cover, pages: now.pages, ...change };
  // 匯入到一半切到別冊時只存檔，不要換掉正在看的那一冊
  if (wanted === null || wanted === key) useArtState.setState({ ...next, key });
  if (!db) return;
  if (!next.cover && !next.pages) await del(key, db);
  else await set(key, next, db);
}

const LONGEST = 6000;
const canvasOf = (w: number, h: number) => Object.assign(document.createElement('canvas'), { width: Math.max(1, Math.round(w)), height: Math.max(1, Math.round(h)) });
const toJpeg = (c: HTMLCanvasElement) => new Promise<Blob>((ok, no) => c.toBlob((b) => (b ? ok(b) : no(new Error('圖片太大，這台裝置無法處理。'))), 'image/jpeg', 0.94));

/** 讀 PSD、PNG 或 JPG。 */
export async function readArt(file: File): Promise<ArtImage> {
  const head = new Uint8Array(await file.slice(0, 32).arrayBuffer());
  const warnings: string[] = [];
  if (isPsd(head)) {
    const psd = readPsd(new Uint8Array(await file.arrayBuffer()), LONGEST);
    const c = canvasOf(psd.outWidth, psd.outHeight);
    c.getContext('2d')!.putImageData(new ImageData(psd.rgba, psd.outWidth, psd.outHeight), 0, 0);
    if (psd.layers.some((l) => l.name === GUIDE_GROUP && l.visible)) warnings.push('模板的「參考」圖層群組還開著，色塊會印在樣張上。請在 Photoshop 把它隱藏、存檔後重新匯入。');
    if (psd.mode === 'cmyk') warnings.push('這是 CMYK 檔，螢幕顏色是簡單換算的，會比 Photoshop 裡看到的鮮豔一些。');
    return { name: file.name, image: await toJpeg(c), width: psd.width, height: psd.height, ppi: psd.ppi, warnings };
  }
  const png = head[0] === 0x89 && head[1] === 0x50, jpg = head[0] === 0xff && head[1] === 0xd8;
  if (!png && !jpg) throw new Error(`「${file.name}」不是 PSD、PNG 或 JPG。`);
  const bmp = await createImageBitmap(file).catch(() => { throw new Error(`「${file.name}」打不開，檔案可能損壞。`); });
  try {
    const k = Math.min(1, LONGEST / Math.max(bmp.width, bmp.height));
    const c = canvasOf(bmp.width * k, bmp.height * k);
    const ctx = c.getContext('2d')!;
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, c.width, c.height);
    ctx.imageSmoothingQuality = 'high';
    ctx.drawImage(bmp, 0, 0, c.width, c.height);
    return { name: file.name, image: await toJpeg(c), width: bmp.width, height: bmp.height, ppi: null, warnings };
  } finally {
    bmp.close();
  }
}

export async function readCover(file: File, book: Book): Promise<CoverArt> {
  const image = await readArt(file);
  return { ...image, fit: guessFit(book.spec, image.width, image.height, image.ppi) };
}

/** 邊緣一條的平均色：檔案沒有書脊、封底時用它補。 */
function average(c: HTMLCanvasElement, x: number, w: number): string {
  const d = c.getContext('2d')!.getImageData(Math.max(0, Math.round(x)), 0, Math.max(1, Math.round(w)), c.height).data;
  let r = 0, g = 0, b = 0;
  for (let i = 0; i < d.length; i += 4) { r += d[i]!; g += d[i + 1]!; b += d[i + 2]!; }
  const n = d.length / 4;
  return `rgb(${Math.round(r / n)},${Math.round(g / n)},${Math.round(b / n)})`;
}

/** 從匯入的封面檔切出各面。檔案裡沒有的面（只有封面的檔案沒有書脊與封底）用封面書脊側的顏色補成素面。 */
export async function facesFromArt(book: Book, art: CoverArt, faceWidthPx: number, flaps: boolean): Promise<MockupFaces> {
  const { spec } = book;
  const bmp = await createImageBitmap(art.image);
  try {
    const zones = artZones(spec, art.fit, bmp.width, bmp.height);
    const pxPerMm = Math.min(faceWidthPx, Math.max(300, zones.front!.w)) / spec.trimWidth;
    const cut = (mm: number, z: { x: number; y: number; w: number; h: number } | undefined, fill: string) => {
      const c = canvasOf(Math.max(2, mm * pxPerMm), spec.trimHeight * pxPerMm);
      const ctx = c.getContext('2d')!;
      ctx.fillStyle = fill;
      ctx.fillRect(0, 0, c.width, c.height);
      if (z) {
        ctx.imageSmoothingQuality = 'high';
        const kx = c.width / z.w, ky = c.height / z.h;
        ctx.drawImage(bmp, -z.x * kx, -z.y * ky, bmp.width * kx, bmp.height * ky);
      }
      return c;
    };
    const { panels } = geometry(spec, 'digital');
    const flap = (key: 'frontFlap' | 'backFlap', fill: string) => {
      const wide = panels.find((p) => p.key === key)?.width ?? 0;
      return flaps && wide >= 5 ? { [key]: cut(wide, zones[key], fill) } : {};
    };
    const front = cut(spec.trimWidth, zones.front, '#ffffff');
    const strip = Math.max(2, front.width * 0.02);
    const plain = average(front, spec.bindingSide === 'right' ? front.width - strip : 0, strip);
    return {
      front, spine: cut(spec.spine, zones.spine, plain), back: cut(spec.trimWidth, zones.back, plain),
      ...flap('frontFlap', plain), ...flap('backFlap', plain),
      pxPerMm,
    };
  } finally {
    bmp.close();
  }
}

/** 匯入的內頁圖：需要時裁掉出血，縮成成品頁面。 */
export async function pageFromArt(art: ArtImage, page: { width: number; height: number; bleed: number }, width: number): Promise<HTMLCanvasElement> {
  const bmp = await createImageBitmap(art.image);
  try {
    const z = pageCrop(page, bmp.width, bmp.height);
    const c = canvasOf(width, (width * page.height) / page.width);
    const ctx = c.getContext('2d')!;
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, c.width, c.height);
    ctx.imageSmoothingQuality = 'high';
    ctx.drawImage(bmp, z.x, z.y, z.w, z.h, 0, 0, c.width, c.height);
    return c;
  } finally {
    bmp.close();
  }
}
