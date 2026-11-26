import { memo } from 'react';
import { geometry, PX_PER_MM } from '../core/geometry';
import type { Book } from '../core/types';
import { Jacket } from '../template/Jacket';
import { TEMPLATES, VOLUME_MARKS, volumeNumber } from '../template/templates';
import type { Palette } from '../core/types';

/** 只顯示封面這一面的縮圖。 */
export const FrontThumb = memo(function FrontThumb({ book, height }: { book: Book; height: number }) {
  const g = geometry(book.spec, 'digital');
  const front = g.panels.find((p) => p.key === 'front')!;
  const scale = height / (g.trim.height * PX_PER_MM);
  return (
    <div className="thumb" style={{ width: front.width * PX_PER_MM * scale, height }} aria-hidden="true">
      <div style={{ transform: `translateX(${-front.x * PX_PER_MM * scale}px) scale(${scale})`, transformOrigin: '0 0' }}>
        <Jacket book={book} />
      </div>
    </div>
  );
});

/** 只顯示封底這一面的縮圖。 */
export const BackThumb = memo(function BackThumb({ book, height }: { book: Book; height: number }) {
  const g = geometry(book.spec, 'digital');
  const back = g.panels.find((p) => p.key === 'back')!;
  const scale = height / (g.trim.height * PX_PER_MM);
  return (
    <div className="thumb" style={{ width: back.width * PX_PER_MM * scale, height }} aria-hidden="true">
      <div style={{ transform: `translateX(${-back.x * PX_PER_MM * scale}px) scale(${scale})`, transformOrigin: '0 0' }}>
        <Jacket book={book} />
      </div>
    </div>
  );
});

/** 20 種模板的封面縮圖，以目前書稿的文字預覽。 */
export function TemplateGallery({ book, value, onPick, height = 132 }: { book: Book; value: string; onPick: (id: string) => void; height?: number }) {
  return (
    <div className="gallery" role="radiogroup" aria-label="封面模板">
      {TEMPLATES.map((t) => {
        const preview: Book = { ...book, style: { ...book.style, template: t.id, palette: t.palette } };
        return (
          <button key={t.id} type="button" role="radio" aria-checked={value === t.id} className="gallery-item" onClick={() => onPick(t.id)} title={t.note}>
            <FrontThumb book={preview} height={height} />
            <span className="gallery-name">{t.name}</span>
          </button>
        );
      })}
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
        <Jacket book={book} />
      </div>
    </div>
  );
});

/** 書架預覽：全部分冊的書脊依序並排，看套書連圖是否拼得起來。 */
export function Bookshelf({ books, height = 220 }: { books: Book[]; height?: number }) {
  return (
    <div className="bookshelf" aria-label="書架預覽" role="img">
      {books.map((b) => <SpineThumb key={b.volumeIndex} book={b} height={height} />)}
    </div>
  );
}
