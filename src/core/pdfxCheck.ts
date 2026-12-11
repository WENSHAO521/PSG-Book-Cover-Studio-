/**
 * PDF/X-1a:2001 結構自查（軟體檢查，不是第三方預檢）。
 *
 * 只讀檔案結構：版本、加密、文件資訊、輸出意圖與內嵌 ICC、每頁的裁切框與出血框、
 * 影像色彩空間、透明度、字型內嵌、動作與註解。這些是 ISO 15930-1 裡用軟體就能判斷的規則。
 * 不檢查的事：色彩數值是否符合印刷條件、影像解析度是否足夠、印廠自訂規範，
 * 也不能取代 Acrobat Preflight、callas pdfToolbox、Enfocus PitStop 或印廠 RIP 的正式預檢，
 * 更不能取代實物打樣。
 */
import { PDFArray, PDFDict, PDFDocument, PDFName, PDFNumber, PDFRawStream, PDFRef, PDFStream, PDFString, PDFHexString, decodePDFRawStream, type PDFObject } from 'pdf-lib';

export interface PdfxCheckItem {
  id: string;
  label: string;
  ok: boolean;
  /** 不符合時的說明 */
  detail?: string;
}

export interface PdfxCheckResult {
  items: PdfxCheckItem[];
  passed: number;
  failed: number;
}

/** 箱框 [x0 y0 x1 y1]，正規化成左下、右上。 */
function rect(a: PDFObject | undefined): [number, number, number, number] | null {
  if (!(a instanceof PDFArray) || a.size() !== 4) return null;
  const n = a.asArray().map((v) => (v instanceof PDFNumber ? v.asNumber() : NaN));
  if (n.some((v) => !Number.isFinite(v))) return null;
  const [x0, y0, x1, y1] = n as [number, number, number, number];
  return [Math.min(x0, x1), Math.min(y0, y1), Math.max(x0, x1), Math.max(y0, y1)];
}

const inside = (a: number[], b: number[], eps = 0.01) => a[0]! >= b[0]! - eps && a[1]! >= b[1]! - eps && a[2]! <= b[2]! + eps && a[3]! <= b[3]! + eps;

function text(o: PDFObject | undefined): string | null {
  if (o instanceof PDFString || o instanceof PDFHexString) return o.decodeText();
  return null;
}

/** 允許的色彩空間：DeviceCMYK、DeviceGray、Separation、DeviceN（其替代色彩空間也要是 CMYK 或灰）、Indexed 底層同樣規則、Pattern。 */
function colorSpaceOk(doc: PDFDocument, cs: PDFObject | undefined, depth = 0): boolean {
  if (depth > 4 || cs === undefined) return true;
  const v = cs instanceof PDFRef ? doc.context.lookup(cs) : cs;
  if (v instanceof PDFName) return ['DeviceCMYK', 'DeviceGray', 'Pattern'].includes(v.decodeText());
  if (v instanceof PDFArray) {
    const head = v.lookup(0);
    const name = head instanceof PDFName ? head.decodeText() : '';
    if (name === 'Separation' || name === 'DeviceN') return colorSpaceOk(doc, v.get(2), depth + 1);
    if (name === 'Indexed') return colorSpaceOk(doc, v.get(1), depth + 1);
    if (name === 'Pattern') return v.size() < 2 || colorSpaceOk(doc, v.get(1), depth + 1);
    if (name === 'ICCBased') {
      // PDF/X-1a 不允許 ICCBased 輸入色彩空間（只有輸出意圖可以內嵌 ICC）
      return false;
    }
    return false;
  }
  return false;
}

export async function checkPdfxStructure(bytes: Uint8Array): Promise<PdfxCheckResult> {
  const items: PdfxCheckItem[] = [];
  const add = (id: string, label: string, ok: boolean, detail?: string) => items.push({ id, label, ok, ...(ok || !detail ? {} : { detail }) });
  const head = String.fromCharCode(...bytes.subarray(0, 8));
  const version = /^%PDF-1\.(\d)/.exec(head)?.[1];
  add('version', '檔頭版本為 PDF 1.3 以下', version !== undefined && Number(version) <= 3, `檔頭是 ${head.trim() || '（不是 PDF）'}`);

  add('xref', '不用物件串流或交叉參照串流（PDF 1.3 沒有）', !has(bytes, '/ObjStm') && !has(bytes, '/XRef'), '檔案含 ObjStm 或 XRef 串流');

  let doc: PDFDocument;
  try {
    doc = await PDFDocument.load(bytes, { ignoreEncryption: true, updateMetadata: false });
  } catch (e) {
    add('parse', '檔案可以解析', false, e instanceof Error ? e.message : String(e));
    return summarize(items);
  }
  const ctx = doc.context;
  add('encrypt', '沒有加密', !ctx.trailerInfo.Encrypt, '檔案有加密設定');

  const id = ctx.trailerInfo.ID;
  const idArr = id instanceof PDFArray ? id : id instanceof PDFRef ? ctx.lookup(id) : undefined;
  add('id', '檔尾有檔案識別碼（ID）', idArr instanceof PDFArray && idArr.size() === 2, '檔尾缺少 ID');

  const infoObj = ctx.trailerInfo.Info;
  const info = infoObj instanceof PDFRef ? ctx.lookup(infoObj) : infoObj;
  const infoDict = info instanceof PDFDict ? info : null;
  const get = (k: string) => infoDict?.lookup(PDFName.of(k));
  const pdfx = text(get('GTS_PDFXVersion'));
  add('pdfx-version', '文件資訊標示 PDF/X-1（GTS_PDFXVersion）', !!pdfx && /^PDF\/X-1/.test(pdfx), pdfx ? `標示為 ${pdfx}` : '沒有 GTS_PDFXVersion');
  const conf = text(get('GTS_PDFXConformance'));
  add('pdfx-conformance', '符合性標示為 PDF/X-1a', !!conf && /^PDF\/X-1a/.test(conf), conf ? `標示為 ${conf}` : '沒有 GTS_PDFXConformance');
  const title = text(get('Title'));
  add('title', '文件資訊有標題', !!title && title.trim().length > 0, '缺少 Title');
  add('dates', '文件資訊有建立與修改時間', !!text(get('CreationDate')) && !!text(get('ModDate')), '缺少 CreationDate 或 ModDate');
  const trapped = get('Trapped');
  const trappedName = trapped instanceof PDFName ? trapped.decodeText() : '';
  add('trapped', '補漏白標示為 True 或 False', trappedName === 'True' || trappedName === 'False', trappedName ? `標示為 ${trappedName}` : '缺少 Trapped');

  // 輸出意圖
  const intents = doc.catalog.lookup(PDFName.of('OutputIntents'));
  const pdfxIntents = intents instanceof PDFArray
    ? intents.asArray().map((r) => (r instanceof PDFRef ? ctx.lookup(r) : r)).filter((d): d is PDFDict => d instanceof PDFDict && d.lookup(PDFName.of('S')) === PDFName.of('GTS_PDFX'))
    : [];
  add('intent', '有且只有一個 PDF/X 輸出意圖', pdfxIntents.length === 1, `找到 ${pdfxIntents.length} 個 GTS_PDFX 輸出意圖`);
  const intent = pdfxIntents[0];
  if (intent) {
    const cond = text(intent.lookup(PDFName.of('OutputConditionIdentifier')));
    add('intent-id', '輸出意圖寫明輸出條件代號', !!cond && cond.length > 0, '缺少 OutputConditionIdentifier');
    const profile = intent.lookup(PDFName.of('DestOutputProfile'));
    const registered = text(intent.lookup(PDFName.of('RegistryName')))?.includes('color.org') ?? false;
    let iccOk = false, iccDetail = '沒有內嵌輸出設定檔';
    if (profile instanceof PDFRawStream) {
      try {
        const icc = decodePDFRawStream(profile).decode();
        const sig = String.fromCharCode(...icc.subarray(36, 40));
        const space = String.fromCharCode(...icc.subarray(16, 20)).trim();
        const cls = String.fromCharCode(...icc.subarray(12, 16));
        iccOk = sig === 'acsp' && (space === 'CMYK' || space === 'GRAY') && cls === 'prtr';
        iccDetail = `內嵌設定檔：${sig === 'acsp' ? '' : '不是 ICC、'}色彩空間 ${space || '?'}、類別 ${cls || '?'}`;
      } catch {
        iccDetail = '內嵌設定檔無法解壓';
      }
    } else if (profile instanceof PDFStream) {
      iccOk = true;
    }
    // 登錄的輸出條件可以不內嵌，自訂條件一定要內嵌
    add('intent-icc', '輸出意圖內嵌 CMYK 印刷設定檔（自訂條件必須內嵌）', iccOk || (registered && !profile), iccDetail);
  }

  // 頁面箱框與資源
  const pages = doc.getPages();
  add('pages', '至少一頁', pages.length > 0, '沒有頁面');
  const boxProblems: string[] = [];
  const csProblems = new Set<string>();
  const transProblems = new Set<string>();
  const fontProblems = new Set<string>();
  const annotProblems = new Set<string>();
  const filterProblems = new Set<string>();
  const seen = new Set<PDFObject>();

  const scanResources = (res: PDFDict | undefined, where: string, depth = 0) => {
    if (!res || seen.has(res) || depth > 6) return;
    seen.add(res);
    const xobj = res.lookup(PDFName.of('XObject'));
    if (xobj instanceof PDFDict) {
      for (const [, v] of xobj.entries()) {
        const s = v instanceof PDFRef ? ctx.lookup(v) : v;
        if (!(s instanceof PDFStream) || seen.has(s)) continue;
        seen.add(s);
        const d = s.dict;
        const sub = d.lookup(PDFName.of('Subtype'));
        if (sub === PDFName.of('Image')) {
          const mask = d.get(PDFName.of('ImageMask'));
          const isMask = mask !== undefined && String(mask) === 'true';
          if (!isMask && !colorSpaceOk(doc, d.get(PDFName.of('ColorSpace')))) csProblems.add(`${where} 的影像不是 CMYK／灰階／專色`);
          if (d.get(PDFName.of('SMask'))) transProblems.add(`${where} 的影像有透明遮罩（SMask）`);
          const f = d.lookup(PDFName.of('Filter'));
          const filters = f instanceof PDFName ? [f.decodeText()] : f instanceof PDFArray ? f.asArray().map((x) => (x instanceof PDFName ? x.decodeText() : '')) : [];
          for (const name of filters) if (name === 'JPXDecode' || name === 'JBIG2Decode') filterProblems.add(`${where} 的影像用了 ${name}（PDF 1.3 沒有）`);
        } else if (sub === PDFName.of('Form')) {
          if (d.get(PDFName.of('Group'))) transProblems.add(`${where} 有透明群組（Group）`);
          scanContent(s, where);
          const r = d.lookup(PDFName.of('Resources'));
          scanResources(r instanceof PDFDict ? r : undefined, where, depth + 1);
        }
      }
    }
    const gs = res.lookup(PDFName.of('ExtGState'));
    if (gs instanceof PDFDict) {
      for (const [, v] of gs.entries()) {
        const g = v instanceof PDFRef ? ctx.lookup(v) : v;
        if (!(g instanceof PDFDict)) continue;
        const sm = g.lookup(PDFName.of('SMask'));
        if (sm && sm !== PDFName.of('None')) transProblems.add(`${where} 的繪圖狀態有軟遮罩`);
        for (const k of ['CA', 'ca']) {
          const a = g.lookup(PDFName.of(k));
          if (a instanceof PDFNumber && a.asNumber() < 1) transProblems.add(`${where} 的不透明度小於 1`);
        }
        const bm = g.lookup(PDFName.of('BM'));
        const bmName = bm instanceof PDFName ? bm.decodeText() : bm instanceof PDFArray ? String(bm.lookup(0)) : '';
        if (bmName && !/^\/?(Normal|Compatible)$/.test(bmName)) transProblems.add(`${where} 用了混合模式 ${bmName.replace('/', '')}`);
      }
    }
    const cs = res.lookup(PDFName.of('ColorSpace'));
    if (cs instanceof PDFDict) for (const [, v] of cs.entries()) if (!colorSpaceOk(doc, v)) csProblems.add(`${where} 的資源色彩空間不是 CMYK／灰階／專色`);
    const fonts = res.lookup(PDFName.of('Font'));
    if (fonts instanceof PDFDict) {
      for (const [k, v] of fonts.entries()) {
        const f = v instanceof PDFRef ? ctx.lookup(v) : v;
        if (!(f instanceof PDFDict)) continue;
        const sub = f.lookup(PDFName.of('Subtype'));
        if (sub === PDFName.of('Type3')) continue;
        let fd = f.lookup(PDFName.of('FontDescriptor'));
        if (sub === PDFName.of('Type0')) {
          const desc = f.lookup(PDFName.of('DescendantFonts'));
          const df = desc instanceof PDFArray ? desc.lookup(0) : undefined;
          fd = df instanceof PDFDict ? df.lookup(PDFName.of('FontDescriptor')) : undefined;
        }
        const embedded = fd instanceof PDFDict && ['FontFile', 'FontFile2', 'FontFile3'].some((n) => fd.get(PDFName.of(n)));
        if (!embedded) fontProblems.add(`${where} 的字型 ${k.decodeText()} 沒有內嵌`);
      }
    }
  };

  /**
   * 內容串流裡的色彩運算子：rg／RG 直接畫 RGB，不需要資源字典裡的色彩空間，
   * 只看資源會漏掉。cs／CS 也可以直接寫 /DeviceRGB；內嵌影像（BI…ID）用 /CS 指定色彩空間。
   */
  const scanContent = (stream: PDFObject | undefined, where: string) => {
    const s = stream instanceof PDFRef ? ctx.lookup(stream) : stream;
    if (s instanceof PDFArray) { for (const x of s.asArray()) scanContent(x, where); return; }
    if (!(s instanceof PDFStream)) return;
    let raw: Uint8Array;
    try {
      raw = s instanceof PDFRawStream ? decodePDFRawStream(s).decode() : s.getContents();
    } catch {
      csProblems.add(`${where} 的內容串流無法解碼，色彩運算子未檢查`);
      return;
    }
    let src = '';
    for (let i = 0; i < raw.length; i += 8192) src += String.fromCharCode(...raw.subarray(i, i + 8192));
    // 先檢查內嵌影像的字典，再拿掉影像資料、字串與註解，避免把裡面的文字當成運算子
    for (const m of src.matchAll(/\bBI\b([\s\S]*?)\bID\b/g)) {
      if (/\/(CS|ColorSpace)\s*\/(RGB|DeviceRGB|CalRGB|Lab)\b/.test(m[1] ?? '')) csProblems.add(`${where} 的內嵌影像不是 CMYK／灰階`);
    }
    const ops = src
      .replace(/\bID\b[\s\S]*?\bEI\b/g, ' ')
      .replace(/\((?:\\.|[^\\)])*\)/g, ' ')
      .replace(/<[0-9A-Fa-f\s]*>/g, ' ')
      .replace(/%[^\r\n]*/g, ' ');
    if (/(^|[\s\]])(rg|RG)(?=[\s/[]|$)/.test(ops)) csProblems.add(`${where} 的內容用 rg／RG 畫 RGB 色`);
    if (/\/(DeviceRGB|CalRGB|Lab)\s+(cs|CS)\b/.test(ops)) csProblems.add(`${where} 的內容把色彩空間設成 RGB 或 Lab`);
  };

  pages.forEach((page, i) => {
    const where = `第 ${i + 1} 頁`;
    const node = page.node;
    const media = rect(node.lookup(PDFName.of('MediaBox')) ?? node.getInheritableAttribute(PDFName.of('MediaBox')));
    const trim = rect(node.lookup(PDFName.of('TrimBox'))) ?? rect(node.lookup(PDFName.of('ArtBox')));
    const bleed = rect(node.lookup(PDFName.of('BleedBox'))) ?? media;
    if (!media) boxProblems.push(`${where} 沒有 MediaBox`);
    else if (!trim) boxProblems.push(`${where} 沒有 TrimBox`);
    else if (!bleed || !inside(trim, bleed) || !inside(bleed, media)) boxProblems.push(`${where} 的裁切框、出血框、媒體框沒有層層包含`);
    const res = node.Resources();
    scanResources(res, where);
    scanContent(node.get(PDFName.of('Contents')), where);
    const annots = node.lookup(PDFName.of('Annots'));
    if (annots instanceof PDFArray) {
      for (const a of annots.asArray()) {
        const d = a instanceof PDFRef ? ctx.lookup(a) : a;
        const sub = d instanceof PDFDict ? d.lookup(PDFName.of('Subtype')) : undefined;
        const name = sub instanceof PDFName ? sub.decodeText() : '?';
        if (name === 'PrinterMark' || name === 'TrapNet' || name === 'Link') continue;
        // 只有完全落在裁切框外的註解才允許，這裡一律提醒
        annotProblems.add(`${where} 有 ${name} 註解`);
      }
    }
  });
  add('boxes', '每頁都有裁切框，且裁切框 ⊂ 出血框 ⊂ 媒體框', boxProblems.length === 0, boxProblems.join('；'));
  add('color', '只用 CMYK、灰階或專色（沒有 RGB、Lab 或 ICCBased 輸入色彩）', csProblems.size === 0, [...csProblems].join('；'));
  add('transparency', '沒有透明度（PDF/X-1a 不允許）', transProblems.size === 0, [...transProblems].join('；'));
  add('fonts', '字型全部內嵌', fontProblems.size === 0, [...fontProblems].join('；'));
  add('filters', '影像壓縮方式為 PDF 1.3 可用', filterProblems.size === 0, [...filterProblems].join('；'));
  add('annots', '頁面上沒有一般註解或表單', annotProblems.size === 0 && !doc.catalog.get(PDFName.of('AcroForm')), [...annotProblems, ...(doc.catalog.get(PDFName.of('AcroForm')) ? ['文件有表單欄位'] : [])].join('；'));
  const names = doc.catalog.lookup(PDFName.of('Names'));
  // 只找較長的關鍵字，避免在壓縮的影像資料裡誤判
  const hasJs = has(bytes, '/JavaScript') || (names instanceof PDFDict && !!names.get(PDFName.of('JavaScript')));
  const hasLaunch = has(bytes, '/Launch');
  add('actions', '沒有 JavaScript 或啟動外部程式的動作', !hasJs && !hasLaunch, '檔案含 JavaScript 或 Launch 動作');
  return summarize(items);
}

/** 在原始位元組裡找 ASCII 關鍵字（不把整個檔案轉成字串，大檔也省記憶體）。 */
function has(bytes: Uint8Array, word: string): boolean {
  const w = [...word].map((c) => c.charCodeAt(0));
  const first = w[0]!, n = w.length;
  for (let i = bytes.indexOf(first); i >= 0 && i <= bytes.length - n; i = bytes.indexOf(first, i + 1)) {
    let j = 1;
    while (j < n && bytes[i + j] === w[j]) j++;
    if (j === n) return true;
  }
  return false;
}

function summarize(items: PdfxCheckItem[]): PdfxCheckResult {
  const failed = items.filter((i) => !i.ok).length;
  return { items, passed: items.length - failed, failed };
}

/** 給畫面顯示的一句話：一律註明這不是第三方預檢。 */
export function pdfxCheckSummary(r: PdfxCheckResult): string {
  const head = `PDF/X-1a 結構自查 ${r.passed}／${r.items.length} 項符合`;
  const fails = r.items.filter((i) => !i.ok).map((i) => `${i.label}${i.detail ? `（${i.detail}）` : ''}`);
  return `${head}${fails.length ? `，不符合：${fails.join('、')}` : ''}。這是本工具的軟體檢查，不是第三方 PDF/X 預檢，交印前仍要用 Acrobat Preflight、callas pdfToolbox、Enfocus PitStop 或印廠 RIP 預檢，並以實物打樣確認。`;
}
