import {expect,test} from '@playwright/test';
import {createHash} from 'node:crypto';
import {readFileSync,writeFileSync} from 'node:fs';
import {join} from 'node:path';
import {inflateSync} from 'node:zlib';
import {PDFArray,PDFDict,PDFDocument,PDFName,PDFRawStream} from 'pdf-lib';

type Manifest={condition:string;iccSize:number;iccSha256:string;referenceSha256:string;releaseAllowed:boolean;status:string;parameters:{acceptanceTac:number;maxK:number}};
const sha=(bytes:Uint8Array)=>createHash('sha256').update(bytes).digest('hex');

test('isolated local ICC exact PDF output and admission rejection',async({page})=>{
  test.skip(process.env.PSG_ICC_EXPANSION_OUTPUT!=='1','Dedicated isolated PDF proof');
  test.setTimeout(180_000);
  const dir=process.env.PSG_ICC_EXPANSION_DIR,report=process.env.PSG_ICC_EXPANSION_OUTPUT_REPORT;
  const digitalPath=process.env.PSG_ICC_EXPANSION_REPORT,fitPath=process.env.PSG_ICC_EXPANSION_FIT_REPORT;
  if(!dir||!report||!digitalPath||!fitPath)throw Error('Missing candidate and matching evidence paths');
  const m=JSON.parse(readFileSync(join(dir,'manifest.json'),'utf8')) as Manifest;
  expect(m.releaseAllowed).toBe(false);
  expect(m.status).toBe('generated-local-unvalidated');
  expect(m.condition).toMatch(/^FOGRA(45|46|48|54|56|57)$/);
  const digital=JSON.parse(readFileSync(digitalPath,'utf8'));
  const fit=JSON.parse(readFileSync(fitPath,'utf8'));
  expect(digital.releaseAllowed).toBe(false);
  expect(digital.profiles).toHaveLength(1);
  const d=digital.profiles[0];
  expect(d.condition).toBe(m.condition);
  expect(d.sha256).toBe(m.iccSha256);
  expect(d.intents.map((i:{intent:string})=>i.intent).sort()).toEqual(['perceptual','relative']);
  for(const i of d.intents){
    expect(i.metrics.tac.limit).toBe(m.parameters.acceptanceTac);
    expect(i.metrics.maxK.limit).toBe(m.parameters.maxK);
    expect(i.metrics.tac.violations).toBe(0);
    expect(i.metrics.maxK.violations).toBe(0);
    expect(i.neutralKMetrics.tac.violations).toBe(0);
  }
  expect(fit.releaseAllowed).toBe(false);
  expect(fit.condition).toBe(m.condition);
  expect(fit.iccSha256).toBe(m.iccSha256);
  expect(fit.referenceSha256).toBe(m.referenceSha256);
  expect(fit.metrics.count).toBe(1617);
  for(const k of ['mean','p95','max'])expect(Number.isFinite(fit.metrics[k])&&fit.metrics[k]>=0).toBe(true);
  const bytes=readFileSync(join(dir,'candidate.icc'));
  expect(bytes.length).toBe(m.iccSize);
  expect(sha(bytes)).toBe(m.iccSha256);
  expect(bytes.readUInt32BE(0)).toBe(bytes.length);
  expect(bytes.subarray(12,20).toString()).toBe('prtrCMYK');
  expect(bytes.subarray(36,40).toString()).toBe('acsp');
  await page.goto('/#/');
  const probe='/psg-icc-expansion-output/candidate.icc';
  await page.route('**'+probe,route=>route.fulfill({body:bytes,contentType:'application/octet-stream',headers:{'cache-control':'no-store'}}));
  const results=[];
  for(const intent of ['relative','perceptual'] as const){
    const result=await page.evaluate(async({probe,condition,intent,sha256})=>{
      const iccUrl='/src/ui/icc.ts',pdfUrl='/src/core/pdfx.ts',prepareUrl='/src/icc/output-profile.ts';
      const {rgbaToCmyk}=await import(iccUrl) as typeof import('../src/ui/icc');
      const {buildRasterPdf,deflate,neutralToK,outputCondition,isIccProfile,iccColorSpace}=await import(pdfUrl) as typeof import('../src/core/pdfx');
      const {prepareOpenOutputProfile}=await import(prepareUrl) as typeof import('../src/icc/output-profile');
      const response=await fetch(probe,{cache:'no-store'});
      if(!response.ok)throw Error('Missing isolated candidate');
      const data=new Uint8Array(await response.arrayBuffer());
      const verify=async(b:Uint8Array)=>{
        if(!isIccProfile(b)||iccColorSpace(b)!=='CMYK'||new DataView(b.buffer,b.byteOffset,b.byteLength).getUint32(0)!==b.length)throw Error('Invalid profile');
        const hash=Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',b as BufferSource)),n=>n.toString(16).padStart(2,'0')).join('');
        if(hash!==sha256)throw Error('Local proof fingerprint mismatch');
      };
      await verify(data);
      const tampered=data.slice();tampered[tampered.length-1]=tampered[tampered.length-1]!^1;
      let tamperRejected=false,registryRejected=false,admissionRejected=false;
      try{await verify(tampered);}catch{tamperRejected=true;}
      try{outputCondition('Experimental local ICC',condition);}catch{registryRejected=true;}
      try{await prepareOpenOutputProfile(condition,data);}catch{admissionRejected=true;}
      const rgba=new Uint8ClampedArray([255,0,0,255,0,255,0,255,0,0,255,255,0,0,0,255,255,255,255,255,0,0,0,0,100,150,200,128,128,128,128,255]);
      const {cmyk,rgb}=await rgbaToCmyk(rgba,data,intent);
      neutralToK(rgb,cmyk);
      const profile={bytes:data,name:'PSG experimental local '+condition};
      const pdf=await buildRasterPdf({pages:[{widthMm:100,heightMm:50,trim:{x:3,y:3,width:94,height:44},bleed:{x:0,y:0,width:100,height:50},image:{width:4,height:2,components:4,deflated:await deflate(cmyk)}}],profile,title:'Local experimental diagnostic only',author:'PSG',now:new Date('2026-01-01T00:00:00Z')});
      return {pdf:Array.from(pdf),cmyk:Array.from(cmyk),tamperRejected,registryRejected,admissionRejected};
    },{probe,condition:m.condition,intent,sha256:m.iccSha256});
    expect(result.tamperRejected).toBe(true);
    expect(result.registryRejected).toBe(true);
    expect(result.admissionRejected).toBe(true);
    expect(result.cmyk.slice(12,16)).toEqual([0,0,0,255]);
    const pdf=Uint8Array.from(result.pdf);
    expect(Buffer.from(pdf.slice(0,8)).toString()).toBe('%PDF-1.3');
    const doc=await PDFDocument.load(pdf);
    expect(doc.getPageCount()).toBe(1);
    const oi=doc.catalog.lookup(PDFName.of('OutputIntents'),PDFArray).lookup(0,PDFDict);
    expect(String(oi.get(PDFName.of('OutputConditionIdentifier')))).toBe('(Custom)');
    expect(String(oi.get(PDFName.of('RegistryName')))).toBe('()');
    expect(String(oi.get(PDFName.of('Info')))).toBe('(PSG experimental local '+m.condition+')');
    const embedded=oi.lookup(PDFName.of('DestOutputProfile'));
    if(!(embedded instanceof PDFRawStream))throw Error('Missing ICC');
    expect(String(embedded.dict.get(PDFName.of('N')))).toBe('4');
    expect(sha(inflateSync(embedded.getContents()))).toBe(m.iccSha256);
    const pg=doc.getPage(0);
    expect(pg.getWidth()).toBeCloseTo(100*72/25.4,2);
    expect(pg.getHeight()).toBeCloseTo(50*72/25.4,2);
    expect(pg.getTrimBox().width).toBeCloseTo(94*72/25.4,2);
    expect(pg.getTrimBox().height).toBeCloseTo(44*72/25.4,2);
    expect(pg.getBleedBox().width).toBeCloseTo(100*72/25.4,2);
    const images=pg.node.lookup(PDFName.of('Resources'),PDFDict).lookup(PDFName.of('XObject'),PDFDict);
    expect(images.values()).toHaveLength(1);
    const image=doc.context.lookup(images.values()[0]!);
    if(!(image instanceof PDFRawStream))throw Error('Missing raster');
    expect(String(image.dict.get(PDFName.of('ColorSpace')))).toBe('/DeviceCMYK');
    expect(Array.from(inflateSync(image.getContents()))).toEqual(result.cmyk);
    results.push({condition:m.condition,intent,iccSha256:m.iccSha256,pdfSha256:sha(pdf),rasterSha256:sha(Uint8Array.from(result.cmyk)),identifier:'Custom',tamperRejected:true,registryRejected:true,admissionRejected:true});
  }
  await page.unroute('**'+probe);
  writeFileSync(report,JSON.stringify({schemaVersion:1,status:'local-custom-structural-proof-only',releaseAllowed:false,results},null,2)+'\n');
});
