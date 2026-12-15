import { memo, startTransition, useDeferredValue, useEffect, useRef, useState } from 'react';
import { shallow } from 'zustand/shallow';
import { useLazyMount } from './useLazyMount';
import { geometry, PX_PER_MM } from '../core/geometry';
import type { Book } from '../core/types';
import { bookOf } from '../core/project';
import { OWN_BOOKS } from '../cover/masters/books';
import { sampleProject } from '../cover/masters/content';
import { CoverBody } from '../template/CoverBody';
import { coverTemplateDef, PICKABLE_BY_SERIES, pickableOf } from '../template/coverTemplates';
import { masterCode } from '../template/masters/registry';
import { VOLUME_MARKS, volumeNumber } from '../template/templates';
import type { Palette } from '../core/types';

/** Book 是每次 bookOf 新建的包裝；只比較實際影響縮圖的資料。
 * Immer 保證未變動的子物件引用不變。精裝 spec、全套 set 則可能是新包裝。 */
export function sameThumbBook(a: Book, b: Book): boolean {
  if (a === b) return true;
  const { style: as, spec: ap, set: at, ...ar } = a;
  const { style: bs, spec: bp, set: bt, ...br } = b;
  return shallow(ar, br) && shallow(as, bs) && shallow(ap, bp) && shallow(at, bt);
}

/**
 * 縮圖用的書稿：停手一下才更新。膠片條與目前母版縮圖每格都是一整張封面（含自動縮字量測），
 * 打字或拖動樣式時每個字都重畫十幾張封面會拖慢輸入；畫布照常即時更新，縮圖等停手後一次跟上。
 * 換分冊、換書稿或第一次顯示時立即更新。
 */
export const THUMB_SETTLE_MS = 450;
export function useSettledBook(book: Book, ms = THUMB_SETTLE_MS): Book {
  const [settled, setSettled] = useState(book);
  const immediate = settled.volumeIndex !== book.volumeIndex || settled.volumeCount !== book.volumeCount;
  useEffect(() => {
    if (sameThumbBook(settled, book)) return;
    if (immediate) { setSettled(book); return; }
    // 以 transition 更新：十幾張縮圖分段畫，中途有按鍵或點擊會先處理，不會凍住一整段
    const t = window.setTimeout(() => startTransition(() => setSettled(book)), ms);
    return () => window.clearTimeout(t);
  }, [book, settled, immediate, ms]);
  return immediate ? book : settled;
}

/** 只顯示封面這一面的縮圖。 */
export const FrontThumb = memo(function FrontThumb({ book, height }: { book: Book; height: number }) {
  const g = geometry(book.spec, 'digital');
  const front = g.panels.find((p) => p.key === 'front')!;
  const scale = height / (g.trim.height * PX_PER_MM);
  return (
    <div className="thumb" data-face="front" style={{ width: front.width * PX_PER_MM * scale, height }} aria-hidden="true">
      <div style={{ transform: `translateX(${-front.x * PX_PER_MM * scale}px) scale(${scale})`, transformOrigin: '0 0' }}>
        <CoverBody book={book} thumb />
      </div>
    </div>
  );
}, (a, b) => a.height === b.height && sameThumbBook(a.book, b.book));

/** 只顯示封底這一面的縮圖。 */
export const BackThumb = memo(function BackThumb({ book, height }: { book: Book; height: number }) {
  const g = geometry(book.spec, 'digital');
  const back = g.panels.find((p) => p.key === 'back')!;
  const scale = height / (g.trim.height * PX_PER_MM);
  return (
    <div className="thumb" data-face="back" style={{ width: back.width * PX_PER_MM * scale, height }} aria-hidden="true">
      <div style={{ transform: `translateX(${-back.x * PX_PER_MM * scale}px) scale(${scale})`, transformOrigin: '0 0' }}>
        <CoverBody book={book} thumb />
      </div>
    </div>
  );
}, (a, b) => a.height === b.height && sameThumbBook(a.book, b.book));

/** 進入視窗附近才渲染縮圖：每款母版都是一整張展開面，一次全畫會拖慢面板。 */
function LazyThumb({ book, height }: { book: Book; height: number }) {
  const ref = useRef<HTMLDivElement>(null);
  const seen = useLazyMount(ref, '200px');
  const g = geometry(book.spec, 'digital');
  const front = g.panels.find((p) => p.key === 'front')!;
  if (seen) return <FrontThumb book={book} height={height} />;
  return <div ref={ref} className="thumb" style={{ width: (front.width / g.trim.height) * height, height, background: book.style.palette.paper }} aria-hidden="true" />;
}

/**
 * 封面母版選擇器：01–50 依書系分組，縮圖保留各母版預設配色；書稿操作優先，縮圖可稍後更新。
 * 退役舊模板不列，但書稿若仍在用，頂端另列一格標明，保持選取狀態。
 */
/** 各款母版自己的範例書（只在還沒有書稿時用，例如新建書稿；編輯器裡仍顯示目前書稿套上去的樣子）。 */
const ownSampleCache = new Map<string, Book>();
function ownSample(id: string): Book | null {
  if (!OWN_BOOKS[id]) return null;
  let b = ownSampleCache.get(id);
  if (!b) { b = bookOf(sampleProject('std', id, true), 0); ownSampleCache.set(id, b); }
  return b;
}

export function TemplateGallery({ book, value, onPick, height = 132, own = false }: { book: Book; value: string; onPick: (id: string) => void; height?: number; own?: boolean }) {
  const previewBook = useDeferredValue(book);
  const item = (id: string, name: string, title: string, no?: number | null) => {
    const def = coverTemplateDef(id);
    const base = (own && ownSample(def.id)) || previewBook;
    const preview: Book = { ...base, style: { ...base.style, template: def.id, palette: def.palette } };
    return (
      <button key={id} type="button" role="radio" aria-checked={value === id} className="gallery-item" data-template={id} onClick={() => onPick(id)} title={title}>
        <LazyThumb book={preview} height={height} />
        <span className="gallery-name">{no ? <span className="gallery-no num">{masterCode(no)}</span> : null}{name}</span>
      </button>
    );
  };
  const legacy = pickableOf(value) ? null : coverTemplateDef(value);
  return (
    <div className="gallery-groups" role="radiogroup" aria-label="封面模板">
      {legacy && (
        <section className="gallery-group" aria-label="目前使用的舊版模板">
          <h4 className="gallery-series">目前使用的舊版模板</h4>
          <div className="gallery">{item(legacy.id, legacy.name, `${legacy.note}（已退出選單，換成其他母版後無法再選回）`)}</div>
        </section>
      )}
      {PICKABLE_BY_SERIES.map(({ series, items }) => (
        <section key={series.id} className="gallery-group" aria-label={series.zh}>
          <h4 className="gallery-series">{series.zh}<span className="gallery-series-en">{series.en}</span></h4>
          <div className="gallery">{items.map(({ master, templateId }) => item(templateId, master.name.zh, `${masterCode(master.no)} ${master.name.zh} ${master.name.en}`, master.no))}</div>
        </section>
      ))}
    </div>
  );
}

/** 冊次樣式選擇：每個選項畫出一小塊封面，套用目前的配色與冊次名稱。 */
export function VolumeMarkPicker({ palette, label, index, value, onPick }: { palette: Palette; label: string; index: number; value: string; onPick: (id: string) => void }) {
  const vars = {
    '--psg-paper': palette.paper, '--psg-body': palette.text, '--psg-ink': palette.ink,
    '--psg-accent': palette.accent, '--psg-band': palette.band, '--psg-price': palette.price, '--psg-h': '84px',
  } as React.CSSProperties;
  return (
    <div className="mark-grid" role="radiogroup" aria-label="冊次樣式">
      {VOLUME_MARKS.map((m) => {
        const num = volumeNumber(m, index);
        const inner = (
          <>
            {num && <span className="vol-num">{num}</span>}
            <span className="vol-text">{label}</span>
          </>
        );
        return (
          <button key={m.id} type="button" role="radio" aria-checked={value === m.id} className="mark-item" onClick={() => onPick(m.id)} title={m.note}>
            <span className="psg-jacket tpl-classic mark-preview" data-vol={m.id} style={vars} aria-hidden="true">
              <span className="face">
                {m.placement === 'edge' ? <span className="vol-edge">{inner}</span> : <span className="vol">{inner}</span>}
              </span>
            </span>
            <span className="gallery-name">{m.name}</span>
          </button>
        );
      })}
    </div>
  );
}

/** 只顯示書脊這一面。 */
export const SpineThumb = memo(function SpineThumb({ book, height }: { book: Book; height: number }) {
  const g = geometry(book.spec, 'digital');
  const spine = g.panels.find((p) => p.key === 'spine')!;
  const scale = height / (g.trim.height * PX_PER_MM);
  return (
    <div className="thumb spine-thumb" style={{ width: spine.width * PX_PER_MM * scale, height }}>
      <div style={{ transform: `translateX(${-spine.x * PX_PER_MM * scale}px) scale(${scale})`, transformOrigin: '0 0' }}>
        <CoverBody book={book} thumb />
      </div>
    </div>
  );
}, (a, b) => a.height === b.height && sameThumbBook(a.book, b.book));

/** 書架預覽：全部分冊的書脊依序並排，看套書連圖是否拼得起來。 */
export function Bookshelf({ books, height = 220 }: { books: Book[]; height?: number }) {
  return (
    <div className="bookshelf" aria-label="書架預覽" role="img">
      {books.map((b) => <SpineThumb key={b.volumeIndex} book={b} height={height} />)}
    </div>
  );
}
