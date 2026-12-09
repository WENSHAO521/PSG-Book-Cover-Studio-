import {useEffect,useState} from 'react';
import {listStagedArchives,type ArchiveSummary} from '../core/onlineFontArchive';
import {acquireOnlineFont,type FontLease} from '../core/onlineFontRuntime';
import {matchesOnlinePin} from '../core/onlineFontReference';
import type {SlotFont} from '../core/fontLibrary';
import {pinnedFaceGroup,type FaceGroup} from '../interior/fontFaces';

export function PinnedFontProof({id,sample,onApply,group,familyOnly=false}:{id:string;sample:string;onApply?:(slot:SlotFont,group:FaceGroup)=>void;group?:FaceGroup;familyOnly?:boolean}){
  const [lease,setLease]=useState<FontLease|null>(null);
  const [error,setError]=useState('');
  const [weight,setWeight]=useState<number|null>(null);
  const [style,setStyle]=useState<'normal'|'italic'>('normal');
  const [status,setStatus]=useState<'loading'|'ready'|'error'>('loading');
  const [retry,setRetry]=useState(0);
  const [proofKey,setProofKey]=useState('');
  const text=Array.from(sample||'The Art of the Book').slice(0,128).join('');
  const family=onApply?lease?.bookFamily:lease?.family;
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
    let live=true;setStatus('loading');setError('');
    void document.fonts.load(style+' '+weight+' 32px "' +family+'"',text).then(faces=>{
      if(!live)return;
      if(!faces.length||faces.some(f=>f.status!=='loaded')){setStatus('error');setError('本次文字未能載入本機字檔');}
      else {setProofKey(currentKey);setStatus('ready');}
    },()=>{if(live){setStatus('error');setError('本機字體載入失敗');}});
    return ()=>{live=false;};
  },[lease,family,weight,style,text,currentKey]);
  const normalWeight=weight!==null&&!!lease?.manifest.faces.some(face=>{const [min,max]=face.weight.split(' ').map(Number);return face.style==='normal'&&min!==undefined&&weight>=min&&weight<=(max??min);});
  const actualGroup=lease?pinnedFaceGroup(lease.manifest.subsets):undefined;
  const eligible=!group||actualGroup===group;
  const canApply=eligible&&normalWeight&&!!onApply&&!!lease&&weight!==null&&style==='normal'&&status==='ready'&&proofKey===currentKey&&matchesOnlinePin(id,lease.admission,lease.admission);
  return <section className="fl-online-proof" aria-label="固定版本本機試看">
    <div className="fl-online-toolbar"><strong>{lease?.manifest.family??'固定版本字體'}</strong><span className="field-hint">{lease?.manifest.version}</span></div>
    {lease&&<div className="fl-filters">
      <select className="input" aria-label="本機試看字重" value={weight??''} onChange={e=>setWeight(Number(e.target.value))}>{lease.manifest.weights.map(w=><option key={w} value={w}>{w}</option>)}</select>
      <select className="input" aria-label="本機試看樣式" value={style} onChange={e=>setStyle(e.target.value==='italic'?'italic':'normal')}>{lease.manifest.styles.map(s=><option key={s} value={s}>{s==='italic'?'斜體':'正常體'}</option>)}</select>
    </div>}
    {lease&&status==='ready'&&proofKey===currentKey&&<div className="fl-detail-sample" dir="auto" style={{fontFamily:'"'+family+'"',fontWeight:weight??400,fontStyle:style,fontSynthesis:'none',fontSize:32}}>{text}</div>}
    {status==='loading'&&<p role="status" className="field-hint">正在還原本機資源及載入字形…</p>}
    {error&&<><p role="alert" className="dialog-alert">{error}</p><button type="button" className="btn btn-outline btn-sm" onClick={()=>setRetry(n=>n+1)}>重試本機載入</button></>}
    {lease&&<p className="field-hint">本機固定套件 · {lease.manifest.assets.length} 個字檔。使用書稿目前試看文字在本機渲染，不傳送網路。瀏覽器載入成功不代表全部字元無缺字；{onApply?'可試用於書稿預覽；正式輸出仍暫停。':'正式套用及輸出仍待驗收。'}</p>}
    {onApply&&familyOnly&&<p className="field-hint">只指定字族；字重由目前版式或元素設定決定。</p>}
    {onApply&&!eligible&&lease&&<p role="status" className="field-hint fl-miss">此字族不符合目前的中日韓／西文角色分類。</p>}
    {onApply&&<button type="button" className="btn btn-primary" disabled={!canApply} onClick={()=>{if(canApply&&lease&&weight!==null&&actualGroup)onApply({font:id,...(!familyOnly?{weight}:{}),onlinePin:{integrity:lease.admission.integrity,manifestSha256:lease.admission.manifestSha256}},actualGroup);}}>套用至書稿預覽</button>}
  </section>;
}
export function PinnedOnlineFonts({sample,onApply,group,familyOnly}:{sample:string;onApply?:(slot:SlotFont,group:FaceGroup)=>void;group?:FaceGroup;familyOnly?:boolean}){
  const [items,setItems]=useState<ArchiveSummary[]>([]);
  const [selected,setSelected]=useState<string|null>(null);
  const [error,setError]=useState('');
  const [refresh,setRefresh]=useState(0);
  useEffect(()=>{
    let live=true;setError('');
    void listStagedArchives().then(all=>{if(live)setItems(all.filter(a=>!!a.admission));},()=>{if(live)setError('無法讀取本機固定字體');});
    return ()=>{live=false;};
  },[refresh]);
  const active=items.find(a=>a.admission?.id===selected);
  return <>
    <div className="fl-filterbar fl-online-header"><div className="fl-online-toolbar"><strong>已固定的線上字體</strong><button type="button" className="btn btn-outline btn-sm" onClick={()=>setRefresh(n=>n+1)}>重新讀取本機</button></div><p className="field-hint">離線可用 · 不需要查詢線上目錄 · {onApply?'僅支援書稿預覽，禁止正式輸出':'尚未開放書稿套用'}</p></div>
    <div className="fl-results">
      {error&&<p role="alert" className="dialog-alert">{error}</p>}
      {active?.admission&&<PinnedFontProof key={active.admission.id} id={active.admission.id} sample={sample} onApply={onApply} group={group} familyOnly={familyOnly}/>}
      <div className="fl-online-list">{items.map(a=><button key={a.key} type="button" className="fl-online-card" aria-pressed={selected===a.admission?.id} onClick={()=>setSelected(a.admission?.id??null)}>
        <span className="fl-online-card-name">{a.name.split('/')[1]}<small>{a.version} · {a.kind==='variable'?'可變字體':'靜態字體'}</small></span>
        <span className="field-hint">{a.admission?.assetCount} 個固定字檔</span>
      </button>)}</div>
      {!items.length&&!error&&<div className="fl-empty">尚無已固定的線上字體。請在「線上開源字體」取得並核查完整套件。</div>}
    </div>
  </>;
}
