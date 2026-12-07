import type { PDFDocument as Doc } from 'pdf-lib';

/** PDF 裡的一張點陣圖 */
export interface PdfRaster {
  width: number;
  height: number;
  colorSpace: string;
  /** 第一次出現的頁序（0 起） */
  page: number;
}

/** 書稿預期：哪些點陣圖會進 PDF、有多少張向量圖應保持向量 */
export interface ExpectedImages {
  /** 書稿裡用到的點陣圖像素尺寸 */
  rasters: { width: number; height: number }[];
  /** 其他來源的點陣圖張數（母版圖版、SVG 內嵌的點陣圖） */
  extra: number;
  /** 用到的 SVG 向量圖張數 */
  vectors: number;
}

export interface PdfImageReport {
  rasters: PdfRaster[];
  /** 與書稿點陣圖尺寸對得上的張數 */
  matched: number;
  /** 對不上、也不能歸給其他來源的點陣圖：疑似被點陣化的向量圖 */
  unexpected: PdfRaster[];
  vectors: number;
  /** 向量圖都保持向量 */
  vectorsKept: boolean;
  /** PDF 裡有 CMYK 或灰階以外的色彩空間 */
  colorSpaces: string[];
}

/** 從 PDF 物件讀出所有點陣圖（含表單 XObject 裡的），同一個物件只算一次。 */
export async function pdfRasters(doc: Doc): Promise<PdfRaster[]> {
  const { PDFDict, PDFName, PDFNumber, PDFRawStream, PDFRef, PDFArray } = await import('pdf-lib');
  const ctx = doc.context;
  const seen = new Set<string>();
  const out: PdfRaster[] = [];
  const lookup = (v: unknown) => (v instanceof PDFRef ? ctx.lookup(v) : v);
  const csName = (v: unknown): string => {
    const x = lookup(v);
    if (x instanceof PDFName) return x.decodeText();
    if (x instanceof PDFArray) {
      const first = lookup(x.get(0));
      return first instanceof PDFName ? first.decodeText() : 'Unknown';
    }
    return 'Unknown';
  };
  const visit = (resources: unknown, page: number, depth: number) => {
    const res = lookup(resources);
    if (!(res instanceof PDFDict) || depth > 8) return;
    const xo = lookup(res.get(PDFName.of('XObject')));
    if (!(xo instanceof PDFDict)) return;
    for (const [, ref] of xo.entries()) {
      const key = ref instanceof PDFRef ? ref.toString() : '';
      if (key && seen.has(key)) continue;
      if (key) seen.add(key);
      const obj = lookup(ref);
      if (!(obj instanceof PDFRawStream)) continue;
      const dict = obj.dict;
      const sub = dict.get(PDFName.of('Subtype'));
      if (sub === PDFName.of('Image')) {
        // 透明遮罩（SMask）是同一張圖的一部分，不另外算
        const w = lookup(dict.get(PDFName.of('Width')));
        const h = lookup(dict.get(PDFName.of('Height')));
        out.push({ width: w instanceof PDFNumber ? w.asNumber() : 0, height: h instanceof PDFNumber ? h.asNumber() : 0, colorSpace: csName(dict.get(PDFName.of('ColorSpace'))), page });
      } else if (sub === PDFName.of('Form')) {
        visit(dict.get(PDFName.of('Resources')), page, depth + 1);
      }
    }
  };
  doc.getPages().forEach((p, i) => visit(p.node.get(PDFName.of('Resources')), i, 0));
  return out;
}

/** 對照書稿預期，判斷向量圖有沒有被點陣化。尺寸差 2 像素內視為同一張圖（瀏覽器可能四捨五入）。 */
export function compareImages(rasters: PdfRaster[], expected: ExpectedImages): PdfImageReport {
  const pool = [...expected.rasters];
  let matched = 0;
  const leftover: PdfRaster[] = [];
  for (const r of rasters) {
    const i = pool.findIndex((e) => Math.abs(e.width - r.width) <= 2 && Math.abs(e.height - r.height) <= 2);
    if (i >= 0) { matched++; pool.splice(i, 1); }
    else if (expected.rasters.some((e) => Math.abs(e.width - r.width) <= 2 && Math.abs(e.height - r.height) <= 2)) matched++;
    else leftover.push(r);
  }
  const unexpected = leftover.slice(expected.extra);
  return {
    rasters,
    matched,
    unexpected,
    vectors: expected.vectors,
    vectorsKept: unexpected.length === 0,
    colorSpaces: [...new Set(rasters.map((r) => r.colorSpace))],
  };
}

const SRC = /(?:src="|url\(["']?)(data:image\/(png|jpeg|webp|svg\+xml)[^"')]*|[^"')\s]+\.(?:png|jpe?g|webp|svg))/gi;

/**
 * 從排好的頁面 HTML 統計預期的圖片：書稿點陣圖（含尺寸）、其他點陣來源、SVG 向量圖。
 * images 是書稿圖片庫；SVG 內嵌的點陣圖算進 extra。
 */
export function expectedImages(pagesHtml: string[], images: { src: string; width: number; height: number }[]): ExpectedImages {
  const bySrc = new Map(images.map((i) => [i.src, i]));
  const srcs = new Set<string>();
  for (const html of pagesHtml) for (const m of html.matchAll(SRC)) srcs.add(m[1]!.replace(/&amp;/g, '&'));
  const rasters: ExpectedImages['rasters'] = [];
  let extra = 0;
  let vectors = 0;
  for (const s of srcs) {
    const svg = s.startsWith('data:image/svg+xml') || /\.svg$/i.test(s);
    if (svg) {
      vectors++;
      const b64 = /^data:image\/svg\+xml;base64,(.*)$/.exec(s)?.[1];
      if (b64) {
        try { extra += (atob(b64).match(/<image\b/gi) ?? []).length; } catch { /* 不是 base64 */ }
      }
      continue;
    }
    const img = bySrc.get(s);
    if (img) rasters.push({ width: img.width, height: img.height });
    else extra++;
  }
  return { rasters, extra, vectors };
}
