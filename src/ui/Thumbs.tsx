import { memo } from 'react';
import { geometry, PX_PER_MM } from '../core/geometry';
import type { Book } from '../core/types';
import { Jacket } from '../template/Jacket';
import { TEMPLATES } from '../template/templates';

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
