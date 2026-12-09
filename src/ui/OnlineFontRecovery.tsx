import {useEffect,useRef,useState} from 'react';
import {restoreOnlineReference} from '../core/onlineFontRestore';
import {onlinePackageKey} from '../core/onlineFontIdentity';
import type {OnlineFontPin} from '../core/onlineFontReference';
export function OnlineFontRecovery({id,pin}:{id:string;pin?:OnlineFontPin}){
  const [state,setState]=useState<'idle'|'busy'|'ready'|'error'>('idle');
  const [message,setMessage]=useState('');
  const [received,setReceived]=useState(0);
  const job=useRef<AbortController|null>(null);
  useEffect(()=>()=>{job.current?.abort();},[]);
  const restore=async()=>{
    if(!pin||job.current)return;
    const c=new AbortController();job.current=c;setState('busy');setReceived(0);setMessage('');
    try{
      await restoreOnlineReference(id,pin,c.signal,n=>{if(!c.signal.aborted)setReceived(n);});
      if(!c.signal.aborted)setState('ready');
    }catch(e){if(!c.signal.aborted){setState('error');setMessage(e instanceof Error?e.message:'無法恢復固定版本字體');}}
    finally{
      if(job.current===c)job.current=null;
    }
  };
  return <div className="fl-online-proof">
    <p className="field-hint">書稿保留：{onlinePackageKey(id)??id}。正式出版驗收尚未完成。</p>
    {!pin?<p role="alert" className="field-hint fl-miss">缺少原始套件指紋，不能自動恢復或猜測版本；請重新選擇字體。</p>:<>
      <div className="fl-online-toolbar"><button type="button" className="btn btn-outline btn-sm" disabled={state==='busy'} onClick={()=>void restore()}>{state==='ready'?'重新核對固定版本':'恢復書稿指定版本'}</button>{state==='busy'&&<button type="button" className="btn btn-quiet btn-sm" onClick={()=>{job.current?.abort();job.current=null;setState('idle');}}>取消</button>}</div>
      {state==='busy'&&<p role="status" className="field-hint">核查固定版本…{received>0?' '+Math.ceil(received/1024)+' KiB':''}</p>}
      {state==='ready'&&<p role="status" className="field-hint">本機資源與書稿指紋一致；尚未開放正式輸出。</p>}
      {state==='error'&&<p role="alert" className="field-hint fl-miss">{message}</p>}
    </>}
  </div>;
}
