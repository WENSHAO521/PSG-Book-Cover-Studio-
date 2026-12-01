import { finishPreviewCss } from '../template/finishes';
import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { geometry, PX_PER_MM, round } from '../core/geometry';
import type { Book } from '../core/types';
import { CoverBody } from '../template/CoverBody';
import { Icon } from './fields';
import { useEditor } from './store';
import { applyCoverDraft, useCoverPreview } from './coverPreview';

type Zoom = 'fit' | number;
const STEPS = [0.25, 0.33, 0.5, 0.67, 0.75, 1, 1.25, 1.5, 2, 3];

export function Canvas({ book, onPick }: { book: Book; onPick: (field: string) => void }) {
  const selected = useEditor((s) => s.selected);
  const projectId = useEditor((s) => s.project?.id);
  const draft = useCoverPreview((s) => s.draft);
  const previewBook = useMemo(() => draft?.projectId === projectId && draft ? { ...book, style: applyCoverDraft(book.style, draft) } : book, [book, draft, projectId]);
  const guides = useEditor((s) => s.guides);
  const setGuides = useEditor((s) => s.setGuides);
  const viewport = useRef<HTMLDivElement>(null);
  const stage = useRef<HTMLDivElement>(null);
  const [zoom, setZoom] = useState<Zoom>('fit');
  const [fit, setFit] = useState(1);
  const g = useMemo(() => geometry(book.spec, 'print'), [book.spec]);
  const w = g.trim.width * PX_PER_MM;
  const h = g.trim.height * PX_PER_MM;
  const RULER = 28;

  useLayoutEffect(() => {
    const el = viewport.current;
    if (!el) return;
    const measure = () => {
      const pad = 64;
      setFit(Math.max(0.1, Math.min((el.clientWidth - pad) / w, (el.clientHeight - pad - RULER) / (h + RULER), 3)));
    };
    measure();
    const ro = new ResizeObserver(measure);
    ro.observe(el);
    return () => ro.disconnect();
  }, [w, h]);

  // 畫布與編輯欄位同步高亮
  useEffect(() => {
    const root = stage.current;
    if (!root) return;
    root.querySelectorAll('.is-picked').forEach((el) => el.classList.remove('is-picked'));
    if (!selected) return;
    const sel = selected.startsWith('panel:') ? `[data-panel="${selected.slice(6)}"]` : `[data-field="${CSS.escape(selected)}"]`;
    root.querySelectorAll(sel).forEach((el) => el.classList.add('is-picked'));
  }, [selected, book]);

  const scale = zoom === 'fit' ? fit : zoom;
  const current = Math.round(scale * 100);
  const stepZoom = (dir: 1 | -1) => {
    const next = dir > 0 ? STEPS.find((s) => s > scale + 0.001) : [...STEPS].reverse().find((s) => s < scale - 0.001);
    if (next) setZoom(next);
  };

  return (
    <section className="canvas" aria-label="封面畫布">
      <div
        className="canvas-viewport"
        ref={viewport}
        onClick={(e) => {
          const target = (e.target as HTMLElement).closest<HTMLElement>('[data-field], [data-panel]');
          if (!target || !stage.current?.contains(target)) return;
          onPick(target.dataset.field ?? `panel:${target.dataset.panel}`);
        }}
      >
        <div className="canvas-stage" style={{ width: w * scale, height: (h + RULER) * scale }}>
          <div ref={stage} style={{ transform: `scale(${scale})`, transformOrigin: '0 0', width: w }}>
            <div className="ruler" aria-hidden="true" style={{ height: RULER }}>
              {g.panels.map((p) => (
                <div key={p.key} style={{ width: p.width * PX_PER_MM }}>
                  {p.label} <span className="num">{round(p.width)}</span>
                </div>
              ))}
            </div>
            <div className="canvas-jacket" id="canvas-jacket">
              <CoverBody book={previewBook} screen />
              {guides && <ScreenGuides book={book} />}
              {guides && <style>{finishPreviewCss(previewBook.style, '#canvas-jacket')}</style>}
            </div>
          </div>
        </div>
      </div>
      <div className="canvas-bar">
        <span className="num readout-inline">
          淨尺寸 {g.trim.width} × {g.trim.height} mm，含出血 {g.bleedBox.width} × {g.bleedBox.height} mm
        </span>
        <div className="canvas-tools">
          <label className="toggle">
            <input type="checkbox" checked={guides} onChange={(e) => setGuides(e.target.checked)} />
            <span>輔助線</span>
          </label>
          <div className="zoom" role="group" aria-label="縮放">
            <button type="button" className="icon-btn" aria-label="縮小" onClick={() => stepZoom(-1)}>
              <Icon name="minus" />
            </button>
            <output className="num" aria-live="polite">{current}%</output>
            <button type="button" className="icon-btn" aria-label="放大" onClick={() => stepZoom(1)}>
              <Icon name="plus" />
            </button>
            <button type="button" className="btn btn-quiet btn-sm" aria-pressed={zoom === 'fit'} onClick={() => setZoom('fit')}>
              符合視窗
            </button>
            <button type="button" className="btn btn-quiet btn-sm" aria-pressed={zoom === 1} onClick={() => setZoom(1)}>
              100%
            </button>
          </div>
        </div>
      </div>
    </section>
  );
}

/** 螢幕輔助線：折線與各面安全區（毫米座標）。 */
function ScreenGuides({ book }: { book: Book }) {
  const g = geometry(book.spec, 'digital');
  return (
    <svg className="screen-guides" viewBox={`0 0 ${g.trim.width} ${g.trim.height}`} preserveAspectRatio="none" aria-hidden="true">
      {g.panels.map((p) => {
        const s = p.key === 'spine' ? Math.min(3, p.width * 0.2) : p.key.endsWith('Flap') ? 8 : 10;
        const sy = p.key.endsWith('Flap') ? 8 : 10;
        return <rect key={p.key} className="guide-safe" x={p.x + s} y={sy} width={Math.max(0.5, p.width - 2 * s)} height={g.trim.height - 2 * sy} />;
      })}
      {g.panels.slice(1).map((p) => (
        <line key={p.key} className="guide-fold" x1={p.x} y1={0} x2={p.x} y2={g.trim.height} />
      ))}
      {g.hinge !== undefined && g.panels.filter((p) => p.key === 'spine').flatMap((p) => [p.x - g.hinge!, p.x + p.width + g.hinge!]).map((x) => (
        <line key={`h${x}`} className="guide-fold guide-hinge" x1={x} y1={0} x2={x} y2={g.trim.height} />
      ))}
    </svg>
  );
}
