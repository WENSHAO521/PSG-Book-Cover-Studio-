import type { PDFDocument as Doc, PDFRef } from 'pdf-lib';
import { boxesFor, MM_TO_PT, type PageTarget } from '../core/pdfboxes';
import { attachLinks, detachLinks } from './pdfLinks';
import {auditPdfFonts,type PdfFontReport} from './pdfFontAudit';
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
  /** One-based pages expected to carry real text. Diagnostic, not extraction proof. */
  expectedTextPages?: number[];
  /** Formal electronic release: verify navigable contents and use document language. */
  electronic?: { language: string; expectedLinks: number };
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
  fonts: PdfFontReport;
  /** PDF/X-marked files are inspected but never rewritten by generic finishing. */
  preservedPdfx?: { warnings: string[] };
}

/**
 * 交印前的 PDF 後處理：在瀏覽器裡打開「另存為 PDF」得到的檔案，
 * 依書稿開本寫入 TrimBox、BleedBox、文件資訊與書籤，不經過伺服器。
 */
export async function finishPdf(data: ArrayBuffer, opt: FinishOptions): Promise<FinishResult> {
  const { PDFDocument, PDFName, PDFHexString, PDFString, PDFDict, PDFArray } = await import('pdf-lib');
  const doc = await PDFDocument.load(data, { updateMetadata: false });
  const pages = doc.getPages();
  if (opt.expectedPages !== undefined && pages.length !== opt.expectedPages) throw new Error(`pages:${pages.length}:${opt.expectedPages}`);
  // A PDF/X marker or GTS_PDFX output intent is sufficient to protect the
  // original bytes. Neither is proof of PDF/X conformance.
  const info = doc.context.trailerInfo.Info;
  const infoDict = info ? doc.context.lookup(info) : undefined;
  const name = (key: string) => PDFName.of(key);
  // Info values and output-intent subtypes may be indirect PDF objects.
  const version = infoDict instanceof PDFDict ? infoDict.get(name('GTS_PDFXVersion')) : undefined;
  const conformance = infoDict instanceof PDFDict ? infoDict.get(name('GTS_PDFXConformance')) : undefined;
  const markerText = (value: typeof version): string => {
    const obj = value ? doc.context.lookup(value) : undefined;
    return obj instanceof PDFString || obj instanceof PDFHexString ? obj.decodeText() : String(obj ?? '');
  };
  const intentRef = doc.catalog.get(name('OutputIntents'));
  const intents = intentRef ? doc.context.lookup(intentRef) : undefined;
  const pdfxIntent = intents instanceof PDFArray && Array.from({length:intents.size()}, (_, i) => intents.lookup(i)).some(item => {
    if (!(item instanceof PDFDict)) return false;
    const subtype = item.get(name('S'));
    return !!subtype && doc.context.lookup(subtype)?.toString() === '/GTS_PDFX';
  });
  if (version || conformance || pdfxIntent) {
    if (opt.electronic) throw Error('pdfx-electronic-input');
    const warnings: string[] = [];
    const header = new TextDecoder().decode(new Uint8Array(data, 0, Math.min(8, data.byteLength)));
    const catalogVersionRef = doc.catalog.get(name('Version'));
    const catalogVersion = catalogVersionRef ? doc.context.lookup(catalogVersionRef)?.toString() : undefined;
    const catalogOverrides13 = !!catalogVersion && /^\/\d+\.\d+$/.test(catalogVersion) && Number(catalogVersion.slice(1)) > 1.3;
    if (/2001/.test(markerText(version) + markerText(conformance))) {
      if (header !== '%PDF-1.3')
        warnings.push('PDF/X-1:2001 版本標記與 PDF 檔頭不符；請重新輸出並獨立預檢。');
      if (catalogOverrides13)
        warnings.push('PDF Catalog 版本高於 PDF 1.3；請重新輸出並獨立預檢。');
    }
    if (!pdfxIntent) warnings.push('未確認 PDF/X 輸出意圖。');
    let matched = 0;
    const sizes = new Set<string>();
    const close = (actual: {x:number;y:number;width:number;height:number}, expected: {x:number;y:number;width:number;height:number}) =>
      (['x','y','width','height'] as const).every(k => Math.abs(actual[k] / MM_TO_PT - expected[k]) <= 0.6);
    for (const [i, page] of pages.entries()) {
      const media = page.getMediaBox();
      const expected = boxesFor(media.width / MM_TO_PT, media.height / MM_TO_PT, opt.targets);
      if (!expected) continue;
      if (!page.node.get(name('TrimBox')) || !page.node.get(name('BleedBox')) ||
          !close(page.getTrimBox(), {...expected.trim, x:expected.trim.x + media.x/MM_TO_PT, y:expected.trim.y + media.y/MM_TO_PT}) ||
          !close(page.getBleedBox(), {...expected.bleed, x:expected.bleed.x + media.x/MM_TO_PT, y:expected.bleed.y + media.y/MM_TO_PT})) {
        warnings.push(`第 ${i+1} 頁既有裁切框或出血框與書稿規格不符；未修改原檔。`);
        continue;
      }
      matched++;
      sizes.add(`${expected.target.label} ${expected.target.trimWidth} × ${expected.target.trimHeight} mm`);
    }
    if (opt.expectedPages !== undefined && matched !== pages.length) throw Error('page-size-mismatch');
    if (matched !== pages.length) warnings.push('部分頁面未確認符合目前書稿尺寸；請核對後再交印。');
    const fonts = await auditPdfFonts(doc, opt.expectedTextPages);
    const images = opt.images ? compareImages(await pdfRasters(doc), opt.images) : undefined;
    return {bytes:new Uint8Array(data),total:pages.length,matched,sizes:[...sizes],links:0,fonts,preservedPdfx:{warnings},...(images ? {images} : {})};
  }
  let matched = 0;
  const sizes = new Set<string>();
  for (const page of pages) {
    const { width, height } = page.getMediaBox();
    const box = boxesFor(width / MM_TO_PT, height / MM_TO_PT, opt.targets);
    if (!box) continue;
    matched++;
    sizes.add(`${box.target.label} ${box.target.trimWidth} × ${box.target.trimHeight} mm`);
    const pt = (r: { x: number; y: number; width: number; height: number }) => [r.x * MM_TO_PT, r.y * MM_TO_PT, r.width * MM_TO_PT, r.height * MM_TO_PT] as const;
    if (opt.electronic) {
      // A distribution PDF uses its actual full page; no residual print boxes.
      const {x,y}=page.getMediaBox();
      page.setCropBox(x,y,width,height);
      page.node.delete(PDFName.of('TrimBox'));
      page.node.delete(PDFName.of('BleedBox'));
      page.node.delete(PDFName.of('ArtBox'));
    } else {
      page.setTrimBox(...pt(box.trim));
      page.setBleedBox(...pt(box.bleed));
      page.setCropBox(0, 0, width, height);
    }
  }
  if (opt.expectedPages !== undefined && matched !== pages.length) throw new Error('page-size-mismatch');
  doc.setTitle(opt.title, { showInWindowTitleBar: true });
  doc.setAuthor(opt.author);
  if (opt.subject) doc.setSubject(opt.subject);
  if (opt.keywords?.length) doc.setKeywords(opt.keywords);
  if (opt.electronic) doc.catalog.set(PDFName.of('Lang'), PDFHexString.fromText(opt.electronic.language));
  doc.setCreator('全景印務');
  doc.setProducer('全景印務（pdf-lib）');
  doc.setModificationDate(new Date());
  if (opt.outline?.length) await addOutline(doc, opt.outline.filter((o) => o.page >= 0 && o.page < pages.length));
  // 目錄連結改成直接指向頁面（不靠具名目的地），切冊、合併後也不會斷
  await detachLinks(doc);
  const links = await attachLinks(doc);
  if (opt.electronic && links < opt.electronic.expectedLinks) throw new Error('electronic-links-missing');
  const fonts=await auditPdfFonts(doc,opt.expectedTextPages);
  if (opt.electronic) {
    await checkElectronicPdfResources(doc);
    if(fonts.unembedded)throw Error('electronic-fonts-missing');
    if(fonts.missingTextResourcePages.length)throw Error('electronic-text-pages-missing');
  }
  const images = opt.images ? compareImages(await pdfRasters(doc), opt.images) : undefined;
  return { bytes: await doc.save(), total: pages.length, matched, sizes: [...sizes], links, fonts, ...(images ? { images } : {}) };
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

/** Check actual PDF resource dictionaries, not just the UI or expected page count.
 * Embedded fonts and images on both cover pages are required for release.
 * Type3 glyph programs are stored directly in the document. */
async function checkElectronicPdfResources(doc: Doc) {
  const { PDFDict, PDFName, PDFArray, PDFRawStream } = await import('pdf-lib');
  const name = (s: string) => PDFName.of(s);
  const seenFonts = new Set<string>();
  const pages = doc.getPages();
  let bodyFonts = 0;
  const inspect = (resource: unknown, pageIndex: number, visited: Set<unknown>): boolean => {
    if (!(resource instanceof PDFDict) || visited.has(resource)) return false;
    visited.add(resource);
    const fonts = resource.lookupMaybe(name('Font'), PDFDict);
    for (const [,ref] of fonts?.entries() ?? []) {
      const font = doc.context.lookup(ref);
      if (!(font instanceof PDFDict)) continue;
      if (pageIndex>0 && pageIndex<pages.length-1) bodyFonts++;
      const key=ref.toString();
      if (seenFonts.has(key)) continue;
      seenFonts.add(key);
      const subtype = font.get(name('Subtype'))?.toString();
      if (subtype === '/Type3') {
        if (!font.lookupMaybe(name('CharProcs'),PDFDict)) throw new Error('electronic-fonts-missing');
        continue;
      }
      const descendants = font.lookupMaybe(name('DescendantFonts'),PDFArray);
      const faces = descendants ? Array.from({length:descendants.size()},(_,i)=>descendants.lookup(i)) : [font];
      if (!faces.length || faces.some(face=>{
        if (!(face instanceof PDFDict)) return true;
        const d=face.lookupMaybe(name('FontDescriptor'),PDFDict);
        // pdf-lib 1.17.1 does not expose PDFRawStream as a typed lookupMaybe
        // overload. Resolve the dictionary entry first, then narrow the object.
        return !d || !['FontFile','FontFile2','FontFile3'].some(n=>{
          const entry=d.get(name(n));
          return entry !== undefined && doc.context.lookup(entry) instanceof PDFRawStream;
        });
      })) throw new Error('electronic-fonts-missing');
    }
    let image=false;
    const objects=resource.lookupMaybe(name('XObject'),PDFDict);
    for (const [,ref] of objects?.entries() ?? []) {
      const obj=doc.context.lookup(ref);
      if (!(obj instanceof PDFRawStream)) continue;
      const subtype=obj.dict.get(name('Subtype'))?.toString();
      if (subtype==='/Image') image=true;
      else if(subtype==='/Form') image=inspect(obj.dict.lookupMaybe(name('Resources'),PDFDict),pageIndex,visited)||image;
    }
    return image;
  };
  for (const [i,p] of pages.entries()) {
    const hasImage=inspect(p.node.Resources(),i,new Set());
    if ((i===0 || i===pages.length-1) && !hasImage) throw new Error('electronic-cover-missing');
  }
  // Resource presence is a conservative technical check, not a guarantee of
  // complete Unicode extraction or visual quality. Actual readers still matter.
  if (bodyFonts===0) throw new Error('electronic-body-fonts-missing');
}
