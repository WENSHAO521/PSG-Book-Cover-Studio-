import {test,expect} from '@playwright/test';
import {readFileSync,writeFileSync} from 'node:fs';
import {join} from 'node:path';
import {createHash} from 'node:crypto';
import {parseCharacterisation,characterize} from '../src/icc/characterisation';

type Ref={sha256:string;size:number;descriptor:string;count:number};
type Candidate={condition:string;reference:Ref;parameters:{generationTac:number;acceptanceTac:number;maxK:number}};
type LocalManifest={condition:string;iccSha256:string;iccSize:number;referenceSha256:string;referenceDescriptor:string;referenceCount:number;releaseAllowed:boolean;status:string;parameters:Candidate['parameters']};
const plan=JSON.parse(readFileSync('src/icc/expansion-v1-1.json','utf8')) as {candidates:Candidate[]};
const sha=(bytes:Buffer)=>createHash('sha256').update(bytes).digest('hex');
function verifiedReference(condition:string,dir:string){
  const candidate=plan.candidates.find(c=>c.condition===condition);
  if(!candidate)throw Error('Unknown expansion condition');
  const ref=candidate.reference;
  const bytes=readFileSync(join(dir,condition+'.txt'));
  expect(bytes.length).toBe(ref.size);
  expect(sha(bytes)).toBe(ref.sha256);
  const patches=parseCharacterisation(bytes.toString('utf8'),ref.descriptor,ref.count);
  return {candidate,patches};
}

test('all six pinned official expansion reference tables parse strictly',()=>{
  test.skip(process.env.PSG_ICC_EXPANSION_REFERENCE!=='1','Dedicated reference validation');
  const dir=process.env.PSG_ICC_EXPANSION_REF_DIR;
  if(!dir)throw Error('Missing reference directory');
  let count=0;
  for(const p of plan.candidates){
    const {patches}=verifiedReference(p.condition,dir);
    expect(patches.length).toBe(p.reference.count);
    count+=patches.length;
  }
  expect(count).toBe(9702);
  console.log(JSON.stringify({status:'reference-validated',conditions:plan.candidates.length,count}));
});

test('isolated expansion ICC A2B characterization fit using actual WASM',async({page})=>{
  test.skip(process.env.PSG_ICC_EXPANSION_FIT!=='1','Dedicated expansion A2B proof');
  test.setTimeout(180_000);
  const dir=process.env.PSG_ICC_EXPANSION_DIR;
  const refDir=process.env.PSG_ICC_EXPANSION_REF_DIR;
  const report=process.env.PSG_ICC_EXPANSION_FIT_REPORT;
  if(!dir||!refDir||!report)throw Error('Missing local candidate, reference directory or report');
  const m=JSON.parse(readFileSync(join(dir,'manifest.json'),'utf8')) as LocalManifest;
  expect(m.status).toBe('generated-local-unvalidated');
  expect(m.releaseAllowed).toBe(false);
  const {candidate,patches}=verifiedReference(m.condition,refDir);
  expect(m.referenceSha256).toBe(candidate.reference.sha256);
  expect(m.referenceDescriptor).toBe(candidate.reference.descriptor);
  expect(m.referenceCount).toBe(candidate.reference.count);
  expect(m.parameters).toEqual(candidate.parameters);
  const icc=readFileSync(join(dir,'candidate.icc'));
  expect(icc.length).toBe(m.iccSize);
  expect(icc.readUInt32BE(0)).toBe(icc.length);
  expect(icc.subarray(12,20).toString()).toBe('prtrCMYK');
  expect(icc.subarray(36,40).toString()).toBe('acsp');
  expect(sha(icc)).toBe(m.iccSha256);
  const cmyk=patches.flatMap(p=>p.cmyk.map(v=>Math.round(v*65535/100)));
  await page.goto('/#/');
  const probe='/psg-icc-expansion-fit/candidate.icc';
  await page.route('**'+probe,route=>route.fulfill({body:icc,contentType:'application/octet-stream',headers:{'cache-control':'no-store'}}));
  const predicted=await page.evaluate(async({probe,cmyk,sha256})=>{
    const url='/src/ui/icc.ts';
    const {lcmsEngine}=await import(url) as typeof import('../src/ui/icc');
    const response=await fetch(probe,{cache:'no-store'});
    if(!response.ok)throw Error('Missing local ICC');
    const profile=new Uint8Array(await response.arrayBuffer());
    const digest=Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',profile)),b=>b.toString(16).padStart(2,'0')).join('');
    if(digest!==sha256)throw Error('Local ICC fingerprint mismatch');
    const {lcms}=await lcmsEngine();
    const src=lcms.cmsOpenProfileFromMem(profile,profile.length);
    let lab=0,t=0;
    try{
      if(!src)throw Error('Cannot open ICC');
      lab=lcms.cmsCreateLab4Profile();if(!lab)throw Error('Cannot create Lab');
      const input=lcms.cmsFormatterForColorspaceOfProfile(src,2,false);
      const output=lcms.cmsFormatterForColorspaceOfProfile(lab,4,true);
      t=lcms.cmsCreateTransform(src,input,lab,output,3,0);
      if(!t)throw Error('Cannot create absolute Lab transform');
      const values:unknown=lcms.cmsDoTransform(t,Uint16Array.from(cmyk) as unknown as Uint8Array,cmyk.length/4);
      if(!(values instanceof Float32Array))throw Error('Expected float Lab');
      return Array.from(values);
    }finally{if(t)lcms.cmsDeleteTransform(t);if(lab)lcms.cmsCloseProfile(lab);if(src)lcms.cmsCloseProfile(src);}
  },{probe,cmyk,sha256:m.iccSha256});
  await page.unroute('**'+probe);
  const metrics=characterize(patches,predicted);
  expect(metrics.count).toBe(candidate.reference.count);
  // Persist only summary metrics, not patch values or profile bytes.
  const {count,mean,p95,max}=metrics;
  writeFileSync(report,JSON.stringify({schemaVersion:1,status:'local-characterization-fit-only',
    condition:m.condition,iccSha256:m.iccSha256,referenceSha256:m.referenceSha256,
    method:'CMYK16 to absolute D50 Lab, no BPC; fit to generation data, not independent holdout',
    metrics:{count,mean,p95,max},releaseAllowed:false},null,2)+'\n');
});
