import { useRef, useState } from 'react';
import { finishPdf, type FinishOptions, type FinishResult } from './pdfFinish';
import type { PdfImageReport } from './pdfImages';
import type {PdfFontReport} from './pdfFontAudit';
import type {Project} from '../core/types';
import {onlineFontOutputErrors} from '../core/fontChecks';
import {useEditor} from './store';

/** 輸出對話框的第二步：把剛存好的 PDF 拖回來，寫入裁切框、出血框、文件資訊與書籤。 */
export function PdfFinish({ options, filename, electronic = false,project }: { options: FinishOptions; filename: string; electronic?: boolean;project?:Project }) {
  const input = useRef<HTMLInputElement>(null);
  const [state, setState] = useState<{ kind: 'idle' } | { kind: 'busy' } | { kind: 'done'; r: FinishResult } | { kind: 'error'; text: string }>({ kind: 'idle' });
  const [over, setOver] = useState(false);
  const run = async (file: File) => {
    if (!/\.pdf$/i.test(file.name) && file.type !== 'application/pdf') {
      setState({ kind: 'error', text: '請選擇 PDF 檔。' });
      return;
    }
    const guard=()=>{const current=useEditor.getState().project;const p=project&&current?.id===project.id?current:project;return p?onlineFontOutputErrors(p):[];};
    const errors=guard();if(errors.length){setState({kind:'error',text:errors.join('；')});return;}
    setState({ kind: 'busy' });
    try {
      const r = await finishPdf(await file.arrayBuffer(), options);
      const latest=guard();if(latest.length){setState({kind:'error',text:latest.join('；')});return;}
      const url = URL.createObjectURL(new Blob([r.bytes as BlobPart], { type: 'application/pdf' }));
      const a = document.createElement('a');
      a.href = url;
      a.download = (r.preservedPdfx ? file.name : filename).replace(/[\\/:*?"<>|]/g, '_');
      document.body.append(a);
      a.click();
      a.remove();
      setTimeout(() => URL.revokeObjectURL(url), 2000);
      setState({ kind: 'done', r });
    } catch (e) {
      const count = e instanceof Error ? /^pages:(\d+):(\d+)$/.exec(e.message) : null;
      const publicationErrors: Record<string,string> = {'electronic-links-missing':'目錄連結不完整，請使用支援內部連結的瀏覽器重新另存 PDF。','electronic-cover-missing':'缺少正封面或封底圖片，請重新輸出完整電子書。','electronic-fonts-missing':'有字型未嵌入 PDF，請使用瀏覽器另存為 PDF 並核對字型。','electronic-body-fonts-missing':'沒有檢查到正文文字字型，請勿將整本書轉為圖片。','electronic-text-pages-missing':'部分應有文字的頁面缺少字體資源，請重新輸出並核對頁面。','pdf-font-resource-limit':'PDF 字體資源結構超過安全檢查限制。','pdfx-electronic-input':'這是 PDF/X 交印檔，不能作為正式電子書 PDF 的待整理檔。請重新輸出電子版。'};
      if (e instanceof Error && publicationErrors[e.message]) { setState({kind:'error',text:publicationErrors[e.message]!}); return; }
      setState({ kind: 'error', text: count ? `這個 PDF 有 ${count[1]} 頁，預期 ${count[2]} 頁。請重新輸出全部頁面。` : e instanceof Error && e.message === 'page-size-mismatch' ? 'PDF 頁面尺寸與本次輸出不符，請確認使用成品尺寸及縮放 100%。' : e instanceof Error && /encrypt/i.test(e.message) ? '這個 PDF 有密碼保護，無法處理。' : '讀不了這個 PDF，請確認是剛從列印視窗存下的檔案。' });
    }
  };
  return (
    <section className="pdf-finish" aria-labelledby="pdf-finish-title">
      <h3 id="pdf-finish-title" className="group-title">{electronic ? '第二步：驗證並下載正式發行 PDF' : '第二步：整理成交印 PDF'}</h3>
      <p className="note">{electronic ? '請將第一步的待整理 PDF 拖回此處。系統會檢查頁數、尺寸、封面、字型嵌入及目錄連結，寫入文件資訊和書籤，下載正式發行檔。無須另外匯出封面。上架前仍須核對閱讀器顯示及發行平台規格。' : <>瀏覽器存出的 PDF 沒有標出成品尺寸。把它拖到下面或點選，會在本機加上裁切框（TrimBox）、出血框（BleedBox）、書名作者{options.outline?.length ? '、章節書籤' : ''}，目錄條目改成可點擊跳頁，另存一份給印廠。已有 PDF/X 標記的交印檔只做尺寸核對並保留原始檔案，不重新寫入。</>}</p>
      <button
        type="button"
        className={`drop-zone${over ? ' is-over' : ''}`}
        onClick={() => input.current?.click()}
        onDragOver={(e) => { e.preventDefault(); setOver(true); }}
        onDragLeave={() => setOver(false)}
        onDrop={(e) => { e.preventDefault(); setOver(false); const f = e.dataTransfer.files[0]; if (f) void run(f); }}
        disabled={state.kind === 'busy'}
      >
        {state.kind === 'busy' ? '處理中…' : '選擇或拖入剛存好的 PDF'}
      </button>
      <input ref={input} type="file" accept="application/pdf,.pdf" hidden onChange={(e) => { const f = e.target.files?.[0]; if (f) void run(f); e.target.value = ''; }} />
      {state.kind === 'done' && (
        <p className={`note${state.r.matched < state.r.total || state.r.preservedPdfx?.warnings.length ? ' is-warn' : ''}`} role="status">
          {state.r.preservedPdfx ? `已原樣下載 PDF/X 標記檔案（${state.r.matched} / ${state.r.total} 頁尺寸及頁框相符）；沒有改寫檔案，並非合規驗證。${state.r.preservedPdfx.warnings.join(' ')}` : electronic ? `已下載正式發行 PDF（${state.r.total} 頁、${state.r.links} 個內部連結）。已通過本機技術檢查；請在目標閱讀器核對全書，並依平台要求確認電子版書號與權利資訊。` : state.r.matched === state.r.total
            ? `已下載。${state.r.total} 頁都寫入了裁切框與出血框（${state.r.sizes.join('、')}）${state.r.links ? `，目錄 ${state.r.links} 個條目可點擊跳頁` : ''}。`
            : `已下載，但只有 ${state.r.matched} / ${state.r.total} 頁對得上書稿開本，其餘頁面保持原樣。請確認列印時縮放為 100%，且輸出的是這本書目前的開本。`}
        </p>
      )}
      {state.kind==='done'&&<PdfFontSummary r={state.r.fonts}/>}
      {state.kind === 'done' && state.r.images && <PdfImageSummary r={state.r.images} />}
      {state.kind === 'error' && <p className="note is-warn" role="alert">{state.text}</p>}
    </section>
  );
}

/** 交印 PDF 的圖片核對：向量圖是否保持向量、點陣圖張數與色彩空間。 */
export function PdfImageSummary({ r }: { r: PdfImageReport }) {
  const sizes = r.rasters.map((x) => x.width * x.height);
  const smallest = r.rasters[sizes.indexOf(Math.min(...sizes))];
  return (
    <div className={`note pdf-quality${r.vectorsKept ? '' : ' is-warn'}`} role="status" aria-label="PDF 圖片核對">
      <p>
        {r.vectors ? (r.vectorsKept ? `向量圖 ${r.vectors} 張在 PDF 裡保持向量。` : `PDF 有 ${r.unexpected.length} 張點陣圖對不上書稿圖片，可能是向量圖被點陣化（第 ${[...new Set(r.unexpected.map((u) => u.page + 1))].slice(0, 6).join('、')} 頁）。請確認用的是「另存為 PDF」，不是「Microsoft Print to PDF」等虛擬印表機。`) : '書稿沒有向量圖。'}
        {' '}PDF 內含點陣圖 {r.rasters.length} 張，其中 {r.matched} 張對得上書稿原圖尺寸（沒有被縮小）{smallest ? `；最小 ${smallest.width} × ${smallest.height} px` : ''}{r.colorSpaces.length ? `；色彩空間 ${r.colorSpaces.join('、')}` : ''}。
      </p>
    </div>
  );
}

/** Report what the PDF resource dictionaries prove, without claiming text extraction. */
export function PdfFontSummary({r}:{r:PdfFontReport}){
  const warn=r.unembedded>0||r.unmapped>0||r.missingTextResourcePages.length>0;
  return <div className={`note pdf-quality${warn?' is-warn':''}`} role="status" aria-label="PDF 字體資源核對">
    <p>字體資源 {r.resources.length} 項；有字體資源的頁面 {r.textResourcePages.length} 頁。未內嵌或資源不完整 {r.unembedded} 項；未見 ToUnicode 映射串流 {r.unmapped} 項。</p>
    {r.missingTextResourcePages.length>0&&<p>應有文字但未找到字體資源的頁面：{r.missingTextResourcePages.slice(0,20).join('、')}{r.missingTextResourcePages.length>20?'…':''}。</p>}
    <p>此為資源結構核對，不能證明實際文字擷取、字形正確或與書稿指定字體一致。請在閱讀器中抽查文字搜尋與排版。</p>
    {r.resources.length>0&&<details><summary>字體資源明細</summary><ul>{r.resources.map((font,i)=><li key={i}>{font.name}・{font.subtype}・{font.embedded?'已內嵌資源':'未確認內嵌'}・{font.toUnicode?'有 ToUnicode':'未見 ToUnicode'}・{font.pages.length} 頁</li>)}</ul></details>}
  </div>;
}
