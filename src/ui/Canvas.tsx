import { effectCss, finishPreviewCss, plateCss, processLabel, usedProcesses } from '../template/finishes';
import { FinishDefs } from '../finish/filters';
import { finishSettingsOf } from '../finish/model';
import { discoverElements } from '../finish/elements';
import { useFinishView } from '../finish/viewStore';
import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { geometry, PX_PER_MM, round } from '../core/geometry';
import type { Book } from '../core/types';
import { CoverBody } from '../template/CoverBody';
import { isEngineRendered } from '../template/coverTemplates';
import { masterForTemplate } from '../template/masters';
import { EDIT_LIMITS, type ElemEdit } from '../cover/engine/edits';
import { Icon } from './fields';
import { useEditor } from './store';
import { applyCoverDraft, useCoverPreview } from './coverPreview';
import { MockupView } from './ProductMockup';

type Zoom = 'fit' | number;
const STEPS = [0.25, 0.33, 0.5, 0.67, 0.75, 1, 1.25, 1.5, 2, 3];

export function Canvas({ book, onPick, onPickElement, lead }: { book: Book; onPick: (field: string) => void; onPickElement?: (key: string) => void; lead?: React.ReactNode }) {
  const selected = useEditor((s) => s.selected);
  const projectId = useEditor((s) => s.project?.id);
  const draft = useCoverPreview((s) => s.draft);
  const previewBook = useMemo(() => draft?.projectId === projectId && draft ? { ...book, style: applyCoverDraft(book.style, draft) } : book, [book, draft, projectId]);
  const guides = useEditor((s) => s.guides);
  const proOn = useEditor((s) => s.pro);
  const element = useEditor((s) => s.element);
  const setElement = useEditor((s) => s.setElement);
  const edit = useEditor((s) => s.edit);
  const pro = proOn && isEngineRendered(book.style.template);
  // 文衡的書稿存 classic，調整存在母版 ID（pcm-wenheng）下
  const tplId = masterForTemplate(book.style.template)?.id ?? book.style.template;
  const elemEdits = book.style.coverEdits?.[tplId];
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
  // 特殊工藝：預覽模式（設計原稿／工藝效果／加工分版）與畫布上實際存在的可加工元素
  const fxView = useFinishView((s) => s.view);
  const fxPlate0 = useFinishView((s) => s.plate);
  const setFxView = useFinishView((s) => s.setView);
  const setFxPlate = useFinishView((s) => s.setPlate);
  const setFxElements = useFinishView((s) => s.setElements);
  const fxUsed = usedProcesses(previewBook.style);
  const fxPlate = fxUsed.includes(fxPlate0) ? fxPlate0 : fxUsed[0] ?? fxPlate0;
  useEffect(() => {
    const root = document.getElementById('canvas-jacket');
    if (!root) return;
    let t = 0;
    const scan = () => { window.clearTimeout(t); t = window.setTimeout(() => setFxElements(discoverElements(root)), 120); };
    scan();
    const mo = new MutationObserver(scan);
    mo.observe(root, { subtree: true, childList: true, attributes: true, attributeFilter: ['data-el', 'data-fx', 'data-hidden'] });
    return () => { window.clearTimeout(t); mo.disconnect(); };
  }, [setFxElements]);
  // 專業編輯：標出選取中的元素
  useEffect(() => {
    const root = stage.current;
    if (!root) return;
    root.querySelectorAll('.is-el-picked').forEach((el) => el.classList.remove('is-el-picked'));
    if (pro && element) root.querySelectorAll(`[data-el="${CSS.escape(element)}"]`).forEach((el) => el.classList.add('is-el-picked'));
  }, [pro, element, book]);

  const moveElement = (key: string, dx: number, dy: number, tag: string) =>
    edit(`coverEdits.${tplId}.${key}.${tag}`, (p) => {
      const all = (p.style.coverEdits ??= {});
      const mine = (all[tplId] ??= {});
      const r = (n: number) => Math.round(Math.max(-EDIT_LIMITS.d, Math.min(EDIT_LIMITS.d, n)) * 10) / 10;
      const next: ElemEdit = { ...mine[key], dx: r(dx), dy: r(dy) };
      if (!next.dx) delete next.dx;
      if (!next.dy) delete next.dy;
      if (Object.keys(next).length) mine[key] = next;
      else delete mine[key];
      if (!Object.keys(mine).length) delete all[tplId];
      if (!Object.keys(all).length) delete p.style.coverEdits;
    });

  const drag = useRef<{ key: string; x: number; y: number; dx: number; dy: number; els: HTMLElement[]; moved: boolean } | null>(null);
  const onPointerDown = (e: React.PointerEvent) => {
    if (!pro || e.button !== 0) return;
    // 疊印副本（data-ghost-of）點到時選取它所複製的元素
    const target = (e.target as HTMLElement).closest<HTMLElement>('[data-el], [data-ghost-of]');
    if (!target || !stage.current?.contains(target)) return;
    const key = target.dataset.el ?? target.dataset.ghostOf!;
    const cur = elemEdits?.[key];
    drag.current = { key, x: e.clientX, y: e.clientY, dx: cur?.dx ?? 0, dy: cur?.dy ?? 0, els: [...stage.current.querySelectorAll<HTMLElement>(`[data-el="${CSS.escape(key)}"], [data-ghost-of="${CSS.escape(key)}"]`)], moved: false };
    (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
    setElement(key);
    onPickElement?.(key);
    e.preventDefault();
  };
  const onPointerMove = (e: React.PointerEvent) => {
    const d = drag.current;
    if (!d) return;
    const k = scale * PX_PER_MM;
    const mx = (e.clientX - d.x) / k;
    const my = (e.clientY - d.y) / k;
    if (!d.moved && Math.hypot(mx, my) < 0.3) return;
    d.moved = true;
    // SVG 元素（館藏圖像）以使用者座標（毫米）位移，HTML 元素以 mm
    d.els.forEach((el) => { el.style.translate = el instanceof SVGElement ? `${d.dx + mx}px ${d.dy + my}px` : `${d.dx + mx}mm ${d.dy + my}mm`; });
  };
  const onPointerUp = (e: React.PointerEvent) => {
    const d = drag.current;
    drag.current = null;
    if (!d?.moved) return;
    const k = scale * PX_PER_MM;
    moveElement(d.key, d.dx + (e.clientX - d.x) / k, d.dy + (e.clientY - d.y) / k, 'drag');
  };
  const onKeyDown = (e: React.KeyboardEvent) => {
    if (!pro || !element) return;
    // 成品樣張時畫布不在畫面上；成品樣張的選單、按鈕用方向鍵時不可移動封面元素
    if (fxView === 'mockup') return;
    if ((e.target as HTMLElement).closest?.('input, select, textarea, button, .mockup-view')) return;
    const step = e.shiftKey ? 5 : 0.5;
    const v = { ArrowLeft: [-step, 0], ArrowRight: [step, 0], ArrowUp: [0, -step], ArrowDown: [0, step] }[e.key];
    if (e.key === 'Escape') { setElement(null); return; }
    if (!v) return;
    e.preventDefault();
    const cur = elemEdits?.[element];
    moveElement(element, (cur?.dx ?? 0) + v[0]!, (cur?.dy ?? 0) + v[1]!, 'nudge');
  };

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
        tabIndex={pro ? 0 : undefined}
        onKeyDown={onKeyDown}
        onPointerDown={onPointerDown}
        onPointerMove={onPointerMove}
        onPointerUp={onPointerUp}
        onClick={(e) => {
          if (pro) return;
          // 書影上方可能有透明裝飾層（I6 斜切色塊）。只在書影實際所在區域接收點擊。
          const area = stage.current?.querySelector('[data-book-shadow-area]');
          const rect = area?.getBoundingClientRect();
          if (rect && rect.width > 0 && rect.height > 0 &&
              e.clientX >= rect.left && e.clientX <= rect.right &&
              e.clientY >= rect.top && e.clientY <= rect.bottom &&
              !(e.target as Element).closest('[data-field]')) {
            onPick('shadow.text');
            const input = document.querySelector<HTMLTextAreaElement>('textarea[name="shadow.text"]');
            input?.focus();
            return;
          }
          const target = (e.target as HTMLElement).closest<HTMLElement>('[data-field], [data-panel]');
          if (!target || !stage.current?.contains(target)) return;
          onPick(target.dataset.field ?? `panel:${target.dataset.panel}`);
        }}
      >
        {fxView === 'mockup' && <MockupView book={previewBook} />}
        {/* 成品樣張時畫布仍保留在頁面上（工藝面板要讀取畫布上的元素），只是不顯示 */}
        <div className={`canvas-stage${fxView === 'mockup' ? ' is-offstage' : ''}`} style={{ width: w * scale, height: (h + RULER) * scale }} aria-hidden={fxView === 'mockup' || undefined}>
          <div ref={stage} style={{ transform: `scale(${scale})`, transformOrigin: '0 0', width: w }}>
            <div className="ruler" aria-hidden="true" style={{ height: RULER }}>
              {g.panels.map((p) => (
                <div key={p.key} style={{ width: p.width * PX_PER_MM }}>
                  {p.label} <span className="num">{round(p.width)}</span>
                </div>
              ))}
            </div>
            <div className={`canvas-jacket${pro ? ' is-pro' : ''}`} id="canvas-jacket" data-fx-view={fxView}>
              <CoverBody book={previewBook} screen />
              {fxView !== 'design' && fxUsed.length > 0 && <FinishDefs settings={finishSettingsOf(previewBook.style)} effect={fxView === 'effect'} />}
              {fxView === 'effect' && <style>{effectCss(previewBook.style, '#canvas-jacket[data-fx-view="effect"]')}</style>}
              {fxView === 'plate' && fxUsed.length > 0 && <style>{plateCss(previewBook.style, fxPlate, '#canvas-jacket[data-fx-view="plate"]')}</style>}
              {guides && <ScreenGuides book={book} />}
              {guides && <style>{finishPreviewCss(previewBook.style, '#canvas-jacket')}</style>}
            </div>
          </div>
        </div>
      </div>
      <div className="canvas-bar">
        {lead}
        <span className="num readout-inline">
          淨尺寸 {g.trim.width} × {g.trim.height} mm，含出血 {g.bleedBox.width} × {g.bleedBox.height} mm
        </span>
        <div className="canvas-tools">
          <div className="segmented fx-view" role="radiogroup" aria-label="工藝預覽">
            {([['design', '設計原稿'], ['effect', '工藝效果'], ['plate', '加工分版'], ['mockup', '成品樣張']] as const).map(([id, label]) => (
              <button key={id} type="button" role="radio" aria-checked={fxView === id} className="segment" disabled={(id === 'effect' || id === 'plate') && !fxUsed.length}
                title={(id === 'effect' || id === 'plate') && !fxUsed.length ? '尚未設定特殊工藝（樣式 › 特殊工藝）' : id === 'effect' ? '螢幕模擬的材質與凹凸效果，不是印刷打樣' : id === 'mockup' ? '立體書本示意（含工藝效果、紙張質感與書頁），不是印刷打樣' : undefined}
                onClick={() => setFxView(id)}>{label}</button>
            ))}
          </div>
          {fxView === 'plate' && fxUsed.length > 0 && (
            <select className="input input-sm select-sm fx-plate-select" aria-label="顯示哪一種工藝的加工遮罩" value={fxPlate} onChange={(e) => setFxPlate(e.target.value as typeof fxPlate)}>
              {fxUsed.map((p) => <option key={p} value={p}>{processLabel(p)}版</option>)}
            </select>
          )}
          <label className="toggle">
            <input type="checkbox" checked={guides} onChange={(e) => setGuides(e.target.checked)} />
            <span>輔助線</span>
          </label>
          <div className="zoom pv-zoom" role="group" aria-label="縮放">
            <button type="button" className="icon-btn" aria-label="縮小" onClick={() => stepZoom(-1)}><Icon name="minus" /></button>
            <button type="button" className="pv-zoom-value num" aria-label={zoom === 'fit' ? '實際大小 100%' : '符合視窗'} aria-pressed={zoom === 'fit'} title={zoom === 'fit' ? '按一下看實際大小' : '按一下符合視窗'} onClick={() => setZoom(zoom === 'fit' ? 1 : 'fit')}>
              <span aria-live="polite">{current}%</span>
            </button>
            <button type="button" className="icon-btn" aria-label="放大" onClick={() => stepZoom(1)}><Icon name="plus" /></button>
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
