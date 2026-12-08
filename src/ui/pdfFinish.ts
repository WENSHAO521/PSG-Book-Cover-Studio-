import type { PDFDocument as Doc, PDFRef } from 'pdf-lib';
import { boxesFor, MM_TO_PT, type PageTarget } from '../core/pdfboxes';
import { attachLinks, detachLinks } from './pdfLinks';
import { compareImages, pdfRasters, type ExpectedImages, type PdfImageReport } from './pdfImages';

export interface OutlineItem {
  title: string;
  /** 0 起的頁序 */
  page: number;
  level: number;
}

export interface FinishOptions {
  targets: PageTarget[];
  title: string;
  author: string;
  subject?: string;
  keywords?: string[];
  outline?: OutlineItem[];
  /** Reject an incomplete print job before assigning page-index bookmarks. */
  expectedPages?: number;
  /** 書稿預期的圖片；給了就核對向量圖有沒有被點陣化 */
  images?: ExpectedImages;
}

export interface FinishResult {
  bytes: Uint8Array;
  total: number;
  /** 認出成品尺寸、寫入裁切框的頁數 */
  matched: number;
  sizes: string[];
  /** 可點擊的內部連結數（目錄條目） */
  links: number;
  /** 圖片品質報告（有給 images 時） */
  images?: PdfImageReport;
}

/**
 * 交印前的 PDF 後處理：在瀏覽器裡打開「另存為 PDF」得到的檔案，
 * 依書稿開本寫入 TrimBox、BleedBox、文件資訊與書籤，不經過伺服器。
 */
export async function finishPdf(data: ArrayBuffer, opt: FinishOptions): Promise<FinishResult> {
  const { PDFDocument } = await import('pdf-lib');
  const doc = await PDFDocument.load(data, { updateMetadata: false });
  const pages = doc.getPages();
  if (opt.expectedPages !== undefined && pages.length !== opt.expectedPages) throw new Error(`pages:${pages.length}:${opt.expectedPages}`);
  let matched = 0;
  const sizes = new Set<string>();
  for (const page of pages) {
    const { width, height } = page.getMediaBox();
    const box = boxesFor(width / MM_TO_PT, height / MM_TO_PT, opt.targets);
    if (!box) continue;
    matched++;
    sizes.add(`${box.target.label} ${box.target.trimWidth} × ${box.target.trimHeight} mm`);
    const pt = (r: { x: number; y: number; width: number; height: number }) => [r.x * MM_TO_PT, r.y * MM_TO_PT, r.width * MM_TO_PT, r.height * MM_TO_PT] as const;
    page.setTrimBox(...pt(box.trim));
    page.setBleedBox(...pt(box.bleed));
    page.setCropBox(0, 0, width, height);
  }
  if (opt.expectedPages !== undefined && matched !== pages.length) throw new Error('page-size-mismatch');
  doc.setTitle(opt.title, { showInWindowTitleBar: true });
  doc.setAuthor(opt.author);
  if (opt.subject) doc.setSubject(opt.subject);
  if (opt.keywords?.length) doc.setKeywords(opt.keywords);
  doc.setCreator('全景印務');
  doc.setProducer('全景印務（pdf-lib）');
  doc.setModificationDate(new Date());
  if (opt.outline?.length) await addOutline(doc, opt.outline.filter((o) => o.page >= 0 && o.page < pages.length));
  // 目錄連結改成直接指向頁面（不靠具名目的地），切冊、合併後也不會斷
  await detachLinks(doc);
  const links = await attachLinks(doc);
  const images = opt.images ? compareImages(await pdfRasters(doc), opt.images) : undefined;
  return { bytes: await doc.save(), total: pages.length, matched, sizes: [...sizes], links, ...(images ? { images } : {}) };
}

interface Node {
  item: OutlineItem;
  ref: PDFRef;
  children: Node[];
}

async function addOutline(doc: Doc, items: OutlineItem[]) {
  if (!items.length) return;
  const { PDFName, PDFHexString } = await import('pdf-lib');
  const ctx = doc.context;
  const root: Node[] = [];
  const stack: Node[] = [];
  for (const item of items) {
    const node: Node = { item, ref: ctx.nextRef(), children: [] };
    while (stack.length && stack[stack.length - 1]!.item.level >= item.level) stack.pop();
    (stack.length ? stack[stack.length - 1]!.children : root).push(node);
    stack.push(node);
  }
  const outlinesRef = ctx.nextRef();
  const pages = doc.getPages();
  const count = (list: Node[]): number => list.reduce((n, c) => n + 1 + count(c.children), 0);
  const write = (list: Node[], parent: PDFRef) => {
    list.forEach((node, i) => {
      const dict: Record<string, unknown> = {
        Title: PDFHexString.fromText(node.item.title),
        Parent: parent,
        Dest: [pages[node.item.page]!.ref, PDFName.of('XYZ'), null, null, null],
      };
      if (i > 0) dict.Prev = list[i - 1]!.ref;
      if (i < list.length - 1) dict.Next = list[i + 1]!.ref;
      if (node.children.length) {
        dict.First = node.children[0]!.ref;
        dict.Last = node.children[node.children.length - 1]!.ref;
        // 負數表示預設收合，只展開第一層
        dict.Count = -count(node.children);
        write(node.children, node.ref);
      }
      ctx.assign(node.ref, ctx.obj(dict as never));
    });
  };
  write(root, outlinesRef);
  ctx.assign(outlinesRef, ctx.obj({ Type: 'Outlines', First: root[0]!.ref, Last: root[root.length - 1]!.ref, Count: count(root) }));
  doc.catalog.set(PDFName.of('Outlines'), outlinesRef);
  doc.catalog.set(PDFName.of('PageMode'), PDFName.of('UseOutlines'));
}
