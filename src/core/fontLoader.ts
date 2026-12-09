/**
 * 字體庫的按需載入：lazy 字體的樣式表（@font-face 宣告）只在第一次用到時插入，同一款只載入一次。
 *
 * 用到的時機：
 * - 封面、正文把字族放進堆疊時（cover/masters/kit.tsx 的 slotStack、interior/engine.ts 的 loadFonts）；
 * - 字體瀏覽器的預覽卡片捲進畫面時；
 * - 輸出圖片與 PDF 前（ui/snapshot.ts），掃描節點實際用到的字族，等樣式表與字檔都到齊才擷取。
 *
 * 樣式表插入後瀏覽器只會下載畫面上真正用到的字元所在的切片；切片下載完成觸發的 loadingdone
 * 由 kit.tsx 合併成一次重新量測，所以不會多出額外的重排。
 */
import { FONT_LIBRARY, libraryFont, libraryFontByFamily, type LibraryFont } from './fontLibrary';
import { REGISTRY_LOADERS } from './fontRegistry.generated';
import { isOnlineFontId, onlineIdFromFamily } from './onlineFontIdentity';
import type {FontLease} from './onlineFontRuntime';
import {matchesOnlinePin,type OnlineFontPin} from './onlineFontReference';

type Loader = () => Promise<unknown>;

// Vite 把每個樣式表各自打包成一個 CSS 檔，import() 時才插入 <link>
const LOADERS: Record<string, Loader> = {
  'chiron-sung-hk': () => import('../fonts/library/chiron-sung-hk.css'),
  'chiron-hei-hk': () => import('../fonts/library/chiron-hei-hk.css'),
  'plex-sans-kr': () => import('../fonts/library/plex-sans-kr.css'),
  literata: () => import('../fonts/library/literata.css'),
  'crimson-pro': () => import('../fonts/library/crimson-pro.css'),
  amiri: () => import('../fonts/library/amiri.css'),
  iming: () => import('../fonts/chuanming/chuanming.css'),
  ...REGISTRY_LOADERS,
};

/** lazy 字體都有載入器（測試用）。 */
export const lazyIdsWithoutLoader = () => FONT_LIBRARY.filter((f) => f.load === 'lazy' && !LOADERS[f.id]).map((f) => f.id);

const started = new Map<string, Promise<void>>();
// Explicit runtime reference; kept for the document lifetime. No network fallback.
const onlineLeases=new Map<string,FontLease>();
const pending = new Set<Promise<void>>();
let onlineEpoch=0;
const onlineVersions=new Map<string,number>();
const onlineListeners=new Set<()=>void>();
export const onlineFontsVersion=()=>onlineEpoch;
export const onOnlineFonts=(listener:()=>void)=>{onlineListeners.add(listener);return ()=>{onlineListeners.delete(listener);};};
export const onlineFontVersion=(id:string)=>onlineVersions.get(id)??0;
export function notifyOnlineFontAvailable(id:string):void{
  if(!isOnlineFontId(id))return;
  onlineVersions.set(id,++onlineEpoch);
  for(const listener of onlineListeners)listener();
}

/** 樣式表是否已插入（或正在插入）。 */
export const isFontRequested = (id: string) => started.has(id);

/** 載入一款字體的樣式表。eager 字體（fonts.css）直接完成。 */
export function ensureFont(id: string): Promise<void> {
  const online=isOnlineFontId(id);
  const def = libraryFont(id);
  if (!online&&(!def || def.load !== 'lazy')) return Promise.resolve();
  let p = started.get(id);
  if (!p) {
    const loader = online?()=>import('./onlineFontRuntime').then(m=>m.acquireOnlineFont(id)).then(lease=>{if(onlineLeases.has(id)){lease.release();return;}onlineLeases.set(id,lease);notifyOnlineFontAvailable(id);}):LOADERS[id];
    p = (loader ? loader() : Promise.resolve()).then(() => undefined, () => { started.delete(id); });
    started.set(id, p);
    pending.add(p);
    void p.finally(() => pending.delete(p!));
  }
  return p;
}

/** Explicit recovery must retain a verified runtime lease before reporting success.
 * Unlike ensureFont, failures propagate to the recovery UI. */
export async function retainRestoredOnlineFont(id:string,pin:OnlineFontPin,signal:AbortSignal):Promise<void>{
  const alive=()=>{if(signal.aborted)throw Error('已取消字體恢復');};
  alive();
  await started.get(id);
  alive();
  const retained=onlineLeases.get(id);
  if(retained){
    if(!matchesOnlinePin(id,pin,retained.admission))throw Error('已載入字體與書稿指紋不符');
    return;
  }
  // Do not tie a document-lifetime lease to the temporary dialog's signal.
  const {acquireOnlineFont}=await import('./onlineFontRuntime');
  alive();
  const lease=await acquireOnlineFont(id);
  let keep=false;
  try{
    alive();
    if(!matchesOnlinePin(id,pin,lease.admission))throw Error('恢復資源與書稿不一致');
    const concurrent=onlineLeases.get(id);
    if(concurrent){
      if(!matchesOnlinePin(id,pin,concurrent.admission))throw Error('已載入字體與書稿指紋不符');
      return;
    }
    onlineLeases.set(id,lease);
    keep=true;
    started.set(id,Promise.resolve());
    notifyOnlineFontAvailable(id);
  }finally{if(!keep)lease.release();}
}

/** 依 CSS 字族名稱載入（含「QJ Latin <字族>」這種西文限定版）。 */
export function ensureFamilies(families: Iterable<string>): Promise<void> {
  const jobs: Promise<void>[] = [];
  for (const raw of families) {
    const fam = raw.trim().replace(/^["']|["']$/g, '').replace(/^QJ Latin /, '');
    const online=onlineIdFromFamily(fam);
    if(online){jobs.push(ensureFont(online));continue;}
    const def: LibraryFont | undefined = libraryFontByFamily(fam);
    if (def?.load === 'lazy') jobs.push(ensureFont(def.id));
  }
  return Promise.all(jobs).then(() => undefined);
}

/** 從一段 CSS font-family 字串找出 lazy 字體並載入。 */
export const ensureStack = (stack: string) => ensureFamilies(stack.split(','));

/** 等目前所有正在載入的樣式表完成（輸出前用）。 */
export async function settleFontLoads(): Promise<void> {
  while (pending.size) await Promise.all([...pending]);
}
