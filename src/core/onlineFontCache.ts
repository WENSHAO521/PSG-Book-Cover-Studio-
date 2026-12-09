/** Disposable preview cache, isolated from project and installed font resources.
 * All data is rechecked by the preview loader. Hashes detect local corruption,
 * not authenticity against an independently trusted publisher digest. */
import {createStore,get,update} from 'idb-keyval';
export interface CachedResource {bytes:ArrayBuffer;sha256:string}
export interface PreviewCacheEntry {key:string;touched:number;resources:Record<string,CachedResource>}
const MAX_ENTRY=5_000_000,MAX_TOTAL=24_000_000,MAX_ENTRIES=12;
const KEY=/^[a-z0-9]+(?:-[a-z0-9]+)*@\d+\.\d+\.\d+\/\d{1,4}$/;
const PATH=/^(?:package\.json|LICENSE|\d{1,4}\.css|files\/[a-z0-9-]+\.woff2)$/;
const STORE=typeof indexedDB==='undefined'?undefined:createStore('psg-online-font-preview-v1','preview');
export async function sha256(bytes:ArrayBuffer):Promise<string>{
  return Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',bytes)),v=>v.toString(16).padStart(2,'0')).join('');
}
export function cacheEntrySize(entry:unknown):number{
  if(!entry||typeof entry!=='object')return -1;
  const e=entry as Partial<PreviewCacheEntry>;
  if(typeof e.key!=='string'||e.key.length>160||!KEY.test(e.key)||typeof e.touched!=='number'||!Number.isFinite(e.touched)||e.touched<=0||!e.resources||typeof e.resources!=='object'||Array.isArray(e.resources))return -1;
  const list=Object.entries(e.resources);
  if(!list.length||list.length>11)return -1;
  let total=0;
  for(const [path,v] of list){
    if(!PATH.test(path)||!v||!(v.bytes instanceof ArrayBuffer)||!v.bytes.byteLength||typeof v.sha256!=='string'||!/^[a-f0-9]{64}$/.test(v.sha256))return -1;
    const max=path.startsWith('files/')?1_000_000:path.endsWith('.css')?512_000:64_000;
    if(v.bytes.byteLength>max)return -1;
    total+=v.bytes.byteLength;
  }
  return total<=MAX_ENTRY?total:-1;
}
export function prunePreviewCache(raw:unknown,entry:PreviewCacheEntry):PreviewCacheEntry[]{
  if(cacheEntrySize(entry)<0)return [];
  const old=Array.isArray(raw)?raw.filter((v):v is PreviewCacheEntry=>cacheEntrySize(v)>=0&&v.key!==entry.key):[];
  const result:PreviewCacheEntry[]=[];const seen=new Set<string>();let total=0;
  for(const e of [entry,...old.sort((a,b)=>b.touched-a.touched)]){
    const size=cacheEntrySize(e);
    if(seen.has(e.key)||result.length>=MAX_ENTRIES||total+size>MAX_TOTAL)continue;
    seen.add(e.key);result.push(e);total+=size;
  }
  return result;
}
export async function readPreviewCache(key:string):Promise<PreviewCacheEntry|undefined>{
  if(!STORE)return undefined;
  try{
    const raw=await get<unknown>('entries',STORE);
    if(Array.isArray(raw))return raw.find((v):v is PreviewCacheEntry=>cacheEntrySize(v)>=0&&v.key===key);
  }catch{/* blocked storage is not a preview failure */}
  return undefined;
}
export async function savePreviewCache(key:string,resources:Record<string,CachedResource>):Promise<void>{
  if(!STORE)return;
  const entry={key,touched:Date.now(),resources};
  if(cacheEntrySize(entry)<0)return;
  try{await update<unknown>('entries',raw=>prunePreviewCache(raw,entry),STORE);}catch{/* quota or unavailable storage: preview still works */}
}
