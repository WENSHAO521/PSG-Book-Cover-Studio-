import {test,expect} from '@playwright/test';
import {readFileSync,writeFileSync} from 'node:fs';
import {join} from 'node:path';
import {createHash} from 'node:crypto';
import {parseCharacterisation,characterize} from '../src/icc/characterisation';
import {digitalAdmission,type CandidateIdentity,type CandidateProof} from '../src/icc/admission';
type Candidate=CandidateIdentity&{status:string};
const catalog=JSON.parse(readFileSync('src/icc/international-candidates.json','utf8')) as {candidates:Candidate[]};
const evidence=JSON.parse(readFileSync('src/icc/evidence/international-proof-48365041643.json','utf8')) as {results:CandidateProof[]};
const refs:Record<string,{descriptor:string;count:number;sha256:string;url:string}>={
  "FOGRA27": {
    "descriptor": "FOGRA27",
    "count": 1485,
    "sha256": "610538b29a67ecd089807141fe3377c6dbceeaf3178b6db73d19df13bb373024",
    "url": "https://registry.color.org/cmyk-registry/chardata/FOGRA27L.txt"
  },
  "FOGRA28": {
    "descriptor": "FOGRA28",
    "count": 1485,
    "sha256": "724a8b74a1b3f6195a8c175f09f28266e8c4d3b9152ec1b64fb26905991526f0",
    "url": "https://registry.color.org/cmyk-registry/chardata/FOGRA28L.txt"
  },
  "FOGRA29": {
    "descriptor": "FOGRA29",
    "count": 1485,
    "sha256": "c9fb9ce47fd51bcc8e7dd3f4e9a134fc99bb8813b3b8ee08102062a346d91b78",
    "url": "https://registry.color.org/cmyk-registry/chardata/FOGRA29L.txt"
  },
  "CRPC6": {
    "descriptor": "ISO15339-CRPC6",
    "count": 1617,
    "sha256": "dc0634ee55b097b9d0f0a6d53f53303c1a75e7f19ed1bc3b7e9b633c2f2af0c3",
    "url": "https://standards.iso.org/iso/15339/-2/ISO15339-CRPC6.txt"
  },
  "JCS2011": {
    "descriptor": "Japan Color 2011 for Sheet-fed Offset based on ISO 12647-2",
    "count": 1617,
    "sha256": "83135d3888fe708c408914726638729299ad1f4ec06e3f62f85bb61932d875f9",
    "url": "https://registry.color.org/cmyk-registry/chardata/JapanColor2011Coated_k1.txt"
  }
};
test('international staged A2B reference fits',async({page})=>{
  test.skip(process.env.PSG_INTERNATIONAL_FIT!=='1','Dedicated international characterization proof');
  test.setTimeout(180_000);
  const dir=process.env.PSG_INTERNATIONAL_DATA_DIR,report=process.env.PSG_INTERNATIONAL_FIT_REPORT;
  if(!dir||!report)throw Error('Missing reference directory or report');
  await page.goto('/#/');
  const profiles=[];
  for(const [condition,ref] of Object.entries(refs)){
    const p=catalog.candidates.find(x=>x.condition===condition);
    if(!p||!digitalAdmission(p,evidence.results.find(x=>x.condition===condition)))throw Error('Not digitally admitted: '+condition);
    const bytes=readFileSync(join(dir,condition+'.txt'));
    expect(createHash('sha256').update(bytes).digest('hex'),condition+' reference fingerprint').toBe(ref.sha256);
    let patches:ReturnType<typeof parseCharacterisation>;
    try { patches=parseCharacterisation(bytes.toString('utf8'),ref.descriptor,ref.count); }
    catch(error){throw Error(condition+': '+String(error));}
    const cmyk=patches.flatMap(p=>p.cmyk.map(v=>Math.round(v*65535/100)));
    const icc=readFileSync(join('src/icc/candidates',p.file));
    expect(createHash('sha256').update(icc).digest('hex')).toBe(p.sha256);
    const probe='/psg-icc-fit-probe/'+p.file;
    await page.route('**'+probe,route=>route.fulfill({body:icc,contentType:'application/octet-stream',headers:{'cache-control':'no-store'}}));
    const predicted=await page.evaluate(async({probe,cmyk,sha256})=>{
      const url='/src/ui/icc.ts';
      const {lcmsEngine}=await import(url) as typeof import('../src/ui/icc');
      const response=await fetch(probe,{cache:'no-store'});if(!response.ok)throw Error('Missing ICC');
      const profile=new Uint8Array(await response.arrayBuffer());
      const digest=Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',profile)),b=>b.toString(16).padStart(2,'0')).join('');
      if(digest!==sha256)throw Error('ICC fingerprint mismatch');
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
    },{probe,cmyk,sha256:p.sha256});
    await page.unroute('**'+probe);
    const metrics=characterize(patches,predicted);
    expect(metrics.count).toBe(ref.count);
    profiles.push({condition,iccSha256:p.sha256,reference:{...ref,sha256:createHash('sha256').update(bytes).digest('hex')},metrics});
    // Persist partial results if another external data source fails.
    writeFileSync(report,JSON.stringify({schemaVersion:1,status:'characterisation-fit-only',expectedProfiles:Object.keys(refs),complete:profiles.length===Object.keys(refs).length,method:'CMYK16 to absolute D50 Lab; no BPC; generation data not independent holdout',profiles},null,2)+'\n');
  }
});
