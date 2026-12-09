import {useEffect,useRef,useState} from 'react';
import {restoreOnlineReference} from '../core/onlineFontRestore';
import {onlinePackageKey} from '../core/onlineFontIdentity';
import {matchesOnlinePin,type OnlineFontPin} from '../core/onlineFontReference';
import {acquireOnlineFont} from '../core/onlineFontRuntime';
export function OnlineFontRecovery({id,pin}:{id:string;pin?:OnlineFontPin}){
  const [state,setState]=useState<'idle'|'checking'|'busy'|'ready'|'error'>('idle');
  const [message,setMessage]=useState('');
  const [received,setReceived]=useState(0);
  const job=useRef<AbortController|null>(null);
  useEffect(()=>()=>{job.current?.abort();},[]);
  const integrity=pin?.integrity,manifestSha256=pin?.manifestSha256;
  useEffect(()=>{
    if(!integrity||!manifestSha256)return;
    const c=new AbortController();setState('checking');setMessage('');
    const expected={integrity,manifestSha256};
    void acquireOnlineFont(id,c.signal).then(lease=>{
      try{
        if(c.signal.aborted)return;
        if(matchesOnlinePin(id,expected,lease.admission))setState('ready');
        else {setState('error');setMessage('本機資源與書稿指紋不符；預覽可能使用後備字體。');}
      }finally{lease.release();}
    },()=>{if(!c.signal.aborted){setState('error');setMessage('無法載入書稿指定字體；預覽可能使用後備字體，請恢復固定版本。');}});
    return ()=>c.abort();
  },[id,integrity,manifestSha256]);
  const restore=async()=>{
    if(!pin||job.current)return;
    const c=new AbortController();job.current=c;setState('busy');setReceived(0);setMessage('');
    try{
      await restoreOnlineReference(id,pin,c.signal,n=>{if(!c.signal.aborted)setReceived(n);});
      if(!c.signal.aborted){setState('ready');setMessage('已恢復並載入固定字體；封面與正文將重新量測，請核對預覽。');}
    }catch(e){if(!c.signal.aborted){setState('error');setMessage(e instanceof Error?e.message:'無法恢復固定版本字體');}}
    finally{
      if(job.current===c)job.current=null;
    }
  };
  return <div className="fl-online-proof fl-slot-recovery">
    <p className="field-hint"><strong>固定版本 · 僅預覽</strong> <span title={onlinePackageKey(id)??id}>{id.split(':')[3]}</span></p>
    {!pin?<p role="alert" className="field-hint fl-miss">缺少原始套件指紋，不能自動恢復或猜測版本；請重新選擇字體。</p>:<>
      <div className="fl-online-toolbar"><button type="button" className="btn btn-outline btn-sm" disabled={state==='busy'||state==='checking'} onClick={()=>void restore()}>{state==='ready'?'重新核對固定版本':'恢復書稿指定版本'}</button>{state==='busy'&&<button type="button" className="btn btn-quiet btn-sm" onClick={()=>{job.current?.abort();job.current=null;setState('idle');}}>取消</button>}</div>
      {state==='checking'&&<p role="status" className="field-hint">正在核對本機字體資源…</p>}
      {state==='busy'&&<p role="status" className="field-hint">核查固定版本…{received>0?' '+Math.ceil(received/1024)+' KiB':''}</p>}
      {state==='ready'&&<p role="status" className="field-hint">本機資源與書稿指紋一致。{message}</p>}
      {state==='error'&&<p role="alert" className="field-hint fl-miss">{message}</p>}
    </>}
  </div>;
}
