import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { geometry } from '../../core/geometry';
import type { Book } from '../../core/types';
import { bookBox, edgeColor } from '../../finish/mockup';
import type { MockupFaces } from '../../finish/mockup';
import { coverTextures, drawFrame } from '../../finish/stage/compose';
import type { Frame } from '../../finish/stage/compose';
import type { BookShape } from '../../finish/stage/mesh';
import { PRESETS, spreadOfPage, spreadPages, StageMotion } from '../../finish/stage/motion';
import { hitBook, StageRenderer } from '../../finish/stage/renderer';
import { useFinishView } from '../../finish/viewStore';
import { findPageIndex } from '../../interior/compose';
import { Icon } from '../fields';
import { renderMockupFaces, useMockupRoom } from '../ProductMockup';
import type { MockupState } from '../ProductMockup';
import { useCoverArt } from '../coverArtStore';
import type { CoverArt } from '../coverArtStore';
import { useEditor } from '../store';
import { InteriorFeed, PageStore, renderPage } from './pages';
import type { InteriorPages } from './pages';
import { StageExport } from './StageExport';

/** 立體書的尺寸：沒有勒口的裝訂方式，規格裡留著的勒口寬不算。 */
const shapeOf = (book: Book): BookShape => {
  const { panels } = geometry(book.spec, 'digital');
  const wide = (key: 'frontFlap' | 'backFlap') => panels.find((p) => p.key === key)?.width ?? 0;
  return { box: bookBox(book.spec, book.block), frontFlap: wide('frontFlap'), backFlap: wide('backFlap') };
};

const calm = () => window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false;

/** 立體翻頁：用滑鼠或手指轉動的立體書，可以掀開封面、翻看這本書自己的內頁，並輸出圖片與影片。 */
export function BookStage({ book, state, onState }: { book: Book; state: MockupState; onState: (s: MockupState) => void }) {
  const project = useEditor((s) => s.project);
  const volume = useEditor((s) => s.volume);
  const opt = useFinishView((s) => s.mockup);
  const { cover: art, pages: pageArt } = useCoverArt();
  const root = useRef<HTMLDivElement>(null);
  const canvas = useRef<HTMLCanvasElement>(null);
  const room = useMockupRoom(root);
  /** 封面各面，與它們是照哪一版書稿和設計檔畫的 */
  const [drawn, setDrawn] = useState<{ faces: MockupFaces; book: Book; art: CoverArt | null } | null>(null);
  const faces = drawn?.faces ?? null;
  const [error, setError] = useState<string | null>(null);
  const [wantPages, setWantPages] = useState(false);
  const [interior, setInterior] = useState<InteriorPages | null>(null);
  const [turning, setTurning] = useState(false);
  const [exporting, setExporting] = useState(false);
  /** 畫面上的按鈕要跟著動作更新：動作開始與結束時加一 */
  const [, refresh] = useState(0);
  const renderer = useRef<StageRenderer | null>(null);
  const store = useRef<PageStore | null>(null);
  const shape = useMemo(() => shapeOf(book), [book]);
  const rtl = !!shape.box.rtl;
  const motion = useRef<StageMotion>(null as unknown as StageMotion);
  motion.current ??= new StageMotion(1, rtl);
  const raf = useRef(0);
  const last = useRef(0);

  const covers = useMemo(() => (faces ? coverTextures(faces, opt.paper) : null), [faces, opt.paper]);
  /** 書稿或設計檔剛改、封面還沒重畫好：畫面先留著舊的，但不能輸出 */
  const stale = !drawn || drawn.book !== book || drawn.art !== art;
  const boardColor = useMemo(() => (faces ? edgeColor(faces.front) : '#888888'), [faces]);
  const pageColor = interior?.paper ?? '#ffffff';
  const frameBase = useMemo((): Omit<Frame, 'state' | 'view' | 'textures'> => ({ shape, look: { paper: opt.paper, pageColor, boardColor, shadow: true }, backdrop: opt.backdrop, label: true }), [shape, opt.paper, opt.backdrop, pageColor, boardColor]);

  // 右翻、左翻改變時換一個方向的鏡頭
  const side = useRef(rtl);
  if (side.current !== rtl) { side.current = rtl; motion.current = new StageMotion(motion.current.leafCount, rtl); }

  const draw = useCallback(() => {
    const c = canvas.current;
    if (!c || !covers || !renderer.current || !c.width) return;
    const m = motion.current, f = m.faces, s = store.current;
    const page = (i: number | null) => s?.get(i);
    drawFrame(c.getContext('2d')!, renderer.current, c.width, c.height, {
      ...frameBase, state: m.book, view: m.view,
      textures: { ...covers, left: page(f.left), right: page(f.right), leafFront: page(f.leafFront), leafBack: page(f.leafBack) },
    });
  }, [covers, frameBase]);
  const drawRef = useRef(draw);
  drawRef.current = draw;

  /** 需要時才畫：還在動就接著畫下一格，靜止後停下來。 */
  const kick = useCallback(() => {
    if (raf.current) return;
    last.current = 0;
    const tick = (now: number) => {
      raf.current = 0;
      const dt = last.current ? Math.min(0.05, (now - last.current) / 1000) : 1 / 60;
      last.current = now;
      const moving = motion.current.step(dt);
      try { drawRef.current(); } catch (e) { setError(e instanceof Error ? e.message : '立體翻頁畫不出來'); onState('error'); return; }
      if (moving) raf.current = requestAnimationFrame(tick);
      else refresh((n) => n + 1);
    };
    raf.current = requestAnimationFrame(tick);
  }, [onState]);
  useEffect(() => () => { cancelAnimationFrame(raf.current); raf.current = 0; }, []);

  /** 改動目標後開始動；系統設定為減少動態效果時直接到位。 */
  const act = useCallback((run: (m: StageMotion) => void) => {
    run(motion.current);
    if (calm()) motion.current.finish();
    refresh((n) => n + 1);
    kick();
  }, [kick]);

  useEffect(() => {
    try {
      renderer.current = new StageRenderer(document.createElement('canvas'));
    } catch (e) {
      setError(e instanceof Error ? e.message : '無法顯示立體翻頁');
      onState('error');
      return;
    }
    // 顯示卡重置或記憶體不足時瀏覽器會收回 WebGL：說明原因，不要留一塊空白
    const gpu = renderer.current.canvas;
    const lost = () => { setError('顯示卡暫時無法繼續畫立體書。請先切到其他場景，再回到立體翻頁。'); onState('error'); };
    gpu.addEventListener('webglcontextlost', lost);
    return () => { gpu.removeEventListener('webglcontextlost', lost); renderer.current?.dispose(); renderer.current = null; };
  }, [onState]);

  // 書稿改動：稍等後重新取封面各面（舊的結果若晚到就丟掉）
  useEffect(() => {
    let alive = true;
    if (!renderer.current) return;
    onState('busy');
    const t = window.setTimeout(() => {
      renderMockupFaces(book, 1400, { flaps: true, art })
        .then((f) => { if (alive) { setDrawn({ faces: f, book, art }); setError(null); } })
        .catch((e: unknown) => { if (alive) { onState('error'); setError(e instanceof Error ? e.message : '成品樣張產生失敗'); } });
    }, 450);
    return () => { alive = false; window.clearTimeout(t); };
  }, [book, art, onState]);

  // 內頁排好（或重排）後換一批書頁
  useEffect(() => {
    if (!interior) return;
    const s = new PageStore(interior.pages.length, (i) => renderPage(interior, i, { art: pageArt, bleed: book.block.bleed }), kick);
    store.current = s;
    motion.current.setLeaves(Math.max(1, Math.ceil(interior.pages.length / 2)));
    const at = motion.current.spreadGoal ?? 0;
    s.want([...spreadPages(at, interior.pages.length), ...spreadPages(at + 1, interior.pages.length)]);
    refresh((n) => n + 1);
    kick();
    return () => { s.dispose(); if (store.current === s) store.current = null; kick(); };
  }, [interior, pageArt, book.block.bleed, kick]);

  // 畫布大小
  useEffect(() => {
    const c = canvas.current;
    if (!c || !covers || !renderer.current) return;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const cssH = Math.floor(Math.min(room.h, room.w * 0.75, 820)), cssW = Math.floor(Math.min(room.w, 1100, cssH * 1.9));
    const w = Math.round(cssW * dpr), h = Math.round(cssH * dpr);
    if (c.width !== w || c.height !== h) { c.width = w; c.height = h; }
    c.style.width = `${cssW}px`;
    c.style.height = `${cssH}px`;
    // 同一輪就畫出來，換尺寸時不會閃一下空白
    try { draw(); onState('ready'); } catch (e) { setError(e instanceof Error ? e.message : '立體翻頁畫不出來'); onState('error'); }
  }, [room.w, room.h, covers, draw, onState]);

  // ---------- 翻頁 ----------
  const pages = interior?.pages.length ?? 0;
  const spread = motion.current.spreadGoal;
  const lastSpread = Math.max(1, Math.ceil(pages / 2));
  const goSpread = async (k: number) => {
    if (!project) return;
    setWantPages(true);
    if (k <= 0 || !interior) { act((m) => m.openTo(0)); return; }
    const to = Math.min(k, lastSpread);
    const s = store.current;
    if (s) {
      // 先把要看的兩頁畫好再翻；等太久就先翻，畫好會自動補上
      setTurning(true);
      await Promise.race([s.load(spreadPages(to, pages)), new Promise((r) => setTimeout(r, 6000))]);
      setTurning(false);
      if (store.current !== s) return;
      s.want([...spreadPages(to + 1, pages), ...spreadPages(to - 1, pages)]);
    }
    act((m) => m.openTo(to));
  };
  const step = (d: 1 | -1) => {
    if (turning) return;
    if (spread === null) { if (d > 0) void goSpread(0); }
    else if (spread + d < 0) act((m) => m.close());
    else if (interior && spread + d <= lastSpread) void goSpread(spread + d);
  };
  // 翻到了、但頁面影像還沒畫好：說一聲，不要讓人以為是空白頁
  const pending = spread !== null && !!store.current && !store.current.ready(spreadPages(spread, pages));
  const where = spread === null ? '封面' : !interior ? '正文排版中…' : spreadPages(spread, pages).map((i) => interior.pages[i]!.kind === 'blank' ? '空白頁' : `第 ${interior.pages[i]!.folio} 頁`).join('、') || '封底內側';
  const jump = (text: string) => {
    if (!interior || !text.trim()) return;
    const i = findPageIndex(interior.pages, text);
    if (i >= 0) void goSpread(spreadOfPage(i));
  };

  // ---------- 滑鼠、觸控、鍵盤 ----------
  const pointers = useRef(new Map<number, { x: number; y: number }>());
  const gesture = useRef({ moved: false, pan: false, dist: 0 });
  const spanOf = () => { const [a, b] = [...pointers.current.values()]; return a && b ? { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2, d: Math.hypot(a.x - b.x, a.y - b.y) } : null; };
  const onPointerDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    e.currentTarget.setPointerCapture(e.pointerId);
    pointers.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (pointers.current.size === 1) gesture.current = { moved: false, pan: e.button === 2 || e.shiftKey, dist: 0 };
    else gesture.current = { ...gesture.current, moved: true, dist: spanOf()!.d };
  };
  const onPointerMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const p = pointers.current.get(e.pointerId);
    if (!p) return;
    const g = gesture.current, h = e.currentTarget.clientHeight || 1;
    const v = motion.current.view;
    if (pointers.current.size >= 2) {
      const a = spanOf()!;
      pointers.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
      const b = spanOf()!;
      motion.current.setView({ ...v, zoom: v.zoom * (b.d / Math.max(1, a.d)), panX: v.panX + (b.x - a.x) / h, panY: v.panY - (b.y - a.y) / h });
      kick();
      return;
    }
    const dx = e.clientX - p.x, dy = e.clientY - p.y;
    if (!g.moved && Math.hypot(dx, dy) < 4) return;
    g.moved = true;
    pointers.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (g.pan) motion.current.setView({ ...v, panX: v.panX + dx / h, panY: v.panY - dy / h });
    else motion.current.setView({ ...v, yaw: v.yaw - dx * 0.4, pitch: v.pitch + dy * 0.35 });
    kick();
  };
  const onPointerUp = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const had = pointers.current.delete(e.pointerId);
    if (!had || gesture.current.moved || e.type !== 'pointerup' || e.button === 2) return;
    // 點一下書：封面掀開，右邊往後翻、左邊往前翻（右翻的書相反）
    const r = e.currentTarget.getBoundingClientRect();
    const hit = hitBook(shape, motion.current.book, motion.current.view, r.width / r.height, (e.clientX - r.left) / r.width, (e.clientY - r.top) / r.height);
    if (hit === 'cover' || hit === 'next') step(1);
    else if (hit === 'prev') step(-1);
  };
  // 滾輪縮放要擋下頁面捲動，React 的 onWheel 是被動監聽，改用原生事件
  useEffect(() => {
    const c = canvas.current;
    if (!c) return;
    const wheel = (e: WheelEvent) => {
      e.preventDefault();
      const v = motion.current.view;
      motion.current.setView({ ...v, zoom: v.zoom * Math.exp(-Math.max(-60, Math.min(60, e.deltaY)) * 0.004) });
      kick();
    };
    c.addEventListener('wheel', wheel, { passive: false });
    return () => c.removeEventListener('wheel', wheel);
  }, [kick]);
  const onKeyDown = (e: React.KeyboardEvent) => {
    const v = motion.current.view;
    const turn = { ArrowLeft: { yaw: v.yaw - 6 }, ArrowRight: { yaw: v.yaw + 6 }, ArrowUp: { pitch: v.pitch + 5 }, ArrowDown: { pitch: v.pitch - 5 }, '+': { zoom: v.zoom * 1.12 }, '=': { zoom: v.zoom * 1.12 }, '-': { zoom: v.zoom / 1.12 } }[e.key];
    if (turn) motion.current.setView({ ...v, ...turn });
    else if (e.key === 'PageDown') step(1);
    else if (e.key === 'PageUp') step(-1);
    else if (e.key === 'Enter' && spread === null) step(1);
    else return;
    e.preventDefault();
    e.stopPropagation();
    kick();
  };

  const flat = motion.current.poseGoal === 1;
  const reset = () => act((m) => m.setPose(m.poseGoal));

  return (
    <>
      {wantPages && project && <InteriorFeed project={project} volume={volume} onPages={setInterior} />}
      <div className="mockup-tools stage-tools" data-fixed ref={root}>
        <div className="segmented" role="group" aria-label="固定視角">
          {PRESETS.map((p) => <button key={p.id} type="button" className="segment" title={p.hint} disabled={!covers} onClick={() => act((m) => m.preset(p.id))}>{p.label}</button>)}
        </div>
        <div className="segmented" role="radiogroup" aria-label="擺放方式">
          <button type="button" role="radio" aria-checked={!flat} className="segment" disabled={!covers} onClick={() => act((m) => m.setPose(0))}>立放</button>
          <button type="button" role="radio" aria-checked={flat} className="segment" disabled={!covers} onClick={() => act((m) => m.setPose(1))}>平放</button>
        </div>
        <button type="button" className="btn btn-quiet btn-sm" disabled={!covers} onClick={reset}>視角復位</button>
        <button type="button" className="btn btn-outline btn-sm stage-export-open" disabled={!covers || stale || !project} onClick={() => { setWantPages(true); setExporting(true); }}>輸出圖片或影片</button>
      </div>
      <div className="mockup-stage stage-stage">
        <canvas ref={canvas} className="mockup-canvas stage-canvas" role="application" tabIndex={0} hidden={!covers}
          aria-label="立體翻頁：方向鍵旋轉，加號與減號縮放，Page Down 與 Page Up 翻頁（螢幕示意，非印刷打樣）"
          data-spread={spread ?? 'closed'} data-pages={turning || pending ? 'busy' : 'ready'}
          onPointerDown={onPointerDown} onPointerMove={onPointerMove} onPointerUp={onPointerUp} onPointerCancel={onPointerUp}
          onContextMenu={(e) => e.preventDefault()} onKeyDown={onKeyDown} />
        {state === 'busy' && <p className="mockup-status" aria-live="polite">產生立體書中…</p>}
        {state === 'error' && <p className="dialog-alert" role="alert">{error}</p>}
      </div>
      <div className="stage-foot" data-fixed>
        <div className={`stage-nav${rtl ? ' is-rtl' : ''}`} role="group" aria-label="翻頁">
          <button type="button" className="icon-btn" aria-label="往前翻" title={spread === 0 ? '闔上封面' : '往前翻'} disabled={!covers || spread === null || turning} onClick={() => step(-1)}><Icon name={rtl ? 'chevron' : 'back'} /></button>
          <span className="stage-where num" role="status">{turning || pending ? '準備內頁中…' : where}</span>
          <button type="button" className="icon-btn" aria-label={spread === null ? '掀開封面' : '往後翻'} title={spread === null ? '掀開封面' : '往後翻'} disabled={!covers || turning || (spread !== null && (!interior || spread >= lastSpread))} onClick={() => step(1)}><Icon name={rtl ? 'back' : 'chevron'} /></button>
          {spread !== null && interior && (
            <>
              <form onSubmit={(e) => { e.preventDefault(); jump(String(new FormData(e.currentTarget).get('page') ?? '')); }}>
                <input name="page" className="input input-sm stage-jump" aria-label="跳到頁碼" placeholder="頁碼" inputMode="text" autoComplete="off" />
                <button type="submit" className="btn btn-quiet btn-sm" disabled={turning}>跳到</button>
              </form>
              <button type="button" className="btn btn-quiet btn-sm" onClick={() => act((m) => m.close())}>回到封面</button>
            </>
          )}
        </div>
        <p className="field-hint">拖曳旋轉，滾輪或雙指縮放，按右鍵或 Shift 拖曳平移；點封面掀開，點左右頁翻頁。內頁是目前的正文排版。螢幕示意，非印刷打樣。</p>
        {store.current?.error && <p className="note is-warn" role="status">有內頁的影像產生失敗，暫時顯示為空白頁：{store.current.error}</p>}
      </div>
      {exporting && project && covers && renderer.current && (
        <StageExport project={project} volume={volume} book={book} motion={motion.current} renderer={renderer.current} base={frameBase} covers={covers} stale={stale} art={art} pageArt={pageArt} interior={interior} onClose={() => { setExporting(false); kick(); }} />
      )}
    </>
  );
}
