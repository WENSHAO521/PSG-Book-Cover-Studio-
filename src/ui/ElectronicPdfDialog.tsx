import { useEffect, useMemo, useRef, useState, type CSSProperties } from 'react';
import { createPortal } from 'react-dom';
import { complianceReport, formalOutputErrors } from '../core/compliance';
import { linkedRightsErrors } from '../core/publishingRules';
import { flaps } from '../core/geometry';
import { interiorOf } from '../core/interior';
import { authorNames, bookOf, fullTitle, volumeName } from '../core/project';
import type { Project } from '../core/types';
import { CoverBody, CoverFace, coverSelect } from '../template/CoverBody';
import { pageHTML } from '../interior/compose';
import { bookClass, bookLang, bookVars } from '../interior/engine';
import { renderLayout } from '../interior/styles';
import { paperOutputColor } from '../interior/paperColor';
import { useTypeset } from '../interior/useTypeset';
import { settleFontLoads } from '../core/fontLoader';
import { colophonOverflows, loadColophonFonts } from '../core/colophonPage';
import { useColophonOverflow } from './ColophonStudio';
import { DialogHeader } from './DialogHeader';
import { PdfFinish } from './PdfFinishPanel';
import { printLinks } from './pdfPrintLinks';
import { electronicPdfPlan } from './electronicPdfPlan';
import { renderToImage } from './snapshot';

type Prepared = { front:string; back:string; spread?:string };

/** Fixed-layout PDF publication: keep existing body pages/anchors and use the
 * same production cover renderer as image/EPUB export, without print marks. */
export function ElectronicPdfDialog({project,initialVolume,onClose}: {project:Project;initialVolume:number;onClose:()=>void}) {
  const ref = useRef<HTMLDialogElement>(null);
  const epoch = useRef(0);
  const internalCloses = useRef(0);
  const [volume,setVolume] = useState(initialVolume);
  const [includeSpread,setIncludeSpread] = useState(true);
  const [prepared,setPrepared] = useState<Prepared|null>(null);
  const [busy,setBusy] = useState(false);
  const [error,setError] = useState('');
  const [printed,setPrinted] = useState(false);
  const ts = useTypeset(project,volume);
  const interior = useMemo(()=>interiorOf(project),[project]);
  const layout = renderLayout(interior);
  const book = bookOf(project,volume);
  const result = ts.result;
  const hasColophon = !!result?.pages.some(p=>p.kind==='colophon');
  const colophonOverflow = useColophonOverflow(project,volume,hasColophon);
  const errors = useMemo(()=>[...new Set([
    ...(hasColophon ? formalOutputErrors(project,'print',volume) : []),
    // The project does not yet have a dedicated PDF ISBN field; do not
    // impose the separate EPUB product's ISBN on a fixed-layout PDF.
    ...complianceReport(project,'epub',volume).filter(x=>x.level==='error' && x.area!=='isbn').map(x=>x.message),
    ...linkedRightsErrors(project.content.colophon,interior,'print',volume,project.volumes[volume]?.id),
    ...linkedRightsErrors(project.content.colophon,interior,'epub',volume,project.volumes[volume]?.id),
  ])],[project,volume,hasColophon,interior]);
  const title = fullTitle(project.content) || project.name;
  const filename = (title+(project.volumes.length>1?'・'+volumeName(project,volume):'')+'_電子版').replace(/[\\/:*?"<>|]/g,'_');
  const plan = electronicPdfPlan(result?.pages.length ?? 0,(result?.toc ?? []).filter(e=>e.level<=2).map(e=>({title:[e.num,e.text].filter(Boolean).join('\u3000'),page:e.page,level:e.level})),includeSpread);
  useEffect(()=>{
    if(ref.current && !ref.current.open) ref.current.showModal();
  },[]);
  useEffect(()=>{
    const current=epoch;
    current.current++;
    setPrepared(null);
    setBusy(false);
    setPrinted(false);
    setError('');
    return ()=>{current.current++;};
    if(ref.current && !ref.current.open) ref.current.showModal();
  },[project,volume,includeSpread]);
  const prepare = async () => {
    const job=++epoch.current;
    setBusy(true);
    setError('');
    setPrinted(false);
    try {
      if(hasColophon) {
        await loadColophonFonts(project,volume);
        if(colophonOverflows(project,volume)) throw new Error('版權頁超出版心，請先調整。');
      }
      const background=book.style.palette.paper;
      const width=Math.min(3200,Math.max(1600,Math.ceil(book.spec.trimWidth/25.4*300)));
      const face = (side:'front'|'back') => renderToImage(<CoverFace book={book} face={side}/>,{
        width,format:'png',background,select:root=>root.querySelector('[data-cover-face="'+side+'"]'),epub:true,
      });
      const front=await face('front');
      if(job!==epoch.current) return;
      const back=await face('back');
      if(job!==epoch.current) return;
      const f=flaps(book.spec);
      const spreadWidth=f.back+2*book.spec.trimWidth+book.spec.spine+f.front;
      const spread=includeSpread ? await renderToImage(<CoverBody book={book} screen/>,{
        width:Math.min(4096,Math.max(1600,Math.ceil(spreadWidth/25.4*300))),format:'png',background,select:coverSelect(book,'spread'),epub:true,
      }) : undefined;
      if(job!==epoch.current) return;
      // Decode before the print job so a failed cover never becomes a blank page.
      for(const url of [front,back,...(spread?[spread]:[])]) {
        const img=new Image();
        img.src=url;
        await img.decode();
        if(!img.naturalWidth || !img.naturalHeight) throw new Error('封面圖片尺寸無效');
      }
      if(job===epoch.current) setPrepared({front,back,spread});
    } catch(e) {
      if(job===epoch.current) {setBusy(false);setError(e instanceof Error?e.message:'封面準備失敗');}
    }
  };
  useEffect(()=>{
    if(!prepared || !result || !ts.fresh) return;
    const rule=document.getElementById('page-rule');
    const host=document.getElementById('print-root');
    if(!rule || !host) {setPrepared(null);setBusy(false);setError('找不到列印工作區。');return;}
    const previous=rule.textContent;
    const previousTitle=document.title;
    rule.textContent='@page{size:'+ts.size.width+'mm '+ts.size.height+'mm;margin:0}';
    document.title=filename;
    let cancelled=false;
    let restored=false;
    const restore=()=>{
      if(restored)return;
      restored=true;
      rule.textContent=previous;
      document.title=previousTitle;
      window.removeEventListener('afterprint',after);
    };
    const after=()=>{
      restore();
      setPrepared(null);
      setBusy(false);
      setPrinted(true);
      if(ref.current && !ref.current.open) ref.current.showModal();
    };
    window.addEventListener('afterprint',after);
    if(ref.current?.open) { internalCloses.current++; ref.current.close(); }
    void (async()=>{
      try {
        await settleFontLoads();
        await document.fonts?.ready;
        await new Promise<void>(resolve=>requestAnimationFrame(()=>requestAnimationFrame(()=>resolve())));
        if(!cancelled) window.print();
      } catch(e) {
        if(cancelled)return;
        restore();
        setPrepared(null);setBusy(false);setError(e instanceof Error?e.message:'無法開啟列印視窗');
        if(ref.current && !ref.current.open) ref.current.showModal();
      }
    })();
    return ()=>{cancelled=true;restore();};
  },[prepared,result,ts.fresh,ts.size.width,ts.size.height,filename]);
  const host=document.getElementById('print-root');
  const sizeStyle={width:ts.size.width+'mm',height:ts.size.height+'mm'};
  const cover=(url:string,key:string,label:string)=><div key={key} className="ip-sheet ip-electronic-cover" data-ebook-cover={key} style={sizeStyle}><img src={url} alt={label}/></div>;
  return <>
    <dialog ref={ref} className="dialog" aria-labelledby="ebook-pdf-title" onClose={()=>{if(internalCloses.current>0) internalCloses.current--; else onClose();}} onCancel={e=>{if(busy)e.preventDefault();}}>
      <div className="dialog-body">
        <DialogHeader id="ebook-pdf-title" title="輸出電子版 PDF" closeLabel="關閉電子版 PDF" onClose={()=>{if(!busy)ref.current?.close();}}/>
        {project.volumes.length>1 && <label className="field">輸出分冊<select className="input" disabled={busy} value={volume} onChange={e=>setVolume(Number(e.target.value))}>{project.volumes.map((v,i)=><option key={v.id} value={i}>{volumeName(project,i)}</option>)}</select></label>}
        <p className="note">正封面、原有扉頁／版權頁／目錄／正文及封底一次輸出為同一個 PDF。正文保留原排版、頁碼及目錄連結，全部採成品尺寸，不加裁切線或出血。封面使用正式封面設計的高解析度圖片。</p>
        <label className="toggle"><input type="checkbox" checked={includeSpread} disabled={busy} onChange={e=>setIncludeSpread(e.target.checked)}/><span>附完整封面展開面（含書脊、已設計的勒口）</span></label>
        <p className="note">展開面等比例放入一張成品尺寸頁，完整顯示、不裁切；位於正文之後、封底之前。電子版每冊獨立輸出，原印刷版及 EPUB 流程不變。</p>
        {result && <p className="note">共 {plan.pages} 頁（原書頁 {result.pages.length} 頁＋封面 {includeSpread?3:2} 頁）。{result.pages.some(p=>p.overflow)?'有正文頁超出版心，請先核對排版。':''}</p>}
        {errors.map(e=><p className="dialog-alert" role="alert" key={e}>{e}</p>)}
        {colophonOverflow && <p className="dialog-alert" role="alert">版權頁超出版心，請先調整。</p>}
        {error && <p className="dialog-alert" role="alert">{error}</p>}
        <p className="note">在瀏覽器列印視窗選「另存為 PDF」、全部頁面、縮放 100%、關閉頁首頁尾並開啟背景圖形。</p>
        <div className="dialog-actions"><button type="button" className="btn btn-quiet" disabled={busy} onClick={()=>ref.current?.close()}>關閉</button><button type="button" className="btn btn-primary" disabled={busy||!ts.fresh||!result?.pages.length||colophonOverflow||errors.length>0} onClick={()=>void prepare()}>{busy?'準備封面與書頁…':ts.fresh?'輸出完整電子版 PDF':'排版中…'}</button></div>
        {printed && result && ts.fresh && <PdfFinish electronic key={filename+plan.pages} filename={filename+'.pdf'} options={{targets:[{trimWidth:ts.size.width,trimHeight:ts.size.height,bleed:0,insets:[0],label:'電子版'}],title,author:authorNames(project.content).join('、'),subject:project.content.subtitle,keywords:project.content.keywords,expectedPages:plan.pages,outline:plan.outline}}/>}
      </div>
    </dialog>
    {prepared && result && host && createPortal(
      <div className={bookClass(layout)} lang={bookLang(layout)} style={{...bookVars(layout,ts.size),'--ip-paper-color':paperOutputColor(layout,true)} as CSSProperties}>
        {cover(prepared.front,'front','封面')}
        {result.pages.map((p,i)=><div key={'body-'+i} className="ip-sheet" style={sizeStyle} dangerouslySetInnerHTML={{__html:printLinks(pageHTML(p,i),0,i)}}/>)}
        {prepared.spread && cover(prepared.spread,'spread','完整封面展開面')}
        {cover(prepared.back,'back','封底')}
      </div>,host)}
  </>;
}
