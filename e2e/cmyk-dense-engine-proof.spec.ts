import {expect,test} from '@playwright/test';
import {writeFileSync} from 'node:fs';

// Dense deterministic comparison on exactly the same product conversion path.
// Only metadata and digests are retained; no ICCs or print specimens uploaded.
test('dense Little CMS colour conversion and chunk boundary proof',async({page})=>{
  test.skip(process.env.PSG_CMYK_PROOF!=='1','Dedicated CMYK engine proof');
  test.setTimeout(240_000);
  await page.goto('/#/');
  const report=await page.evaluate(async()=>{
    const url='/src/ui/icc.ts';
    const {loadProfile,rgbaToCmyk}=await import(url) as typeof import('../src/ui/icc');
    const hash=async (b:Uint8Array)=>Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',b as BufferSource)),v=>v.toString(16).padStart(2,'0')).join('');
    const pixels:number[]=[];
    const levels=[0,16,32,48,64,80,96,112,128,144,160,176,192,208,224,240,255];
    for(const r of levels)for(const g of levels)for(const b of levels)pixels.push(r,g,b,255);
    for(let g=0;g<256;g++)for(const a of [0,64,128,192,255])pixels.push(g,g,g,a);
    let seed=0x505347;
    const next=()=>{seed=(Math.imul(seed,1664525)+1013904223)>>>0;return seed>>>24;};
    for(let i=0;i<4096;i++)pixels.push(next(),next(),next(),next());
    const input=new Uint8ClampedArray(pixels);
    const result=[];
    for(const id of ['psg-open-v1-fogra51','psg-open-v1-fogra52','psg-open-v1-fogra39','psg-open-v1-fogra47']){
      const p=await loadProfile(id);
      if(!p)throw Error('Missing profile '+id);
      for(const intent of ['relative','perceptual'] as const){
        const {cmyk,rgb}=await rgbaToCmyk(input,p.bytes,intent);
        if(cmyk.length!==input.length||rgb.length!==input.length/4*3)throw Error('Output shape mismatch');
        result.push({id,intent,pixels:input.length/4,channels:cmyk.length,profileSha256:await hash(p.bytes),rgbSha256:await hash(rgb),cmykSha256:await hash(cmyk)});
      }
    }
    // Exercise the actual product's 1,048,576-pixel splitting boundary.
    const n=(1<<20)+17;
    const big=new Uint8ClampedArray(n*4);
    for(let i=0;i<n;i++){const j=(i%(input.length/4))*4;big.set(input.subarray(j,j+4),i*4);}
    const p=await loadProfile('psg-open-v1-fogra51');if(!p)throw Error('Missing boundary profile');
    const progress:number[]=[];
    const out=await rgbaToCmyk(big,p.bytes,'relative',v=>progress.push(v));
    if(out.cmyk.length!==big.length||progress.length!==2||progress[1]!==1)throw Error('Chunk boundary mismatch');
    return {schemaVersion:1,releaseReady:false,distributionApproved:false,dense:result,chunk:{pixels:n,channels:out.cmyk.length,progress,rgbSha256:await hash(out.rgb),cmykSha256:await hash(out.cmyk)}};
  });
  expect(report.dense).toHaveLength(8);
  expect(report.dense.every(r=>r.pixels===10289&&r.channels===41156)).toBe(true);
  const file=process.env.PSG_CMYK_DENSE_REPORT;
  if(!file)throw Error('Missing dense report path');
  writeFileSync(file,JSON.stringify(report,null,2)+'\n');
});
