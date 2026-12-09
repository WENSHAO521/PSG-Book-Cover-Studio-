import type { Rect } from './pdfboxes';
import { MM_TO_PT } from './pdfboxes';

/**
 * 以點陣 CMYK 影像組成交印 PDF（PDF/X-1a:2001 結構）：
 * PDF 1.3、不用物件串流、每頁一張 DeviceCMYK 影像、MediaBox／BleedBox／TrimBox、
 * OutputIntent 內嵌印廠的 ICC 設定檔、文件資訊寫入 GTS_PDFXVersion 與 Trapped，檔尾寫入 ID。
 * 是否真的符合印廠的 PDF/X 規範，仍要以 Acrobat 預檢或印廠的 RIP 為準。
 */

export interface RasterPage {
  /** 頁面（MediaBox）尺寸，毫米 */
  widthMm: number;
  heightMm: number;
  /** PDF 座標（原點左下），毫米 */
  trim: Rect;
  bleed: Rect;
  /** FlateDecode 壓縮後的影像資料；每像素 components 個位元組，逐列由上而下 */
  image: { width: number; height: number; components: 1 | 4; deflated: Uint8Array };
}

export interface OutputProfile {
  bytes: Uint8Array;
  /** 設定檔描述，例如 PSO Coated v3 */
  name: string;
  /** Exact registered identifier from a fingerprint-verified open profile, not inferred from its display name. */
  registeredCondition?: string;
}

export interface RasterPdfOptions {
  pages: RasterPage[];
  profile: OutputProfile;
  title: string;
  author: string;
  subject?: string;
  keywords?: string[];
  /** 測試用：固定建立時間 */
  now?: Date;
}

/** 常見印刷條件：ICC 描述對應到 ICC 登錄的輸出條件代號，其餘寫 Custom。 */
const REGISTERED: [RegExp, string, string][] = [
  // 覆膜補充設定檔不是 ICC 登錄的標準條件
  [/laminate/i, 'Custom', ''],
  [/eciCMYK\s*v2/i, 'FOGRA53', 'Characterization data for eciCMYK v2 (FOGRA53)'],
  [/PSO\s*Coated\s*v3/i, 'FOGRA51', 'Offset printing, according to ISO 12647-2:2013, OFCOM, paper type 1 or 2 = premium coated'],
  [/PSO\s*Uncoated\s*v3/i, 'FOGRA52', 'Offset printing, according to ISO 12647-2:2013, OFCOM, paper type 5 = wood-free uncoated'],
  [/ISO\s*Coated\s*v2\s*300%\s*\(Amethyst\)/i, 'FOGRA39', 'Offset printing, FOGRA39 characterization data (Amethyst)'],
  [/ISO\s*Coated\s*v2\s*300/i, 'FOGRA39L', 'Offset printing, ISO 12647-2:2004, paper type 1 or 2, TAC 300%'],
  [/ISO\s*Coated\s*v2/i, 'FOGRA39', 'Offset printing, according to ISO 12647-2:2004/Amd 1, paper type 1 or 2'],
  [/PSO\s*Uncoated\s*ISO12647|ISO\s*Uncoated/i, 'FOGRA47', 'Offset printing, according to ISO 12647-2:2004/Amd 1, paper type 4 = uncoated white'],
  [/Japan\s*Color\s*2001\s*Coated/i, 'JC200103', 'Japan Color 2001 Coated'],
  [/Japan\s*Color\s*2001\s*Uncoated/i, 'JCW2003', 'Japan Color 2001 Uncoated'],
  [/GRACoL\s*2013/i, 'CGATS21-2-CRPC6', 'GRACoL 2013, CGATS 21-2, CRPC6'],
  [/SWOP|CGATS21.*CRPC5/i, 'CGATS21-2-CRPC5', 'SWOP 2013, CGATS 21-2, CRPC5'],
];

export function outputCondition(name: string, registeredCondition?: string): { id: string; info: string; registered: boolean } {
  if (registeredCondition !== undefined) {
    if (!/^(FOGRA(?:27|28|29|39|47|51|52)|CGATS21-2-CRPC6|JCS2011)$/.test(registeredCondition)) throw Error('Unsupported explicit ICC output condition');
    return {id:registeredCondition,info:name,registered:true};
  }
  for (const [re, id, info] of REGISTERED) if (re.test(name)) return id === 'Custom' ? { id, info: name, registered: false } : { id, info, registered: true };
  return { id: 'Custom', info: name || 'Custom CMYK', registered: false };
}

/** ICC 標頭：第 16–19 位元組是資料色彩空間。 */
export function iccColorSpace(bytes: Uint8Array): string {
  if (bytes.length < 128) return '';
  return String.fromCharCode(bytes[16]!, bytes[17]!, bytes[18]!, bytes[19]!).trim();
}

export const isIccProfile = (bytes: Uint8Array) => bytes.length >= 132 && String.fromCharCode(bytes[36]!, bytes[37]!, bytes[38]!, bytes[39]!) === 'acsp';

export async function buildRasterPdf(opt: RasterPdfOptions): Promise<Uint8Array> {
  const { PDFDocument, PDFName, PDFString, PDFHexString } = await import('pdf-lib');
  const doc = await PDFDocument.create({ updateMetadata: false });
  const ctx = doc.context;
  const pt = (mm: number) => mm * MM_TO_PT;
  const box = (r: Rect) => [pt(r.x), pt(r.y), pt(r.x + r.width), pt(r.y + r.height)];

  for (const p of opt.pages) {
    const page = doc.addPage([pt(p.widthMm), pt(p.heightMm)]);
    const img = ctx.stream(p.image.deflated, {
      Type: 'XObject',
      Subtype: 'Image',
      Width: p.image.width,
      Height: p.image.height,
      ColorSpace: p.image.components === 4 ? 'DeviceCMYK' : 'DeviceGray',
      BitsPerComponent: 8,
      Filter: 'FlateDecode',
      Interpolate: false,
    });
    const imgRef = ctx.register(img);
    const name = page.node.newXObject('Im', imgRef);
    const w = pt(p.widthMm), h = pt(p.heightMm);
    const content = ctx.stream(`q\n${num(w)} 0 0 ${num(h)} 0 0 cm\n/${name.asString().slice(1)} Do\nQ\n`);
    page.node.set(PDFName.of('Contents'), ctx.register(content));
    page.node.set(PDFName.of('BleedBox'), ctx.obj(box(p.bleed)));
    page.node.set(PDFName.of('TrimBox'), ctx.obj(box(p.trim)));
  }

  // 輸出意圖：內嵌目的地設定檔
  const cond = outputCondition(opt.profile.name,opt.profile.registeredCondition);
  const icc = ctx.flateStream(opt.profile.bytes, { N: 4 });
  const iccRef = ctx.register(icc);
  const intent = ctx.obj({
    Type: 'OutputIntent',
    S: 'GTS_PDFX',
    OutputCondition: PDFString.of(ascii(opt.profile.name || cond.info)),
    OutputConditionIdentifier: PDFString.of(cond.id),
    RegistryName: PDFString.of(cond.registered ? 'http://www.color.org' : ''),
    Info: PDFString.of(ascii(opt.profile.name || cond.info)),
    DestOutputProfile: iccRef,
  });
  doc.catalog.set(PDFName.of('OutputIntents'), ctx.obj([ctx.register(intent)]));

  // 文件資訊（PDF/X 要求 Title、建立與修改時間、Trapped、版本標記）
  const now = opt.now ?? new Date();
  const info = ctx.obj({
    Title: PDFHexString.fromText(opt.title),
    Author: PDFHexString.fromText(opt.author),
    ...(opt.subject ? { Subject: PDFHexString.fromText(opt.subject) } : {}),
    ...(opt.keywords?.length ? { Keywords: PDFHexString.fromText(opt.keywords.join(', ')) } : {}),
    Creator: PDFHexString.fromText('全景印務'),
    Producer: PDFString.of('QJYW Studio (pdf-lib)'),
    CreationDate: PDFString.fromDate(now),
    ModDate: PDFString.fromDate(now),
    Trapped: PDFName.of('False'),
    GTS_PDFXVersion: PDFString.of('PDF/X-1:2001'),
    GTS_PDFXConformance: PDFString.of('PDF/X-1a:2001'),
  });
  ctx.trailerInfo.Info = ctx.register(info);
  const id = PDFHexString.of(await fileId(opt.title, now));
  ctx.trailerInfo.ID = ctx.obj([id, id]);
  const bytes = await doc.save({ useObjectStreams: false, addDefaultPage: false, updateFieldAppearances: false });
  // pdf-lib 一律寫 %PDF-1.7；PDF/X-1a:2001 規定 1.3，檔頭等長，直接改不影響交叉參照表的位移
  if (String.fromCharCode(...bytes.subarray(0, 8)) === '%PDF-1.7') bytes[7] = 0x33;
  return bytes;
}

const num = (n: number) => (Math.round(n * 1000) / 1000).toString();

/** PDF 字串用 PDFDocEncoding；描述裡的非 ASCII 字元改成問號，避免 PDF/X 檢查報錯。 */
const ascii = (s: string) => s.replace(/[^\x20-\x7e]/g, '?');

async function fileId(seed: string, now: Date): Promise<string> {
  const data = new TextEncoder().encode(`${seed}|${now.toISOString()}|${Math.random()}`);
  const subtle = globalThis.crypto?.subtle;
  if (subtle) {
    const d = new Uint8Array(await subtle.digest('SHA-256', data));
    return [...d.slice(0, 16)].map((b) => b.toString(16).padStart(2, '0')).join('');
  }
  let h = 0;
  for (const b of data) h = (h * 31 + b) >>> 0;
  return h.toString(16).padStart(32, '0');
}

/** 以瀏覽器（或 Node 20+）內建的 CompressionStream 做 zlib 壓縮，結果可直接當 FlateDecode。 */
export async function deflate(bytes: Uint8Array): Promise<Uint8Array> {
  const cs = new CompressionStream('deflate');
  const out = new ReadableStream<Uint8Array>({ start(c) { c.enqueue(bytes); c.close(); } }).pipeThrough(cs as unknown as TransformStream<Uint8Array, Uint8Array>);
  return new Uint8Array(await new Response(out).arrayBuffer());
}

/** 總墨量（C+M+Y+K，百分比）的最大值與超過上限的像素比例。 */
export function inkCoverage(cmyk: Uint8Array, limit = 300): { max: number; over: number } {
  let max = 0, over = 0;
  const lim = (limit / 100) * 255;
  for (let i = 0; i < cmyk.length; i += 4) {
    const s = cmyk[i]! + cmyk[i + 1]! + cmyk[i + 2]! + cmyk[i + 3]!;
    if (s > max) max = s;
    if (s > lim + 2) over++;
  }
  return { max: Math.round((max / 255) * 100), over: cmyk.length ? over / (cmyk.length / 4) : 0 };
}

/**
 * 中性灰（含純黑與反鋸齒的文字邊緣）只用黑版：R≈G≈B 的像素改成 C=M=Y=0，K 依明度。
 * 小字與條碼因此不會四色套印，避免套印不準時出現彩色毛邊。
 */
export function neutralToK(rgb: Uint8Array, cmyk: Uint8Array, tolerance = 3) {
  for (let i = 0, j = 0; i < rgb.length; i += 3, j += 4) {
    const r = rgb[i]!, g = rgb[i + 1]!, b = rgb[i + 2]!;
    const hi = r > g ? (r > b ? r : b) : g > b ? g : b;
    const lo = r < g ? (r < b ? r : b) : g < b ? g : b;
    if (hi - lo > tolerance || hi === 255) continue;
    cmyk[j] = 0;
    cmyk[j + 1] = 0;
    cmyk[j + 2] = 0;
    cmyk[j + 3] = 255 - ((r + g + b) / 3) | 0;
  }
}
