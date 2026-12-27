import { useState } from 'react';
import { bookOf, fullTitle, volumeName } from '../core/project';
import type { Project } from '../core/types';
import { assertOnlineFontOutputAllowed } from '../core/fontChecks';
import {useEditor} from './store';
import { coverImageNode, coverSelect } from '../template/CoverBody';
import { isEngineRendered } from '../template/coverTemplates';
import { downloadDataUrl, renderToImage } from './snapshot';
import type { ImageFormat } from './snapshot';
import { Bookshelf } from './Thumbs';
import { effectCss, usedProcesses } from '../template/finishes';
import { FinishDefs } from '../finish/filters';
import { finishSettingsOf } from '../finish/model';
import { EFFECT_PROOF_LABEL } from '../template/Sheet';
import type { Book } from '../core/types';
import { renderMockupImage } from './ProductMockup';
import { artKey, loadCoverArt } from './coverArtStore';
import { useFinishView } from '../finish/viewStore';
import { MOCKUP_SCENES } from '../finish/mockup';

/** 工藝效果模擬圖：把濾鏡定義、效果樣式與封面包在同一個節點裡一起截圖，右下角標示非交印。 */
function EffectImage({ book, target }: { book: Book; target: 'front' | 'spread' }) {
  return (
    <div className="psg-fx-image" style={{ position: 'relative', display: 'inline-block', lineHeight: 0 }}>
      <FinishDefs settings={finishSettingsOf(book.style)} effect />
      <style>{effectCss(book.style, '.psg-fx-image')}</style>
      <div className="psg-fx-crop">{coverImageNode(book, target)}</div>
      <span style={{ position: 'absolute', right: '1.2%', bottom: '1.2%', padding: '0.3em 0.6em', font: '500 11px/1.4 "Noto Sans TC", sans-serif', color: '#9a1b1b', background: 'rgba(255,255,255,.86)', letterSpacing: '.02em', pointerEvents: 'none' }}>
        {EFFECT_PROOF_LABEL}
      </span>
    </div>
  );
}

/**
 * 效果圖要截的節點：濾鏡定義與標示都在 .psg-fx-image 裡，所以整個包起來截圖。
 * 舊模板的封面圖沒有單獨的封面元件（整張 Jacket），這時把包裝裁到封面那一面，標示仍在右下角。
 */
export function cropEffect(host: HTMLElement, book: Book, target: 'front' | 'spread'): HTMLElement | null {
  const wrap = host.querySelector<HTMLElement>('.psg-fx-image');
  if (!wrap || target !== 'front' || isEngineRendered(book.style.template)) return wrap;
  const crop = wrap.querySelector<HTMLElement>('.psg-fx-crop');
  const face = wrap.querySelector<HTMLElement>('[data-panel="front"]');
  if (!crop || !face) return wrap;
  const cr = crop.getBoundingClientRect();
  const fr = face.getBoundingClientRect();
  wrap.style.width = `${fr.width}px`;
  wrap.style.height = `${fr.height}px`;
  wrap.style.overflow = 'hidden';
  crop.style.marginLeft = `${cr.left - fr.left}px`;
  crop.style.marginTop = `${cr.top - fr.top}px`;
  return wrap;
}

type Target = 'front' | 'spread' | 'shelf' | 'mockup';

const TARGETS: { id: Target; label: string; detail: string }[] = [
  { id: 'front', label: '封面', detail: '網站書目、電商主圖、社群貼文' },
  { id: 'spread', label: '展開圖', detail: '給作者、編輯確認整體' },
  { id: 'shelf', label: '書架圖', detail: '全部分冊的書脊並排' },
  { id: 'mockup', label: '成品樣張', detail: '立體書本示意（含工藝效果與紙張質感），場景與紙張依畫布「成品樣張」的設定' },
];

const WIDTHS: Record<Target, number[]> = { front: [800, 1600, 2400], spread: [2400, 4000], shelf: [1200, 2400], mockup: [1600, 2400] };

/** 輸出 PNG／JPG 預覽圖。以成品尺寸（不含出血）渲染，不含任何校樣標記。 */
export function ImageExport({ project, volume }: { project: Project; volume: number }) {
  const [format, setFormat] = useState<ImageFormat>('jpeg');
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [effect, setEffect] = useState(false);
  const book = bookOf(project, volume);
  const hasFinish = usedProcesses(project.style).length > 0;
  const fx = effect && hasFinish;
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
      const mockup = useFinishView.getState().mockup;
      if (target === 'mockup') {
        url = await renderMockupImage(book, mockup, width, format, (await loadCoverArt(artKey(project, volume))).cover);
      } else if (target === 'shelf') {
        const books = project.volumes.map((_, i) => bookOf(project, i));
        url = await renderToImage(<Bookshelf books={books} height={600} />, { width, format, background: '#ffffff', select: (h) => h.querySelector('.bookshelf') });
      } else {
        url = fx
          ? await renderToImage(<EffectImage book={book} target={target} />, { width, format, background, select: (h) => cropEffect(h, book, target) })
          : await renderToImage(coverImageNode(book, target), { width, format, background, select: coverSelect(book, target) });
      }
      const scene = MOCKUP_SCENES.find((x) => x.id === mockup.scene)?.label ?? '';
      const name = target === 'shelf' ? `${title}_書架圖` : target === 'mockup' ? `${title}${vol}_成品樣張_${scene}` : `${title}${vol}_${target === 'front' ? '封面' : '展開圖'}${fx ? '_工藝效果模擬' : ''}`;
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
      {hasFinish && (
        <label className="toggle">
          <input type="checkbox" checked={effect} onChange={(e) => setEffect(e.target.checked)} />
          <span>加上特殊工藝效果（螢幕模擬，圖上標示非交印）</span>
        </label>
      )}
      <ul className="image-targets">
        {TARGETS.filter((t) => t.id !== 'shelf' || (project.volumes.length > 1 && !fx)).map((t) => (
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
