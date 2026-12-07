import { createImage, splitMarkdown } from '../core/interior';
import type { InteriorImage } from '../core/types';
import { encodeCanvas } from './encodeCanvas';
import { classifyPixels, sanitizeSvg, svgDataUrl } from '../core/imageAssets';
import { saveImageOriginal } from '../core/storage';

/** 內文點陣插圖：長邊縮到 4000 像素內（170 mm 版心約 600 ppi），JPEG 壓縮；有透明的保留 PNG。SVG 不在此限。 */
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

/** 原檔指紋：SHA-256 前 32 個十六進位字；瀏覽器不支援時回傳 undefined（只是不保存原檔）。 */
async function fingerprint(buf: ArrayBuffer): Promise<string | undefined> {
  try {
    const d = await crypto.subtle.digest('SHA-256', buf);
    return [...new Uint8Array(d)].map((b) => b.toString(16).padStart(2, '0')).join('').slice(0, 32);
  } catch {
    return undefined;
  }
}

const isSvgFile = (file: File, name: string) => /svg/i.test(file.type) || /\.svg$/i.test(name);

/**
 * 讀入一張內文圖片。
 * - SVG：安全過濾（去掉腳本、事件、外部連結）後原樣保存為向量，不點陣化；
 * - 點陣圖：長邊縮到 4000 像素內、壓縮保存，並依像素判斷照片／線稿／掃描稿；
 * 原檔另存在瀏覽器（以指紋為鍵），書稿只記原檔資訊，可隨時下載原檔。
 */
export async function readInteriorImage(file: File, name = file.name): Promise<InteriorImage> {
  const buf = await file.arrayBuffer();
  const hash = await fingerprint(buf);
  const keepOriginal = (changed: boolean) => {
    if (changed && hash) void saveImageOriginal(hash, new Blob([buf], { type: file.type || 'application/octet-stream' }));
  };
  if (isSvgFile(file, name)) {
    const text = new TextDecoder().decode(buf);
    const r = sanitizeSvg(text);
    if (!r) throw new Error(`${name} 不是可讀的 SVG`);
    const changed = r.removed.length > 0;
    keepOriginal(changed);
    const notes = [
      ...(r.removed.length ? [`已移除：${r.removed.join('、')}`] : []),
      ...(r.rasterRisk.length ? [`含${r.rasterRisk.join('、')}，列印 PDF 時這部分可能被點陣化`] : []),
      ...(r.embeddedRasters ? [`內嵌 ${r.embeddedRasters} 張點陣圖，這部分仍受解析度限制`] : []),
    ];
    const img = createImage(name, svgDataUrl(r.svg), r.width, r.height);
    return {
      ...img,
      kind: 'vector',
      origin: { name, type: 'image/svg+xml', bytes: buf.byteLength, width: r.width, height: r.height, changed, ...(hash ? { hash } : {}) },
      ...(notes.length ? { notes } : {}),
    };
  }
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
    const scale = Math.min(1, MAX_EDGE / Math.max(w0, h0));
    const width = Math.max(1, Math.round(w0 * scale));
    const height = Math.max(1, Math.round(h0 * scale));
    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new Error('瀏覽器無法處理圖片');
    const alpha = /png|gif|webp/i.test(file.type) || /\.(png|gif|webp)$/i.test(name);
    if (!alpha) {
      ctx.fillStyle = '#fff';
      ctx.fillRect(0, 0, width, height);
    }
    ctx.drawImage(img, 0, 0, width, height);
    // 同一份像素資料同時用於透明度與類型判斷，避免高解析度圖片讀回兩次。
    const data = ctx.getImageData(0, 0, width, height).data;
    let hasAlpha = false;
    if (alpha) {
      const step = Math.max(4, Math.floor(data.length / 4 / 20000) * 4);
      for (let i = 3; i < data.length; i += step) if (data[i]! < 250) { hasAlpha = true; break; }
    }
    const kind = classifyPixels(data);
    // 黑白線稿、圖表用 PNG：JPEG 會在細線與文字邊緣產生雜點
    const type = hasAlpha || kind === 'line' ? 'image/png' : 'image/jpeg';
    // 原檔本來就是同格式、沒縮圖的 JPEG／PNG 就直接保存原檔位元組，不重新壓縮
    const same = scale === 1 && file.type === type && file.size < 25 * 1024 * 1024;
    const src = same ? await blobToDataUrl(file) : await encodeCanvas(canvas, type, 0.88);
    canvas.width = 0; canvas.height = 0;
    keepOriginal(!same);
    return {
      ...createImage(name, src, width, height),
      kind,
      origin: { name, type: file.type || 'application/octet-stream', bytes: buf.byteLength, width: w0, height: h0, changed: !same, ...(hash ? { hash } : {}) },
    };
  } finally {
    URL.revokeObjectURL(url);
  }
}

const blobToDataUrl = (b: Blob) => new Promise<string>((resolve, reject) => {
  const r = new FileReader();
  r.onload = () => resolve(String(r.result));
  r.onerror = () => reject(new Error('讀取失敗'));
  r.readAsDataURL(b);
});

/**
 * 非破壞性替換：保留圖片 id、檔名與所有引用，舊版本放進 history（最多 2 個）可還原；
 * 使用者指定過的類型，新圖仍是同類點陣圖時沿用。
 */
export function replaceImage(prev: InteriorImage, next: InteriorImage, at = Date.now()): InteriorImage {
  const old = { src: prev.src, width: prev.width, height: prev.height, ...(prev.kind ? { kind: prev.kind } : {}), ...(prev.kindManual ? { kindManual: true, ...(prev.autoKind ? { autoKind: prev.autoKind } : {}) } : {}), ...(prev.notes?.length ? { notes: prev.notes } : {}), ...(prev.origin ? { origin: prev.origin } : {}), at };
  const keepKind = prev.kindManual && next.kind !== 'vector' && prev.kind !== 'vector';
  return {
    ...next,
    id: prev.id,
    name: prev.name,
    ...(keepKind ? { kind: prev.kind, kindManual: true, ...(next.kind ? { autoKind: next.kind } : {}) } : {}),
    history: [old, ...(prev.history ?? [])].slice(0, 2),
  };
}

/** 還原替換前的版本 */
export function restoreImage(img: InteriorImage): InteriorImage {
  const [v, ...rest] = img.history ?? [];
  if (!v) return img;
  const out: InteriorImage = { id: img.id, name: img.name, src: v.src, width: v.width, height: v.height };
  if (v.kind) out.kind = v.kind;
  if (v.kindManual) {
    out.kindManual = true;
    if (v.autoKind) out.autoKind = v.autoKind;
  }
  if (v.notes?.length) out.notes = v.notes;
  if (v.origin) out.origin = v.origin;
  if (rest.length) out.history = rest;
  return out;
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
