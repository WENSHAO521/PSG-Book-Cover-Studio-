/** Local pinned family loader. A leased proof releases its CSS and object URLs.
 * The normal font loader may retain a lease for the life of the document.
 * No network fallback or automatic version upgrades. */
import {isOnlineFontId,onlineFamily,onlinePackageKey} from './onlineFontIdentity';
import {materializePinnedPackage} from './onlineFontPackageInspect';
import type {MaterializedFont} from './onlineFontMaterialized';
import type {PackageManifest} from './onlineFontUnpack';
import {parseRanges} from './onlineFontPreview';
import {pinnedBookFamily,type OnlineFontPin} from './onlineFontReference';
import type {AdmissionRecord} from './onlineFontAdmission';
const LIMIT=96_000_000;
const check=(ok:unknown,msg:string)=>{if(!ok)throw Error(msg)};
export interface FontLease {family:string;bookFamily:string;admission:AdmissionRecord;manifest:PackageManifest;release:()=>void}
interface Runtime {family:string;bookFamily:string;admission:AdmissionRecord;manifest:PackageManifest;dispose:()=>void}
interface Entry {refs:number;controller:AbortController;job:Promise<Runtime>}
const entries=new Map<string,Entry>();
let allocated=0;
export function buildPinnedCss(id:string,manifest:PackageManifest,urls:ReadonlyMap<string,string>,pin?:OnlineFontPin):string{
  const family=pin?pinnedBookFamily(id,pin):onlineFamily(id);
  if(!family)throw Error('無效書稿字體指紋');
  check(onlinePackageKey(id)===manifest.key,'字體版本 ID 不符');
  return manifest.faces.map(face=>{
    const url=urls.get(face.file);
    check(url&&/^blob:[^"\\\s;{}]+$/.test(url),'缺少安全本機字檔 URL');
    check(face.style==='normal'||face.style==='italic','不支援的字體樣式');
    const weight=face.weight.split(' ').map(Number);
    check(/^\d{1,4}(?: \d{1,4})?$/.test(face.weight)&&weight.every(w=>Number.isInteger(w)&&w>=1&&w<=1000)&&(weight.length===1||weight[0]!<weight[1]!), '不支援的字重');
    parseRanges(face.range);
    return '@font-face{font-family:"'+family+'";font-style:'+face.style+';font-weight:'+face.weight+';font-display:swap;src:url("'+url+'") format("woff2");unicode-range:'+face.range+';}';
  }).join('\n');
}
async function install(id:string,signal:AbortSignal):Promise<Runtime>{
  const key=onlinePackageKey(id);if(!key)throw Error('無效字體 ID');
  const m:MaterializedFont=await materializePinnedPackage(key,signal);
  if(signal.aborted)throw Error('已取消字體載入');
  const {manifest,assets}=m;
  check(m.admission.id===id&&manifest.key===key&&assets.length===manifest.assets.length,'固定字體身分不符');
  const size=assets.reduce((n,a)=>n+a.data.byteLength,0);
  check(size===manifest.bytes&&size>0&&allocated+size<=LIMIT,'本機字體載入容量超限，請關閉不需要的試看');
  allocated+=size;
  const urls=new Map<string,string>(),el=document.createElement('style');
  let disposed=false;
  const dispose=()=>{if(disposed)return;disposed=true;el.remove();for(const url of urls.values())URL.revokeObjectURL(url);allocated-=size;};
  try{
    for(const asset of assets){
      check(!urls.has(asset.file),'重複字檔');
      urls.set(asset.file,URL.createObjectURL(new Blob([asset.data],{type:'font/woff2'})));
    }
    el.dataset.psgOnlineFont=id;
    const bookFamily=pinnedBookFamily(id,m.admission);
    if(!bookFamily)throw Error('固定字體指紋無效');
    el.textContent=buildPinnedCss(id,manifest,urls)+'\n'+buildPinnedCss(id,manifest,urls,m.admission);
    document.head.appendChild(el);
    if(signal.aborted)throw Error('已取消字體載入');
    return {family:onlineFamily(id),bookFamily,admission:m.admission,manifest,dispose};
  }catch(e){dispose();throw e;}
}
export async function acquireOnlineFont(id:string,signal?:AbortSignal):Promise<FontLease>{
  if(!isOnlineFontId(id)||signal?.aborted)throw Error('無效或已取消的字體載入');
  let entry=entries.get(id);
  if(!entry){
    const controller=new AbortController();
    entry={refs:0,controller,job:install(id,controller.signal)};
    entries.set(id,entry);
  }
  const current=entry;current.refs++;
  let released=false;
  const release=()=>{
    if(released)return;released=true;signal?.removeEventListener('abort',release);
    current.refs--;
    if(current.refs===0){
      if(entries.get(id)===current)entries.delete(id);
      current.controller.abort();
      void current.job.then(r=>r.dispose(),()=>undefined);
    }
  };
  signal?.addEventListener('abort',release,{once:true});
  if(signal?.aborted)release();
  try{
    const runtime=await current.job;
    if(released)throw Error('已取消字體載入');
    return {family:runtime.family,bookFamily:runtime.bookFamily,admission:runtime.admission,manifest:runtime.manifest,release};
  }catch(e){release();throw e;}
}
