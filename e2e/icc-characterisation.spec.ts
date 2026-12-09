import {test,expect} from '@playwright/test';
import {readFileSync,writeFileSync} from 'node:fs';
import {join} from 'node:path';
import {createHash} from 'node:crypto';
import {OPEN_ICC_PROFILES} from '../src/icc/registry';
import {FOGRA_DATASETS,parseCharacterisation,characterize} from '../src/icc/characterisation';
test('ICC A2B characterization fit against official Fogra data',async({page})=>{
  test.skip(process.env.PSG_FOGRA_PROOF!=='1','Dedicated reference dataset comparison');
  test.setTimeout(180_000);
  const dir=process.env.PSG_FOGRA_DATA_DIR,report=process.env.PSG_FOGRA_REPORT;
  if(!dir||!report)throw Error('Missing reference directory or report');
  await page.goto('/#/');
  const profiles=[];
  for(const p of OPEN_ICC_PROFILES){
    const descriptor=FOGRA_DATASETS[p.condition];
    const bytes=readFileSync(join(dir,descriptor+'.txt'));
    const patches=parseCharacterisation(bytes.toString('utf8'),descriptor);
    const cmyk=patches.flatMap(p=>p.cmyk.map(v=>Math.round(v*65535/100)));
    const predicted=await page.evaluate(async({id,cmyk})=>{
      const url='/src/ui/icc.ts';
      const {loadProfile,lcmsEngine}=await import(url) as typeof import('../src/ui/icc');
      const profile=await loadProfile(id);if(!profile)throw Error('Missing ICC '+id);
      const {lcms,L}=await lcmsEngine();
      const src=lcms.cmsOpenProfileFromMem(profile.bytes,profile.bytes.length);
      let lab=0,t=0;
      try {
        if(!src)throw Error('Cannot open ICC');
        lab=lcms.cmsCreateLab4Profile();if(!lab)throw Error('Cannot create Lab');
        const input=lcms.cmsFormatterForColorspaceOfProfile(src,2,false);
        const output=lcms.cmsFormatterForColorspaceOfProfile(lab,4,true);
        // Absolute colorimetric retains the paper white, unlike relative PCS.
        t=lcms.cmsCreateTransform(src,input,lab,output,3,0);
        if(!t)throw Error('Cannot create absolute Lab transform');
        const values:unknown=lcms.cmsDoTransform(t,Uint16Array.from(cmyk) as unknown as Uint8Array,cmyk.length/4);
        if(!(values instanceof Float32Array))throw Error('Expected float Lab');
        return Array.from(values);
      }finally{if(t)lcms.cmsDeleteTransform(t);if(lab)lcms.cmsCloseProfile(lab);if(src)lcms.cmsCloseProfile(src);}
    },{id:p.id,cmyk});
    const metrics=characterize(patches,predicted);
    expect(metrics.count).toBe(1617);
    profiles.push({id:p.id,condition:p.condition,iccSha256:p.sha256,
      reference:{descriptor,source:'https://registry.color.org/cmyk-registry/chardata/'+descriptor+'.txt',sha256:createHash('sha256').update(bytes).digest('hex')},metrics});
  }
  writeFileSync(report,JSON.stringify({schemaVersion:1,status:'characterisation-fit-only',method:'CMYK16 to absolute colorimetric D50 Lab, no BPC; same data as profile generation, not holdout validation',profiles},null,2)+'\n');
});
