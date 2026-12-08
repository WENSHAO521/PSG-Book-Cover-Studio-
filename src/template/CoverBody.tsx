import { flaps, mmToPx, PRINT_SCALE, PX_PER_MM } from '../core/geometry';
import type { Book } from '../core/types';
import { MasterCover } from '../cover/engine/MasterCover';
import { ThumbArtCtx } from '../cover/masters/kit';
import { geoForBook } from '../cover/engine/geometry';
import { isEngineRendered } from './coverTemplates';
import { Jacket } from './Jacket';

/**
 * 正式編輯器的封面入口，取代直接使用 Jacket 的地方（畫布、縮圖、印張、圖片與 EPUB 輸出）。
 *
 * - 19 款退役舊模板：原封不動交給 Jacket，外觀零改動。
 * - 文衡（classic）與 A–E 版式母版：交給母版引擎（MasterCover），外層換回 Jacket 的設計比例（593 px = 240 mm），
 *   左上角對齊淨尺寸的裁切線，出血落在框外，所以呼叫端的縮放、位移與裁切照舊。
 *
 * 根節點都帶 data-cover，輸出時用 [data-cover] 選取整張展開面。
 */
/** thumb：畫面縮圖，館藏圖改用小尺寸版本。 */
export function CoverBody({ book, screen = false, thumb = false }: { book: Book; screen?: boolean; thumb?: boolean }) {
  if (!isEngineRendered(book.style.template)) return <Jacket book={book} screen={screen} />;
  const g = geoForBook(book);
  const f = flaps(book.spec);
  const b = g.b * PX_PER_MM;
  return (
    <div
      className="psg-cover-engine"
      data-cover=""
      data-template={book.style.template}
      data-binding={book.spec.binding}
      style={{ position: 'relative', overflow: screen ? 'hidden' : undefined, width: mmToPx(f.back + 2 * book.spec.trimWidth + book.spec.spine + f.front), height: mmToPx(book.spec.trimHeight) }}
    >
      <div style={{ position: 'absolute', left: -b, top: -b, transform: `scale(${1 / PRINT_SCALE})`, transformOrigin: '0 0' }}>
        <ThumbArtCtx.Provider value={thumb}>
          <MasterCover book={book} masterId={book.style.template === 'classic' ? 'pcm-wenheng' : book.style.template} palette="book" />
        </ThumbArtCtx.Provider>
      </div>
    </div>
  );
}

/** 展開面上某一面（封面、封底、書脊）在設計比例下的位置與寬度（px）。 */
export function panelBox(book: Book, key: 'front' | 'back' | 'spine') {
  const f = flaps(book.spec);
  const W = book.spec.trimWidth;
  const x = key === 'back' ? f.back : key === 'spine' ? f.back + W : f.back + W + book.spec.spine;
  const w = key === 'spine' ? book.spec.spine : W;
  return { x: mmToPx(x), w: mmToPx(w), h: mmToPx(book.spec.trimHeight) };
}

/** 只顯示某一面、裁在淨尺寸內的封面（新母版輸出單面圖片用；圖層畫在整張展開面上，不能只擷取面板節點）。 */
export function CoverFace({ book, face }: { book: Book; face: 'front' | 'back' | 'spine' }) {
  const p = panelBox(book, face);
  return (
    <div className="psg-cover-face" data-cover-face={face} style={{ position: 'relative', width: p.w, height: p.h, overflow: 'hidden' }}>
      <div style={{ position: 'absolute', left: -p.x, top: 0 }}>
        <CoverBody book={book} />
      </div>
    </div>
  );
}

/** 電子書封面以整張正式設計為來源，裁切成品正面。 */
export function EpubCover({ book }: { book: Book }) {
  return <CoverFace book={book} face="front" />;
}

/**
 * 圖片與 EPUB 輸出：要渲染的節點與要擷取的元素。
 * 退役舊模板照舊擷取 Jacket 的封面面板或整張展開面；文衡與 A–E 的圖層畫在整張展開面上，封面圖改用 CoverFace 裁出。
 */
export function coverImageNode(book: Book, target: 'front' | 'spread') {
  return target === 'front' && isEngineRendered(book.style.template) ? <CoverFace book={book} face="front" /> : <CoverBody book={book} />;
}

export function coverSelect(book: Book, target: 'front' | 'spread') {
  const engine = isEngineRendered(book.style.template);
  return (h: HTMLElement) =>
    h.querySelector<HTMLElement>(target === 'front' ? (engine ? '.psg-cover-face' : '[data-panel="front"]') : engine ? '.psg-cover-engine' : '.psg-jacket');
}
