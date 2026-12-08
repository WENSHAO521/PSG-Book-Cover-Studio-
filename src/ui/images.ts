import { MAX_IMAGE_BYTES, MAX_IMAGE_EDGE } from '../core/extras';
import type { CoverImage } from '../core/types';
import { digest } from '../core/cloudSync';
import { loadImageOriginal, saveImageOriginal } from '../core/storage';
import { encodeCanvas } from './encodeCanvas';

export class ImageError extends Error {}

/** 讀取使用者上傳的圖片：長邊縮到上限內並壓縮成 JPEG（有透明的 PNG 保留 PNG），存進書稿。 */
export async function readImage(file: File): Promise<CoverImage> {
  if (!/^image\/(png|jpeg|webp)$/.test(file.type)) throw new ImageError('請選擇 JPG、PNG 或 WebP 圖片。');
  const url = URL.createObjectURL(file);
  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const el = new Image();
      el.onload = () => resolve(el);
      el.onerror = () => reject(new ImageError('無法讀取這張圖片。'));
      el.src = url;
    });
    const scale = Math.min(1, MAX_IMAGE_EDGE / Math.max(img.naturalWidth, img.naturalHeight));
    const width = Math.max(1, Math.round(img.naturalWidth * scale));
    const height = Math.max(1, Math.round(img.naturalHeight * scale));
    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new ImageError('瀏覽器無法處理圖片。');
    const keepAlpha = file.type === 'image/png';
    if (!keepAlpha) {
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(0, 0, width, height);
    }
    ctx.drawImage(img, 0, 0, width, height);
    // 量下方四分之一的平均亮度
    const sampleH = Math.max(1, Math.round(height / 4));
    const data = ctx.getImageData(0, height - sampleH, width, sampleH).data;
    let sum = 0;
    let count = 0;
    const step = Math.max(4, Math.floor(data.length / 4 / 4000) * 4);
    for (let i = 0; i < data.length; i += step) {
      sum += (0.2126 * data[i]! + 0.7152 * data[i + 1]! + 0.0722 * data[i + 2]!) / 255;
      count++;
    }
    const bottomLuma = count ? Math.round((sum / count) * 1000) / 1000 : 1;
    let src = await encodeCanvas(canvas, keepAlpha ? 'image/png' : 'image/jpeg', 0.9);
    if (src.length > MAX_IMAGE_BYTES * 1.37) src = await encodeCanvas(canvas, 'image/jpeg', 0.82);
    canvas.width = 0; canvas.height = 0;
    if (src.length > MAX_IMAGE_BYTES * 1.37) throw new ImageError('圖片太大，請先縮小到 7000 像素以內再上傳。');
    let original: CoverImage['original'];
    if (globalThis.crypto?.subtle) {
      const hash = await digest(file);
      await saveImageOriginal(hash, file.slice(0, file.size, file.type));
      original = { hash, name: file.name };
    }
    return { src, width, height, bottomLuma, ...(original ? { original } : {}) };
  } finally {
    URL.revokeObjectURL(url);
  }
}

export async function downloadCoverOriginal(original: NonNullable<CoverImage['original']>): Promise<boolean> {
  const file = await loadImageOriginal(original.hash);
  if (!file) return false;
  const url = URL.createObjectURL(file);
  const link = document.createElement('a');
  link.href = url;
  link.download = original.name;
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
  return true;
}
