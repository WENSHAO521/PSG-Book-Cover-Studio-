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

type State = { kind: 'idle' } | { kind: 'busy' | 'done' | 'error'; text: string };
type Preview = { project: Project; volume: number; url: string; bytes: Uint8Array };
type PackagePreview = { project: Project; volume: number; bytes: Uint8Array; srcDoc: string; summary: string };

/** 正式封面與 EPUB 套件共用相同的預覽、檢查及輸出資料。 */
export function EpubExport({ project, volume, colophonOnly = false }: { project: Project; volume: number; colophonOnly?: boolean }) {
  const [state, setState] = useState<State>({ kind: 'idle' });
  const [preview, setPreview] = useState<Preview | null>(null);
  const [packaged, setPackaged] = useState<PackagePreview | null>(null);
  const [readerWidth, setReaderWidth] = useState('auto');
  const epoch = useRef(0);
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
    setState({ kind: 'idle' });
    return () => { currentEpoch.current++; };
  }, [project, volume]);

  const run = async (mode: 'cover' | 'colophon' | 'download') => {
    if (mode !== 'cover' && errors.length) return;
    const job = ++epoch.current;
    try {
      assertOnlineFontOutputAllowed(project);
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
      let artifact = packaged?.project === project && packaged.volume === volume ? packaged : null;
      if (!artifact) {
        setState({ kind: 'busy', text: '打包正式 EPUB、檢查檔案及讀取版權頁…' });
        const [{ buildEpub }, { checkEpub }, { readEpubColophonPreview }] = await Promise.all([
          import('../interior/epub'), import('../interior/epubCheck'), import('../interior/epubColophonPreview'),
        ]);
        const { collectEpubFonts } = await import('../interior/epubFonts');
        const result = await buildEpub({ project, interior, volume, cover: cover.bytes, collectFonts: collectEpubFonts });
        const check = await checkEpub(result.bytes);
        if (check.errors.length) throw new Error(check.errors.join('；'));
        if (job !== epoch.current) return;
        const reader = await readEpubColophonPreview(result.bytes);
        if (job !== epoch.current) return;
        const warnings = [...check.warnings,...result.fontWarnings];
        artifact = { project,volume,bytes:result.bytes,srcDoc:reader.srcDoc,
          summary: `（${result.chapters} 章、${result.images} 張圖、${result.notes} 條注釋）。檔案完整性檢查通過。${warnings.length ? ' ' + warnings.join('；') : ''}上架前請另用 EPUBCheck 與目標閱讀器驗收。` };
        setPackaged(artifact);
      }
      if (mode === 'colophon') {
        setState({kind:'done',text:'已從正式 EPUB 讀取版權頁。下載將使用相同套件。' + artifact.summary});
        return;
      }
      const name = `${(fullTitle(project.content) || project.name).replace(/[\\/:*?"<>|]/g, '_')}${project.volumes.length > 1 ? `_${volumeName(project, volume)}` : ''}.epub`;
      const href = URL.createObjectURL(new Blob([artifact.bytes as BlobPart], { type: 'application/epub+zip' }));
      const a = document.createElement('a');
      a.href = href;
      a.download = name;
      document.body.append(a);
      a.click();
      a.remove();
      setTimeout(() => URL.revokeObjectURL(href), 5000);
      setState({ kind: 'done', text: '已下載 ' + name + artifact.summary });
    } catch (error) {
      if (job === epoch.current) setState({ kind: 'error', text: error instanceof Error ? error.message : 'EPUB 產生失敗，請再試一次。' });
    }
  };

  return (
    <section className="cmyk-export epub-colophon-export" aria-label={colophonOnly ? "EPUB 正式版權頁" : "EPUB 電子書"}>
      <h3 className="group-title">{colophonOnly ? "EPUB 正式版權頁" : "EPUB 電子書"}</h3>
      <p className="note">封面以正式封面正面產生。正文為流式排版，章末附注釋與目錄；閱讀方向依書籍語言設定。</p>
      <div className="dialog-actions">
        {!colophonOnly && <button type="button" className="btn btn-outline" disabled={state.kind === 'busy'} onClick={() => void run('cover')}>預覽 EPUB 封面</button>}
        <button type="button" className="btn btn-outline" disabled={state.kind === 'busy' || errors.length > 0} onClick={() => void run('colophon')}>預覽 EPUB 正式版權頁</button>
        <button type="button" className="btn btn-outline" disabled={state.kind === 'busy' || errors.length > 0} onClick={() => void run('download')}>{state.kind === 'busy' ? '產生中' : '下載 EPUB'}</button>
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
      {errors.map((error) => <p className="note is-warn" key={error}>{error}</p>)}
      {state.kind !== 'idle' && <p className={state.kind === 'error' ? 'note is-warn' : 'note'} role={state.kind === 'error' ? 'alert' : 'status'}>{state.text}</p>}
    </section>
  );
}
