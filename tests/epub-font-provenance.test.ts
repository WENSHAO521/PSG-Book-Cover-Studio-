import {createHash,webcrypto} from 'node:crypto';
import {readFileSync,readdirSync} from 'node:fs';
import {beforeAll,describe,expect,it,vi} from 'vitest';
import JSZip from 'jszip';
import {prepareEpubFontReview,auditEpubFontReview} from '../src/interior/epubFontProvenance';
import {buildFixedEpub,fixedFontResources} from '../src/interior/epubFixed';
import {buildEpub} from '../src/interior/epub';
import {createProject} from '../src/core/project';
import {createChapter,defaultInterior} from '../src/core/interior';
import {pinnedBookFamily} from '../src/core/onlineFontReference';
import type {EpubFontBundle} from '../src/interior/epubFonts';

beforeAll(()=>{vi.stubGlobal('crypto',webcrypto)});
const digest=(b:Uint8Array|string)=>createHash('sha256').update(b).digest('hex');
const source=(pkg:string)=>{
  const root='node_modules/'+pkg;
  const path='files/'+readdirSync(root+'/files').filter(n=>n.endsWith('.woff2')).sort()[0]!;
  return {path,bytes:new Uint8Array(readFileSync(root+'/'+path)),text:readFileSync(root+'/LICENSE','utf8')};
};
const pin={integrity:'sha512-'+'A'.repeat(86)+'==',manifestSha256:'b'.repeat(64)};
const id='online:s:noto-sans-tc:1.0.0';
function bundle():EpubFontBundle{
  const a=source('@fontsource/noto-serif-tc'),b=source('@fontsource/noto-sans-tc');
  const family=pinnedBookFamily(id,pin)!;
  const face=(f:string,n:string)=>'@font-face{font-family:"'+f+'";font-weight:400;font-style:normal;src:url("'+n+'") format("woff2");}';
  const n1='fonts/inline-1.woff2',n2='fonts/inline-2.woff2';
  const notice=id.replaceAll(':','-')+'-'+pin.manifestSha256+'.txt';
  return {assets:[
    {name:n1,bytes:a.bytes,css:face('Noto Serif TC',n1),sources:[{family:'Noto Serif TC',noticeName:'noto-serif-tc.txt',packageName:'@fontsource/noto-serif-tc',kind:'served-local',sourcePath:'/assets/'+a.path.split('/')[1]}]},
    {name:n2,bytes:b.bytes,css:face(family,n2),sources:[{family,noticeName:notice,packageName:'@fontsource/noto-sans-tc',kind:'pinned-package',sourcePath:b.path,version:'1.0.0',sourceSha256:digest(b.bytes),originalNoticeSha256:digest(b.text),...pin}]}
  ],licenses:[{name:'noto-serif-tc.txt',text:a.text},{name:notice,text:b.text}],warnings:[]};
}
// The pin is synthetic test data; bytes and notices are actual installed local resources.
// Neither fixture certifies actual remote npm version or publication rights.
async function fixed(b:EpubFontBundle){
  const r=fixedFontResources(b);
  return buildFixedEpub({title:'Font audit fixture',identifier:'urn:uuid:00000000-0000-4000-8000-000000000000',language:'zh-Hant',direction:'ltr',width:600,height:800,pages:[{folio:'1',html:'<p>測試</p>'}],toc:[],...r});
}
async function reflow(b:EpubFontBundle){
  const p=createProject('sample'),interior=defaultInterior('tc');
  interior.chapters=[createChapter('# 測試\n\n文字。',0)];p.interior=interior;
  return (await buildEpub({project:p,interior,volume:0,collectFonts:async()=>b})).bytes;
}
describe('review-only font provenance',()=>{
  it('matches actual fixed and reflow ZIP font bytes, notices, OPF and CSS',async()=>{
    const b=bundle(),r=await prepareEpubFontReview(b);
    expect(r.assets).toHaveLength(2);expect(r.notices).toHaveLength(2);
    expect(r.releaseReady).toBe(false);expect(r.distributionApproved).toBe(false);
    for(const bytes of [await fixed(b),await reflow(b)])expect(await auditEpubFontReview(bytes,r)).toEqual([]);
  });
  it('rejects a missing association, missing notice and changed pinned source hash',async()=>{
    let b=bundle();delete b.assets[0]!.sources;
    await expect(prepareEpubFontReview(b)).rejects.toThrow('Missing collector source');
    b=bundle();b.licenses.pop();
    await expect(prepareEpubFontReview(b)).rejects.toThrow('Missing source or notice');
    b=bundle();b.assets[1]!.sources![0]!.sourceSha256='0'.repeat(64);
    await expect(prepareEpubFontReview(b)).rejects.toThrow('Pinned source bytes');
    b=bundle();b.assets[1]!.sources![0]!.originalNoticeSha256='0'.repeat(64);
    await expect(prepareEpubFontReview(b)).rejects.toThrow('Pinned notice bytes');
  });
  it('rejects unpinned faces and duplicate notices',async()=>{
    let b=bundle();b.assets[1]!.css=b.assets[1]!.css.replace(pinnedBookFamily(id,pin)!,'PSG Online '+id);
    await expect(prepareEpubFontReview(b)).rejects.toThrow('Unpinned online family');
    b=bundle();b.licenses.push(b.licenses[0]!);
    await expect(prepareEpubFontReview(b)).rejects.toThrow('duplicate notice');
  });
  it('detects post-packaging missing/swapped notices, substituted fonts, extra fonts and changed CSS/OPF',async()=>{
    const b=bundle(),r=await prepareEpubFontReview(b),original=await fixed(b);
    const cases:[(z:JSZip)=>void|Promise<void>,RegExp][]=[
      [z=>{z.remove(r.notices[0]!.path)},/notice bytes mismatch/],
      [z=>{z.file(r.notices[0]!.path,b.licenses[1]!.text+'changed')},/notice bytes mismatch/],
      [z=>{z.file(r.assets[0]!.path,b.assets[1]!.bytes)},/Font or notice bytes mismatch/],
      [z=>{z.file('OEBPS/fonts/extra.woff2',b.assets[0]!.bytes)},/Unexpected font/],
      [async z=>{const p='OEBPS/fixed.css';z.file(p,(await z.file(p)!.async('string')).replace('Noto Serif TC','Other family'))},/Font-face associations changed/],
      [async z=>{const p='OEBPS/content.opf';z.file(p,(await z.file(p)!.async('string')).replace('media-type="font/woff2"','media-type="application/octet-stream"'))},/Missing or duplicate font manifest/],
    ];
    for(const [change,message] of cases){
      const z=await JSZip.loadAsync(original);await change(z);
      expect((await auditEpubFontReview(await z.generateAsync({type:'uint8array'}),r)).join('\n')).toMatch(message);
    }
  });
});
