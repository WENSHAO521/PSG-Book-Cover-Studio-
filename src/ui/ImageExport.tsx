import { useState } from 'react';
import { bookOf, fullTitle, volumeName } from '../core/project';
import type { Project } from '../core/types';
import { assertOnlineFontOutputAllowed } from '../core/fontChecks';
import {useEditor} from './store';
import { coverImageNode, coverSelect } from '../template/CoverBody';
import { downloadDataUrl, renderToImage } from './snapshot';
import type { ImageFormat } from './snapshot';
import { Bookshelf } from './Thumbs';

type Target = 'front' | 'spread' | 'shelf';

const TARGETS: { id: Target; label: string; detail: string }[] = [
  { id: 'front', label: '封面', detail: '網站書目、電商主圖、社群貼文' },
  { id: 'spread', label: '展開圖', detail: '給作者、編輯確認整體' },
  { id: 'shelf', label: '書架圖', detail: '全部分冊的書脊並排' },
];

const WIDTHS: Record<Target, number[]> = { front: [800, 1600, 2400], spread: [2400, 4000], shelf: [1200, 2400] };

/** 輸出 PNG／JPG 預覽圖。以成品尺寸（不含出血）渲染，不含任何校樣標記。 */
export function ImageExport({ project, volume }: { project: Project; volume: number }) {
  const [format, setFormat] = useState<ImageFormat>('jpeg');
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const book = bookOf(project, volume);
  const title = (fullTitle(project.content) || project.name).replace(/[\\/:*?"<>|]/g, '_');
  const vol = project.volumes.length > 1 ? `_${volumeName(project, volume)}` : '';

  const run = async (target: Target, width: number) => {
    setBusy(`${target}-${width}`);
    setError(null);
    try {
      const guard=()=>{const current=useEditor.getState().project;assertOnlineFontOutputAllowed(current?.id===project.id?current:project);};
      guard();
      const background = project.style.palette.paper;
      let url: string;
      if (target === 'shelf') {
        const books = project.volumes.map((_, i) => bookOf(project, i));
        url = await renderToImage(<Bookshelf books={books} height={600} />, { width, format, background: '#ffffff', select: (h) => h.querySelector('.bookshelf') });
      } else {
        url = await renderToImage(coverImageNode(book, target), { width, format, background, select: coverSelect(book, target) });
      }
      const name = target === 'shelf' ? `${title}_書架圖` : `${title}${vol}_${target === 'front' ? '封面' : '展開圖'}`;
      guard();
      await downloadDataUrl(`${name}_${width}px.${format === 'png' ? 'png' : 'jpg'}`, url);
    } catch (e) {
      setError(e instanceof Error ? e.message : '圖片輸出失敗。請確認網路能載入字型後再試一次。');
    } finally {
      setBusy(null);
    }
  };

  return (
    <section className="image-export" aria-labelledby="image-export-title">
      <h3 id="image-export-title">預覽圖片</h3>
      <div className="segmented" role="radiogroup" aria-label="圖片格式">
        {(['jpeg', 'png'] as const).map((f) => (
          <button key={f} type="button" role="radio" aria-checked={format === f} className="segment" onClick={() => setFormat(f)}>
            {f === 'jpeg' ? 'JPG（檔案小）' : 'PNG（無損）'}
          </button>
        ))}
      </div>
      <ul className="image-targets">
        {TARGETS.filter((t) => t.id !== 'shelf' || project.volumes.length > 1).map((t) => (
          <li key={t.id}>
            <div>
              <span className="image-target-name">{t.label}</span>
              <span className="image-target-detail">{t.detail}</span>
            </div>
            <div className="image-target-sizes">
              {WIDTHS[t.id].map((w) => (
                <button key={w} type="button" className="btn btn-outline btn-sm" disabled={busy !== null} onClick={() => run(t.id, w)}>
                  {busy === `${t.id}-${w}` ? '產生中' : <span className="num">{w} px</span>}
                </button>
              ))}
            </div>
          </li>
        ))}
      </ul>
      {error && <p className="dialog-alert" role="alert">{error}</p>}
      <p className="note">預覽圖是 RGB 螢幕用圖，寬度以像素計，不能取代印刷 PDF。</p>
    </section>
  );
}
