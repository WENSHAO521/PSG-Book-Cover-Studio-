import { useEffect, useRef, useState } from 'react';
import { formalOutputErrors } from '../core/compliance';
import { linkedRightsErrors } from '../core/publishingRules';
import { epubIsbnError } from '../core/isbn';
import { interiorOf } from '../core/interior';
import { bookOf, fullTitle, volumeName } from '../core/project';
import type { Project } from '../core/types';
import { EpubCover } from '../template/CoverBody';
import { renderToImage } from './snapshot';
import type { EpubResult } from '../interior/epub';

type State = { kind: 'idle' } | { kind: 'busy' | 'done' | 'error'; text: string };
type Preview = { project: Project; volume: number; url: string; bytes: Uint8Array };

/** 正式封面與 EPUB 套件共用相同的預覽、檢查及輸出資料。 */
export function EpubExport({ project, volume }: { project: Project; volume: number }) {
  const [state, setState] = useState<State>({ kind: 'idle' });
  const [preview, setPreview] = useState<Preview | null>(null);
  const epoch = useRef(0);
  const [packed, setPacked] = useState<{project: Project; volume: number; result: EpubResult; warnings: string[]} | null>(null);
  const [fixedPacked, setFixedPacked] = useState<{project:Project;volume:number;result:NonNullable<Awaited<ReturnType<typeof import('../interior/epubFixedPreview').buildFixedPreview>>>} | null>(null);
  const [fixedAt, setFixedAt] = useState(0);
  const [fixedHtml, setFixedHtml] = useState('');
  const [fixedError, setFixedError] = useState('');
  const fixed = fixedPacked?.project === project && fixedPacked.volume === volume ? fixedPacked.result : null;
  const [chapter, setChapter] = useState(0);
  const [chapterHtml, setChapterHtml] = useState('');
  const [previewError, setPreviewError] = useState('');
  const current = packed?.project === project && packed.volume === volume ? packed : null;
  const book = bookOf(project, volume);
  const interior = interiorOf(project);
  const errors = [...formalOutputErrors(project, 'epub', book.volumeIndex), ...linkedRightsErrors(project.content.colophon, interior, 'epub', book.volumeIndex)];
  const isbnError = epubIsbnError(project, book.volumeIndex);
  if (isbnError) errors.push(isbnError);

  useEffect(() => {
    const currentEpoch = epoch;
    currentEpoch.current++;
    setPreview(null);
    setPacked(null);
    setFixedPacked(null);
    setFixedAt(0);
    setFixedHtml('');
    setFixedError('');
    setChapter(0);
    setChapterHtml('');
    setPreviewError('');
    setState({ kind: 'idle' });
    return () => { currentEpoch.current++; };
  }, [project, volume]);

  useEffect(() => {
    let cancelled = false;
    setChapterHtml('');
    setPreviewError('');
    const path = current?.result.audit[chapter]?.path;
    if (current && path) void import('../interior/epubPreview').then(({epubChapterPreview}) => epubChapterPreview(current.result.bytes, path)).then(html => {
      if (!cancelled) setChapterHtml(html);
    }).catch(error => {
      if (!cancelled) setPreviewError(error instanceof Error ? error.message : '正文預覽失敗');
    });
    return () => { cancelled = true; };
  }, [current, chapter]);

  useEffect(() => {
    let cancelled = false;
    setFixedHtml('');
    setFixedError('');
    const path = fixed?.pages[fixedAt]?.path;
    if (fixed && path) void import('../interior/epubPreview').then(({epubFixedPagePreview})=>epubFixedPagePreview(fixed.bytes,path)).then(html=>{
      if (!cancelled) setFixedHtml(html);
    }).catch(error=>{
      if (!cancelled) setFixedError(error instanceof Error ? error.message : '固定頁面預覽失敗');
    });
    return () => { cancelled = true; };
  },[fixed,fixedAt]);

  const run = async (mode: 'cover' | 'body' | 'download' | 'fixed') => {
    const job = ++epoch.current;
    try {
      let cover = preview?.project === project && preview.volume === volume ? preview : null;
      if (!cover) {
        setState({ kind: 'busy', text: '載入封面字體與圖片…' });
        const url = await renderToImage(<EpubCover book={book} />, {
          width: 1600, format: 'jpeg', background: book.style.palette.paper,
          select: (root) => root.querySelector('[data-cover-face="front"]'), epub: true,
        });
        const image = new Image();
        image.src = url;
        await image.decode();
        const expected = book.spec.trimWidth / book.spec.trimHeight;
        if (!image.naturalWidth || !image.naturalHeight || Math.abs(image.naturalWidth / image.naturalHeight - expected) > 0.002) {
          throw new Error('封面圖片比例與原始成品尺寸不一致');
        }
        cover = { project, volume, url, bytes: new Uint8Array(await (await fetch(url)).arrayBuffer()) };
        if (job !== epoch.current) return;
        setPreview(cover);
      }
      if (mode === 'cover') {
        setState({ kind: 'done', text: '封面預覽已產生。' });
        return;
      }
      if (mode === 'fixed') {
        setState({kind:'busy',text:'準備固定版式分頁…'});
        const {buildFixedPreview} = await import('../interior/epubFixedPreview');
        const result = await buildFixedPreview(project,interior,volume,cover.bytes,()=>job===epoch.current,p=>{
          if (job===epoch.current) setState({kind:'busy',text:'固定版式分頁 '+Math.round(p*100)+'%'});
        });
        if (!result || job!==epoch.current) return;
        setFixedPacked({project,volume,result});
        setFixedAt(0);
        setState({kind:'done',text:'固定版式試驗預覽已產生（'+result.pages.length+' 頁）。尚未完成正式閱讀器與字體驗收。'+(result.warnings.length?' '+result.warnings.join('；'):'')});
        return;
      }
      setState({ kind: 'busy', text: '整理章節、圖片並檢查檔案…' });
      let ready = current;
      if (!ready) {
        const [{ buildEpub }, { checkEpub }] = await Promise.all([import('../interior/epub'), import('../interior/epubCheck')]);
        const { collectEpubFonts } = await import('../interior/epubFonts');
        const result = await buildEpub({ project, interior, volume, cover: cover.bytes, collectFonts: collectEpubFonts });
        const check = await checkEpub(result.bytes, true, result.audit);
        if (check.errors.length) throw new Error(check.errors.join('；'));
        if (job !== epoch.current) return;
        ready = { project, volume, result, warnings: [...check.warnings, ...result.fontWarnings] };
        setPacked(ready);
        setChapter(0);
      }
      const { result, warnings } = ready;
      if (mode === 'body') {
        setState({ kind: 'done', text: '已產生電子書正文預覽，章節結構與可比對文字檢查通過。' + (warnings.length ? ' ' + warnings.join('；') : '') });
        return;
      }
      if (job !== epoch.current) return;
      const name = `${(fullTitle(project.content) || project.name).replace(/[\\/:*?"<>|]/g, '_')}${project.volumes.length > 1 ? `_${volumeName(project, volume)}` : ''}.epub`;
      const href = URL.createObjectURL(new Blob([result.bytes as BlobPart], { type: 'application/epub+zip' }));
      const a = document.createElement('a');
      a.href = href;
      a.download = name;
      document.body.append(a);
      a.click();
      a.remove();
      setTimeout(() => URL.revokeObjectURL(href), 5000);
      setState({ kind: 'done', text: `已下載 ${name}（${result.chapters} 章、${result.images} 張圖、${result.notes} 條注釋）。檔案完整性及書稿區塊檢查通過。${warnings.length ? ' ' + warnings.join('；') : ''}上架前請另用 EPUBCheck 與目標閱讀器驗收。` });
    } catch (error) {
      if (job === epoch.current) setState({ kind: 'error', text: error instanceof Error ? error.message : 'EPUB 產生失敗，請再試一次。' });
    }
  };

  return (
    <section className="cmyk-export" aria-labelledby="epub-title">
      <h3 id="epub-title" className="group-title">EPUB 電子書</h3>
      <p className="note">封面以正式封面正面產生。正文為流式排版，章末附注釋與目錄；閱讀方向依書籍語言設定。</p>
      <div className="dialog-actions">
        <button type="button" className="btn btn-outline" disabled={state.kind === 'busy'} onClick={() => void run('cover')}>預覽 EPUB 封面</button>
        <button type="button" className="btn btn-outline" disabled={state.kind === 'busy' || errors.length > 0} onClick={() => void run('body')}>預覽 EPUB 正文</button>
        <button type="button" className="btn btn-outline" disabled={state.kind === 'busy' || errors.length > 0} onClick={() => void run('fixed')}>預覽固定版式（試驗）</button>
        <button type="button" className="btn btn-outline" disabled={state.kind === 'busy' || errors.length > 0} onClick={() => void run('download')}>{state.kind === 'busy' ? '產生中' : '下載 EPUB'}</button>
      </div>
      {preview?.project === project && preview.volume === volume && <figure className="epub-cover-preview">
        <img src={preview.url} alt="EPUB 封面預覽" style={{ display: 'block', maxWidth: 'min(100%, 260px)', height: 'auto' }} />
        <figcaption>電子書封面預覽</figcaption>
      </figure>}
      {current && current.result.audit.length > 0 && <section className="group" aria-label="EPUB 正文預覽">
        <label className="field"><span className="field-label">預覽章節</span>
          <select className="input" value={chapter} onChange={e => setChapter(Number(e.target.value))}>
            {current.result.audit.map((c, i) => <option key={c.path} value={i}>{i + 1}. {c.title}</option>)}
          </select>
        </label>
        <p className="note">使用實際 EPUB 內的 XHTML、CSS、圖片及字體資源；不同閱讀器仍可能有重排差異。</p>
        {previewError ? <p className="note is-warn" role="alert">{previewError}</p> : chapterHtml ? <iframe title="EPUB 正文閱讀預覽" sandbox="" srcDoc={chapterHtml} style={{width:'100%', height:'min(70vh, 720px)', border:'1px solid var(--ui-control-border)', borderRadius:'var(--ui-control-radius)', background:'#fff'}} /> : <p className="note" role="status">載入章節…</p>}
      </section>}
      {fixed && <section className="group" aria-label="EPUB 固定版式預覽">
        <p className="note">試驗功能：直接讀取打包後的固定頁面，可捲動檢視。正式下載尚未開放。</p>
        <label className="field"><span className="field-label">預覽頁面</span>
          <select className="input" value={fixedAt} onChange={e=>setFixedAt(Number(e.target.value))}>
            {fixed.pages.map((page,i)=><option key={page.path} value={i}>{i+1}. {page.label}</option>)}
          </select>
        </label>
        {fixedError ? <p className="note is-warn" role="alert">{fixedError}</p> : fixedHtml ? <iframe title="EPUB 固定頁面閱讀預覽" sandbox="" srcDoc={fixedHtml} style={{width:'100%',height:'min(70vh, 720px)',border:'1px solid var(--ui-control-border)',borderRadius:'var(--ui-control-radius)',background:'#fff'}}/> : <p className="note" role="status">載入頁面…</p>}
      </section>}
      {errors.map((error) => <p className="note is-warn" key={error}>{error}</p>)}
      {state.kind !== 'idle' && <p className={state.kind === 'error' ? 'note is-warn' : 'note'} role={state.kind === 'error' ? 'alert' : 'status'}>{state.text}</p>}
    </section>
  );
}
