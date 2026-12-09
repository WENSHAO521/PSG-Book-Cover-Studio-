import {stageOnlineArchive,readStagedArchive} from './onlineFontArchive';
import {admitStagedPackage,materializePinnedPackage} from './onlineFontPackageInspect';
import {matchesOnlinePin,parseOnlineFontPin,specFromOnlineId,type OnlineFontPin} from './onlineFontReference';
import {onlinePackageKey} from './onlineFontIdentity';
import {notifyOnlineFontAvailable} from './fontLoader';
/** User-initiated recovery only; never consult latest or substitute another font. */
export async function restoreOnlineReference(id:string,pin:OnlineFontPin,signal:AbortSignal,onProgress?:(bytes:number)=>void):Promise<void>{
  const key=onlinePackageKey(id);
  if(!key||!parseOnlineFontPin(pin))throw Error('缺少有效的書稿字體固定指紋');
  const alive=()=>{if(signal.aborted)throw Error('已取消字體恢復');};
  alive();
  const saved=await stageOnlineArchive(specFromOnlineId(id),signal,onProgress,pin.integrity);
  alive();
  if(saved.admission&&!matchesOnlinePin(id,pin,saved.admission))throw Error('本機固定版本與書稿不一致');
  if(!saved.admission)await admitStagedPackage(key,signal,pin);
  alive();
  const stored=await readStagedArchive(key);
  if(!matchesOnlinePin(id,pin,stored?.admission))throw Error('字體固定版本恢復失敗');
  const restored=await materializePinnedPackage(key,signal);
  alive();
  if(!matchesOnlinePin(id,pin,restored.admission))throw Error('恢復資源與書稿不一致');
  notifyOnlineFontAvailable(id);
}
