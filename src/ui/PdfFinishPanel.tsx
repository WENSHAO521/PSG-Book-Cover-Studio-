import { useRef, useState } from 'react';
import { finishPdf, type FinishOptions, type FinishResult } from './pdfFinish';
import type { PdfImageReport } from './pdfImages';

/** 輸出對話框的第二步：把剛存好的 PDF 拖回來，寫入裁切框、出血框、文件資訊與書籤。 */
export function PdfFinish({ options, filename, electronic = false }: { options: FinishOptions; filename: string; electronic?: boolean }) {
  const input = useRef<HTMLInputElement>(null);
  const [state, setState] = useState<{ kind: 'idle' } | { kind: 'busy' } | { kind: 'done'; r: FinishResult } | { kind: 'error'; text: string }>({ kind: 'idle' });
  const [over, setOver] = useState(false);
  const run = async (file: File) => {
    if (!/\.pdf$/i.test(file.name) && file.type !== 'application/pdf') {
      setState({ kind: 'error', text: '請選擇 PDF 檔。' });
      return;
    }
    setState({ kind: 'busy' });
    try {
      const r = await finishPdf(await file.arrayBuffer(), options);
      const url = URL.createObjectURL(new Blob([r.bytes as BlobPart], { type: 'application/pdf' }));
      const a = document.createElement('a');
      a.href = url;
      a.download = filename.replace(/[\\/:*?"<>|]/g, '_');
      document.body.append(a);
      a.click();
      a.remove();
      setTimeout(() => URL.revokeObjectURL(url), 2000);
      setState({ kind: 'done', r });
    } catch (e) {
      const count = e instanceof Error ? /^pages:(\d+):(\d+)$/.exec(e.message) : null;
      setState({ kind: 'error', text: count ? `這個 PDF 有 ${count[1]} 頁，預期 ${count[2]} 頁。請重新輸出全部頁面。` : e instanceof Error && e.message === 'page-size-mismatch' ? 'PDF 頁面尺寸與本次輸出不符，請確認使用成品尺寸及縮放 100%。' : e instanceof Error && /encrypt/i.test(e.message) ? '這個 PDF 有密碼保護，無法處理。' : '讀不了這個 PDF，請確認是剛從列印視窗存下的檔案。' });
    }
  };
  return (
    <section className="pdf-finish" aria-labelledby="pdf-finish-title">
      <h3 id="pdf-finish-title" className="group-title">{electronic ? '選用：補齊電子版書籤與書目資訊' : '第二步：整理成交印 PDF'}</h3>
      <p className="note">{electronic ? '剛儲存的 PDF 已含封面與全部書頁。若需要書籤和書名作者等文件資訊，可把同一份 PDF 拖回這裡整理；無須另行匯出或合併封面。' : <>瀏覽器存出的 PDF 沒有標出成品尺寸。把它拖到下面或點選，會在本機加上裁切框（TrimBox）、出血框（BleedBox）、書名作者{options.outline?.length ? '、章節書籤' : ''}，目錄條目改成可點擊跳頁，另存一份給印廠。</>}</p>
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
        <p className={`note${state.r.matched < state.r.total ? ' is-warn' : ''}`} role="status">
          {state.r.matched === state.r.total
            ? `已下載。${state.r.total} 頁都寫入了裁切框與出血框（${state.r.sizes.join('、')}）${state.r.links ? `，目錄 ${state.r.links} 個條目可點擊跳頁` : ''}。`
            : `已下載，但只有 ${state.r.matched} / ${state.r.total} 頁對得上書稿開本，其餘頁面保持原樣。請確認列印時縮放為 100%，且輸出的是這本書目前的開本。`}
        </p>
      )}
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
