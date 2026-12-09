import {expect,test} from '@playwright/test';
import {createHash} from 'node:crypto';
import {readFileSync,writeFileSync} from 'node:fs';
import {inflateSync} from 'node:zlib';
import {PDFArray,PDFDict,PDFDocument,PDFName,PDFRawStream} from 'pdf-lib';
type Staged={condition:string;file:string;sha256:string;status:string};
const candidates=(JSON.parse(readFileSync('src/icc/international-candidates.json','utf8')) as {candidates:Staged[]}).candidates;

const targets=[['FOGRA27','FOGRA27'],['FOGRA28','FOGRA28'],['FOGRA29','FOGRA29'],['CRPC6','CGATS21-2-CRPC6'],['JCS2011','JCS2011']] as const;
test('staged international ICC exact output intent and raster bytes',async({page})=>{
  test.skip(process.env.PSG_ICC_OUTPUT_PROOF!=='1','Dedicated staged output proof');
  test.setTimeout(180_000);
  const reportPath=process.env.PSG_ICC_OUTPUT_REPORT;
  if(!reportPath)throw Error('Missing output proof report path');
  await page.goto('/#/');
  const results=[];
  for(const [condition,identifier] of targets){
    const p=candidates.find(x=>x.condition===condition)!;
    expect(p.status).toBe('digital-pass');
    const bytes=readFileSync('src/icc/candidates/'+p.file);
    expect(createHash('sha256').update(bytes).digest('hex')).toBe(p.sha256);
    const probe='/psg-staged-pdf-probe/'+p.file;
    await page.route('**'+probe,route=>route.fulfill({body:bytes,contentType:'application/octet-stream'}));
    for(const intent of ['relative','perceptual'] as const){
      const result=await page.evaluate(async({condition,probe,intent})=>{
        const iccUrl='/src/ui/icc.ts',pdfUrl='/src/core/pdfx.ts',prepareUrl='/src/icc/output-profile.ts';
        const {rgbaToCmyk}=await import(iccUrl) as typeof import('../src/ui/icc');
        const {buildRasterPdf,deflate,neutralToK}=await import(pdfUrl) as typeof import('../src/core/pdfx');
        const {prepareOpenOutputProfile}=await import(prepareUrl) as typeof import('../src/icc/output-profile');
        const res=await fetch(probe);if(!res.ok)throw Error('Missing staged ICC');
        const bytes=new Uint8Array(await res.arrayBuffer());
        const profile=await prepareOpenOutputProfile(condition,bytes);
        const tampered=bytes.slice();tampered[tampered.length-1]=tampered[tampered.length-1]!^1;
        let rejected=false;try{await prepareOpenOutputProfile(condition,tampered);}catch{rejected=true;}
        const rgba=new Uint8ClampedArray([255,0,0,255,0,255,0,255,0,0,255,255,0,0,0,255,255,255,255,255,0,0,0,0,100,150,200,128,128,128,128,255]);
        const {cmyk,rgb}=await rgbaToCmyk(rgba,profile.bytes,intent);
        const raw=Array.from(cmyk);
        neutralToK(rgb,cmyk);
        const pdf=await buildRasterPdf({pages:[{widthMm:100,heightMm:50,trim:{x:3,y:3,width:94,height:44},bleed:{x:0,y:0,width:100,height:50},image:{width:4,height:2,components:4,deflated:await deflate(cmyk)}}],profile,title:'Staged ICC diagnostic',author:'PSG',now:new Date('2026-01-01T00:00:00Z')});
        return {pdf:Array.from(pdf),cmyk:Array.from(cmyk),raw,rejected};
      },{condition,probe,intent});
      expect(result.rejected).toBe(true);
      expect(result.cmyk.slice(12,16)).toEqual([0,0,0,255]);
      expect(result.cmyk).toHaveLength(32);
      const pdf=Uint8Array.from(result.pdf);
      expect(Buffer.from(pdf.slice(0,8)).toString()).toBe('%PDF-1.3');
      const doc=await PDFDocument.load(pdf);
      expect(doc.getPageCount()).toBe(1);
      const oi=doc.catalog.lookup(PDFName.of('OutputIntents'),PDFArray).lookup(0,PDFDict);
      expect(String(oi.get(PDFName.of('OutputConditionIdentifier')))).toBe('('+identifier+')');
      expect(String(oi.get(PDFName.of('RegistryName')))).toBe('(http://www.color.org)');
      const embedded=oi.lookup(PDFName.of('DestOutputProfile'));
      if(!(embedded instanceof PDFRawStream))throw Error('Missing ICC');
      expect(String(embedded.dict.get(PDFName.of('N')))).toBe('4');
      const embeddedHash=createHash('sha256').update(inflateSync(embedded.getContents())).digest('hex');
      expect(embeddedHash).toBe(p.sha256);
      const pg=doc.getPages()[0]!;
      expect(pg.getTrimBox().width).toBeCloseTo(94*72/25.4,2);
      expect(pg.getBleedBox().width).toBeCloseTo(100*72/25.4,2);
      const images=pg.node.lookup(PDFName.of('Resources'),PDFDict).lookup(PDFName.of('XObject'),PDFDict);
      expect(images.values()).toHaveLength(1);
      const image=doc.context.lookup(images.values()[0]!);
      if(!(image instanceof PDFRawStream))throw Error('Missing raster');
      expect(String(image.dict.get(PDFName.of('ColorSpace')))).toBe('/DeviceCMYK');
      expect(Array.from(inflateSync(image.getContents()))).toEqual(result.cmyk);
      results.push({condition,identifier,intent,iccSha256:embeddedHash,pdfSha256:createHash('sha256').update(pdf).digest('hex'),rasterSha256:createHash('sha256').update(Uint8Array.from(result.cmyk)).digest('hex'),tamperedRejected:true});
    }
    await page.unroute('**'+probe);
  }
  writeFileSync(reportPath,JSON.stringify({schemaVersion:1,status:'staged-structural-proof-only',results},null,2)+'\n');
});
