/** Review-only EPUB provenance. Compare output with independent collector-side evidence.
 * No self-authenticating manifest, rights election or change to release authorization. */
import type {EpubFontBundle} from './epubFonts';
import {validateOflNotice} from '../core/onlineFontPreview';
import {parsePinnedBookFamily} from '../core/onlineFontReference';
import {sha256} from '../core/onlineFontCache';

export type FontSourceEvidence = {
  family:string; noticeName:string; packageName:string;
  kind:'served-local'|'pinned-package'; sourcePath:string;
  version?:string; sourceSha256?:string; originalNoticeSha256?:string;
  manifestSha256?:string; integrity?:string;
};
export interface EpubFontReview {
  schemaVersion:1; status:'epub-font-provenance-review-only';
  releaseReady:false; distributionApproved:false;
  assets:{path:string; bytes:number; sha256:string; sources:(FontSourceEvidence&{noticeSha256:string})[]}[];
  notices:{path:string;sha256:string;bytes:number}[];
  faces:{family:string;path:string}[];
  limitations:string[];
}
const ROOT='META-INF/psg-font-licenses/';
const SAFE_FONT=/^fonts\/[a-zA-Z0-9_-]+\.woff2$/;
const SAFE_NOTICE=/^[a-zA-Z0-9][a-zA-Z0-9._-]*\.txt$/;
const HEX=/^[0-9a-f]{64}$/;
function need(ok:unknown,msg:string): asserts ok {if(!ok)throw Error(msg);}
async function hash(bytes:Uint8Array):Promise<string>{
  const copy=new ArrayBuffer(bytes.byteLength);new Uint8Array(copy).set(bytes);return sha256(copy);
}
const encode=(s:string)=>new TextEncoder().encode(s);
/** Deliberately accepts only the generated font-face CSS subset. */
function faces(css:string):{family:string;path:string}[]{
  const result:{family:string;path:string}[]=[];
  const all=css.match(/@font-face\b/gi)?.length??0;
  for(const m of css.matchAll(/@font-face\s*\{([^{}]*)\}/gi)){
    const rule=m[1]!;
    const families=[...rule.matchAll(/(?:^|;)\s*font-family\s*:\s*"([^"]+)"\s*(?=;|$)/gi)];
    const sources=[...rule.matchAll(/(?:^|;)\s*src\s*:\s*url\(\s*"([^"]+)"\s*\)\s*format\("woff2"\)\s*(?=;|$)/gi)];
    need(families.length===1&&sources.length===1,'Unrecognized font-face declaration');
    const family=families[0]![1]!,path=sources[0]![1]!;
    need(SAFE_FONT.test(path),'Unexpected font path');
    if(family.startsWith('PSG Online '))need(parsePinnedBookFamily(family),'Unpinned online family');
    result.push({family,path});
  }
  need(result.length===all,'Unrecognized font-face block');
  return result;
}
const key=(family:string,path:string)=>JSON.stringify([family,path]);
export async function prepareEpubFontReview(bundle:EpubFontBundle):Promise<EpubFontReview>{
  const notices=new Map<string,{path:string;sha256:string;bytes:number}>();
  for(const n of bundle.licenses){
    need(SAFE_NOTICE.test(n.name)&&!notices.has(n.name),'Invalid or duplicate notice');
    validateOflNotice(n.text);
    const bytes=encode(n.text);
    notices.set(n.name,{path:ROOT+n.name,sha256:await hash(bytes),bytes:bytes.length});
  }
  const declarations=faces(bundle.assets.map(a=>a.css).join('\n'));
  const used=new Set<string>(),assetPaths=new Set<string>(),mapped=new Set<string>();
  const assets:EpubFontReview['assets']=[];
  for(const a of bundle.assets){
    need(SAFE_FONT.test(a.name)&&!assetPaths.has(a.name),'Invalid or duplicate asset');
    need(a.bytes.length>=4&&String.fromCharCode(...a.bytes.slice(0,4))==='wOF2','Invalid WOFF2');
    assetPaths.add(a.name);
    const digest=await hash(a.bytes);
    const sources:EpubFontReview['assets'][number]['sources']=[];
    need(a.sources?.length,'Missing collector source evidence: '+a.name);
    for(const s of a.sources){
      const n=notices.get(s.noticeName);
      need(n&&s.packageName&&s.sourcePath&&s.family,'Missing source or notice association');
      const k=key(s.family,a.name);
      need(!mapped.has(k)&&declarations.some(d=>key(d.family,d.path)===k),'Duplicate or absent face association');
      mapped.add(k);
      if(s.kind==='pinned-package'){
        const pin=parsePinnedBookFamily(s.family);
        need(pin&&pin.onlinePin.integrity===s.integrity&&pin.onlinePin.manifestSha256===s.manifestSha256,'Pinned source identity mismatch');
        need(s.version===pin.font.split(':').at(-1)&&s.packageName===(pin.font.split(':')[1]==='v'?'@fontsource-variable/':'@fontsource/')+pin.font.split(':')[2],'Pinned package/version mismatch');
        need(s.noticeName===pin.font.replaceAll(':','-')+'-'+pin.onlinePin.manifestSha256+'.txt','Pinned notice identity mismatch');
        need(/^files\/[a-zA-Z0-9_.-]+\.woff2$/.test(s.sourcePath),'Pinned source path invalid');
        need(HEX.test(s.sourceSha256??'')&&s.sourceSha256===digest,'Pinned source bytes mismatch');
        need(HEX.test(s.originalNoticeSha256??'')&&s.originalNoticeSha256===n.sha256,'Pinned notice bytes mismatch');
      }else{
        need(s.kind==='served-local'&&!s.family.startsWith('PSG Online '),'Unexpected source kind');
        need(/^(?:@fontsource(?:-variable)?\/[a-z0-9-]+|chiron-(?:hei|sung)-hk-webfont-truetype)$/.test(s.packageName),'Local package identity missing');
        need(/^\/[^?#]+\.woff2$/.test(s.sourcePath),'Local served path invalid');
      }
      used.add(s.noticeName);sources.push({...s,noticeSha256:n.sha256});
    }
    assets.push({path:'OEBPS/'+a.name,bytes:a.bytes.length,sha256:digest,sources});
  }
  need(declarations.every(d=>mapped.has(key(d.family,d.path))),'Unmapped font-face');
  need([...notices.keys()].every(n=>used.has(n)),'Unassociated notice');
  return {schemaVersion:1,status:'epub-font-provenance-review-only',releaseReady:false,distributionApproved:false,
    assets,notices:[...notices.values()],faces:declarations,limitations:[
      'Local served bytes are fingerprinted, not independently matched to the exact installed package version.',
      'Pinned sources use previously admitted manifest digests; no independent publisher signature claim.',
      'Only generated WOFF2 face CSS is supported. No claim about RFN, glyph shaping or legal clearance.',
      'Expected evidence must be retained outside the EPUB; an internal manifest alone cannot authenticate itself.']};
}
export async function auditEpubFontReview(bytes:Uint8Array,expected:EpubFontReview):Promise<string[]>{
  const {default:JSZip}=await import('jszip');
  const zip=await JSZip.loadAsync(bytes,{checkCRC32:true});
  const errors:string[]=[];
  const fail=(message:string)=>{if(!errors.includes(message))errors.push(message);};
  const actual=Object.keys(zip.files).filter(p=>!zip.files[p]!.dir);
  const want=new Map([...expected.assets,...expected.notices].map(a=>[a.path,a]));
  for(const path of actual){
    if((/\.(woff2?|ttf|otf|ttc)$/i.test(path)||path.startsWith(ROOT))&&!want.has(path))fail('Unexpected font or notice: '+path);
  }
  for(const [path,r] of want){
    const b=await zip.file(path)?.async('uint8array');
    if(!b||b.length!==r.bytes||await hash(b)!==r.sha256)fail('Font or notice bytes mismatch: '+path);
  }
  const opf=await zip.file('OEBPS/content.opf')?.async('string');
  if(!opf)fail('Missing OPF');
  else{
    const doc=new DOMParser().parseFromString(opf,'application/xml');
    if(doc.getElementsByTagName('parsererror').length)fail('Invalid OPF');
    const items=Array.from(doc.getElementsByTagNameNS('*','item'));
    const declared=items.filter(e=>(e.getAttribute('media-type')??'').startsWith('font/')||/\.(woff2?|ttf|otf|ttc)$/i.test(e.getAttribute('href')??''));
    for(const a of expected.assets){
      if(declared.filter(e=>'OEBPS/'+e.getAttribute('href')===a.path&&e.getAttribute('media-type')==='font/woff2').length!==1)fail('Missing or duplicate font manifest: '+a.path);
    }
    if(declared.length!==expected.assets.length)fail('Unexpected font manifest item');
    const found:{family:string;path:string}[]=[];
    for(const item of items.filter(e=>e.getAttribute('media-type')==='text/css')){
      const href=item.getAttribute('href')??'';
      if(!/^[a-zA-Z0-9_-]+\.css$/.test(href)){fail('Unsupported stylesheet path');continue;}
      const css=await zip.file('OEBPS/'+href)?.async('string');
      if(css===undefined){fail('Missing stylesheet');continue;}
      try{found.push(...faces(css));}catch(e){fail(String(e));}
    }
    const canonical=(rows:{family:string;path:string}[])=>rows.map(d=>key(d.family,d.path)).sort();
    if(JSON.stringify(canonical(found))!==JSON.stringify(canonical(expected.faces)))fail('Font-face associations changed');
  }
  return errors;
}
