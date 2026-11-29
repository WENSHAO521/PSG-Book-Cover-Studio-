import { useState } from 'react';
import { linkedRightsErrors, publishingOutputErrors } from '../core/publishingRules';
import { epubIsbnError } from '../core/isbn';
import { interiorOf } from '../core/interior';
import { bookOf, fullTitle, volumeName } from '../core/project';
import type { Project } from '../core/types';
import { Jacket } from '../template/Jacket';
import { renderToImage } from './snapshot';

/** 內文輸出對話框裡的 EPUB：本冊一個檔，封面取自封面設計的正面。 */
export function EpubExport({ project, volume }: { project: Project; volume: number }) {
  const [state, setState] = useState<{ kind: 'idle' } | { kind: 'busy'; text: string } | { kind: 'done'; text: string } | { kind: 'error'; text: string }>({ kind: 'idle' });
  const book = bookOf(project, volume);
  const interior = interiorOf(project);
  const colophon = project.content.colophon;
  const errors = [...publishingOutputErrors(colophon, 'epub'), ...linkedRightsErrors(colophon, interior, 'epub', book.volumeIndex)];
  const isbnError = epubIsbnError(project.volumes[book.volumeIndex]?.epubIsbn ?? '',
    [...project.volumes.map((item) => item.isbn), project.set?.isbn ?? '']);
  if (isbnError) errors.push(isbnError);
  const run = async () => {
    try {
      setState({ kind: 'busy', text: '產生封面圖…' });
      let cover: Uint8Array | undefined;
      try {
        const url = await renderToImage(<Jacket book={book} />, { width: 1600, format: 'jpeg', background: book.style.palette.paper, select: (h) => h.querySelector('[data-panel="front"]') });
        cover = new Uint8Array(await (await fetch(url)).arrayBuffer());
      } catch {
        cover = undefined;
      }
      setState({ kind: 'busy', text: '整理章節與圖片…' });
      const { buildEpub } = await import('../interior/epub');
      const r = await buildEpub({ project, interior, volume, cover });
      const name = `${(fullTitle(project.content) || project.name).replace(/[\\/:*?"<>|]/g, '_')}${project.volumes.length > 1 ? `_${volumeName(project, volume)}` : ''}.epub`;
      const href = URL.createObjectURL(new Blob([r.bytes as BlobPart], { type: 'application/epub+zip' }));
      const a = document.createElement('a');
      a.href = href;
      a.download = name;
      document.body.append(a);
      a.click();
      a.remove();
      setTimeout(() => URL.revokeObjectURL(href), 5000);
      setState({ kind: 'done', text: `已下載 ${name}（${r.chapters} 章、${r.images} 張圖、${r.notes} 條注釋${cover ? '，含封面' : '，封面圖產生失敗，未附封面'}）。` });
    } catch {
      setState({ kind: 'error', text: 'EPUB 產生失敗，請再試一次。' });
    }
  };
  return (
    <section className="cmyk-export" aria-labelledby="epub-title">
      <h3 id="epub-title" className="group-title">EPUB 電子書</h3>
      <p className="note">EPUB 3 流式版面：文字隨閱讀器重排，頁下注改為章末注並互相連結，附目錄、封面與書目資料；直排書設為右翻直書。書末索引因為沒有頁碼不收。上架前建議用 EPUBCheck 驗證；電子書應另申請書號。</p>
      <div className="dialog-actions">
        <button type="button" className="btn btn-outline" disabled={state.kind === 'busy' || errors.length > 0} onClick={run}>{state.kind === 'busy' ? '產生中' : '下載 EPUB'}</button>
      </div>
      {errors.map((error) => <p className="note is-warn" key={error}>{error}</p>)}
      {state.kind === 'busy' && <p className="note" role="status">{state.text}</p>}
      {state.kind === 'done' && <p className="note" role="status">{state.text}</p>}
      {state.kind === 'error' && <p className="note is-warn" role="alert">{state.text}</p>}
    </section>
  );
}
