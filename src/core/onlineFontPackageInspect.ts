import {readStagedArchive,persistAdmittedArchive} from './onlineFontArchive';
import type {PackageManifest} from './onlineFontUnpack';
import type {AdmissionRecord} from './onlineFontAdmission';
import {matchesOnlinePin,type OnlineFontPin} from './onlineFontReference';
import {installedFontId} from './onlineFontIdentity';
import type {MaterializedAsset,MaterializedFont} from './onlineFontMaterialized';
interface WorkerResult {manifest:PackageManifest;admission?:AdmissionRecord;assets?:MaterializedAsset[]}
async function runInspection(key:string,signal:AbortSignal,admit:boolean,materialize=false):Promise<WorkerResult>{
  const entry=await readStagedArchive(key);
  if(signal.aborted)throw Error('已取消核查');
  if(!entry)throw Error('本機固定版本套件不存在');
  if(materialize&&!entry.admission)throw Error('字體資源尚未通過逐檔核查');
  return new Promise((resolve,reject)=>{
    let worker:Worker;
    try{worker=new Worker(new URL('./onlineFontUnpack.worker.ts',import.meta.url),{type:'module'});}
    catch{reject(Error('無法啟動解包 Worker'));return;}
    const finish=(result?:WorkerResult,error?:string)=>{
      clearTimeout(timer);signal.removeEventListener('abort',abort);worker.terminate();
      if(result)resolve(result);else reject(Error(error??'解包核查失敗'));
    };
    const abort=()=>finish(undefined,'已取消核查');
    const timer=setTimeout(()=>finish(undefined,'解包核查逾時'),admit?180_000:60_000);
    signal.addEventListener('abort',abort,{once:true});
    worker.onmessage=(e:MessageEvent<{manifest?:PackageManifest;admission?:AdmissionRecord;assets?:MaterializedAsset[];error?:string}>)=>{
      const {manifest,admission,assets,error}=e.data;
      if(manifest&&(!admit||admission)&&(!materialize||(admission&&assets)))finish({manifest,admission,assets});
      else finish(undefined,error);
    };
    worker.onerror=()=>finish(undefined,'解包 Worker 失敗');
    if(signal.aborted){abort();return;}
    try{worker.postMessage({entry,admit,materialize},[entry.archive]);}catch{finish(undefined,'無法傳送套件');}
  });
}
export async function inspectStagedPackage(key:string,signal:AbortSignal):Promise<PackageManifest>{
  return (await runInspection(key,signal,false)).manifest;
}
export async function admitStagedPackage(key:string,signal:AbortSignal,expected?:OnlineFontPin):Promise<WorkerResult>{
  const result=await runInspection(key,signal,true);
  if(signal.aborted)throw Error('已取消核查');
  if(!result.admission)throw Error('缺少字體准入結果');
  if(expected&&!matchesOnlinePin(installedFontId(key),expected,result.admission))throw Error('套件資源清單與書稿固定指紋不一致');
  await persistAdmittedArchive(key,result.admission);
  return result;
}

/** No network; worker re-derives manifest and checks the persisted pin. */
export async function materializePinnedPackage(key:string,signal:AbortSignal):Promise<MaterializedFont>{
  const result=await runInspection(key,signal,false,true);
  if(signal.aborted||!result.admission||!result.assets)throw Error('固定字體還原失敗');
  return {manifest:result.manifest,admission:result.admission,assets:result.assets};
}
