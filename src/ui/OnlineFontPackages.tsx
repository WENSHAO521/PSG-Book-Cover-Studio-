import {useEffect,useRef,useState} from 'react';
import type {OnlineFont,PackageVersions} from '../core/onlineFontCatalog';
import {inspectStagedPackage,admitStagedPackage} from '../core/onlineFontPackageInspect';
import type {PackageManifest} from '../core/onlineFontUnpack';
import {PinnedFontProof} from './PinnedOnlineFonts';
import {archivePaths,listStagedArchives,removeStagedArchive,stageOnlineArchive,type ArchiveSummary,type PackageKind} from '../core/onlineFontArchive';

export function OnlineFontPackages({font,versions}:{font:OnlineFont;versions:PackageVersions}){
  const [kind,setKind]=useState<PackageKind>(versions.variableVersion?'variable':'static');
  const [entries,setEntries]=useState<ArchiveSummary[]>([]);
  const [busy,setBusy]=useState(false);
  const [received,setReceived]=useState(0);
  const [manifest,setManifest]=useState<PackageManifest|null>(null);
  const [previewId,setPreviewId]=useState<string|null>(null);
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
  const inspect=async()=>{
    if(!key||controller.current||busy)return;
    const c=new AbortController();controller.current=c;setBusy(true);setError('');setManifest(null);setReceived(0);
    try{const result=await inspectStagedPackage(key,c.signal);if(mounted.current&&!c.signal.aborted)setManifest(result);}
    catch(e){if(mounted.current&&!c.signal.aborted)setError(e instanceof Error?e.message:'套件核查失敗');}
    finally{if(controller.current===c)controller.current=null;if(mounted.current)setBusy(false);}
  };
  const admit=async()=>{
    if(!key||controller.current||busy)return;
    const c=new AbortController();controller.current=c;setBusy(true);setError('');setReceived(0);
    try{const result=await admitStagedPackage(key,c.signal);if(mounted.current&&!c.signal.aborted){setManifest(result.manifest);await refresh();}}
    catch(e){if(mounted.current&&!c.signal.aborted)setError(e instanceof Error?e.message:'固定資源核查失敗');}
    finally{if(controller.current===c)controller.current=null;if(mounted.current)setBusy(false);}
  };
  const remove=async(id:string)=>{
    if(controller.current||busy)return;
    setBusy(true);setError('');
    try{await removeStagedArchive(id);setManifest(m=>m?.key===id?null:m);await refresh();}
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
      {staged?<span className="field-hint" role="status">{staged.admission?'已固定本機資源':'套件已保存'}</span>:<button type="button" className="btn btn-outline btn-sm" disabled={!version||busy||!ready} onClick={()=>void acquire()}>{busy?'處理中…':'取得並校驗完整套件'}</button>}
      {busy&&controller.current&&<button type="button" className="btn btn-quiet btn-sm" onClick={()=>controller.current?.abort()}>取消處理</button>}
    </div>
    {busy&&received>0&&<p role="status" className="field-hint">已接收 {Math.ceil(received/1024)} KiB</p>}
    {error&&<p role="alert" className="dialog-alert">{error}</p>}
    {staged&&<><p className="field-hint">本機已有固定版本套件（{Math.ceil(staged.bytes/1024)} KiB）。</p><button type="button" className="btn btn-outline btn-sm" disabled={busy} onClick={()=>void inspect()}>解包並核查資源</button></>}
    {staged&&manifest?.key===key&&<section aria-label="套件資源清單"><dl className="fl-dl"><dt>字族</dt><dd>{manifest.family}</dd><dt>授權</dt><dd>OFL 1.1 原文已核查</dd><dt>字重／樣式</dt><dd>{manifest.weights.join('、')}／{manifest.styles.join('、')}</dd><dt>字體宣告</dt><dd>{manifest.faces.length}</dd><dt>WOFF2 資源</dt><dd>{manifest.assets.length} 片 · {Math.ceil(manifest.bytes/1024)} KiB</dd></dl><p className="field-hint">資源清單已建立；正式套用仍待書稿與出版輸出驗收。</p></section>}
    {staged&&!staged.admission&&<button type="button" className="btn btn-outline btn-sm" disabled={busy} onClick={()=>void admit()}>逐檔核查並固定本機資源</button>}
    {staged?.admission&&<><p className="field-hint">已固定本機資源 · {staged.admission.assetCount} 個字檔 · {staged.admission.id}。可從「已固定的線上字體」試用於支援的書稿欄位；正式輸出仍暫停。</p><button type="button" className="btn btn-outline btn-sm" disabled={busy} onClick={()=>setPreviewId(v=>v===staged.admission?.id?null:staged.admission?.id??null)}>{previewId===staged.admission.id?'關閉本機試看':'本機完整字族試看'}</button>{previewId===staged.admission.id&&<PinnedFontProof key={previewId} id={previewId} sample={font.family}/>}</>}
    <details className="fold"><summary className="fold-title">待安裝資源（{entries.length}）</summary><div className="fold-body">
      <p className="field-hint">此區獨立於試看快取，不會自動淘汰。最多 24 套／128 MB；可明確移除尚未固定的套件，已固定資源受保護。</p>
      {entries.map(e=><div key={e.key} className="fl-online-toolbar"><span className="field-hint">{e.name}@{e.version} · {Math.ceil(e.bytes/1024)} KiB</span>{e.admission?<span className="field-hint">已固定</span>:<button type="button" className="btn btn-quiet btn-sm" disabled={busy} aria-label={'移除 '+e.key} onClick={()=>void remove(e.key)}>移除</button>}</div>)}
      {!entries.length&&<p className="field-hint">尚未保存套件。</p>}
    </div></details>
  </section>;
}
