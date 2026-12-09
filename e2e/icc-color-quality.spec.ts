import {expect,test} from '@playwright/test';
import {writeFileSync} from 'node:fs';
import {OPEN_ICC_PROFILES} from '../src/icc/registry';
import {proofSamples,summarizeProof} from '../src/icc/quality';

test('open ICC sampled digital color quality in real browser WASM',async({page})=>{
  test.skip(process.env.PSG_CMYK_QUALITY!=='1','Dedicated sampled ICC diagnostic');
  test.setTimeout(180_000);
  const reportPath=process.env.PSG_CMYK_QUALITY_REPORT;
  if(!reportPath) throw Error('Missing PSG_CMYK_QUALITY_REPORT path');
  await page.goto('/#/');
  const rgba=Array.from(proofSamples());
  const profiles=[];
  for(const p of OPEN_ICC_PROFILES){
    const intents=[];
    for(const intent of ['relative','perceptual'] as const){
      const data=await page.evaluate(async({id,intent,rgba})=>{
        const url='/src/ui/icc.ts';
        const {loadProfile,rgbaToCmyk,lcmsEngine}=await import(url) as typeof import('../src/ui/icc');
        const profile=await loadProfile(id);
        if(!profile) throw Error('Missing ICC '+id);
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
          return {cmyk:Array.from(cmyk),reference:toLab(src,L.TYPE_RGB_8,rgb),predicted:toLab(dst,L.TYPE_CMYK_8,cmyk)};
        } finally {
          for(const t of transforms)lcms.cmsDeleteTransform(t);
          for(const h of handles)lcms.cmsCloseProfile(h);
        }
      },{id:p.id,intent,rgba});
      const metrics=summarizeProof(data.cmyk,data.reference,data.predicted,p.tac,p.maxK);
      intents.push({intent,metrics});
    }
    profiles.push({id:p.id,condition:p.condition,sha256:p.sha256,intents});
  }
  // Persist evidence before assertions so a failed ink limit is inspectable.
  writeFileSync(reportPath,JSON.stringify({schemaVersion:1,engine:'lcms-wasm',status:'digital-diagnostic-only',
    method:'sRGB to CMYK with application BPC; source and predicted Lab D50 relative without BPC; includes out-of-gamut colors',
    profiles},null,2)+'\n');
  for(const p of profiles)for(const i of p.intents){
    expect.soft(i.metrics.tac.violations,p.id+' '+i.intent+' TAC').toBe(0);
    expect.soft(i.metrics.maxK.violations,p.id+' '+i.intent+' Max K').toBe(0);
  }
});
