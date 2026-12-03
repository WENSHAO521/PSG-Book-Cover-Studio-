import { useRef, useState } from 'react';
import { finishPdf, type FinishOptions, type FinishResult } from './pdfFinish';

/** 輸出對話框的第二步：把剛存好的 PDF 拖回來，寫入裁切框、出血框、文件資訊與書籤。 */
export function PdfFinish({ options, filename }: { options: FinishOptions; filename: string }) {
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
      setState({ kind: 'error', text: e instanceof Error && /encrypt/i.test(e.message) ? '這個 PDF 有密碼保護，無法處理。' : '讀不了這個 PDF，請確認是剛從列印視窗存下的檔案。' });
    }
  };
  return (
    <section className="pdf-finish" aria-labelledby="pdf-finish-title">
      <h3 id="pdf-finish-title" className="group-title">第二步：整理成交印 PDF</h3>
      <p className="note">瀏覽器存出的 PDF 沒有標出成品尺寸。把它拖到下面或點選，會在本機加上裁切框（TrimBox）、出血框（BleedBox）、書名作者{options.outline?.length ? '、章節書籤' : ''}，目錄條目改成可點擊跳頁，另存一份給印廠。</p>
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
      {state.kind === 'error' && <p className="note is-warn" role="alert">{state.text}</p>}
    </section>
  );
}
