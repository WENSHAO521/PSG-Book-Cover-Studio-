import {expect,test} from '@playwright/test';
import {readFileSync,writeFileSync} from 'node:fs';
import {join} from 'node:path';
import {createHash} from 'node:crypto';
type LocalManifest={referenceSha256:string;mappingSha256:string;condition:string;iccSize:number;iccSha256:string;releaseAllowed:boolean;status:string;parameters:{generationTac:number;acceptanceTac:number;maxK:number}};
import {proofSamples,summarizeProof} from '../src/icc/quality';

test('locally generated expansion ICC sampled quality in real browser WASM',async({page})=>{
  test.skip(process.env.PSG_ICC_EXPANSION!=='1','Dedicated sampled ICC diagnostic');
  test.setTimeout(240_000);
  const reportPath=process.env.PSG_ICC_EXPANSION_REPORT;
  if(!reportPath) throw Error('Missing PSG_ICC_EXPANSION_REPORT path');
  await page.goto('/#/');
  const rgba=Array.from(proofSamples());
  const dir=process.env.PSG_ICC_EXPANSION_DIR;
  if(!dir)throw Error('Missing PSG_ICC_EXPANSION_DIR');
  const m=JSON.parse(readFileSync(join(dir,'manifest.json'),'utf8')) as LocalManifest;
  expect(m.releaseAllowed).toBe(false);
  expect(m.status).toBe('generated-local-unvalidated');
  expect(m.condition).toMatch(/^FOGRA(45|46|48|54|56|57)$/);
  const config=JSON.parse(readFileSync('src/icc/expansion-v1-1.json','utf8')) as {candidates:{condition:string;reference:{sha256:string};parameters:LocalManifest['parameters']}[]};
  const pinned=config.candidates.find(c=>c.condition===m.condition);
  if(!pinned)throw Error('Missing pinned condition');
  expect(m.parameters).toEqual(pinned.parameters);
  expect(m.referenceSha256).toBe(pinned.reference.sha256);
  const toolchain=JSON.parse(readFileSync('src/icc/evidence/expansion-toolchain-48398658470.json','utf8')) as {mapping:{sha256:string}};
  expect(m.mappingSha256).toBe(toolchain.mapping.sha256);
  const profiles=[];
  for(const p of [{condition:m.condition,file:'candidate.icc',size:m.iccSize,sha256:m.iccSha256,tac:m.parameters.acceptanceTac,maxK:m.parameters.maxK}]){
    const bytes=readFileSync(join(dir,p.file));
    const sha256=createHash('sha256').update(bytes).digest('hex');
    expect(bytes.length).toBe(p.size);
    expect(bytes.readUInt32BE(0)).toBe(p.size);
    expect(bytes.subarray(12,20).toString()).toBe('prtrCMYK');
    expect(bytes.subarray(36,40).toString()).toBe('acsp');
    expect(p.sha256).toMatch(/^[a-f0-9]{64}$/);
    expect(sha256).toBe(p.sha256);
    const probe='/psg-icc-candidate-probe/'+p.file;
    await page.route('**'+probe,route=>route.fulfill({body:bytes,contentType:'application/octet-stream',headers:{'cache-control':'no-store'}}));
    const intents=[];
    for(const intent of ['relative','perceptual'] as const){
      const data=await page.evaluate(async({probe,intent,rgba,sha256})=>{
        const url='/src/ui/icc.ts', pdfxUrl='/src/core/pdfx.ts';
        const {neutralToK}=await import(pdfxUrl) as typeof import('../src/core/pdfx');
        const {rgbaToCmyk,lcmsEngine}=await import(url) as typeof import('../src/ui/icc');
        const response=await fetch(probe,{cache:'no-store'});
        if(!response.ok)throw Error('Missing staged ICC');
        const profile={bytes:new Uint8Array(await response.arrayBuffer())};
        const digest=Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',profile.bytes)),b=>b.toString(16).padStart(2,'0')).join('');
        if(digest!==sha256)throw Error('Staged ICC byte mismatch');
        const {cmyk,rgb}=await rgbaToCmyk(Uint8ClampedArray.from(rgba),profile.bytes,intent);
        const {lcms,L}=await lcmsEngine();
        const handles:number[]=[], transforms:number[]=[];
        const open=(p:number)=>{if(!p)throw Error('Cannot open color profile');handles.push(p);return p;};
        try {
          const src=open(lcms.cmsCreate_sRGBProfile());
          const dst=open(lcms.cmsOpenProfileFromMem(profile.bytes,profile.bytes.length));
          const lab=open(lcms.cmsCreateLab4Profile());
          const format=lcms.cmsFormatterForColorspaceOfProfile(lab,4,true);
          const toLab=(input:number,inputFormat:number,bytes:Uint8Array)=>{
            const t=lcms.cmsCreateTransform(input,inputFormat,lab,format,L.INTENT_RELATIVE_COLORIMETRIC,0);
            if(!t)throw Error('Cannot create Lab transform');
            transforms.push(t);
            const values:unknown=lcms.cmsDoTransform(t,bytes,rgb.length/3);
            if(!(values instanceof Float32Array))throw Error('Expected float Lab');
            return Array.from(values);
          };
          const finalCmyk=cmyk.slice();
          neutralToK(rgb,finalCmyk);
          return {cmyk:Array.from(cmyk),reference:toLab(src,L.TYPE_RGB_8,rgb),predicted:toLab(dst,L.TYPE_CMYK_8,cmyk),
            finalCmyk:Array.from(finalCmyk),finalPredicted:toLab(dst,L.TYPE_CMYK_8,finalCmyk)};
        } finally {
          for(const t of transforms)lcms.cmsDeleteTransform(t);
          for(const h of handles)lcms.cmsCloseProfile(h);
        }
      },{probe,intent,rgba,sha256});
      const metrics=summarizeProof(data.cmyk,data.reference,data.predicted,p.tac,p.maxK);
      const neutralKMetrics=summarizeProof(data.finalCmyk,data.reference,data.finalPredicted,p.tac,p.maxK);
      // The generated Max K cap applies to raw profile separation; K100 is an explicit application override.
      const black=Array.from(data.finalCmyk.slice(-4));
      expect(black).toEqual([0,0,0,255]);
      intents.push({intent,metrics,neutralKMetrics});
    }
    await page.unroute('**'+probe);
    profiles.push({id:p.condition,condition:p.condition,file:p.file,sha256,intents});
  }
  // Persist evidence before assertions so a failed ink limit is inspectable.
  writeFileSync(reportPath,JSON.stringify({schemaVersion:2,engine:'lcms-wasm',status:'local-expansion-digital-diagnostic-only',releaseAllowed:false,
    method:'sRGB to CMYK with application BPC; source and predicted Lab D50 relative without BPC; includes out-of-gamut colors; neutralKMetrics uses actual application pure-K postprocessing',
    profiles},null,2)+'\n');
  for(const p of profiles)for(const i of p.intents){
    expect.soft(i.metrics.tac.violations,p.id+' '+i.intent+' TAC').toBe(0);
    expect.soft(i.metrics.maxK.violations,p.id+' '+i.intent+' raw Max K').toBe(0);
    expect.soft(i.neutralKMetrics.tac.violations,p.id+' '+i.intent+' postprocessed TAC').toBe(0);
  }
});
