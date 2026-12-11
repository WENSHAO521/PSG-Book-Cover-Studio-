import { PDFDocument, PDFName, rgb } from 'pdf-lib';
import { describe, expect, it } from 'vitest';
import { buildRasterPdf, deflate } from '../src/core/pdfx';
import { checkPdfxStructure, pdfxCheckSummary } from '../src/core/pdfxCheck';

/** 假的 CMYK 印刷類 ICC 檔頭：只用來測試結構。 */
function fakeIcc(): Uint8Array {
  const b = new Uint8Array(132);
  const put = (s: string, at: number) => b.set([...s].map((c) => c.charCodeAt(0)), at);
  put('prtr', 12);
  put('CMYK', 16);
  put('acsp', 36);
  return b;
}

async function raster() {
  return buildRasterPdf({
    pages: [{ widthMm: 100, heightMm: 50, trim: { x: 3, y: 3, width: 94, height: 44 }, bleed: { x: 0, y: 0, width: 100, height: 50 }, image: { width: 4, height: 2, components: 4, deflated: await deflate(new Uint8Array(32)) } }],
    profile: { bytes: fakeIcc(), name: 'PSO Coated v3' },
    title: '測試',
    author: '作者',
    now: new Date('2026-01-01T00:00:00Z'),
  });
}

describe('PDF/X-1a 結構自查', () => {
  it('本工具輸出的點陣 CMYK PDF 每一項都符合', async () => {
    const r = await checkPdfxStructure(await raster());
    expect(r.items.filter((i) => !i.ok)).toEqual([]);
    expect(r.failed).toBe(0);
    expect(r.items.length).toBeGreaterThanOrEqual(18);
    const text = pdfxCheckSummary(r);
    expect(text).toContain('不是第三方 PDF/X 預檢');
    expect(text).toContain('實物打樣');
  });

  it('一般 pdf-lib 檔（PDF 1.7、RGB、沒有輸出意圖與裁切框、未內嵌字型）逐項列出不符合', async () => {
    const doc = await PDFDocument.create();
    const page = doc.addPage([200, 200]);
    page.drawRectangle({ x: 10, y: 10, width: 50, height: 50, color: rgb(1, 0, 0), opacity: 0.5 });
    page.drawText('Hi', { x: 20, y: 100, font: await doc.embedFont('Helvetica') });
    const r = await checkPdfxStructure(await doc.save());
    const failed = new Set(r.items.filter((i) => !i.ok).map((i) => i.id));
    for (const id of ['version', 'xref', 'pdfx-version', 'intent', 'boxes', 'transparency', 'fonts', 'trapped', 'color']) expect(failed, id).toContain(id);
    expect(pdfxCheckSummary(r)).toMatch(/不符合：/);
  });

  it('RGB 影像與裁切框超出出血框都會被抓到', async () => {
    const bytes = await raster();
    const doc = await PDFDocument.load(bytes);
    const page = doc.getPages()[0]!;
    page.node.set(PDFName.of('TrimBox'), doc.context.obj([0, 0, 400, 400]));
    const img = doc.context.stream(new Uint8Array(12), { Type: 'XObject', Subtype: 'Image', Width: 2, Height: 2, ColorSpace: 'DeviceRGB', BitsPerComponent: 8 });
    page.node.newXObject('Rgb', doc.context.register(img));
    const out = await doc.save({ useObjectStreams: false });
    out[7] = 0x33;
    const r = await checkPdfxStructure(out);
    const failed = r.items.filter((i) => !i.ok).map((i) => i.id);
    expect(failed).toEqual(expect.arrayContaining(['boxes', 'color']));
    expect(r.items.find((i) => i.id === 'color')!.detail).toContain('第 1 頁');
  });

  it('內容串流直接用 rg／RG 或 /DeviceRGB cs 畫的 RGB 色也會被抓到（不需要資源字典）', async () => {
    for (const draw of ['1 0 0 rg 10 10 50 50 re f', '0 0 1 RG 2 w 10 10 m 60 60 l S', '/DeviceRGB cs 1 0 0 sc 0 0 9 9 re f', 'BI /W 1 /H 1 /CS /RGB /BPC 8 ID abc EI']) {
      const doc = await PDFDocument.load(await raster());
      const page = doc.getPages()[0]!;
      const extra = doc.context.register(doc.context.stream(draw));
      page.node.set(PDFName.of('Contents'), doc.context.obj([page.node.get(PDFName.of('Contents'))!, extra]));
      const out = await doc.save({ useObjectStreams: false });
      out[7] = 0x33;
      const r = await checkPdfxStructure(out);
      expect(r.items.find((i) => i.id === 'color')!.ok, draw).toBe(false);
    }
  });

  it('CMYK 與灰階運算子、文字字串裡的 rg 不算 RGB', async () => {
    const doc = await PDFDocument.load(await raster());
    const page = doc.getPages()[0]!;
    const extra = doc.context.register(doc.context.stream('0 0 0 1 k 0.5 g 0 0 0 1 K (a rg b) Tj % rg\n10 10 5 5 re f'));
    page.node.set(PDFName.of('Contents'), doc.context.obj([page.node.get(PDFName.of('Contents'))!, extra]));
    const out = await doc.save({ useObjectStreams: false });
    out[7] = 0x33;
    const r = await checkPdfxStructure(out);
    expect(r.items.find((i) => i.id === 'color')!.ok).toBe(true);
  });

  it('不是 PDF 的檔案不會丟例外', async () => {
    const r = await checkPdfxStructure(new TextEncoder().encode('hello'));
    expect(r.failed).toBeGreaterThan(0);
  });
});
