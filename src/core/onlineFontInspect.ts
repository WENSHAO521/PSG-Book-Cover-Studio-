/** Bounded worker for remote WOFF2 inspection; never run remote parsing on UI thread. */
export function inspectOnlineSlice(bytes:ArrayBuffer,codes:number[],signal:AbortSignal):Promise<void>{
  if(signal.aborted)return Promise.reject(Error('已取消試看'));
  return new Promise((resolve,reject)=>{
    let worker:Worker;
    try{worker=new Worker(new URL('./onlineFontInspect.worker.ts',import.meta.url),{type:'module'});}
    catch{reject(Error('無法啟動字形驗證'));return;}
    const finish=(error?:string)=>{
      clearTimeout(timer);signal.removeEventListener('abort',abort);worker.terminate();
      if(error)reject(Error(error));else resolve();
    };
    const abort=()=>finish('已取消試看');
    const timer=setTimeout(()=>finish('字形驗證逾時'),8000);
    signal.addEventListener('abort',abort,{once:true});
    worker.onmessage=(e:MessageEvent<{ok:boolean;error?:string}>)=>finish(e.data?.ok===true?undefined:e.data?.error??'字形驗證失敗');
    worker.onerror=()=>finish('字形驗證失敗');
    if(signal.aborted){abort();return;}
    const copy=bytes.slice(0);
    try{worker.postMessage({bytes:copy,codes},[copy]);}catch{finish('無法傳送字形驗證資源');}
  });
}
