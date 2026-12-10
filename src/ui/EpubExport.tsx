import { useEffect, useRef, useState } from 'react';
import { formalOutputErrors } from '../core/compliance';
import { assertOnlineFontOutputAllowed } from '../core/fontChecks';
import { linkedRightsErrors } from '../core/publishingRules';
import { epubIsbnError } from '../core/isbn';
import { interiorOf } from '../core/interior';
import { bookOf, fullTitle, volumeName } from '../core/project';
import type { Project } from '../core/types';
import { EpubCover } from '../template/CoverBody';
import { renderToImage } from './snapshot';
import type { EpubAuditChapter } from '../interior/epubAudit';

type State = { kind: 'idle' } | { kind: 'busy' | 'done' | 'error'; text: string };
type Preview = { project: Project; volume: number; url: string; bytes: Uint8Array };
type PackagePreview = { project: Project; volume: number; bytes: Uint8Array; srcDoc: string; summary: string; audit: EpubAuditChapter[] };

/** 最近一次產生的電子書封面。只改正文時封面資料不變，不必再擷取一次（擷取封面要嵌入字體，最花時間）。 */
let lastCover: { key: string; url: string; bytes: Uint8Array } | null = null;

function saveEpub(bytes: Uint8Array, name: string) {
  const href = URL.createObjectURL(new Blob([bytes as BlobPart], { type: 'application/epub+zip' }));
  const a = document.createElement('a');
  a.href = href;
  a.download = name;
  document.body.append(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(href), 5000);
}

/** 正式封面與 EPUB 套件共用相同的預覽、檢查及輸出資料。 */
export function EpubExport({ project, volume, colophonOnly = false }: { project: Project; volume: number; colophonOnly?: boolean }) {
  const [state, setState] = useState<State>({ kind: 'idle' });
  const [preview, setPreview] = useState<Preview | null>(null);
  const [packaged, setPackaged] = useState<PackagePreview | null>(null);
  const [readerWidth, setReaderWidth] = useState('auto');
  const epoch = useRef(0);
  const [fixedPacked, setFixedPacked] = useState<{project:Project;volume:number;result:NonNullable<Awaited<ReturnType<typeof import('../interior/epubFixedPreview').buildFixedPreview>>>} | null>(null);
  const [fixedAt, setFixedAt] = useState(0);
  const [fixedHtml, setFixedHtml] = useState('');
  const [fixedError, setFixedError] = useState('');
  const fixed = fixedPacked?.project === project && fixedPacked.volume === volume ? fixedPacked.result : null;
  const [chapter, setChapter] = useState(0);
  const [chapterHtml, setChapterHtml] = useState('');
  const [previewError, setPreviewError] = useState('');
  const current=packaged?.project===project&&packaged.volume===volume?packaged:null;
  const book = bookOf(project, volume);
  const interior = interiorOf(project);
  const errors = [...formalOutputErrors(project, 'epub', book.volumeIndex), ...linkedRightsErrors(project.content.colophon, interior, 'epub', book.volumeIndex, book.volumeId)];
  const isbnError = epubIsbnError(project, book.volumeIndex);
  if (isbnError) errors.push(isbnError);

  useEffect(() => {
    const currentEpoch = epoch;
    currentEpoch.current++;
    setPreview(null);
    setPackaged(null);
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
    const path = current?.audit[chapter]?.path;
    if (!colophonOnly && current && path) void import('../interior/epubPreview').then(({epubChapterPreview}) => epubChapterPreview(current.bytes, path)).then(html => {
      if (!cancelled) setChapterHtml(html);
    }).catch(error => {
      if (!cancelled) setPreviewError(error instanceof Error ? error.message : '正文預覽失敗');
    });
    return () => { cancelled = true; };
  }, [current, chapter, colophonOnly]);

  useEffect(() => {
    let cancelled = false;
    setFixedHtml('');
    setFixedError('');
    const path = fixed?.pages[fixedAt]?.path;
    if (!colophonOnly && fixed && path) void import('../interior/epubPreview').then(({epubFixedPagePreview})=>epubFixedPagePreview(fixed.bytes,path)).then(html=>{
      if (!cancelled) setFixedHtml(html);
    }).catch(error=>{
      if (!cancelled) setFixedError(error instanceof Error ? error.message : '固定頁面預覽失敗');
    });
    return () => { cancelled = true; };
  },[fixed,fixedAt,colophonOnly]);

  const epubName = (suffix: string) => `${(fullTitle(project.content) || project.name).replace(/[\\/:*?"<>|]/g, '_')}${project.volumes.length > 1 ? `_${volumeName(project, volume)}` : ''}${suffix}.epub`;

  const run = async (mode: 'cover' | 'colophon' | 'body' | 'fixed' | 'fixed-download' | 'download') => {
    if (mode !== 'cover' && errors.length) return;
    const job = ++epoch.current;
    try {
      assertOnlineFontOutputAllowed(project);
      let cover = preview?.project === project && preview.volume === volume ? preview : null;
      const coverKey = JSON.stringify(book);
      if (!cover && lastCover?.key === coverKey) {
        cover = { project, volume, url: lastCover.url, bytes: lastCover.bytes };
        setPreview(cover);
      }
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
        lastCover = { key: coverKey, url: cover.url, bytes: cover.bytes };
        if (job !== epoch.current) return;
        setPreview(cover);
      }
      if (mode === 'cover') {
        setState({ kind: 'done', text: '封面預覽已產生。' });
        return;
      }
      if (mode === 'fixed' || mode === 'fixed-download') {
        let result = fixedPacked?.project === project && fixedPacked.volume === volume ? fixedPacked.result : null;
        if (!result) {
          setState({kind:'busy',text:'準備固定版式分頁…'});
          const {buildFixedPreview} = await import('../interior/epubFixedPreview');
          result = await buildFixedPreview(project,interior,volume,cover.bytes,()=>job===epoch.current,p=>{
            if (job===epoch.current) setState({kind:'busy',text:'固定版式分頁 '+Math.round(p*100)+'%'});
          });
          if (!result || job!==epoch.current) return;
          setFixedPacked({project,volume,result});
          setFixedAt(0);
        }
        const note = '（'+result.pages.length+' 頁）。檔案完整性、頁面資源及注釋連結檢查通過。'+(result.warnings.length?' '+result.warnings.join('；'):'')+'上架前請另用 EPUBCheck 與目標閱讀器驗收。';
        if (mode === 'fixed') {
          setState({kind:'done',text:'已從固定版式 EPUB 讀取頁面。下載將使用相同套件'+note});
          return;
        }
        assertOnlineFontOutputAllowed(project);
        const name = epubName('_固定版式');
        saveEpub(result.bytes, name);
        setState({kind:'done',text:'已下載 '+name+note});
        return;
      }
      let artifact = packaged?.project === project && packaged.volume === volume ? packaged : null;
      if (!artifact) {
        setState({ kind: 'busy', text: '打包正式 EPUB、檢查檔案及讀取版權頁…' });
        const [{ buildEpub }, { checkEpub }, { readEpubColophonPreview }] = await Promise.all([
          import('../interior/epub'), import('../interior/epubCheck'), import('../interior/epubColophonPreview'),
        ]);
        const { collectEpubFonts } = await import('../interior/epubFonts');
        const result = await buildEpub({ project, interior, volume, cover: cover.bytes, collectFonts: collectEpubFonts });
        const check = await checkEpub(result.bytes,true,result.audit);
        if (check.errors.length) throw new Error(check.errors.join('；'));
        if (job !== epoch.current) return;
        const reader = await readEpubColophonPreview(result.bytes);
        if (job !== epoch.current) return;
        const warnings = [...check.warnings,...result.fontWarnings,...result.layoutWarnings];
        artifact = { project,volume,bytes:result.bytes,srcDoc:reader.srcDoc,audit:result.audit,
          summary: `（${result.chapters} 章、${result.images} 張圖、${result.notes} 條注釋）。檔案完整性及書稿區塊檢查通過。${warnings.length ? ' ' + warnings.join('；') : ''}上架前請另用 EPUBCheck 與目標閱讀器驗收。` };
        setPackaged(artifact);
        setChapter(0);
      }
      if (mode === 'body') {
        setState({kind:'done',text:'已從正式 EPUB 讀取正文。下載將使用相同套件。'+artifact.summary});
        return;
      }
      if (mode === 'colophon') {
        setState({kind:'done',text:'已從正式 EPUB 讀取版權頁。下載將使用相同套件。' + artifact.summary});
        return;
      }
      if (job !== epoch.current) return;
      assertOnlineFontOutputAllowed(project);
      const name = epubName('');
      saveEpub(artifact.bytes, name);
      setState({ kind: 'done', text: '已下載 ' + name + artifact.summary });
    } catch (error) {
      if (job === epoch.current) setState({ kind: 'error', text: error instanceof Error ? error.message : 'EPUB 產生失敗，請再試一次。' });
    }
  };

  return (
    <section className="cmyk-export epub-colophon-export" aria-label={colophonOnly ? "EPUB 正式版權頁" : "EPUB 電子書"}>
      <h3 className="group-title">{colophonOnly ? "EPUB 正式版權頁" : "EPUB 電子書"}</h3>
      <p className="note">封面以正式封面正面產生。「下載 EPUB」為可重排版本，章末附注釋與目錄；「下載固定版式 EPUB」逐頁保留紙本版面（含頁面圖片與章首裝飾），適合圖文書。閱讀方向依書籍語言設定。</p>
      <div className="dialog-actions">
        {!colophonOnly && <button type="button" className="btn btn-outline" disabled={state.kind === 'busy'} onClick={() => void run('cover')}>預覽 EPUB 封面</button>}
        <button type="button" className="btn btn-outline" disabled={state.kind === 'busy' || errors.length > 0} onClick={() => void run('colophon')}>預覽 EPUB 正式版權頁</button>
        {!colophonOnly&&<><button type="button" className="btn btn-outline" disabled={state.kind === 'busy' || errors.length > 0} onClick={() => void run('body')}>預覽 EPUB 正文</button><button type="button" className="btn btn-outline" disabled={state.kind === 'busy' || errors.length > 0} onClick={() => void run('fixed')}>預覽固定版式</button></>}
        <button type="button" className="btn btn-outline" disabled={state.kind === 'busy' || errors.length > 0} onClick={() => void run('download')}>{state.kind === 'busy' ? '產生中' : '下載 EPUB'}</button>
        {!colophonOnly && <button type="button" className="btn btn-outline" disabled={state.kind === 'busy' || errors.length > 0} onClick={() => void run('fixed-download')}>下載固定版式 EPUB</button>}
      </div>
      {!colophonOnly && preview?.project === project && preview.volume === volume && <figure className="epub-cover-preview">
        <img src={preview.url} alt="EPUB 封面預覽" style={{ display: 'block', maxWidth: 'min(100%, 260px)', height: 'auto' }} />
        <figcaption>電子書封面預覽</figcaption>
      </figure>}
      {packaged?.project === project && packaged.volume === volume && <div className="epub-colophon-reader">
        <label>閱讀寬度 <select className="input" value={readerWidth} onChange={e=>setReaderWidth(e.target.value)}><option value="auto">適合寬度</option><option value="320">320 px</option><option value="480">480 px</option><option value="768">768 px</option></select></label>
        <p className="note">來自正式 EPUB 套件的 XHTML 與 CSS；閱讀器可能使用不同字體及重排規則。</p>
        <div className="epub-colophon-scroll"><iframe title="EPUB 正式版權頁預覽" sandbox="" srcDoc={packaged.srcDoc} style={{width:readerWidth==='auto'?'100%':readerWidth+'px',height:560,border:0,background:'#fff'}} /></div>
      </div>}
      {!colophonOnly && current && current.audit.length > 0 && <section className="group" aria-label="EPUB 正文預覽">
        <label className="field"><span className="field-label">預覽章節</span>
          <select className="input" value={chapter} onChange={e => setChapter(Number(e.target.value))}>
            {current.audit.map((c, i) => <option key={c.path} value={i}>{i + 1}. {c.title}</option>)}
          </select>
        </label>
        <p className="note">使用實際 EPUB 內的 XHTML、CSS、圖片及字體資源；不同閱讀器仍可能有重排差異。</p>
        {previewError ? <p className="note is-warn" role="alert">{previewError}</p> : chapterHtml ? <iframe title="EPUB 正文閱讀預覽" sandbox="" srcDoc={chapterHtml} style={{width:'100%', height:'min(70vh, 720px)', border:'1px solid var(--ui-control-border)', borderRadius:'var(--ui-control-radius)', background:'#fff'}} /> : <p className="note" role="status">載入章節…</p>}
      </section>}
      {!colophonOnly && fixed && <section className="group" aria-label="EPUB 固定版式預覽">
        <p className="note">直接讀取打包後的固定版式頁面，與紙本版面逐頁一致；下載使用相同套件。</p>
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
