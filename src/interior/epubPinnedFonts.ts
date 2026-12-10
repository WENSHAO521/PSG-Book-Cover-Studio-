/** EPUB resources from a revalidated local pinned package, not CSSOM URLs.
 * Supports scoped role and explicit inline references; publication remains gated.
 * No network fallback or version substitution. */
import {onlineFamily,onlinePackageKey,onlineIdFromFamily} from '../core/onlineFontIdentity';
import {matchesOnlinePin,parsePinnedBookFamily,pinnedBookFamily,type OnlineFontPin} from '../core/onlineFontReference';
import type {MaterializedFont} from '../core/onlineFontMaterialized';
import {parseRanges,validateOflNotice} from '../core/onlineFontPreview';
import type {EpubFontBundle,EpubFontAsset} from './epubFonts';
import {inspectEpubCoverage} from '../core/onlineFontCoverageClient';
const check=(ok:unknown,message:string)=>{if(!ok)throw Error(message)};
const MAX_BYTES=48_000_000;
export function appendPinnedEpubFont(bundle:EpubFontBundle,id:string,source:MaterializedFont,codes:ReadonlySet<number>,pin?:OnlineFontPin):void{
  if(!codes.size)return;
  const key=onlinePackageKey(id),{manifest,admission,assets}=source;
  const family=pin?pinnedBookFamily(id,pin):onlineFamily(id);
  if(!family||(pin&&!matchesOnlinePin(id,pin,admission)))throw Error('EPUB 字體與書稿固定指紋不符：'+id);
  check(key&&manifest.key===key&&admission.id===id&&admission.integrity===manifest.integrity&&admission.assetCount===manifest.assets.length,'EPUB 固定字體身分不符：'+id);
  validateOflNotice(manifest.license);
  const requested=[...codes];
  check(requested.every(cp=>Number.isInteger(cp)&&cp>=0&&cp<=0x10ffff),'EPUB 字元範圍無效');
  const faces=manifest.faces.map(face=>{
    const ranges=parseRanges(face.range);
    check(/^[0-9]{1,4}(?: [0-9]{1,4})?$/.test(face.weight)&&(face.style==='normal'||face.style==='italic'),'EPUB 字體宣告無效');
    return {face,ranges};
  });
  const covers=(ranges:[number,number][],cp:number)=>ranges.some(([a,b])=>cp>=a&&cp<=b);
  // Refuse a silently missing primary font. Declared ranges are only a
  // resource selection check, not an assertion of actual shaping/cmap coverage.
  const missing=requested.filter(cp=>!faces.some(f=>covers(f.ranges,cp)));
  check(!missing.length,'EPUB 固定字體宣告範圍缺少 '+missing.length+' 個碼位：'+id);
  const selected=faces.filter(f=>requested.some(cp=>covers(f.ranges,cp)));
  const output=new Map<string,EpubFontAsset>();
  const noticeName=id.replaceAll(':','-')+(pin?'-'+pin.manifestSha256:'')+'.txt';
  const existingBytes=bundle.assets.reduce((sum,x)=>sum+x.bytes.byteLength,0);
  let total=existingBytes;
  const sequence:string[]=[];
  for(const {face} of selected){
    let asset=output.get(face.file);
    if(!asset){
      const rows=assets.filter(a=>a.file===face.file),records=manifest.assets.filter(a=>a.file===face.file);
      check(rows.length===1&&records.length===1,'EPUB 固定字檔不存在或重複：'+face.file);
      const bytes=new Uint8Array(rows[0]!.data);
      check(bytes.byteLength===records[0]!.bytes&&bytes.byteLength>=4&&String.fromCharCode(...bytes.subarray(0,4))==='wOF2','EPUB 固定字檔格式不符');
      total+=bytes.byteLength;check(total<=MAX_BYTES,'EPUB 字體資源超過容量限制');
      asset={name:'fonts/inline-'+(bundle.assets.length+output.size+1)+'.woff2',bytes,css:'',sources:[{family,noticeName,packageName:manifest.name,kind:'pinned-package',sourcePath:face.file,version:manifest.version,sourceSha256:records[0]!.sha256,originalNoticeSha256:manifest.licenseSha256,manifestSha256:admission.manifestSha256,integrity:admission.integrity}]};
      output.set(face.file,asset);
    }
    // Preserve original face declaration order even when several declarations
    // share one binary. CSS travels with the first output asset.
    sequence.push('@font-face{font-family:"'+family+'";font-weight:'+face.weight+';font-style:'+face.style+';src:url("'+asset.name+'") format("woff2");unicode-range:'+face.range+';}\n');
  }
  const result=[...output.values()];
  if(!result.length)throw Error('EPUB 固定字體沒有可收集資源：'+id);
  result[0]!.css=sequence.join('');
  const prior=bundle.licenses.find(n=>n.name===noticeName);
  if(prior&&prior.text!==manifest.license)throw Error('EPUB 固定字體授權文件衝突');
  bundle.assets.push(...result);
  if(!prior)bundle.licenses.push({name:noticeName,text:manifest.license});
}
/** Include optional cross-script glyphs when supplied by the package, but
 * require every code point designated to this role. */
export function selectPinnedEpubCodes(source:MaterializedFont,codes:ReadonlySet<number>,required:ReadonlySet<number>):Set<number>{
  const ranges=source.manifest.faces.flatMap(face=>parseRanges(face.range));
  const covers=(cp:number)=>ranges.some(([a,b])=>cp>=a&&cp<=b);
  const missing=[...required].filter(cp=>!covers(cp));
  if(missing.length)throw Error('EPUB 固定字體指定角色缺少 '+missing.length+' 個碼位：'+source.admission.id);
  return new Set([...codes].filter(covers));
}
export async function collectPinnedEpubFonts(bundle:EpubFontBundle,requests:ReadonlyMap<string,Set<number>>,required?:ReadonlyMap<string,Set<number>>,weights?:ReadonlyMap<string,Map<number,Set<number>>>):Promise<void>{
  if(!requests.size)return;
  const {materializePinnedPackage}=await import('../core/onlineFontPackageInspect');
  for(const [reference,codes] of requests){
    if(!codes.size)continue;
    const pinned=parsePinnedBookFamily(reference);
    const id=pinned?.font??onlineIdFromFamily(reference)??reference;
    if(reference.startsWith('PSG Online ')&&!pinned&&reference!==onlineFamily(id))throw Error('EPUB 固定字體引用無效');
    const key=onlinePackageKey(id);if(!key)throw Error('EPUB 固定字體 ID 無效');
    const c=new AbortController();
    const timer=setTimeout(()=>c.abort(),90_000);
    try{
      const source=await materializePinnedPackage(key,c.signal);
      if(pinned&&!matchesOnlinePin(id,pinned.onlinePin,source.admission))throw Error('EPUB 字體與書稿固定指紋不符：'+id);
      const strict=required?required.get(reference)??new Set<number>():codes;
      const candidates=selectPinnedEpubCodes(source,codes,strict);
      const selected=await inspectEpubCoverage(source,{codes:[...candidates],required:[...strict],weights:[...(weights?.get(reference)??new Map<number,Set<number>>())].map(([weight,set])=>[weight,[...set]])},c.signal);
      if(selected.size)appendPinnedEpubFont(bundle,id,source,selected,pinned?.onlinePin);
      else bundle.warnings.push('EPUB 固定字體未用到可內嵌字形：'+id);
    }
    finally{clearTimeout(timer);}
  }
}
