import {readStagedArchive} from './onlineFontArchive';
import type {PackageManifest} from './onlineFontUnpack';
export async function inspectStagedPackage(key:string,signal:AbortSignal):Promise<PackageManifest>{
  const entry=await readStagedArchive(key);
  if(signal.aborted)throw Error('已取消核查');
  if(!entry)throw Error('待安裝套件不存在');
  return new Promise((resolve,reject)=>{
    let worker:Worker;
    try{worker=new Worker(new URL('./onlineFontUnpack.worker.ts',import.meta.url),{type:'module'});}
    catch{reject(Error('無法啟動解包 Worker'));return;}
    const finish=(manifest?:PackageManifest,error?:string)=>{
      clearTimeout(timer);signal.removeEventListener('abort',abort);worker.terminate();
      if(manifest)resolve(manifest);else reject(Error(error??'解包核查失敗'));
    };
    const abort=()=>finish(undefined,'已取消核查');
    const timer=setTimeout(()=>finish(undefined,'解包核查逾時'),60_000);
    signal.addEventListener('abort',abort,{once:true});
    worker.onmessage=(e:MessageEvent<{manifest?:PackageManifest;error?:string}>)=>finish(e.data.manifest,e.data.error);
    worker.onerror=()=>finish(undefined,'解包 Worker 失敗');
    if(signal.aborted){abort();return;}
    try{worker.postMessage(entry,[entry.archive]);}catch{finish(undefined,'無法傳送套件');}
  });
}
