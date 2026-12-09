import type { PageTarget } from '../core/pdfboxes';
import { finishPdf, type OutlineItem } from './pdfFinish';
import { attachLinks, detachLinks } from './pdfLinks';
import type {PdfFontReport} from './pdfFontAudit';

export interface VolumePart {
  /** 檔名（不含副檔名） */
  name: string;
  pages: number;
  expectedTextPages?:number[];
  title: string;
  outline?: OutlineItem[];
}

/**
 * 全套一次列印的 PDF 依各冊頁數切成每冊一個檔案，各自寫入裁切框、出血框、書名與書籤，打包成 ZIP。
 * 頁數對不上（例如列印時漏了頁）就不切，回傳錯誤讓使用者重印。
 */
export async function splitVolumesPdf(data: ArrayBuffer, parts: VolumePart[], meta: { targets: PageTarget[]; author: string; subject?: string; keywords?: string[] }): Promise<{ zip: Uint8Array; files: { name: string; pages: number; matched: number;fonts:PdfFontReport }[] }> {
  const { PDFDocument } = await import('pdf-lib');
  const { default: JSZip } = await import('jszip');
  const src = await PDFDocument.load(data, { updateMetadata: false });
  const expected = parts.reduce((n, p) => n + p.pages, 0);
  if (src.getPageCount() !== expected) throw new Error(`pages:${src.getPageCount()}:${expected}`);
  // 連結先記成頁序，複製頁面時才不會把目標頁整頁帶進別冊
  await detachLinks(src);
  const zip = new JSZip();
  const files: { name: string; pages: number; matched: number;fonts:PdfFontReport }[] = [];
  let at = 0;
  for (const part of parts) {
    const doc = await PDFDocument.create();
    const copied = await doc.copyPages(src, Array.from({ length: part.pages }, (_, i) => at + i));
    copied.forEach((p) => doc.addPage(p));
    await attachLinks(doc, at);
    at += part.pages;
    const bytes = await doc.save();
    const r = await finishPdf(bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength) as ArrayBuffer, { ...meta, title: part.title, outline: part.outline,expectedTextPages:part.expectedTextPages });
    const base = part.name.replace(/[\\/:*?"<>|]/g, '_');
    let name = `${base}_交印.pdf`;
    // 冊名相同或清理後撞名時加序號，免得後一冊蓋掉前一冊
    for (let k = 2; files.some((f) => f.name === name); k++) name = `${base}_${k}_交印.pdf`;
    zip.file(name, r.bytes);
    files.push({ name, pages: r.total, matched: r.matched,fonts:r.fonts });
  }
  return { zip: await zip.generateAsync({ type: 'uint8array', compression: 'DEFLATE' }), files };
}
