import { createImage, splitMarkdown } from '../core/interior';
import type { InteriorImage } from '../core/types';
import { encodeCanvas } from './encodeCanvas';

/** 內文插圖：長邊縮到 4000 像素內（170 mm 版心約 600 ppi），JPEG 壓縮；有透明的保留 PNG。 */
const MAX_EDGE = 4000;
const IMAGE_EXT = /\.(png|jpe?g|webp|gif|svg|bmp|avif)$/i;
const TEXT_EXT = /\.(md|markdown|mdown|mkd|txt)$/i;

/** 抽樣判斷是不是線稿：幾乎全是灰階，而且大多是接近純白或純黑的像素。 */
export function isLineArt(ctx: CanvasRenderingContext2D, width: number, height: number): boolean {
  const data = ctx.getImageData(0, 0, width, height).data;
  return isLineArtPixels(data);
}

export function isLineArtPixels(data: Uint8ClampedArray | number[]): boolean {
  const px = data.length / 4;
  const step = Math.max(1, Math.floor(px / 40000));
  let n = 0;
  let extreme = 0;
  for (let i = 0; i < px; i += step) {
    const r = data[i * 4]!;
    const g = data[i * 4 + 1]!;
    const b = data[i * 4 + 2]!;
    if (Math.max(r, g, b) - Math.min(r, g, b) > 24) return false;
    n++;
    const y = (r + g + b) / 3;
    if (y > 235 || y < 40) extreme++;
  }
  return n > 0 && extreme / n > 0.9;
}

export async function readInteriorImage(file: File, name = file.name): Promise<InteriorImage> {
  const url = URL.createObjectURL(file);
  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const el = new Image();
      el.onload = () => resolve(el);
      el.onerror = () => reject(new Error(`無法讀取圖片 ${name}`));
      el.src = url;
    });
    const w0 = img.naturalWidth || 1200;
    const h0 = img.naturalHeight || 900;
    // SVG 等向量圖放大到 2400 像素寬再點陣化
    const vector = /svg/i.test(file.type) || /\.svg$/i.test(name);
    const scale = vector ? Math.min(MAX_EDGE / Math.max(w0, h0), Math.max(1, 2400 / w0)) : Math.min(1, MAX_EDGE / Math.max(w0, h0));
    const width = Math.max(1, Math.round(w0 * scale));
    const height = Math.max(1, Math.round(h0 * scale));
    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new Error('瀏覽器無法處理圖片');
    const alpha = /png|gif|svg|webp/i.test(file.type) || /\.(png|gif|svg|webp)$/i.test(name);
    if (!alpha) {
      ctx.fillStyle = '#fff';
      ctx.fillRect(0, 0, width, height);
    }
    ctx.drawImage(img, 0, 0, width, height);
    // 同一份像素資料同時用於透明度與線稿判斷，避免高解析度圖片讀回兩次。
    const data = ctx.getImageData(0, 0, width, height).data;
    let hasAlpha = false;
    if (alpha) {
      const step = Math.max(4, Math.floor(data.length / 4 / 20000) * 4);
      for (let i = 3; i < data.length; i += step) if (data[i]! < 250) { hasAlpha = true; break; }
    }
    // 黑白線稿、圖表用 PNG：JPEG 會在細線與文字邊緣產生雜點
    const src = await encodeCanvas(canvas, hasAlpha || isLineArtPixels(data) ? 'image/png' : 'image/jpeg', 0.88);
    canvas.width = 0; canvas.height = 0;
    return createImage(name, src, width, height);
  } finally {
    URL.revokeObjectURL(url);
  }
}

export interface ImportResult {
  /** 每個 Markdown 檔切出的章節原文 */
  chapters: string[];
  /** 各稿件檔轉成的 Markdown（未切章），給匯入結構確認用 */
  sources: { name: string; md: string }[];
  images: InteriorImage[];
  skipped: string[];
  errors: string[];
}

const pathOf = (f: File) => (f as File & { webkitRelativePath?: string }).webkitRelativePath || f.name;
const collator = new Intl.Collator('zh-Hant', { numeric: true, sensitivity: 'base' });

export async function importFiles(files: File[]): Promise<ImportResult> {
  const result: ImportResult = { chapters: [], sources: [], images: [], skipped: [], errors: [] };
  const sorted = [...files].sort((a, b) => collator.compare(pathOf(a), pathOf(b)));
  for (const f of sorted) {
    if (f.name.startsWith('.')) continue;
    if (/\.docx$/i.test(f.name)) {
      try {
        const { docxToMarkdown } = await import('./docx');
        const r = await docxToMarkdown(f);
        result.chapters.push(...splitMarkdown(r.md, f.name.replace(/\.[^.]+$/, '')));
        result.sources.push({ name: f.name, md: r.md });
        result.images.push(...r.images);
        result.errors.push(...r.warnings);
      } catch {
        result.errors.push(`無法讀取 Word 檔 ${f.name}（只支援 .docx，舊版 .doc 請先另存新檔）`);
      }
    } else if (TEXT_EXT.test(f.name) || f.type === 'text/markdown') {
      const text = await f.text();
      result.chapters.push(...splitMarkdown(text, f.name.replace(/\.[^.]+$/, '')));
      result.sources.push({ name: f.name, md: text });
    } else if (IMAGE_EXT.test(f.name) || f.type.startsWith('image/')) {
      try {
        result.images.push(await readInteriorImage(f));
      } catch (e) {
        result.errors.push(e instanceof Error ? e.message : `無法讀取 ${f.name}`);
      }
    } else result.skipped.push(f.name);
  }
  return result;
}

/** 拖放進來的檔案與資料夾（資料夾會展開）。 */
export async function droppedFiles(dt: DataTransfer): Promise<File[]> {
  const entries = [...dt.items].map((i) => i.webkitGetAsEntry?.()).filter((e): e is FileSystemEntry => !!e);
  if (!entries.length) return [...dt.files];
  const out: File[] = [];
  const walk = async (e: FileSystemEntry): Promise<void> => {
    if (e.isFile) {
      const file = await new Promise<File>((res, rej) => (e as FileSystemFileEntry).file(res, rej));
      out.push(new File([file], file.name, { type: file.type }));
      Object.defineProperty(out[out.length - 1]!, 'webkitRelativePath', { value: e.fullPath.replace(/^\//, '') });
    } else if (e.isDirectory) {
      const reader = (e as FileSystemDirectoryEntry).createReader();
      let batch: FileSystemEntry[];
      do {
        batch = await new Promise<FileSystemEntry[]>((res, rej) => reader.readEntries(res, rej));
        for (const child of batch) await walk(child);
      } while (batch.length);
    }
  };
  for (const e of entries) await walk(e);
  return out;
}

/** 範例插圖：用畫布畫一張長條圖，不需外部檔案。 */
export function sampleChart(name: string, script: 'sc' | 'tc'): InteriorImage {
  const w = 1600;
  const h = 900;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = '#fff';
  ctx.fillRect(0, 0, w, h);
  const data = [42, 55, 61, 58, 70, 78, 86];
  const years = ['2019', '2020', '2021', '2022', '2023', '2024', '2025'];
  const left = 140;
  const bottom = h - 120;
  const top = 80;
  ctx.strokeStyle = '#222';
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.moveTo(left, top);
  ctx.lineTo(left, bottom);
  ctx.lineTo(w - 60, bottom);
  ctx.stroke();
  ctx.font = '36px "Noto Sans SC", "Noto Sans TC", sans-serif';
  ctx.fillStyle = '#444';
  ctx.textAlign = 'right';
  ctx.textBaseline = 'middle';
  for (let v = 0; v <= 100; v += 25) {
    const y = bottom - ((bottom - top) * v) / 100;
    ctx.fillText(String(v), left - 20, y);
    ctx.strokeStyle = '#ddd';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(left + 2, y);
    ctx.lineTo(w - 60, y);
    ctx.stroke();
  }
  const bw = (w - left - 100) / data.length;
  data.forEach((v, i) => {
    const x = left + 30 + i * bw;
    const y = bottom - ((bottom - top) * v) / 100;
    ctx.fillStyle = i === data.length - 1 ? '#8a1c1c' : '#5b6472';
    ctx.fillRect(x, y, bw - 40, bottom - y);
    ctx.fillStyle = '#222';
    ctx.textAlign = 'center';
    ctx.fillText(years[i]!, x + (bw - 40) / 2, bottom + 45);
    ctx.fillText(String(v), x + (bw - 40) / 2, y - 30);
  });
  ctx.textAlign = 'left';
  ctx.fillStyle = '#222';
  ctx.fillText(script === 'tc' ? '指數' : '指数', 24, top - 30);
  return createImage(name, canvas.toDataURL('image/png'), w, h);
}
