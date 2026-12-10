import {expect,test} from '@playwright/test';
import {createHash} from 'node:crypto';
import {writeFileSync} from 'node:fs';
import {inflateSync} from 'node:zlib';
import {PDFArray,PDFDict,PDFDocument,PDFName,PDFRawStream} from 'pdf-lib';

// Real browser/WASM diagnostic only; it does not release the publication gate.
// Do not upload standalone ICC files or generated specimens as CI artifacts.
test('Little CMS converts real profiles and preserves CMYK PDF output intent',async({page})=>{
  test.skip(process.env.PSG_CMYK_PROOF!=='1','Dedicated CMYK engine proof');
  test.setTimeout(180_000);
  await page.goto('/#/');
  const proofs=[];
  for(const [id,condition] of ([['psg-v2-eu-coated','FOGRA51'],['psg-v2-eu-uncoated','FOGRA52'],['psg-v2-eu-coated-classic','FOGRA39'],['psg-v2-na-coated','Custom']] as const)){
    const result=await page.evaluate(async ({id,condition})=>{
      const iccUrl='/src/ui/icc.ts',pdfxUrl='/src/core/pdfx.ts';
      const {loadProfile,rgbaToCmyk}=await import(iccUrl) as typeof import('../src/ui/icc');
      const {buildRasterPdf,deflate}=await import(pdfxUrl) as typeof import('../src/core/pdfx');
      const profile=await loadProfile(id);
      if(!profile)throw Error('Missing ICC: '+id);
      const pixels=new Uint8ClampedArray([255,0,0,255,0,255,0,255,0,0,255,255,0,0,0,255,255,255,255,255,0,0,0,0,100,150,200,128,128,128,128,255]);
      const relative=await rgbaToCmyk(pixels,profile.bytes,'relative');
      const perceptual=await rgbaToCmyk(pixels,profile.bytes,'perceptual');
      const pdf=await buildRasterPdf({pages:[{widthMm:100,heightMm:50,trim:{x:3,y:3,width:94,height:44},bleed:{x:0,y:0,width:100,height:50},image:{width:4,height:2,components:4,deflated:await deflate(relative.cmyk)}}],profile:{bytes:profile.bytes,name:profile.name,...(condition==='Custom'?{}:{registeredCondition:condition})},title:'CMYK diagnostic',author:'PSG',now:new Date('2026-01-01T00:00:00Z')});
      const digest=await crypto.subtle.digest('SHA-256',profile.bytes as BufferSource);
      return {relative:Array.from(relative.cmyk),perceptual:Array.from(perceptual.cmyk),rgb:Array.from(relative.rgb),iccSha256:Array.from(new Uint8Array(digest),b=>b.toString(16).padStart(2,'0')).join(''),pdf:Array.from(pdf)};
    },{id,condition});
    expect(result.relative).toHaveLength(32);
    expect(result.perceptual).toHaveLength(32);
    expect(result.rgb.slice(15,18)).toEqual([255,255,255]);
    expect(new Set([0,1,2].map(i=>result.relative.slice(i*4,i*4+4).join(','))).size).toBe(3);
    expect(result.relative.slice(16,20)).toEqual(result.relative.slice(20,24));
    const pdf=Uint8Array.from(result.pdf);
    expect(Buffer.from(pdf.slice(0,8)).toString()).toBe('%PDF-1.3');
    const doc=await PDFDocument.load(pdf);
    expect(doc.getPageCount()).toBe(1);
    const intent=doc.catalog.lookup(PDFName.of('OutputIntents'),PDFArray).lookup(0,PDFDict);
    expect(String(intent.get(PDFName.of('OutputConditionIdentifier')))).toBe('('+condition+')');
    const embedded=intent.lookup(PDFName.of('DestOutputProfile'));
    if(!(embedded instanceof PDFRawStream))throw Error('Missing embedded ICC stream');
    expect(createHash('sha256').update(inflateSync(embedded.getContents())).digest('hex')).toBe(result.iccSha256);
    const pdfPage=doc.getPages()[0]!;
    expect(pdfPage.getTrimBox().width).toBeCloseTo(94*72/25.4,2);
    expect(pdfPage.getBleedBox().width).toBeCloseTo(100*72/25.4,2);
    const resources=pdfPage.node.lookup(PDFName.of('Resources'),PDFDict);
    const xobjects=resources.lookup(PDFName.of('XObject'),PDFDict);
    expect(xobjects.values()).toHaveLength(1);
    const image=doc.context.lookup(xobjects.values()[0]!);
    if(!(image instanceof PDFRawStream))throw Error('Missing CMYK image stream');
    expect(String(image.dict.get(PDFName.of('ColorSpace')))).toBe('/DeviceCMYK');
    expect(Array.from(inflateSync(image.getContents()))).toEqual(result.relative);
    proofs.push({id,condition,iccSha256:result.iccSha256,rgb:result.rgb,relative:result.relative,perceptual:result.perceptual});
  }
  const report=process.env.PSG_CMYK_REPORT;
  if(!report)throw Error('Missing proof report path');
  writeFileSync(report,JSON.stringify(proofs,null,2)+'\n');
});
