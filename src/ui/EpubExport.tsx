import { useEffect, useRef, useState } from 'react';
import { formalOutputErrors } from '../core/compliance';
import { linkedRightsErrors } from '../core/publishingRules';
import { epubIsbnError } from '../core/isbn';
import { interiorOf } from '../core/interior';
import { bookOf, fullTitle, volumeName } from '../core/project';
import type { Project } from '../core/types';
import { EpubCover } from '../template/CoverBody';
import { renderToImage } from './snapshot';

type State = { kind: 'idle' } | { kind: 'busy' | 'done' | 'error'; text: string };
type Preview = { project: Project; volume: number; url: string; bytes: Uint8Array };

/** 正式封面與 EPUB 套件共用相同的預覽、檢查及輸出資料。 */
export function EpubExport({ project, volume }: { project: Project; volume: number }) {
  const [state, setState] = useState<State>({ kind: 'idle' });
  const [preview, setPreview] = useState<Preview | null>(null);
  const epoch = useRef(0);
  const book = bookOf(project, volume);
  const interior = interiorOf(project);
  const errors = [...formalOutputErrors(project, 'epub', book.volumeIndex), ...linkedRightsErrors(project.content.colophon, interior, 'epub', book.volumeIndex)];
  const isbnError = epubIsbnError(project, book.volumeIndex);
  if (isbnError) errors.push(isbnError);

  useEffect(() => {
    const currentEpoch = epoch;
    currentEpoch.current++;
    setPreview(null);
    setState({ kind: 'idle' });
    return () => { currentEpoch.current++; };
  }, [project, volume]);

  const run = async (download: boolean) => {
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
      if (!download) {
        setState({ kind: 'done', text: '封面預覽已產生。' });
        return;
      }
      setState({ kind: 'busy', text: '整理章節、圖片並檢查檔案…' });
      const [{ buildEpub }, { checkEpub }] = await Promise.all([import('../interior/epub'), import('../interior/epubCheck')]);
      const { collectEpubFonts } = await import('../interior/epubFonts');
      const result = await buildEpub({ project, interior, volume, cover: cover.bytes, collectFonts: collectEpubFonts });
      const check = await checkEpub(result.bytes);
      if (check.errors.length) throw new Error(check.errors.join('；'));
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
      setState({ kind: 'done', text: `已下載 ${name}（${result.chapters} 章、${result.images} 張圖、${result.notes} 條注釋）。檔案完整性檢查通過。${[...check.warnings, ...result.fontWarnings].length ? ' ' + [...check.warnings, ...result.fontWarnings].join('；') : ''}上架前請另用 EPUBCheck 與目標閱讀器驗收。` });
    } catch (error) {
      if (job === epoch.current) setState({ kind: 'error', text: error instanceof Error ? error.message : 'EPUB 產生失敗，請再試一次。' });
    }
  };

  return (
    <section className="cmyk-export" aria-labelledby="epub-title">
      <h3 id="epub-title" className="group-title">EPUB 電子書</h3>
      <p className="note">封面以正式封面正面產生。正文為流式排版，章末附注釋與目錄；閱讀方向依書籍語言設定。</p>
      <div className="dialog-actions">
        <button type="button" className="btn btn-outline" disabled={state.kind === 'busy'} onClick={() => void run(false)}>預覽 EPUB 封面</button>
        <button type="button" className="btn btn-outline" disabled={state.kind === 'busy' || errors.length > 0} onClick={() => void run(true)}>{state.kind === 'busy' ? '產生中' : '下載 EPUB'}</button>
      </div>
      {preview?.project === project && preview.volume === volume && <figure className="epub-cover-preview">
        <img src={preview.url} alt="EPUB 封面預覽" style={{ display: 'block', maxWidth: 'min(100%, 260px)', height: 'auto' }} />
        <figcaption>電子書封面預覽</figcaption>
      </figure>}
      {errors.map((error) => <p className="note is-warn" key={error}>{error}</p>)}
      {state.kind !== 'idle' && <p className={state.kind === 'error' ? 'note is-warn' : 'note'} role={state.kind === 'error' ? 'alert' : 'status'}>{state.text}</p>}
    </section>
  );
}
