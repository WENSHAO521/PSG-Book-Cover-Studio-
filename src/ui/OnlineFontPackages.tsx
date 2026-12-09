import {useEffect,useRef,useState} from 'react';
import type {OnlineFont,PackageVersions} from '../core/onlineFontCatalog';
import {archivePaths,listStagedArchives,removeStagedArchive,stageOnlineArchive,type ArchiveSummary,type PackageKind} from '../core/onlineFontArchive';

export function OnlineFontPackages({font,versions}:{font:OnlineFont;versions:PackageVersions}){
  const [kind,setKind]=useState<PackageKind>(versions.variableVersion?'variable':'static');
  const [entries,setEntries]=useState<ArchiveSummary[]>([]);
  const [busy,setBusy]=useState(false);
  const [received,setReceived]=useState(0);
  const [error,setError]=useState('');
  const [ready,setReady]=useState(false);
  const controller=useRef<AbortController|null>(null);
  const mounted=useRef(false);
  const version=kind==='variable'?versions.variableVersion:versions.staticVersion;
  const key=version?archivePaths({id:font.id,kind,version}).key:null;
  const refresh=async()=>{
    try{const result=await listStagedArchives();if(mounted.current){setEntries(result);setReady(true);}}
    catch{if(mounted.current){setReady(false);setError('無法讀取待安裝套件儲存區。');}}
  };
  useEffect(()=>{
    mounted.current=true;void refresh();
    return ()=>{mounted.current=false;controller.current?.abort();};
  },[]);
  const acquire=async()=>{
    if(!version||controller.current)return;
    const c=new AbortController();controller.current=c;setBusy(true);setError('');setReceived(0);
    try{
      await stageOnlineArchive({id:font.id,kind,version},c.signal,n=>{if(mounted.current&&!c.signal.aborted)setReceived(n);});
      if(mounted.current)await refresh();
    }catch(e){if(mounted.current&&!c.signal.aborted)setError(e instanceof Error?e.message:'無法取得套件');}
    finally{if(controller.current===c)controller.current=null;if(mounted.current)setBusy(false);}
  };
  const remove=async(id:string)=>{
    if(controller.current||busy)return;
    setBusy(true);setError('');
    try{await removeStagedArchive(id);await refresh();}
    catch(e){if(mounted.current)setError(e instanceof Error?e.message:'無法移除套件');}
    finally{if(mounted.current)setBusy(false);}
  };
  const staged=entries.find(e=>e.key===key);
  return <section className="fl-online-proof" aria-label="固定版本套件">
    <strong>固定版本套件</strong>
    <p className="field-hint">保存完整 npm 套件並核對 SHA-512；不是正式安裝，不會寫入書稿或執行套件腳本。</p>
    <label className="field"><span className="field-label">套件類型及版本</span><select className="input" value={kind} disabled={busy} onChange={e=>setKind(e.target.value==='variable'?'variable':'static')}>
      {versions.staticVersion&&<option value="static">靜態 {versions.staticVersion}</option>}
      {versions.variableVersion&&<option value="variable">可變 {versions.variableVersion}</option>}
    </select></label>
    <div className="fl-online-toolbar">
      <button type="button" className="btn btn-outline btn-sm" disabled={!version||busy||!ready||!!staged} onClick={()=>void acquire()}>{busy?'處理中…':staged?'套件已保存':'取得並校驗完整套件'}</button>
      {busy&&controller.current&&<button type="button" className="btn btn-quiet btn-sm" onClick={()=>controller.current?.abort()}>取消下載</button>}
    </div>
    {busy&&received>0&&<p role="status" className="field-hint">已接收 {Math.ceil(received/1024)} KiB</p>}
    {error&&<p role="alert" className="dialog-alert">{error}</p>}
    {staged&&<p className="field-hint">本機已有固定版本套件（{Math.ceil(staged.bytes/1024)} KiB）；尚待解包、字檔與出版准入檢查。</p>}
    <details className="fold"><summary className="fold-title">待安裝資源（{entries.length}）</summary><div className="fold-body">
      <p className="field-hint">此區獨立於試看快取，不會自動淘汰。最多 24 套／128 MB；可明確移除不再使用的套件。</p>
      {entries.map(e=><div key={e.key} className="fl-online-toolbar"><span className="field-hint">{e.name}@{e.version} · {Math.ceil(e.bytes/1024)} KiB</span><button type="button" className="btn btn-quiet btn-sm" disabled={busy} aria-label={'移除 '+e.key} onClick={()=>void remove(e.key)}>移除</button></div>)}
      {!entries.length&&<p className="field-hint">尚未保存套件。</p>}
    </div></details>
  </section>;
}
