import { describe, expect, it } from 'vitest';
import JSZip from 'jszip';
import { PDFDocument } from 'pdf-lib';
import { buildRasterPdf, deflate } from '../src/core/pdfx';
import { geometry } from '../src/core/geometry';
import { MM_TO_PT } from '../src/core/pdfboxes';
import { bookOf, createProject } from '../src/core/project';
import { buildPrintPackage, packageTargets } from '../src/ui/PrintPackage';

async function pdf(widthMm: number, heightMm: number, pages = 1): Promise<ArrayBuffer> {
  const doc = await PDFDocument.create();
  for (let i = 0; i < pages; i++) doc.addPage([widthMm * MM_TO_PT, heightMm * MM_TO_PT]);
  const bytes = await doc.save();
  return bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength) as ArrayBuffer;
}

describe('一鍵交印包', () => {
  it('列出每冊封面（印刷版、校樣版）與內文的成品尺寸', () => {
    const p = createProject('sample');
    const t = packageTargets(p);
    expect(t.cover).toHaveLength(2);
    expect(t.interior).toEqual([
      expect.objectContaining({ trimWidth: p.volumes[0]!.spec.trimWidth, bleed: 0 }),
      expect.objectContaining({ trimWidth: p.volumes[0]!.spec.trimWidth, bleed: 3, insets: [3] }),
    ]);
  });

  it('依頁面尺寸認出封面與內文，加框後連同規格單、書目打包', async () => {
    const p = createProject('sample');
    const g = geometry(bookOf(p, 0).spec, 'print');
    const block = bookOf(p, 0).block;
    const pkg = await buildPrintPackage(p, [
      { name: '封面.pdf', data: await pdf(g.page.width, g.page.height) },
      { name: '內文.pdf', data: await pdf(block.trimWidth, block.trimHeight, 4) },
      { name: '雜項.pdf', data: await pdf(100, 100) },
    ]);
    expect(pkg.files.map((f) => [f.kind, f.matched, f.total])).toEqual([['封面', 1, 1], ['內文', 4, 4], ['未認出', 0, 1]]);
    const zip = await JSZip.loadAsync(pkg.bytes);
    const names = Object.keys(zip.files);
    expect(names).toEqual(expect.arrayContaining(['封面_交印.pdf', '內文_交印.pdf', '雜項_交印.pdf']));
    expect(names.some((n) => n.endsWith('_印製規格單.txt'))).toBe(true);
    expect(names.some((n) => n.endsWith('_書目.csv'))).toBe(true);
    expect(names.some((n) => n.endsWith('.onix.xml'))).toBe(true);
    const cover = await PDFDocument.load(await zip.file('封面_交印.pdf')!.async('uint8array'));
    const trim = cover.getPage(0).getTrimBox();
    expect(trim.width / MM_TO_PT).toBeCloseTo(g.trim.width, 0);
  });
});


it('packs an existing PDF/X-marked CMYK file without rewriting its original bytes or filename', async () => {
  const p=createProject('sample');
  const g=geometry(bookOf(p,0).spec,'print');
  const icc=new Uint8Array(132);
  icc.set(new TextEncoder().encode('CMYK'),16);
  icc.set(new TextEncoder().encode('acsp'),36);
  const bytes=await buildRasterPdf({
    pages:[{widthMm:g.page.width,heightMm:g.page.height,
      trim:{x:g.offset,y:g.offset,width:g.trim.width,height:g.trim.height},
      bleed:{x:0,y:0,width:g.page.width,height:g.page.height},
      image:{width:2,height:2,components:4,deflated:await deflate(new Uint8Array(16))}}],
    profile:{bytes:icc,name:'PSO Coated v3'},title:'Original',author:'Author',
  });
  const name='封面_CMYK.pdf';
  const pkg=await buildPrintPackage(p,[{name,data:bytes.slice().buffer as ArrayBuffer}]);
  expect(pkg.files[0]).toMatchObject({name,kind:'封面',matched:1,total:1,preservedPdfx:{warnings:[]}});
  const zip=await JSZip.loadAsync(pkg.bytes);
  expect(await zip.file(name)!.async('uint8array')).toEqual(bytes);
});
