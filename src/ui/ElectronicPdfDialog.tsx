import { useEffect, useMemo, useRef, useState, type CSSProperties } from 'react';
import { createPortal } from 'react-dom';
import { formalOutputErrors } from '../core/compliance';
import {assertOnlineFontOutputAllowed} from '../core/fontChecks';
import {useEditor} from './store';
import { pdfIsbnError } from '../core/isbn';
import { linkedRightsErrors } from '../core/publishingRules';
import { interiorOf } from '../core/interior';
import { authorNames, electronicPdfBook, fullTitle, volumeName } from '../core/project';
import type { Project } from '../core/types';
import { CoverFace } from '../template/CoverBody';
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
import {expectedPdfTextPages} from './pdfFontAudit';
import { printLinks } from './pdfPrintLinks';
import { electronicPdfPlan } from './electronicPdfPlan';
import { renderToImage } from './snapshot';

type Prepared = { front:string; back:string };

/** Fixed-layout PDF publication: keep existing body pages/anchors and use the
 * same production cover renderer as image/EPUB export, without print marks. */
export function ElectronicPdfDialog({project,initialVolume,onClose}: {project:Project;initialVolume:number;onClose:()=>void}) {
  const ref = useRef<HTMLDialogElement>(null);
  const epoch = useRef(0);
  const internalCloses = useRef(0);
  const [volume,setVolume] = useState(initialVolume);
  const [prepared,setPrepared] = useState<Prepared|null>(null);
  const [busy,setBusy] = useState(false);
  const [error,setError] = useState('');
  const [printed,setPrinted] = useState(false);
  const ts = useTypeset(project,volume,'pdf');
  const interior = useMemo(()=>interiorOf(project),[project]);
  const layout = renderLayout(interior);
  const book = electronicPdfBook(project,volume);
  const result = ts.result;
  const hasColophon = !!result?.pages.some(p=>p.kind==='colophon');
  const colophonOverflow = useColophonOverflow(project,volume,hasColophon,false,'pdf');
  const errors = useMemo(()=>[...new Set([
    ...formalOutputErrors(project,'pdf',volume),
    ...[pdfIsbnError(project,volume)].filter((x): x is string=>!!x),
    ...linkedRightsErrors(project.content.colophon,interior,'print',volume,project.volumes[volume]?.id),
    ...linkedRightsErrors(project.content.colophon,interior,'epub',volume,project.volumes[volume]?.id),
  ])],[project,volume,interior]);
  const title = fullTitle(project.content) || project.name;
  const filename = (title+(project.volumes.length>1?'・'+volumeName(project,volume):'')+'_電子書').replace(/[\\/:*?"<>|]/g,'_');
  const plan = electronicPdfPlan(result?.pages.length ?? 0,(result?.toc ?? []).filter(e=>e.level<=2).map(e=>({title:[e.num,e.text].filter(Boolean).join('\u3000'),page:e.page,level:e.level})));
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
    if(ref.current && !ref.current.open) ref.current.showModal();
    return ()=>{current.current++;};
  },[project,volume]);
  const prepare = async () => {
    const job=++epoch.current;
    setBusy(true);
    setError('');
    setPrinted(false);
    try {
      assertOnlineFontOutputAllowed(project);
      if(errors.length)throw Error(errors.join('；'));
      if(hasColophon) {
        await loadColophonFonts(project,volume,false,'pdf');
        if(colophonOverflows(project,volume,false,'pdf')) throw new Error('版權頁超出版心，請先調整。');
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
      // Decode before the print job so a failed cover never becomes a blank page.
      for(const url of [front,back]) {
        const img=new Image();
        img.src=url;
        await img.decode();
        if(!img.naturalWidth || !img.naturalHeight) throw new Error('封面圖片尺寸無效');
      }
      if(job===epoch.current) setPrepared({front,back});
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
    document.title=filename+'_待整理';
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
        if(!cancelled){
          const current=useEditor.getState().project;
          assertOnlineFontOutputAllowed(current?.id===project.id?current:project);
          window.print();
        }
      } catch(e) {
        if(cancelled)return;
        restore();
        setPrepared(null);setBusy(false);setError(e instanceof Error?e.message:'無法開啟列印視窗');
        if(ref.current && !ref.current.open) ref.current.showModal();
      }
    })();
    return ()=>{cancelled=true;restore();};
  },[prepared,result,ts.fresh,ts.size.width,ts.size.height,filename,project]);
  const host=document.getElementById('print-root');
  const sizeStyle={width:ts.size.width+'mm',height:ts.size.height+'mm'};
  const cover=(url:string,key:string,label:string)=><div key={key} className="ip-sheet ip-electronic-cover" data-ebook-cover={key} style={sizeStyle}><img src={url} alt={label}/></div>;
  return <>
    <dialog ref={ref} className="dialog" aria-labelledby="ebook-pdf-title" onClose={()=>{if(internalCloses.current>0) internalCloses.current--; else onClose();}} onCancel={e=>{if(busy)e.preventDefault();}}>
      <div className="dialog-body">
        <DialogHeader id="ebook-pdf-title" title="輸出電子版 PDF" closeLabel="關閉電子版 PDF" onClose={()=>{if(!busy)ref.current?.close();}}/>
        {project.volumes.length>1 && <label className="field"><span className="field-label">輸出分冊</span><select className="input select-compact" title={volumeName(project,volume)} disabled={busy} value={volume} onChange={e=>setVolume(Number(e.target.value))}>{project.volumes.map((v,i)=><option key={v.id} value={i}>{volumeName(project,i)}</option>)}</select></label>}
        <p className="note">正式發行用固定版式 PDF：正封面、原有扉頁／版權頁／目錄／正文／書後及封底依閱讀順序合成一份檔案。全部採成品尺寸，不含書脊展開印張、勒口、裁切線、出血或校樣標記。封面採高解析度圖片，正文保留原排版與文字。</p>
        <p className="note">電子書逐冊輸出。現有電子版權利紀錄同時用於 PDF 檢查及署名，請核對授權範圍確實包含 PDF 發行及平台要求。電子版版權頁及封底使用本冊專屬 PDF ISBN，不沿用紙本或 EPUB 書號。</p>
        <p className="note">本冊 PDF ISBN：{book.isbn || '未編配（不顯示書號）'}。本冊定價：{book.price || '未設定（不顯示定價）'}。請在出版資訊的「書目 → 書號與定價」填寫或清空電子版書號與定價，並在版權頁核對獲配紀錄。</p>
        {result && <p className="note">共 {plan.pages} 頁（原書頁 {result.pages.length} 頁＋正封面與封底 2 頁）。{result.pages.some(p=>p.overflow)?'有正文頁超出版心，請先核對排版。':''}</p>}
        {project.content.colophon.rights.mode === 'records' && (project.content.colophon.rights.records ?? []).some(r=>r.scope==='typography' && r.medium==='print' && r.status!=='not-applicable') && !(project.content.colophon.rights.records ?? []).some(r=>r.scope==='typography' && (r.medium!=='print' || r.includePdf===true) && r.confirmed && r.status!=='not-applicable') && <p className="note is-warn">版式設計權利目前僅適用紙本；如確實涵蓋 PDF，請在版權頁勾選同一版式設計權利亦適用固定版式 PDF，並重新確認。</p>}
        {errors.map(e=><p className="dialog-alert" role="alert" key={e}>{e}</p>)}
        {colophonOverflow && <p className="dialog-alert" role="alert">版權頁超出版心，請先調整。</p>}
        {error && <p className="dialog-alert" role="alert">{error}</p>}
        <p className="note">第一步：在瀏覽器列印視窗選「另存為 PDF」、全部頁面、縮放 100%、關閉頁首頁尾並開啟背景圖形。這份檔案是待整理的中間檔，回到此處完成第二步才是正式發行檔。</p>
        <div className="dialog-actions"><button type="button" className="btn btn-quiet" disabled={busy} onClick={()=>ref.current?.close()}>關閉</button><button type="button" className="btn btn-primary" disabled={busy||!ts.fresh||!result?.pages.length||colophonOverflow||errors.length>0} onClick={()=>void prepare()}>{busy?'準備封面與書頁…':ts.fresh?'第一步：產生完整電子書 PDF':'排版中…'}</button></div>
        {printed && result && ts.fresh && <PdfFinish electronic project={project} key={filename+plan.pages} filename={filename+'.pdf'} options={{targets:[{trimWidth:ts.size.width,trimHeight:ts.size.height,bleed:0,insets:[0],label:'電子版'}],title:project.volumes.length>1?title+'・'+volumeName(project,volume):title,author:authorNames(project.content).join('、'),subject:project.content.subtitle,keywords:project.content.keywords,expectedPages:plan.pages,expectedTextPages:expectedPdfTextPages(result.pages.map((p,i)=>pageHTML(p,i)),1),outline:plan.outline,electronic:{language:bookLang(layout),expectedLinks:result.pages.reduce((sum,p,i)=>sum+(printLinks(pageHTML(p,i),0,i).match(/class="ip-toc-link"/g)?.length??0),0)}}}/>}
      </div>
    </dialog>
    {prepared && result && host && createPortal(
      <div className={bookClass(layout)} lang={bookLang(layout)} style={{...bookVars(layout,ts.size),'--ip-paper-color':paperOutputColor(layout,true)} as CSSProperties}>
        {cover(prepared.front,'front','封面')}
        {result.pages.map((p,i)=><div key={'body-'+i} className="ip-sheet" style={sizeStyle} dangerouslySetInnerHTML={{__html:printLinks(pageHTML(p,i),0,i)}}/>)}
        {cover(prepared.back,'back','封底')}
      </div>,host)}
  </>;
}
