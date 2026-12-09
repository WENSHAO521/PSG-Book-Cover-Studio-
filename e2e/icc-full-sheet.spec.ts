import {expect,test} from '@playwright/test';
import {createHash} from 'node:crypto';
import {inflateSync} from 'node:zlib';
import {writeFileSync} from 'node:fs';
import {PDFArray,PDFDict,PDFDocument,PDFName,PDFRawStream} from 'pdf-lib';

test('full 518.6 × 246 mm cover sheet survives real CMYK raster PDF path',async({page})=>{
  test.skip(process.env.PSG_ICC_FULL_SHEET!=='1','Dedicated full-size cover diagnostic');
  test.setTimeout(300_000);
  await page.goto('/#/');
  const result=await page.evaluate(async()=>{
    const projectUrl='/src/core/project.ts',geometryUrl='/src/core/geometry.ts',sheetUrl='/src/template/Sheet.tsx',snapshotUrl='/src/ui/snapshot.ts',iccUrl='/src/ui/icc.ts',pdfUrl='/src/core/pdfx.ts',prepareUrl='/src/icc/output-profile.ts';
    const {createProject,bookOf}=await import(projectUrl) as typeof import('../src/core/project');
    const {geometry}=await import(geometryUrl) as typeof import('../src/core/geometry');
    const {Sheet}=await import(sheetUrl) as typeof import('../src/template/Sheet');
    const {renderToCanvas}=await import(snapshotUrl) as typeof import('../src/ui/snapshot');
    const {loadProfile,rgbaToCmyk}=await import(iccUrl) as typeof import('../src/ui/icc');
    const {prepareOpenOutputProfile}=await import(prepareUrl) as typeof import('../src/icc/output-profile');
    const {buildRasterPdf,deflate,neutralToK,inkCoverage}=await import(pdfUrl) as typeof import('../src/core/pdfx');
    const p=createProject('sample',undefined,undefined,'tc');
    const book=bookOf(p,0);
    // Synthetic specimen, not the user's original manuscript. Same physical sheet size.
    book.spec={...book.spec,binding:'flapped',trimWidth:148,trimHeight:240,spine:22.6,backFlap:97,frontFlap:97,bleed:3};
    const g=geometry(book.spec,'print'),dpi=300;
    const canvas=await renderToCanvas(Sheet({book,mode:'print'}),{pixelRatio:dpi/96,background:book.style.palette.paper,select:h=>h.querySelector('.psg-sheet')});
    const {width,height}=canvas;
    const ctx=canvas.getContext('2d',{willReadFrequently:true});
    if(!ctx)throw Error('Missing cover canvas context');
    const rgba=ctx.getImageData(0,0,width,height).data;
    canvas.width=canvas.height=0;
    const digest=async(bytes:Uint8Array|Uint8ClampedArray)=>Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',bytes as BufferSource)),b=>b.toString(16).padStart(2,'0')).join('');
    let different=0;
    for(let i=0;i<rgba.length;i+=4)if(rgba[i]!==rgba[0]||rgba[i+1]!==rgba[1]||rgba[i+2]!==rgba[2])different++;
    const sourceHash=await digest(rgba);
    const output=[];
    for(const [id,condition,tac] of [['psg-open-v1-fogra51','FOGRA51',300],['psg-open-v1-jcs2011','JCS2011',350]] as const){
      const loaded=await loadProfile(id);if(!loaded)throw Error('Missing ICC '+id);
      const profile=await prepareOpenOutputProfile(condition,loaded.bytes);
      const {rgb,cmyk}=await rgbaToCmyk(rgba,profile.bytes,'relative');
      neutralToK(rgb,cmyk);
      const rasterSha256=await digest(cmyk),iccSha256=await digest(profile.bytes),ink=inkCoverage(cmyk,tac);
      const pdf=await buildRasterPdf({pages:[{widthMm:g.page.width,heightMm:g.page.height,trim:{x:g.bleed,y:g.bleed,width:g.trim.width,height:g.trim.height},bleed:{x:0,y:0,width:g.page.width,height:g.page.height},image:{width,height,components:4,deflated:await deflate(cmyk)}}],profile,title:'Full cover diagnostic',author:'PSG'});
      let binary='';
      for(let i=0;i<pdf.length;i+=16384)binary+=String.fromCharCode(...pdf.subarray(i,i+16384));
      output.push({condition,iccSha256,rasterSha256,ink,pdfBase64:btoa(binary)});
    }
    return {g,dpi,width,height,sourceHash,different,output};
  });
  expect(result.g.page).toEqual({width:518.6,height:246});
  expect(Math.abs(result.width-518.6*300/25.4)).toBeLessThanOrEqual(3);
  expect(Math.abs(result.height-246*300/25.4)).toBeLessThanOrEqual(3);
  expect(result.different).toBeGreaterThan(1000);
  const reports=[];
  for(const {pdfBase64,...p} of result.output){
    const bytes=Buffer.from(pdfBase64,'base64');
    const doc=await PDFDocument.load(bytes);
    expect(doc.getPageCount()).toBe(1);
    const pg=doc.getPage(0);
    expect(pg.getWidth()).toBeCloseTo(518.6*72/25.4,2);
    expect(pg.getHeight()).toBeCloseTo(246*72/25.4,2);
    expect(pg.getTrimBox().width).toBeCloseTo(512.6*72/25.4,2);
    expect(pg.getTrimBox().height).toBeCloseTo(240*72/25.4,2);
    expect(pg.getBleedBox().width).toBeCloseTo(pg.getWidth(),2);
    const oi=doc.catalog.lookup(PDFName.of('OutputIntents'),PDFArray).lookup(0,PDFDict);
    expect(String(oi.get(PDFName.of('OutputConditionIdentifier')))).toBe('('+p.condition+')');
    const embedded=oi.lookup(PDFName.of('DestOutputProfile'));
    if(!(embedded instanceof PDFRawStream))throw Error('Missing ICC');
    expect(createHash('sha256').update(inflateSync(embedded.getContents())).digest('hex')).toBe(p.iccSha256);
    const images=pg.node.lookup(PDFName.of('Resources'),PDFDict).lookup(PDFName.of('XObject'),PDFDict);
    expect(images.values()).toHaveLength(1);
    const image=doc.context.lookup(images.values()[0]!);
    if(!(image instanceof PDFRawStream))throw Error('Missing image');
    expect(String(image.dict.get(PDFName.of('ColorSpace')))).toBe('/DeviceCMYK');
    expect(Number(String(image.dict.get(PDFName.of('Width'))))).toBe(result.width);
    expect(Number(String(image.dict.get(PDFName.of('Height'))))).toBe(result.height);
    const raster=inflateSync(image.getContents());
    expect(raster.length).toBe(result.width*result.height*4);
    expect(createHash('sha256').update(raster).digest('hex')).toBe(p.rasterSha256);
    reports.push({...p,pdfSha256:createHash('sha256').update(bytes).digest('hex')});
  }
  const path=process.env.PSG_ICC_FULL_SHEET_REPORT;
  if(!path)throw Error('Missing full sheet report path');
  writeFileSync(path,JSON.stringify({schemaVersion:1,status:'full-sheet-structural-diagnostic-only',geometry:result.g.page,dpi:result.dpi,width:result.width,height:result.height,sourceHash:result.sourceHash,nonuniformPixels:result.different,reports},null,2)+'\n');
});
