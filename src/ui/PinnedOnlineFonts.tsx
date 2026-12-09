import {useEffect,useLayoutEffect,useState} from 'react';
import {unquote} from '../core/fonts';
import {listStagedArchives,type ArchiveSummary} from '../core/onlineFontArchive';
import {acquireOnlineFont,type FontLease} from '../core/onlineFontRuntime';
import {matchesOnlinePin} from '../core/onlineFontReference';
import type {SlotFont} from '../core/fontLibrary';
import {pinnedFaceGroup,type FaceGroup} from '../interior/fontFaces';

export interface PinnedFontSelection {slot:SlotFont;group:FaceGroup;label:string}
export function PinnedFontProof({id,sample,onSelectionChange,group,familyOnly=false}:{id:string;sample:string;onSelectionChange?:(selection:PinnedFontSelection|null)=>void;group?:FaceGroup;familyOnly?:boolean}){
  const [lease,setLease]=useState<FontLease|null>(null);
  const [error,setError]=useState('');
  const [weight,setWeight]=useState<number|null>(null);
  const [style,setStyle]=useState<'normal'|'italic'>('normal');
  const [status,setStatus]=useState<'loading'|'ready'|'error'>('loading');
  const [retry,setRetry]=useState(0);
  const [proofKey,setProofKey]=useState('');
  const text=Array.from(sample||'The Art of the Book').slice(0,128).join('');
  const family=onSelectionChange?lease?.bookFamily:lease?.family;
  const currentKey=JSON.stringify([family,weight,style,text,retry]);
  useEffect(()=>{
    const c=new AbortController();let active:FontLease|undefined;
    setLease(null);setError('');setStatus('loading');setWeight(null);setStyle('normal');setProofKey('');
    void acquireOnlineFont(id,c.signal).then(l=>{
      if(c.signal.aborted){l.release();return;}
      active=l;setLease(l);setStyle(l.manifest.styles.includes('normal')?'normal':'italic');setWeight(l.manifest.weights.reduce((a,b)=>Math.abs(b-400)<Math.abs(a-400)?b:a, l.manifest.weights[0]??400));
    },e=>{if(!c.signal.aborted){setError(e instanceof Error?e.message:'無法還原本機字體');setStatus('error');}});
    return ()=>{c.abort();active?.release();};
  },[id,retry]);
  useEffect(()=>{
    if(!lease||!family||weight===null)return;
    if(!document.fonts?.load){setStatus('error');setError('瀏覽器不支援字體載入核查');return;}
    let live=true;setStatus('loading');setError('');
    void document.fonts.load(style+' '+weight+' 32px "' +family+'"',text).then(faces=>{
      if(!live)return;
      if(!faces.length||faces.some(f=>{const [lo,hi=lo]=f.weight.trim().split(/\s+/).map(w=>w==='normal'?400:w==='bold'?700:Number(w));return f.status!=='loaded'||unquote(f.family)!==family||f.style!==style||weight<lo!||weight>hi!||!Number.isFinite(lo)||!Number.isFinite(hi);})){setStatus('error');setError('本次文字未能載入本機字檔');}
      else {setProofKey(currentKey);setStatus('ready');}
    },()=>{if(live){setStatus('error');setError('本機字體載入失敗');}});
    return ()=>{live=false;};
  },[lease,family,weight,style,text,currentKey]);
  const normalWeight=weight!==null&&!!lease?.manifest.faces.some(face=>{const [min,max]=face.weight.split(' ').map(Number);return face.style==='normal'&&min!==undefined&&weight>=min&&weight<=(max??min);});
  const actualGroup=lease?pinnedFaceGroup(lease.manifest.subsets):undefined;
  const eligible=!group||actualGroup===group;
  const canApply=eligible&&normalWeight&&!!onSelectionChange&&!!lease&&weight!==null&&style==='normal'&&status==='ready'&&proofKey===currentKey&&matchesOnlinePin(id,lease.admission,lease.admission);
  useLayoutEffect(()=>{
    if(!onSelectionChange)return;
    const selection=canApply&&lease&&weight!==null&&actualGroup?{slot:{font:id,...(!familyOnly?{weight}:{}),onlinePin:{integrity:lease.admission.integrity,manifestSha256:lease.admission.manifestSha256}},group:actualGroup,label:lease.manifest.family}:null;
    onSelectionChange(selection);
    return ()=>onSelectionChange(null);
  },[onSelectionChange,canApply,lease,weight,actualGroup,id,familyOnly]);
  return <section className="fl-online-proof" aria-label="固定版本本機試看">
    <div className="fl-online-toolbar"><strong>{lease?.manifest.family??'固定版本字體'}</strong><span className="field-hint">{lease?.manifest.version}</span></div>
    {lease&&<div className="fl-filters">
      <select className="input" aria-label="本機試看字重" value={weight??''} onChange={e=>setWeight(Number(e.target.value))}>{lease.manifest.weights.map(w=><option key={w} value={w}>{w}</option>)}</select>
      <select className="input" aria-label="本機試看樣式" value={style} onChange={e=>setStyle(e.target.value==='italic'?'italic':'normal')}>{lease.manifest.styles.map(s=><option key={s} value={s}>{s==='italic'?'斜體':'正常體'}</option>)}</select>
    </div>}
    {lease&&status==='ready'&&proofKey===currentKey&&<div className="fl-detail-sample" dir="auto" style={{fontFamily:'"'+family+'"',fontWeight:weight??400,fontStyle:style,fontSynthesis:'none',fontSize:32}}>{text}</div>}
    {status==='loading'&&<p role="status" className="field-hint">正在還原本機資源及載入字形…</p>}
    {error&&<><p role="alert" className="dialog-alert">{error}</p><button type="button" className="btn btn-outline btn-sm" onClick={()=>setRetry(n=>n+1)}>重試本機載入</button></>}
    {lease&&<p className="field-hint">本機固定套件 · {lease.manifest.assets.length} 個字檔。使用書稿目前試看文字在本機渲染，不傳送網路。瀏覽器載入成功不代表全部字元無缺字；{onSelectionChange?'可試用於書稿預覽；正式輸出仍暫停。':'正式套用及輸出仍待驗收。'}</p>}
    {onSelectionChange&&familyOnly&&<p className="field-hint">只指定字族；字重由目前版式或元素設定決定。</p>}
    {onSelectionChange&&!eligible&&lease&&<p role="status" className="field-hint fl-miss">此字族不符合目前的中日韓／西文角色分類。</p>}
    {onSelectionChange&&canApply&&<p className="field-hint" role="status">本機試看已就緒，可從下方操作列套用至書稿預覽。</p>}
  </section>;
}
export function PinnedOnlineFonts({sample,value,onSelectionChange,group,familyOnly}:{sample:string;value?:string;onSelectionChange?:(selection:PinnedFontSelection|null)=>void;group?:FaceGroup;familyOnly?:boolean}){
  const [items,setItems]=useState<ArchiveSummary[]>([]);
  const [selected,setSelected]=useState<string|null>(null);
  const [previewText,setPreviewText]=useState(sample);
  const [query,setQuery]=useState('');
  const [loading,setLoading]=useState(true);
  const [error,setError]=useState('');
  const [refresh,setRefresh]=useState(0);
  useEffect(()=>{
    let live=true;setError('');setLoading(true);setItems([]);
    void listStagedArchives().then(all=>{if(live)setItems(all.filter(a=>!!a.admission));},()=>{if(live)setError('無法讀取本機固定字體');}).finally(()=>{if(live)setLoading(false);});
    return ()=>{live=false;};
  },[refresh]);
  const term=query.trim().normalize('NFKC').toLowerCase();
  const visible=items.filter(a=>[a.name,a.version,a.kind].some(t=>t.normalize('NFKC').toLowerCase().includes(term)));
  const active=visible.find(a=>a.admission?.id===selected);
  return <>
    <div className="fl-filterbar fl-online-header"><div className="fl-online-toolbar"><strong>已固定的線上字體</strong><button type="button" className="btn btn-outline btn-sm" onClick={()=>{setSelected(null);setRefresh(n=>n+1);}}>重新讀取本機</button></div><p className="field-hint">離線可用 · 不需要查詢線上目錄 · {onSelectionChange?'僅支援書稿預覽，禁止正式輸出':'尚未開放書稿套用'}</p><input type="search" className="input" aria-label="搜尋本機固定字體" placeholder="搜尋字體名稱或版本" value={query} onChange={e=>setQuery(e.target.value)}/><label className="field"><span className="field-label">預覽文字（僅在本機）</span><input className="input" maxLength={240} value={previewText} onChange={e=>setPreviewText(e.target.value)}/></label><p role="status" className="field-hint">{loading?'讀取中…':visible.length+' / '+items.length+' 款固定字體'}</p></div>
    <div className="fl-results">
      {error&&<p role="alert" className="dialog-alert">{error}</p>}
      {!loading&&active?.admission&&<PinnedFontProof key={active.admission.id} id={active.admission.id} sample={previewText} onSelectionChange={onSelectionChange} group={group} familyOnly={familyOnly}/>}
      <div className="fl-online-list">{visible.map(a=><button key={a.key} type="button" className="fl-online-card" aria-pressed={selected===a.admission?.id} onClick={()=>setSelected(a.admission?.id??null)}>
        <span className="fl-online-card-name">{a.name.split('/')[1]}<small>{a.version} · {a.kind==='variable'?'可變字體':'靜態字體'}</small></span>
        <span className="field-hint">{a.admission?.assetCount} 個固定字檔{value===a.admission?.id?' · 目前使用的版本':''}</span>
      </button>)}</div>
      {!loading&&!error&&!visible.length&&<div className="fl-empty">{items.length?<><strong>沒有符合搜尋的固定字體</strong><button type="button" className="btn btn-outline btn-sm" onClick={()=>setQuery('')}>清除搜尋</button></>:'尚無已固定的線上字體。請在「線上開源字體」取得並核查完整套件。'}</div>}
    </div>
  </>;
}
