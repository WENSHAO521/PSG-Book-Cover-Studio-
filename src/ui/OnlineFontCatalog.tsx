import {useEffect,useMemo,useState} from 'react';
import {FONT_LIBRARY,FONT_SCRIPTS,type FontScript} from '../core/fontLibrary';
import {fetchOnlineVersions,filterOnlineFonts,isCatalogFresh,onlineScripts,readCatalogCache,readPublishedCatalog,syncOnlineCatalog,type OnlineFont,type PackageVersions} from '../core/onlineFontCatalog';

import { OnlineFontProof } from './OnlineFontProof';
import { OnlineFontPackages } from './OnlineFontPackages';

const EXCLUDED=new Set(FONT_LIBRARY.map(f=>f.id));
const FAMILIES=new Set(FONT_LIBRARY.flatMap(f=>[f.family,f.family.replace(/ Variable$/,'')]).map(s=>s.normalize('NFKC').trim().toLowerCase()));
const PAGE_SIZE=36;
const CATEGORY_NAMES:Record<string,string>={'serif':'襯線','sans-serif':'無襯線','display':'展示','handwriting':'手寫','monospace':'等寬'};
export function OnlineFontCatalog({target,onBack}:{target?:FontScript;onBack:()=>void}){
  const [snapshot,setSnapshot]=useState(()=>readCatalogCache());
  const [request,setRequest]=useState(()=>!isCatalogFresh(readCatalogCache())?1:0);
  const [busy,setBusy]=useState(false);
  const [error,setError]=useState('');
  const [text,setText]=useState('');
  const [script,setScript]=useState<FontScript|'all'>('all');
  const [category,setCategory]=useState('all');
  const [page,setPage]=useState(1);
  const [selected,setSelected]=useState<OnlineFont|null>(null);
  useEffect(()=>{
    if(!request)return;
    const c=new AbortController();
    setBusy(true);setError('');
    // StrictMode replays effects synchronously. Do not start network I/O for a discarded mount.
    void Promise.resolve().then(async()=>{
      if(c.signal.aborted)return;
      try{const s=await syncOnlineCatalog(c.signal);if(!c.signal.aborted)setSnapshot(s);}
      catch(e){
        if(c.signal.aborted)return;
        setError('無法同步 Fontsource 字體目錄，請檢查網路後重試。'+(e instanceof Error?' '+e.message:''));
        if(import.meta.env.PROD){
          try{
            const fallback=await readPublishedCatalog(c.signal);
            if(!c.signal.aborted)setSnapshot(current=>current&&current.fetchedAt>=fallback.fetchedAt?current:fallback);
          }catch{/* Keep the last valid local snapshot and the live error. */}
        }
      }
      finally{if(!c.signal.aborted)setBusy(false);}
    });
    return ()=>c.abort();
  },[request]);
  const results=useMemo(()=>filterOnlineFonts(snapshot?.fonts??[],{text,script,category,target,excluded:EXCLUDED,excludedFamilies:FAMILIES}),[snapshot,text,script,category,target]);
  const categories=useMemo(()=>[...new Set(snapshot?.fonts.map(f=>f.category)??[])].sort(),[snapshot]);
  const pages=Math.max(1,Math.ceil(results.length/PAGE_SIZE));
  const current=Math.min(page,pages);
  const active=selected&&results.find(f=>f.id===selected.id);
  return <>
    <div className="fl-filterbar fl-online-header">
      <div className="fl-online-toolbar"><strong>線上開源字體</strong><button type="button" className="btn btn-outline btn-sm" disabled={busy} onClick={()=>setRequest(n=>n+1)}>{busy?'同步中…':'同步字體目錄'}</button></div>
      <p className="field-hint">Fontsource 官方目錄 · 只同步公共字體資料，不傳送書稿或預覽文字。未驗證字體不可套用。</p>
      <div className="fl-filters">
        <input type="search" className="input" aria-label="搜尋線上字體" placeholder="搜尋名稱或文字子集" value={text} onChange={e=>{setText(e.target.value);setPage(1)}}/>
        <select className="input" aria-label="線上字體文字" value={script} onChange={e=>{setScript(e.target.value as FontScript|'all');setPage(1)}}><option value="all">所有文字</option>{FONT_SCRIPTS.map(s=><option key={s.id} value={s.id}>{s.name}</option>)}</select>
        <select className="input" aria-label="線上字體分類" value={category} onChange={e=>{setCategory(e.target.value);setPage(1)}}><option value="all">所有分類</option>{categories.map(c=><option key={c} value={c}>{CATEGORY_NAMES[c]??c}</option>)}</select>
      </div>
      <div className="fl-results-bar" role="status">{snapshot?results.length+' 款未登錄字體 · 目錄更新 '+new Date(snapshot.fetchedAt).toLocaleDateString():'尚未取得目錄'}{busy?' · 同步中':''}{snapshot?.source==='published'?' · 隨站目錄快照（非即時）':error&&snapshot?' · 使用本機快取':''}</div>
    </div>
    <div className="fl-results">
      {error&&<p className="dialog-alert" role="alert">{error}{snapshot?' 仍可瀏覽既有目錄；套件版本須另行查詢。':''}</p>}
      {active&&<OnlineDetails key={active.id} font={active} onClose={()=>setSelected(null)}/>}
      <div className="fl-online-list">
        {results.slice((current-1)*PAGE_SIZE,current*PAGE_SIZE).map(font=><button key={font.id} className="fl-online-card" type="button" aria-pressed={active?.id===font.id} onClick={()=>setSelected(font)}>
          <span className="fl-online-card-name">{font.family}<small>{font.id}</small></span>
          <span className="fl-meta">{CATEGORY_NAMES[font.category]??font.category} · {font.variable?'可變字體':font.weights.join('／')} · {onlineScripts(font).map(s=>FONT_SCRIPTS.find(x=>x.id===s)?.name??s).join('、')}</span>
          <span className="field-hint">待授權及資源驗證</span>
        </button>)}
        {!results.length&&!busy&&<div className="fl-empty"><strong>{snapshot?'沒有符合條件的線上字體':'線上目錄尚未就緒'}</strong><button type="button" className="btn btn-outline btn-sm" onClick={snapshot?()=>{setText('');setScript('all');setCategory('all');setPage(1)}:onBack}>{snapshot?'清除篩選':'返回本機字體'}</button></div>}
      </div>
      {pages>1&&<div className="fl-online-pagination"><button type="button" className="btn btn-outline btn-sm" disabled={current===1} onClick={()=>setPage(current-1)}>上一頁</button><span className="num">{current} / {pages}</span><button type="button" className="btn btn-outline btn-sm" disabled={current===pages} onClick={()=>setPage(current+1)}>下一頁</button></div>}
    </div>
  </>;
}
function OnlineDetails({font,onClose}:{font:OnlineFont;onClose:()=>void}){
  const [versions,setVersions]=useState<PackageVersions|null>(null);
  const [error,setError]=useState(false);
  const [retry,setRetry]=useState(0);
  useEffect(()=>{
    const c=new AbortController();setError(false);setVersions(null);
    void Promise.resolve().then(async()=>{
      if(c.signal.aborted)return;
      try{const v=await fetchOnlineVersions(font.id,c.signal);if(!c.signal.aborted)setVersions(v);}
      catch{if(!c.signal.aborted)setError(true);}
    });
    return ()=>c.abort();
  },[font.id,retry]);
  return <section className="fl-online-details" aria-label="線上字體詳情">
    <div className="fl-online-toolbar"><strong>{font.family}</strong><button type="button" className="btn btn-quiet btn-sm" onClick={onClose}>關閉詳情</button></div>
    <dl className="fl-dl"><dt>目錄更新日期</dt><dd>{font.lastModified??'未提供'}</dd>{font.version&&<><dt>字體版本</dt><dd>{font.version}</dd></>}<dt>上游授權標記</dt><dd>{font.license??'未提供'}（待核查）</dd><dt>套件版本</dt><dd>{versions?[versions.staticVersion?'靜態 '+versions.staticVersion:null,versions.variableVersion?'可變 '+versions.variableVersion:null].filter(Boolean).join('／'):error?'未取得':'查詢中…'}</dd><dt>字重</dt><dd>{font.weights.join('、')}</dd><dt>樣式</dt><dd>{font.styles.join('、')}</dd><dt>文字子集</dt><dd>{font.subsets.join('、')}</dd><dt>授權及輸出</dt><dd>尚待核查</dd></dl>
    {error&&<button type="button" className="btn btn-outline btn-sm" onClick={()=>setRetry(n=>n+1)}>重試版本查詢</button>}
    <p className="field-hint">以上為上游登錄資料，不代表已取得字檔或驗證地區字形。可透過下方操作取得固定版本字檔試看。</p>
    {versions?.staticVersion&&<OnlineFontProof key={font.id+'@'+versions.staticVersion} font={font} version={versions.staticVersion}/>}
    {versions&&!versions.staticVersion&&<p className="field-hint">目前未取得靜態套件版本；可變字體試看將在後續支援。</p>}
    {versions&&<OnlineFontPackages key={font.id+'@'+(versions.staticVersion??'')+'/'+(versions.variableVersion??'')} font={font} versions={versions}/>}
    <a href={'https://fontsource.org/fonts/'+font.id} target="_blank" rel="noreferrer">查看 Fontsource 原始資料</a>
  </section>;
}
