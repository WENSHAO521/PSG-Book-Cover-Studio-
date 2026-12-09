import {readStagedArchive,persistAdmittedArchive} from './onlineFontArchive';
import type {PackageManifest} from './onlineFontUnpack';
import type {AdmissionRecord} from './onlineFontAdmission';
interface WorkerResult {manifest:PackageManifest;admission?:AdmissionRecord}
async function runInspection(key:string,signal:AbortSignal,admit:boolean):Promise<WorkerResult>{
  const entry=await readStagedArchive(key);
  if(signal.aborted)throw Error('已取消核查');
  if(!entry)throw Error('待安裝套件不存在');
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
    worker.onmessage=(e:MessageEvent<{manifest?:PackageManifest;admission?:AdmissionRecord;error?:string}>)=>{
      const {manifest,admission,error}=e.data;
      if(manifest&&(!admit||admission))finish({manifest,admission});
      else finish(undefined,error);
    };
    worker.onerror=()=>finish(undefined,'解包 Worker 失敗');
    if(signal.aborted){abort();return;}
    try{worker.postMessage({entry,admit},[entry.archive]);}catch{finish(undefined,'無法傳送套件');}
  });
}
export async function inspectStagedPackage(key:string,signal:AbortSignal):Promise<PackageManifest>{
  return (await runInspection(key,signal,false)).manifest;
}
export async function admitStagedPackage(key:string,signal:AbortSignal):Promise<WorkerResult>{
  const result=await runInspection(key,signal,true);
  if(signal.aborted)throw Error('已取消核查');
  if(!result.admission)throw Error('缺少字體准入結果');
  await persistAdmittedArchive(key,result.admission);
  return result;
}
