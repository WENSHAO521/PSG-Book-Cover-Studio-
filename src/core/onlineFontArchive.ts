/** Persistent staging of exact npm packages. No scripts, no extraction, no
 * publishing registration. npm registry supplies the expected SHA-512. */
import {createStore,get,update} from 'idb-keyval';
import type {AdmissionRecord} from './onlineFontAdmission';
export type PackageKind='static'|'variable';
export interface ArchiveSpec {id:string;kind:PackageKind;version:string}
export interface ArchiveIdentity extends ArchiveSpec {name:string;key:string;tarball:string;integrity:string}
export interface StagedArchive extends ArchiveIdentity {archive:ArrayBuffer;storedAt:number;admission?:AdmissionRecord}
const ID=/^[a-z0-9]+(?:-[a-z0-9]+)*$/;
const VER=/^\d+\.\d+\.\d+$/;
const MAX_ARCHIVE=48_000_000;
const MAX_STORE=128_000_000;
const MAX_RECORDS=24;
const STORE=typeof indexedDB==='undefined'?undefined:createStore('psg-online-font-packages-v1','archives');
const check=(ok:unknown,msg:string)=>{if(!ok)throw Error(msg)};
export function archivePaths(spec:ArchiveSpec){
  check(typeof spec.id==='string'&&spec.id.length<=100&&ID.test(spec.id)&&typeof spec.version==='string'&&spec.version.length<=24&&VER.test(spec.version)&&(spec.kind==='static'||spec.kind==='variable'),'無效套件身分');
  const name=(spec.kind==='variable'?'@fontsource-variable/':'@fontsource/')+spec.id;
  const root='https://registry.npmjs.org/';
  return {name,key:name+'@'+spec.version,metadata:root+encodeURIComponent(name)+'/'+spec.version,tarball:root+name+'/-/'+spec.id+'-'+spec.version+'.tgz'};
}
export function parseArchiveIdentity(spec:ArchiveSpec,raw:unknown):ArchiveIdentity{
  const paths=archivePaths(spec);
  const meta=raw as {name?:unknown;version?:unknown;license?:unknown;dist?:{tarball?:unknown;integrity?:unknown}}|null;
  check(meta&&meta.name===paths.name&&meta.version===spec.version&&meta.license==='OFL-1.1','npm 套件身分、版本或授權不符合');
  const dist=meta?.dist;
  check(dist?.tarball===paths.tarball,'npm 套件下載路徑不符合');
  const integrity=dist?.integrity;
  if(typeof integrity!=='string'||!/^sha512-[A-Za-z0-9+/]{86}==$/.test(integrity))throw Error('缺少 npm SHA-512 完整性資訊');
  return {...spec,name:paths.name,key:paths.key,tarball:paths.tarball,integrity};
}
export async function checkArchiveBytes(bytes:ArrayBuffer,integrity:string):Promise<void>{
  const v=new Uint8Array(bytes);
  check(bytes.byteLength>=18&&bytes.byteLength<=MAX_ARCHIVE&&v[0]===0x1f&&v[1]===0x8b&&v[2]===8,'套件格式或容量不符合');
  const hash=new Uint8Array(await crypto.subtle.digest('SHA-512',bytes));
  check('sha512-'+btoa(String.fromCharCode(...hash))===integrity,'npm 套件 SHA-512 校驗失敗');
}
async function boundedFetch(url:string,limit:number,signal:AbortSignal,onProgress?:(bytes:number)=>void):Promise<ArrayBuffer>{
  const c=new AbortController(),abort=()=>c.abort();
  if(signal.aborted)abort();
  signal.addEventListener('abort',abort,{once:true});
  const timeout=setTimeout(abort,120_000);
  try{
    const response=await fetch(url,{signal:c.signal,credentials:'omit',redirect:'error',referrerPolicy:'no-referrer',cache:'no-store'});
    check(response.ok,'npm HTTP '+response.status);
    check(Number(response.headers.get('content-length')??0)<=limit,'套件資源超過容量限制');
    const reader=response.body?.getReader();
    if(!reader)throw Error('無法讀取套件資源');
    const chunks:Uint8Array[]=[];let count=0;
    try{while(true){
      const {done,value}=await reader.read();if(done)break;
      count+=value.byteLength;check(count<=limit,'套件資源超過容量限制');
      chunks.push(value);onProgress?.(count);
    }}finally{reader.releaseLock();}
    const buffer=new ArrayBuffer(count),out=new Uint8Array(buffer);let pos=0;
    for(const chunk of chunks){out.set(chunk,pos);pos+=chunk.length;}
    return buffer;
  }catch(e){c.abort();throw e;}
  finally{clearTimeout(timeout);signal.removeEventListener('abort',abort);}
}
/** Validate structural fields before touching stored binary data. */
export function stagedArchiveSize(raw:unknown):number{
  try{
    if(!raw||typeof raw!=='object')return -1;
    const x=raw as StagedArchive;
    const paths=archivePaths(x);
    if(x.key!==paths.key||x.name!==paths.name||x.tarball!==paths.tarball||typeof x.integrity!=='string'||!/^sha512-[A-Za-z0-9+/]{86}==$/.test(x.integrity)||!Number.isFinite(x.storedAt)||x.storedAt<=0||!(x.archive instanceof ArrayBuffer)||x.archive.byteLength<18||x.archive.byteLength>MAX_ARCHIVE)return -1;
    if(x.admission!==undefined&&!validAdmission(x,x.admission))return -1;
    return x.archive.byteLength;
  }catch{return -1;}
}
export function validAdmission(entry:ArchiveIdentity,a:AdmissionRecord):boolean{
  return !!a&&a.id==='online:'+(entry.kind==='variable'?'v':'s')+':'+entry.id+':'+entry.version
    &&a.integrity===entry.integrity&&/^[a-f0-9]{64}$/.test(a.manifestSha256)
    &&Number.isInteger(a.assetCount)&&a.assetCount>0&&a.assetCount<=4096&&Number.isFinite(a.verifiedAt)&&a.verifiedAt>0;
}
export function pinAdmittedArchive(raw:unknown,key:string,admission:AdmissionRecord):StagedArchive[]{
  if(!Array.isArray(raw)||!raw.every(x=>stagedArchiveSize(x)>0))throw Error('資源索引損壞');
  const entries=raw as StagedArchive[],entry=entries.find(e=>e.key===key);
  if(!entry||!validAdmission(entry,admission))throw Error('套件不存在或准入身分不一致');
  if(entry.admission){
    check(entry.admission.manifestSha256===admission.manifestSha256,'同版本資源清單變動，拒絕覆蓋');
    return entries;
  }
  return entries.map(e=>e.key===key?{...e,admission}:e);
}
export async function persistAdmittedArchive(key:string,admission:AdmissionRecord):Promise<void>{
  if(!STORE)throw Error('不支援 IndexedDB');
  await update<unknown>('entries',raw=>pinAdmittedArchive(raw,key,admission),STORE);
}
export function addStagedArchive(raw:unknown,entry:StagedArchive):StagedArchive[]{
  check(stagedArchiveSize(entry)>0,'無效待安裝套件');
  // Do not silently discard corrupt or older entries. Require explicit deletion.
  if(raw!==undefined&&!Array.isArray(raw))throw Error('待安裝資源索引損壞');
  const old:unknown[]=Array.isArray(raw)?raw:[];
  check(old.every(x=>stagedArchiveSize(x)>0),'待安裝資源索引損壞');
  const entries=old as StagedArchive[];
  const existing=entries.find(x=>x.key===entry.key);
  if(existing){
    check(existing.integrity===entry.integrity,'同版本套件完整性資訊變動，拒絕覆蓋');
    return entries;
  }
  const total=entries.reduce((sum,x)=>sum+stagedArchiveSize(x),0)+stagedArchiveSize(entry);
  check(entries.length<MAX_RECORDS&&total<=MAX_STORE,'待安裝資源容量已滿，請先明確移除不再需要的套件');
  return [...entries,entry];
}
export interface ArchiveSummary {key:string;name:string;version:string;kind:PackageKind;bytes:number;storedAt:number;admission?:AdmissionRecord}
export async function listStagedArchives():Promise<ArchiveSummary[]>{
  if(!STORE)return [];
  const raw=await get<unknown>('entries',STORE);
  if(raw===undefined)return [];
  if(!Array.isArray(raw)||!raw.every(x=>stagedArchiveSize(x)>0))throw Error('待安裝資源索引損壞');
  return (raw as StagedArchive[]).map(x=>({key:x.key,name:x.name,version:x.version,kind:x.kind,bytes:x.archive.byteLength,storedAt:x.storedAt,admission:x.admission}));
}
export async function readStagedArchive(key:string):Promise<StagedArchive|undefined>{
  if(!STORE)return undefined;
  const raw=await get<unknown>('entries',STORE);
  if(raw===undefined)return undefined;
  if(!Array.isArray(raw)||!raw.every(x=>stagedArchiveSize(x)>0))throw Error('待安裝資源索引損壞');
  const entry=(raw as StagedArchive[]).find(x=>x.key===key);
  if(entry)await checkArchiveBytes(entry.archive,entry.integrity);
  return entry;
}
export async function removeStagedArchive(key:string):Promise<void>{
  if(!STORE)throw Error('不支援 IndexedDB');
  await update<unknown>('entries',raw=>{
    if(raw===undefined)return [];
    if(!Array.isArray(raw)||!raw.every(x=>stagedArchiveSize(x)>0))throw Error('待安裝資源索引損壞');
    const entries=raw as StagedArchive[];
    check(!entries.some(x=>x.key===key&&x.admission),'已固定的本機資源不可由待安裝區移除');
    return entries.filter(x=>x.key!==key);
  },STORE);
}
/** Explicit cleanup of staging only; admitted resources must be retained. */
export async function clearStagedArchives():Promise<void>{
  if(!STORE)throw Error('不支援 IndexedDB');
  await update<unknown>('entries',raw=>{
    if(raw===undefined)return [];
    if(!Array.isArray(raw)||!raw.every(x=>stagedArchiveSize(x)>0))throw Error('資源索引損壞');
    return (raw as StagedArchive[]).filter(x=>!!x.admission);
  },STORE);
}
export async function stageOnlineArchive(spec:ArchiveSpec,signal:AbortSignal,onProgress?:(bytes:number)=>void,expectedIntegrity?:string):Promise<ArchiveSummary>{
  if(!STORE)throw Error('不支援 IndexedDB');
  const alive=()=>{if(signal.aborted)throw Error('已取消取得套件');};
  const paths=archivePaths(spec);
  alive();
  const existing=await readStagedArchive(paths.key);
  alive();
  if(existing){
    check(!expectedIntegrity||existing.integrity===expectedIntegrity,'本機套件與書稿指紋不一致');
    return {key:existing.key,name:existing.name,version:existing.version,kind:existing.kind,bytes:existing.archive.byteLength,storedAt:existing.storedAt,admission:existing.admission};
  }
  const meta=await boundedFetch(paths.metadata,256_000,signal);
  const identity=parseArchiveIdentity(spec,JSON.parse(new TextDecoder('utf-8',{fatal:true}).decode(meta)));
  check(!expectedIntegrity||identity.integrity===expectedIntegrity,'上游套件與書稿指紋不一致，拒絕下載替代資源');
  const archive=await boundedFetch(identity.tarball,MAX_ARCHIVE,signal,onProgress);
  alive();await checkArchiveBytes(archive,identity.integrity);alive();
  const entry={...identity,archive,storedAt:Date.now()};
  // Commit boundary: once the transaction starts, this completed download may
  // persist even if the dialog closes. No partially verified data is saved.
  await update<unknown>('entries',raw=>addStagedArchive(raw,entry),STORE);
  return {key:entry.key,name:entry.name,version:entry.version,kind:entry.kind,bytes:entry.archive.byteLength,storedAt:entry.storedAt};
}
