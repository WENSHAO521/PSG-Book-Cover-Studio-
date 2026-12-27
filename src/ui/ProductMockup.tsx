import { lazy, Suspense, useEffect, useRef, useState } from 'react';
import type { Book } from '../core/types';
import { geometry, PX_PER_MM } from '../core/geometry';
import { CoverBody, panelBox } from '../template/CoverBody';
import { effectCss, usedProcesses } from '../template/finishes';
import { FinishDefs } from '../finish/filters';
import { finishSettingsOf } from '../finish/model';
import { bookBox, drawMockup, mockupAspect, MOCKUP_BACKDROPS, MOCKUP_PAPERS, MOCKUP_SCENES } from '../finish/mockup';
import type { MockupFaces, MockupOptions } from '../finish/mockup';
import { useFinishView } from '../finish/viewStore';
import { CoverArtDialog } from './CoverArtDialog';
import { facesFromArt, useCoverArt } from './coverArtStore';
import type { CoverArt } from './coverArtStore';
import { renderToCanvas } from './snapshot';
import type { ImageFormat } from './snapshot';

/** 成品樣張的來源：整張展開面加上「工藝效果」的濾鏡與樣式（與工藝效果圖同一套渲染）。 */
function MockupSource({ book }: { book: Book }) {
  const fx = usedProcesses(book.style).length > 0;
  return (
    <div className="psg-mockup-src" style={{ position: 'relative', display: 'inline-block', lineHeight: 0 }}>
      {fx && <FinishDefs settings={finishSettingsOf(book.style)} effect />}
      {fx && <style>{effectCss(book.style, '.psg-mockup-src')}</style>}
      <CoverBody book={book} />
    </div>
  );
}

/** 瀏覽器畫布單邊上限（與輸出共用的限制）。 */
const CANVAS_MAX = 16000;

/**
 * 渲染整張展開面一次，再裁出封面、書脊、封底三面。
 * faceWidthPx：封面一面希望的像素寬；會依展開面寬度與畫布上限自動降低。
 * flaps：連同前後勒口一起裁出（立體翻頁掀開封面時看得到）。
 * art：改用匯入的封面檔（只影響成品樣張）。
 */
export async function renderMockupFaces(book: Book, faceWidthPx: number, { flaps = false, art = null }: { flaps?: boolean; art?: CoverArt | null } = {}): Promise<MockupFaces> {
  if (art) return facesFromArt(book, art, faceWidthPx, flaps);
  const front = panelBox(book, 'front');
  const spreadPx = (book.spec.frontFlap + book.spec.backFlap + 2 * book.spec.trimWidth + book.spec.spine) * PX_PER_MM;
  const pr = Math.max(1, Math.min(faceWidthPx / front.w, CANVAS_MAX / spreadPx, 6));
  const sheet = await renderToCanvas(<MockupSource book={book} />, {
    pixelRatio: pr,
    background: book.style.palette.paper,
    select: (h) => h.querySelector<HTMLElement>('.psg-mockup-src'),
  });
  try {
    const cut = (p: { x: number; w: number; h: number }) => {
      const w = Math.max(2, Math.round(p.w * pr)), h = Math.max(2, Math.round(p.h * pr));
      const c = Object.assign(document.createElement('canvas'), { width: w, height: h });
      c.getContext('2d')!.drawImage(sheet, p.x * pr, 0, Math.max(p.w * pr, 1), p.h * pr, 0, 0, w, h);
      return c;
    };
    const crop = (key: 'front' | 'spine' | 'back') => cut(panelBox(book, key));
    const flap = (key: 'frontFlap' | 'backFlap') => {
      const p = flaps ? geometry(book.spec, 'digital').panels.find((q) => q.key === key) : undefined;
      return p && p.width >= 5 ? { [key]: cut({ x: p.x * PX_PER_MM, w: p.width * PX_PER_MM, h: book.spec.trimHeight * PX_PER_MM }) } : {};
    };
    return { front: crop('front'), spine: crop('spine'), back: crop('back'), ...flap('frontFlap'), ...flap('backFlap'), pxPerMm: PX_PER_MM * pr };
  } finally {
    sheet.width = sheet.height = 0;
  }
}

/** 輸出成品樣張圖片（寬 width 像素，高依場景的長寬比）。 */
export async function renderMockupImage(book: Book, opt: MockupOptions, width: number, format: ImageFormat, art: CoverArt | null = null): Promise<string> {
  const height = Math.round(width / mockupAspect(opt.scene));
  const faces = await renderMockupFaces(book, Math.min(width * 0.7, 2400), { art });
  const c = Object.assign(document.createElement('canvas'), { width, height });
  try {
    drawMockup(c.getContext('2d')!, width, height, faces, bookBox(book.spec, book.block), opt);
    return c.toDataURL(format === 'png' ? 'image/png' : 'image/jpeg', 0.92);
  } finally {
    c.width = c.height = 0;
  }
}

const BookStage = lazy(() => import('./stage/BookStage').then((m) => ({ default: m.BookStage })));

export type MockupState = 'busy' | 'ready' | 'error';

/**
 * 畫布的可用空間：寬度看成品樣張本身，高度看畫布捲動區的可見高度，扣掉工具列與說明（標了 data-fixed 的列），
 * 整本書不必捲動就看得到。
 */
export function useMockupRoom(ref: React.RefObject<HTMLElement | null>) {
  const [room, setRoom] = useState({ w: 900, h: Infinity });
  useEffect(() => {
    const el = ref.current?.closest<HTMLElement>('.mockup-view');
    if (!el) return;
    const vp = el.closest<HTMLElement>('.canvas-viewport');
    const measure = () => {
      let h = Infinity;
      if (vp) {
        const cs = getComputedStyle(vp);
        const gap = parseFloat(getComputedStyle(el).rowGap) || 0;
        const used = [...el.querySelectorAll<HTMLElement>('[data-fixed]')].reduce((n, x) => n + x.offsetHeight + gap, 0);
        h = Math.max(240, vp.clientHeight - parseFloat(cs.paddingTop) - parseFloat(cs.paddingBottom) - used);
      }
      setRoom({ w: Math.max(320, el.clientWidth), h });
    };
    const ro = new ResizeObserver(measure);
    ro.observe(el);
    if (vp) ro.observe(vp);
    measure();
    return () => ro.disconnect();
  }, [ref]);
  return room;
}

/** 畫布的「成品樣張」視圖：書稿改動後稍等片刻重新渲染，場景、紙張與背景可切換；「立體翻頁」可旋轉、可翻看內頁。 */
export function MockupView({ book }: { book: Book }) {
  const mockup = useFinishView((s) => s.mockup);
  const setMockup = useFinishView((s) => s.setMockup);
  const stage = useFinishView((s) => s.stage);
  const setStage = useFinishView((s) => s.setStage);
  const [state, setState] = useState<MockupState>('busy');
  const art = useCoverArt().cover;
  const [files, setFiles] = useState(false);

  return (
    <div className="mockup-view" data-state={state} data-mode={stage ? 'stage' : 'photo'}>
      <div className="mockup-tools" data-fixed>
        <div className="segmented" role="radiogroup" aria-label="成品樣張場景">
          {MOCKUP_SCENES.map((s) => (
            <button key={s.id} type="button" role="radio" aria-checked={!stage && mockup.scene === s.id} className="segment" onClick={() => { if (stage) { setState('busy'); setStage(false); } setMockup({ scene: s.id }); }}>{s.label}</button>
          ))}
          <button type="button" role="radio" aria-checked={stage} className="segment" title="可以拖曳旋轉、掀開封面看內頁，並輸出透明底圖片與影片" onClick={() => { if (!stage) { setState('busy'); setStage(true); } }}>立體翻頁</button>
        </div>
        <label className="mockup-field">
          <span>紙張</span>
          <select className="input input-sm select-sm" aria-label="成品樣張紙張" value={mockup.paper} onChange={(e) => setMockup({ paper: e.target.value as MockupOptions['paper'] })}>
            {MOCKUP_PAPERS.map((p) => <option key={p.id} value={p.id}>{p.label}</option>)}
          </select>
        </label>
        <label className="mockup-field">
          <span>背景</span>
          <select className="input input-sm select-sm" aria-label="成品樣張背景" value={mockup.backdrop} onChange={(e) => setMockup({ backdrop: e.target.value as MockupOptions['backdrop'] })}>
            {MOCKUP_BACKDROPS.map((b) => <option key={b.id} value={b.id}>{b.label}</option>)}
          </select>
        </label>
        <button type="button" className="btn btn-quiet btn-sm" title={art ? `成品樣張正在使用匯入的「${art.name}」` : '匯入 PSD、PNG、JPG 設計檔，或下載 PSD 模板'} onClick={() => setFiles(true)}>{art ? '已匯入封面檔' : '設計檔與模板'}</button>
      </div>
      {files && <CoverArtDialog book={book} onClose={() => setFiles(false)} />}
      {stage
        ? <Suspense fallback={<p className="mockup-status" aria-live="polite">載入立體翻頁中…</p>}><BookStage book={book} state={state} onState={setState} /></Suspense>
        : <PhotoMockup book={book} state={state} onState={setState} />}
    </div>
  );
}

/** 固定場景（立放、疊放、正面）。 */
function PhotoMockup({ book, state, onState: setState }: { book: Book; state: MockupState; onState: (s: MockupState) => void }) {
  const opt = useFinishView((s) => s.mockup);
  const canvas = useRef<HTMLCanvasElement>(null);
  const stage = useRef<HTMLDivElement>(null);
  const [faces, setFaces] = useState<MockupFaces | null>(null);
  const [error, setError] = useState<string | null>(null);
  const room = useMockupRoom(stage);
  const art = useCoverArt().cover;

  // 書稿改動：稍等後重新取三面影像（舊的結果若晚到就丟掉）
  useEffect(() => {
    let alive = true;
    setState('busy');
    const t = window.setTimeout(() => {
      renderMockupFaces(book, 1100, { art })
        .then((f) => { if (alive) { setFaces(f); setError(null); } })
        .catch((e: unknown) => { if (alive) { setState('error'); setError(e instanceof Error ? e.message : '成品樣張產生失敗'); } });
    }, 450);
    return () => { alive = false; window.clearTimeout(t); };
  }, [book, art, setState]);

  useEffect(() => {
    const c = canvas.current;
    if (!c || !faces) return;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const cssW = Math.floor(Math.min(room.w, 1100, room.h * mockupAspect(opt.scene)));
    const w = Math.round(cssW * dpr), h = Math.round((cssW / mockupAspect(opt.scene)) * dpr);
    c.width = w;
    c.height = h;
    c.style.width = `${cssW}px`;
    c.style.height = `${cssW / mockupAspect(opt.scene)}px`;
    drawMockup(c.getContext('2d')!, w, h, faces, bookBox(book.spec, book.block), opt);
    setState('ready');
  }, [faces, opt.scene, opt.paper, opt.backdrop, room.w, room.h, book.spec]); // eslint-disable-line react-hooks/exhaustive-deps

  return (
    <>
      <div className="mockup-stage" ref={stage}>
        <canvas ref={canvas} className="mockup-canvas" role="img" aria-label="成品樣張：立體書本示意（螢幕示意，非印刷打樣）" hidden={!faces} />
        {state === 'busy' && <p className="mockup-status" aria-live="polite">產生成品樣張中…</p>}
        {state === 'error' && <p className="dialog-alert" role="alert">{error}</p>}
      </div>
      <p className="field-hint" data-fixed>成品樣張是螢幕示意，非印刷打樣：燙金、燙銀、UV 與凹凸沿用「工藝效果」的模擬，紙張質感與書頁由程式產生。實際顏色、金屬光澤與紙感，以印刷打樣為準。</p>
    </>
  );
}
