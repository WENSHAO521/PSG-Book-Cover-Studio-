/** Discovery metadata only. Never register remote IDs as publishing fonts. */
import type { FontScript } from './fontLibrary';
const API='https://api.fontsource.org/v1/';
export const CATALOG_KEY='psg-fontsource-catalog-v1';
export const CATALOG_TTL=24*60*60*1000;
const MAX_BYTES=8*1024*1024;
const ID=/^[a-z0-9]+(?:-[a-z0-9]+)*$/;
const SEMVER=/^\d+\.\d+\.\d+$/;
export interface OnlineFont {
  id:string; family:string; subsets:string[]; weights:number[]; styles:string[];
  variable:boolean; category:string; version?:string; lastModified?:string; license?:string; type:string;
}
export interface CatalogSnapshot { fetchedAt:number; fonts:OnlineFont[]; source?:'published' }
export interface PackageVersions { staticVersion:string|null; variableVersion:string|null }
const object=(v:unknown):Record<string,unknown>|null=>v!==null&&typeof v==='object'&&!Array.isArray(v)?v as Record<string,unknown>:null;
const safeText=(v:unknown,max=160):v is string=>typeof v==='string'&&v.length>0&&v.length<=max&&![...v].some(ch=>{const cp=ch.charCodeAt(0);return cp<=31||cp===127;});
function strings(v:unknown,max=100):string[]|null {
  if(!Array.isArray(v)||v.length>max||!v.every(x=>safeText(x,80)))return null;
  return [...new Set(v)] as string[];
}
export function parseOnlineFont(v:unknown):OnlineFont|null {
  const x=object(v);
  if(!x||!safeText(x.id,100)||!ID.test(x.id)||!safeText(x.family)||!safeText(x.category,40)||!safeText(x.type,40)||typeof x.variable!=='boolean')return null;
  if(x.type!=='google'&&x.type!=='other')return null; // icons are not publication text
  const subsets=strings(x.subsets),styles=strings(x.styles,8);
  if(!subsets?.length||!styles?.includes('normal')||!styles.every(s=>s==='normal'||s==='italic'))return null;
  if(!Array.isArray(x.weights)||!x.weights.length||x.weights.length>100||!x.weights.every(w=>Number.isInteger(w)&&w>=1&&w<=1000))return null;
  return {id:x.id,family:x.family,subsets,weights:[...new Set(x.weights as number[])].sort((a,b)=>a-b),styles,variable:x.variable,category:x.category,...(safeText(x.version,40)?{version:x.version}:{}),...(safeText(x.lastModified,40)&&/^\d{4}-\d{2}-\d{2}$/.test(x.lastModified)?{lastModified:x.lastModified}:{}),...(safeText(x.license,80)?{license:x.license}:{}),type:x.type};
}
export function parseCatalog(v:unknown):OnlineFont[] {
  if(!Array.isArray(v)||v.length>10000)throw Error('字體目錄格式不正確');
  const map=new Map<string,OnlineFont>();
  for(const row of v){const font=parseOnlineFont(row);if(font&&!map.has(font.id))map.set(font.id,font);}
  if(!map.size)throw Error('字體目錄沒有可識別的字族');
  return [...map.values()].sort((a,b)=>a.family.localeCompare(b.family)||a.id.localeCompare(b.id));
}
export function parseVersions(v:unknown):PackageVersions {
  const x=object(v);
  const valid=(s:unknown):s is string=>typeof s==='string'&&SEMVER.test(s);
  const staticVersion=valid(x?.latest)?x.latest:null;
  const variableVersion=valid(x?.latestVariable)?x.latestVariable:null;
  if(!staticVersion&&!variableVersion)throw Error('未取得固定套件版本');
  return {staticVersion,variableVersion};
}
/** Subsets are discovery hints, not proof of regional glyph correctness. */
const SUBSETS:Record<string,FontScript[]>={
  'chinese-hongkong':['hant'],'chinese-traditional':['hant'],'chinese-simplified':['hans'],
  japanese:['ja'],korean:['ko'],latin:['latin'],'latin-ext':['latin'],vietnamese:['latin'],
  arabic:['arabic'],hebrew:['hebrew'],devanagari:['deva','indic'],bengali:['beng','indic'],
  tamil:['taml','indic'],malayalam:['mlym','indic'],khmer:['khmr','sea'],myanmar:['mymr','sea'],tibetan:['tibt'],
  thai:['sea'],lao:['sea'],gujarati:['indic'],gurmukhi:['indic'],kannada:['indic'],telugu:['indic'],
};
export function onlineScripts(f:OnlineFont):FontScript[]{
  return [...new Set(f.subsets.flatMap<FontScript>(s=>Object.hasOwn(SUBSETS,s)?SUBSETS[s]!:['other']))];
}
export function filterOnlineFonts(fonts:OnlineFont[],q:{text:string;script:FontScript|'all';category:string;target?:FontScript;excluded:ReadonlySet<string>;excludedFamilies?:ReadonlySet<string>}):OnlineFont[]{
  const term=q.text.trim().toLowerCase();
  const rank=(f:OnlineFont)=>q.target&&onlineScripts(f).includes(q.target)?0:1;
  return fonts.filter(f=>!q.excluded.has(f.id)&&!q.excludedFamilies?.has(f.family.normalize('NFKC').trim().toLowerCase())&&
    (q.script==='all'||onlineScripts(f).includes(q.script))&&(q.category==='all'||f.category===q.category)&&
    (!term||[f.id,f.family,...f.subsets].some(s=>s.toLowerCase().includes(term))))
    .sort((a,b)=>rank(a)-rank(b)||a.family.localeCompare(b.family)||a.id.localeCompare(b.id));
}
export function readCatalogCache(now=Date.now()):CatalogSnapshot|null {
  try{
    const raw=localStorage.getItem(CATALOG_KEY);
    if(!raw||raw.length>MAX_BYTES)return null;
    const data=object(JSON.parse(raw));
    if(!data||typeof data.fetchedAt!=='number'||!Number.isFinite(data.fetchedAt)||data.fetchedAt<=0||data.fetchedAt>now)return null;
    return {fetchedAt:data.fetchedAt,fonts:parseCatalog(data.fonts),...(data.source==='published'?{source:'published' as const}:{})};
  }catch{return null;}
}
function cache(snapshot:CatalogSnapshot){
  try{const raw=JSON.stringify(snapshot);if(raw.length<=MAX_BYTES)localStorage.setItem(CATALOG_KEY,raw);}catch{/* storage denied/full: session still works */}
}
export function isCatalogFresh(s:CatalogSnapshot|null,now=Date.now()):boolean {
  return !!s&&s.source!=='published'&&now>=s.fetchedAt&&now-s.fetchedAt<CATALOG_TTL;
}
async function getJsonFrom(url:string,signal?:AbortSignal):Promise<unknown>{
  const controller=new AbortController();
  const abort=()=>controller.abort();
  if(signal?.aborted)abort();
  signal?.addEventListener('abort',abort,{once:true});
  const timer=setTimeout(abort,url.startsWith('/api/')?12000:8000);
  try{
    const response=await fetch(url,{signal:controller.signal,credentials:'omit',referrerPolicy:'no-referrer',redirect:'error',headers:{Accept:'application/json'}});
    if(!response.ok)throw Error('Fontsource HTTP '+response.status);
    const length=Number(response.headers.get('content-length')??0);
    if(length>MAX_BYTES)throw Error('字體目錄過大');
    const reader=response.body?.getReader();
    if(!reader)throw Error('無法讀取字體目錄');
    const decoder=new TextDecoder();let size=0,body='';
    try{
      while(true){const {done,value}=await reader.read();if(done)break;size+=value.byteLength;if(size>MAX_BYTES){controller.abort();throw Error('字體目錄過大');}body+=decoder.decode(value,{stream:true});}
      body+=decoder.decode();
      try{return JSON.parse(body);}catch{throw Error('Fontsource 回應不是有效 JSON');}
    }finally{reader.releaseLock();}
  }catch(e){controller.abort();throw e;}
  finally{clearTimeout(timer);signal?.removeEventListener('abort',abort);}
}
// Direct requests stay the default. The deployed gateway only handles public catalog/version metadata.
async function getJson(path:string,signal?:AbortSignal):Promise<unknown>{
  try{return await getJsonFrom(API+path,signal);}
  catch(e){
    if(signal?.aborted)throw Error('已取消同步',{cause:e});
    const transportFailure=e instanceof TypeError||(e instanceof Error&&(e.name==='AbortError'||/^Fontsource HTTP (408|5\d\d)$/.test(e.message)));
    if(!transportFailure)throw e;
    if(!import.meta.env.PROD)throw e;
    try{return await getJsonFrom('/api/fontsource/'+path,signal);}
    catch(fallback){
      if(signal?.aborted)throw Error('已取消同步',{cause:fallback});
      throw Error('Fontsource 直連及同源備援均未成功：'+
        (fallback instanceof Error&&/^Fontsource HTTP \d+$/.test(fallback.message)?fallback.message:'連線、逾時或回應格式異常'),{cause:fallback});
    }
  }
}
export const PUBLISHED_CATALOG_PATH='/fontsource/catalog-snapshot.json';
export function parsePublishedCatalog(value:unknown,now=Date.now()):CatalogSnapshot {
  const x=object(value);
  if(!x||x.schema!==1||x.upstream!==API+'fonts'||typeof x.fetchedAt!=='number'||!Number.isSafeInteger(x.fetchedAt)||x.fetchedAt<=0||x.fetchedAt>now)throw Error('字體目錄快照格式不正確');
  return {fetchedAt:x.fetchedAt,fonts:parseCatalog(x.fonts),source:'published'};
}
/** A deployed snapshot is discovery only; never renew its original timestamp or treat it as live. */
export async function readPublishedCatalog(signal?:AbortSignal):Promise<CatalogSnapshot>{
  const snapshot=parsePublishedCatalog(await getJsonFrom(PUBLISHED_CATALOG_PATH,signal));
  if(signal?.aborted)throw Error('已取消同步');
  const previous=readCatalogCache();
  if(previous&&previous.fetchedAt>=snapshot.fetchedAt)return previous;
  cache(snapshot);return snapshot;
}
export async function syncOnlineCatalog(signal?:AbortSignal):Promise<CatalogSnapshot>{
  const fonts=parseCatalog(await getJson('fonts',signal));
  if(signal?.aborted)throw Error('已取消同步');
  const snapshot={fetchedAt:Date.now(),fonts};cache(snapshot);return snapshot;
}
export async function fetchOnlineVersions(id:string,signal?:AbortSignal):Promise<PackageVersions>{
  if(id.length>100||!ID.test(id))throw Error('無效字體 ID');
  return parseVersions(await getJson('version/'+id,signal));
}
