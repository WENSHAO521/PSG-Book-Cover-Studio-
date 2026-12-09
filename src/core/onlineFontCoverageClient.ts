import type {MaterializedFont} from './onlineFontMaterialized';
import type {CoverageRequest} from './onlineFontCoverage';
export function inspectEpubCoverage(source:MaterializedFont,request:CoverageRequest,signal:AbortSignal):Promise<Set<number>>{
  if(signal.aborted)return Promise.reject(Error('已取消 EPUB 字形核查'));
  return new Promise((resolve,reject)=>{
    let worker:Worker;
    try{worker=new Worker(new URL('./onlineFontCoverage.worker.ts',import.meta.url),{type:'module'});}catch{reject(Error('無法啟動 EPUB 字形核查'));return;}
    const finish=(codes?:number[],error?:string)=>{
      clearTimeout(timer);signal.removeEventListener('abort',abort);worker.terminate();
      if(codes)resolve(new Set(codes));else reject(Error(error??'EPUB 字形核查失敗'));
    };
    const abort=()=>finish(undefined,'已取消 EPUB 字形核查');
    const timer=setTimeout(()=>finish(undefined,'EPUB 字形核查逾時'),60000);
    signal.addEventListener('abort',abort,{once:true});
    worker.onmessage=(e:MessageEvent<{codes?:number[];error?:string}>)=>finish(e.data.codes,e.data.error);
    worker.onerror=()=>finish(undefined,'EPUB 字形核查 Worker 失敗');
    if(signal.aborted){abort();return;}
    // Clone rather than transfer: these exact original bytes are still needed for packaging.
    try{worker.postMessage({source,request});}catch{finish(undefined,'無法傳送 EPUB 字體資源');}
  });
}
