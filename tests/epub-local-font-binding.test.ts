import {execFileSync} from 'node:child_process';
import {createHash,webcrypto} from 'node:crypto';
import {readFileSync} from 'node:fs';
import {beforeAll,describe,it,expect,vi} from 'vitest';
import {bindLocalFontSources,type InstalledFontCatalog} from '../src/interior/epubLocalFontBinding';
import {prepareEpubFontReview} from '../src/interior/epubFontProvenance';
import type {EpubFontBundle} from '../src/interior/epubFonts';
let catalog:InstalledFontCatalog;
const lock=createHash('sha256').update(readFileSync('package-lock.json')).digest('hex');
beforeAll(()=>{
  vi.stubGlobal('crypto',webcrypto);
  catalog=JSON.parse(execFileSync(process.execPath,['scripts/inventory-epub-local-fonts.mjs'],{encoding:'utf8',maxBuffer:32*1024*1024}));
},60000);
async function fixture(){
  const pkg=catalog.packages.find(p=>p.name==='@fontsource/noto-serif-tc')!;
  const file=pkg.files[0]!,root='node_modules/'+pkg.name+'/';
  const name='fonts/inline-1.woff2';
  const b:EpubFontBundle={assets:[{name,bytes:new Uint8Array(readFileSync(root+file.path)),
    css:'@font-face{font-family:"Noto Serif TC";src:url("'+name+'") format("woff2");}',
    sources:[{family:'Noto Serif TC',kind:'served-local',noticeName:'noto-serif-tc.txt',packageName:pkg.name,sourcePath:'/assets/fixture.woff2'}]}],
    licenses:[{name:'noto-serif-tc.txt',text:readFileSync(root+'LICENSE','utf8')}],warnings:[]};
  return prepareEpubFontReview(b);
}
describe('independent installed Fontsource binding',()=>{
  it('keeps invalid source candidates in findings, outside eligible source files',()=>{
    // The Fontsource Chiron packages (whose italic files were the known invalid
    // candidates) were replaced by the official Chiron web fonts in 2.0.0, so an
    // empty rejection list is valid; every rejection that exists must stay excluded.
    expect(Array.isArray(catalog.rejectedFiles)).toBe(true);
    for(const r of catalog.rejectedFiles){
      expect(r.deliveryApproved).toBe(false);
      expect(r.headerHex).not.toBe('774f4632');
      expect(catalog.packages.find(p=>p.name===r.packageName)?.files.some(f=>f.path===r.path)).toBe(false);
    }
    console.log(JSON.stringify({rejected:catalog.rejectedFiles.length,groups:[...new Set(catalog.rejectedFiles.map(r=>r.packageName))],sample:catalog.rejectedFiles.slice(0,2)}));
  });
  it('matches an actual installed font and original license against the locked package',async()=>{
    const r=bindLocalFontSources(await fixture(),catalog,lock);
    expect(r.rows).toHaveLength(1);
    expect(r.rows[0]!.version).toBe(catalog.packages.find(p=>p.name==='@fontsource/noto-serif-tc')!.version);
    expect(r.rows[0]!.exactByteMatch).toBe(true);
    expect(r.rows[0]!.deliveryApproved).toBe(false);
    console.log(JSON.stringify({packages:catalog.packages.length,sourceSlices:catalog.packages.reduce((n,p)=>n+p.files.length,0),bound:r.rows.length,releaseReady:r.releaseReady}));
  });
  it('rejects wrong lock, substituted bytes, wrong package and notice',async()=>{
    const r=await fixture();
    expect(()=>bindLocalFontSources(r,catalog,'0'.repeat(64))).toThrow('Lock identity');
    const changed=structuredClone(r);changed.assets[0]!.sha256='0'.repeat(64);
    expect(()=>bindLocalFontSources(changed,catalog,lock)).toThrow('Original local font mismatch');
    const wrong=structuredClone(r);wrong.assets[0]!.sources[0]!.packageName='@fontsource/not-a-package';
    expect(()=>bindLocalFontSources(wrong,catalog,lock)).toThrow('Missing locked source package');
    const notice=structuredClone(r);notice.notices[0]!.sha256='0'.repeat(64);
    expect(()=>bindLocalFontSources(notice,catalog,lock)).toThrow('Original local notice mismatch');
  });
  it('retains byte-identical candidate paths rather than choosing an arbitrary source',async()=>{
    const copy=structuredClone(catalog),r=await fixture();
    const pkg=copy.packages.find(p=>p.name==='@fontsource/noto-serif-tc')!;
    const match=pkg.files.find(f=>f.sha256===r.assets[0]!.sha256)!;
    pkg.files.push({...match,path:'files/fixture-identical.woff2'});
    const bound=bindLocalFontSources(r,copy,lock);
    expect(bound.rows[0]!.uniqueSourcePath).toBe(false);
    expect(bound.rows[0]!.sourceCandidates).toContain('files/fixture-identical.woff2');
  });
});
