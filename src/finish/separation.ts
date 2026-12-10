import type { FinishProcess } from '../core/types';
import type { Geometry } from '../core/geometry';
import type { SpotSpec } from './model';

/**
 * 工藝分版 PDF（專色）。
 * 每一種工藝一頁：加工處以 1-bit 遮罩畫在 Separation 專色（Foil_Gold、Spot_UV…）裡，
 * 刀模版用向量線段；每頁都有 TrimBox、BleedBox，尺寸與主印版相同，可直接套準。
 * 專色的替代色（alternate）只用於螢幕顯示，RIP 依專色名稱出版，不會轉成 RGB 或四色黑。
 */

const MM_TO_PT = 72 / 25.4;

/** 專色在螢幕上的替代色（DeviceCMYK，0–1）。只影響預覽，不影響分版。 */
export const SPOT_ALTERNATE: Record<FinishProcess | 'dieline', [number, number, number, number]> = {
  gold: [0, 0.22, 0.62, 0.24],
  silver: [0, 0, 0, 0.32],
  uv: [0.18, 0, 0.02, 0],
  emboss: [0, 0, 0, 0.55],
  deboss: [0.25, 0.25, 0, 0.45],
  dieline: [0, 1, 0, 0],
};

export interface SepMask {
  width: number;
  height: number;
  /** 每列以位元組對齊的 1-bit 資料；1 表示加工（PDF 以 Decode [1 0] 解讀）。 */
  bits: Uint8Array;
  /** 加工像素數（0 表示空白版） */
  inked: number;
}

export interface SepLine { x1: number; y1: number; x2: number; y2: number; dash?: [number, number] }

export interface SepPlatePage {
  plate: FinishProcess | 'dieline';
  spot: SpotSpec;
  label: string;
  widthMm: number;
  heightMm: number;
  trim: { x: number; y: number; width: number; height: number };
  bleed: { x: number; y: number; width: number; height: number };
  mask?: SepMask;
  /** 向量線（毫米，原點在頁面左上） */
  lines?: SepLine[];
  /** 線寬（毫米），刀模用 */
  lineMm?: number;
}

export interface SeparationPdfOptions {
  pages: SepPlatePage[];
  title: string;
  author: string;
  now?: Date;
}

/** 由 RGBA 像素產生 1-bit 遮罩：暗於門檻的像素算加工（分版畫面是白底實心黑）。 */
export function maskFromRgba(rgba: Uint8ClampedArray | Uint8Array, width: number, height: number, threshold = 128): SepMask {
  const stride = Math.ceil(width / 8);
  const bits = new Uint8Array(stride * height);
  let inked = 0;
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const i = (y * width + x) * 4;
      const a = rgba[i + 3]! / 255;
      // 透明處視為白紙
      const lum = (0.299 * rgba[i]! + 0.587 * rgba[i + 1]! + 0.114 * rgba[i + 2]!) * a + 255 * (1 - a);
      if (lum < threshold) {
        bits[y * stride + (x >> 3)]! |= 0x80 >> (x & 7);
        inked++;
      }
    }
  }
  return { width, height, bits, inked };
}

/** 刀模版的向量線：裁切框、折線，精裝另有書槽。座標以印刷版頁面（出血框）為準。 */
export function dielineLines(g: Geometry): SepLine[] {
  const o = g.offset;
  const x0 = o, y0 = o, x1 = o + g.trim.width, y1 = o + g.trim.height;
  const out: SepLine[] = [
    { x1: x0, y1: y0, x2: x1, y2: y0 }, { x1: x1, y1: y0, x2: x1, y2: y1 },
    { x1: x1, y1: y1, x2: x0, y2: y1 }, { x1: x0, y1: y1, x2: x0, y2: y0 },
  ];
  for (const p of g.panels.slice(1)) out.push({ x1: o + p.x, y1: y0, x2: o + p.x, y2: y1, dash: [3, 2] });
  const spine = g.panels.find((p) => p.key === 'spine');
  if (spine && g.hinge !== undefined) {
    for (const x of [o + spine.x - g.hinge, o + spine.x + spine.width + g.hinge]) out.push({ x1: x, y1: y0, x2: x, y2: y1, dash: [1.5, 1] });
  }
  return out;
}

const num = (n: number) => (Math.round(n * 1000) / 1000).toString();

export async function buildSeparationPdf(opt: SeparationPdfOptions): Promise<Uint8Array> {
  const { PDFDocument, PDFName, PDFString, PDFHexString } = await import('pdf-lib');
  const doc = await PDFDocument.create({ updateMetadata: false });
  const ctx = doc.context;
  const pt = (mm: number) => mm * MM_TO_PT;
  const spaces = new Map<string, ReturnType<typeof ctx.register>>();
  const spaceOf = (p: SepPlatePage) => {
    const key = `${p.spot.name}|${p.plate}`;
    let ref = spaces.get(key);
    if (!ref) {
      // 專色：/Separation /名稱 /DeviceCMYK 色調函數（色調 0 → 無墨，1 → 替代色）
      const fn = ctx.obj({ FunctionType: 2, Domain: [0, 1], C0: [0, 0, 0, 0], C1: SPOT_ALTERNATE[p.plate], N: 1 });
      ref = ctx.register(ctx.obj([PDFName.of('Separation'), PDFName.of(p.spot.name), PDFName.of('DeviceCMYK'), ctx.register(fn)]));
      spaces.set(key, ref);
    }
    return ref;
  };

  for (const p of opt.pages) {
    const W = pt(p.widthMm), H = pt(p.heightMm);
    const page = doc.addPage([W, H]);
    const cs = spaceOf(p);
    const gs = ctx.register(ctx.obj({ Type: 'ExtGState', OP: p.spot.overprint, op: p.spot.overprint, OPM: 1 }));
    const tint = num(Math.max(0, Math.min(100, p.spot.tint)) / 100);
    let body = `q\n/GS0 gs\n/CS0 cs\n/CS0 CS\n${tint} scn\n${tint} SCN\n`;
    const xobjects: Record<string, ReturnType<typeof ctx.register>> = {};
    if (p.mask && p.mask.inked > 0) {
      const { deflate } = await import('../core/pdfx');
      const img = ctx.stream(await deflate(p.mask.bits), {
        Type: 'XObject', Subtype: 'Image', Width: p.mask.width, Height: p.mask.height,
        ImageMask: true, BitsPerComponent: 1, Decode: [1, 0], Filter: 'FlateDecode', Interpolate: false,
      });
      xobjects.Im0 = ctx.register(img);
      body += `q\n${num(W)} 0 0 ${num(H)} 0 0 cm\n/Im0 Do\nQ\n`;
    }
    if (p.lines?.length) {
      body += `${num(pt(p.lineMm ?? 0.25))} w\n0 J\n0 j\n`;
      for (const l of p.lines) {
        body += `${l.dash ? `[${num(pt(l.dash[0]))} ${num(pt(l.dash[1]))}] 0 d` : '[] 0 d'}\n${num(pt(l.x1))} ${num(H - pt(l.y1))} m ${num(pt(l.x2))} ${num(H - pt(l.y2))} l S\n`;
      }
    }
    body += 'Q\n';
    page.node.set(PDFName.of('Resources'), ctx.obj({
      ColorSpace: { CS0: cs },
      ExtGState: { GS0: gs },
      ...(Object.keys(xobjects).length ? { XObject: xobjects } : {}),
    }));
    page.node.set(PDFName.of('Contents'), ctx.register(ctx.flateStream(body)));
    const box = (r: SepPlatePage['trim']) => ctx.obj([pt(r.x), H - pt(r.y + r.height), pt(r.x + r.width), H - pt(r.y)]);
    page.node.set(PDFName.of('TrimBox'), box(p.trim));
    page.node.set(PDFName.of('BleedBox'), box(p.bleed));
    // 頁面說明：印廠在預檢工具裡可直接看到這頁是哪一種工藝
    page.node.set(PDFName.of('PSG_Finish'), PDFString.of(p.spot.name));
  }

  const now = opt.now ?? new Date();
  ctx.trailerInfo.Info = ctx.register(ctx.obj({
    Title: PDFHexString.fromText(opt.title),
    Author: PDFHexString.fromText(opt.author),
    Subject: PDFHexString.fromText(`特殊工藝分版：${[...new Set(opt.pages.map((p) => p.spot.name))].join(', ')}`),
    Creator: PDFHexString.fromText('全景印務 PSG Print Finish Engine'),
    Producer: PDFString.of('QJYW Studio (pdf-lib)'),
    CreationDate: PDFString.fromDate(now),
    ModDate: PDFString.fromDate(now),
    Trapped: PDFName.of('False'),
  }));
  return doc.save({ useObjectStreams: false, addDefaultPage: false, updateFieldAppearances: false });
}
