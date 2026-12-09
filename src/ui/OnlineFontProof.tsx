import {useEffect,useState} from 'react';
import type {OnlineFont} from '../core/onlineFontCatalog';
import {loadOnlinePreview,type PreviewProof} from '../core/onlineFontPreview';

export function OnlineFontProof({font,version}:{font:OnlineFont;version:string}){
  const [attempt,setAttempt]=useState(0);
  const [proof,setProof]=useState<PreviewProof|null>(null);
  const [busy,setBusy]=useState(false);
  const [error,setError]=useState('');
  useEffect(()=>{
    if(!attempt)return;
    const c=new AbortController();let result:PreviewProof|undefined;
    setProof(null);setBusy(true);setError('');
    void loadOnlinePreview(font,version,c.signal).then(p=>{
      if(c.signal.aborted){p.dispose();return;}
      result=p;setProof(p);
    },e=>{if(!c.signal.aborted)setError(e instanceof Error?e.message:'無法取得字體試看資源');}).finally(()=>{if(!c.signal.aborted)setBusy(false);});
    return ()=>{c.abort();result?.dispose();};
  },[attempt,font,version]);
  return <section className="fl-online-proof" aria-label="線上字體試看">
    <div className="fl-online-toolbar"><strong>實際字檔試看</strong><button type="button" className="btn btn-outline btn-sm" disabled={busy} onClick={()=>setAttempt(n=>n+1)}>{busy?'取得中…':proof?'重新試看':'取得試看及授權'}</button></div>
    {!proof&&<p className="field-hint">只取得當前字體固定版本的 OFL 授權及少量正常體切片；不傳送書稿，不安裝到出版字體庫。</p>}
    {error&&<p role="alert" className="dialog-alert">{error}。未顯示字體試看。</p>}
    {proof&&<>
      <div className="fl-detail-sample" dir="auto" style={{fontFamily:'"'+proof.family+'"',fontWeight:proof.weight,fontSize:32,fontSynthesis:'none'}}>{proof.sample}</div>
      <dl className="fl-dl"><dt>套件版本</dt><dd>{proof.version}</dd><dt>試看字重</dt><dd>{proof.weight}（正常體）</dd><dt>載入資源</dt><dd>{proof.files} 片 · {Math.ceil(proof.bytes/1024)} KiB</dd><dt>授權文件</dt><dd>OFL 1.1 原文已取得</dd><dt>字形檢查</dt><dd>{proof.verifiedCharacters} 個非空白碼位已核對</dd><dt>資源來源</dt><dd>{proof.fromCache?'本機試看快取':'網路／本機快取'}</dd></dl>
      <p className="field-hint">瀏覽器已載入 WOFF2，並核對本次非空白試看碼位的 cmap 字形及 OS/2 內嵌標記。這不等於完整語言覆蓋、地區字形、字形整形、獨立可信套件校驗或出版內嵌驗收。</p>
      <details className="fold"><summary className="fold-title">授權原文及文件指紋</summary><div className="fold-body"><p className="field-hint">SHA-256（本次取得文件）：{proof.license.sha256}</p><pre className="fl-online-license">{proof.license.notice}</pre></div></details>
    </>}
  </section>;
}
