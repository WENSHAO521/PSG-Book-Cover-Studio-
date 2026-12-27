import { useEffect, useMemo, useRef, useState } from 'react';
import { assertOnlineFontOutputAllowed } from '../../core/fontChecks';
import { fullTitle, volumeName } from '../../core/project';
import type { Book, Project } from '../../core/types';
import { canEncode, makeClip } from '../../finish/stage/clip';
import { coverTextures, drawFrame, IMAGE_RATIOS, imageSize, ratioValue, VIDEO_RATIOS, videoSize } from '../../finish/stage/compose';
import type { Frame, RatioId } from '../../finish/stage/compose';
import { CLIPS, clipScript, presetView, showcaseSpreads, spreadPages } from '../../finish/stage/motion';
import type { ClipId, StageMotion } from '../../finish/stage/motion';
import type { StageRenderer, StageTextures } from '../../finish/stage/renderer';
import type { CoverArt, PageArt } from '../coverArtStore';
import { DialogHeader } from '../DialogHeader';
import { renderMockupFaces } from '../ProductMockup';
import { useEditor } from '../store';
import { PageStore, renderPage } from './pages';
import type { InteriorPages } from './pages';

const LONG = [1200, 2400, 3600];
const SHORT: { value: number; label: string }[] = [{ value: 720, label: '720p' }, { value: 1080, label: '1080p' }, { value: 2160, label: '4K' }];

type Kind = 'image' | 'video';
type Format = 'clear' | 'png' | 'jpeg';
const FORMATS: { id: Format; label: string }[] = [{ id: 'clear', label: 'PNG 透明底' }, { id: 'png', label: 'PNG 含背景' }, { id: 'jpeg', label: 'JPG 含背景' }];

function save(name: string, blob: Blob) {
  const href = URL.createObjectURL(blob);
  const a = Object.assign(document.createElement('a'), { href, download: name });
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(href), 10_000);
}

const busyText = (e: unknown, fallback: string) => (e instanceof Error ? e.message : fallback);

/** 輸出立體書的圖片（目前的角度與翻到的頁）或影片（固定腳本）。 */
export function StageExport({ project, volume, book, motion, renderer, base, covers, stale, art, pageArt, interior, onClose }: {
  project: Project; volume: number; book: Book; motion: StageMotion; renderer: StageRenderer;
  base: Omit<Frame, 'state' | 'view' | 'textures'>; covers: StageTextures; stale: boolean; art: CoverArt | null; pageArt: PageArt | null; interior: InteriorPages | null; onClose: () => void;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const preview = useRef<HTMLCanvasElement>(null);
  const abort = useRef<AbortController | null>(null);
  const [kind, setKind] = useState<Kind>('image');
  const [format, setFormat] = useState<Format>('clear');
  const [ratio, setRatio] = useState<RatioId>('4:3');
  const [long, setLong] = useState(2400);
  const [shadow, setShadow] = useState(true);
  const [label, setLabel] = useState(true);
  const [clip, setClip] = useState<ClipId>('flip');
  const [screen, setScreen] = useState<RatioId>('16:9');
  const [short, setShort] = useState(1080);
  const [progress, setProgress] = useState<number | null>(null);
  const [note, setNote] = useState<{ kind: 'done' | 'error'; text: string } | null>(null);
  const busy = progress !== null;
  const rtl = !!base.shape.box.rtl;

  useEffect(() => {
    const d = dialog.current;
    if (d && !d.open) d.showModal();
    return () => abort.current?.abort();
  }, []);

  // 對話框自己的一份內頁影像：輸出時畫得比畫面細，也不影響畫面上的快取
  const [drawn, setDrawn] = useState(0);
  const [store, setStore] = useState<PageStore | null>(null);
  useEffect(() => {
    if (!interior) return;
    const s = new PageStore(interior.pages.length, (i) => renderPage(interior, i, { width: 1600, art: pageArt, bleed: book.block.bleed }), () => setDrawn((n) => n + 1), 20);
    setStore(s);
    return () => { s.dispose(); setStore(null); };
  }, [interior, pageArt, book.block.bleed]);
  const now = useMemo(() => ({ state: motion.book, view: motion.view, faces: motion.faces }), [motion]);
  const imagePages = [now.faces.left, now.faces.right, now.faces.leafFront, now.faces.leafBack].filter((i): i is number => i !== null);
  const opened = now.state.cover > 0;

  const clear = kind === 'image' && format === 'clear';
  const frame = (tex: StageTextures): Frame => {
    const f = now.faces, page = (i: number | null) => store?.get(i);
    const common = { ...base, look: { ...base.look, shadow: kind === 'video' || shadow }, backdrop: clear ? null : base.backdrop, label };
    return kind === 'image'
      ? { ...common, state: now.state, view: now.view, textures: { ...tex, left: page(f.left), right: page(f.right), leafFront: page(f.leafFront), leafBack: page(f.leafBack) } }
      : { ...common, state: { pose: 0, cover: 0, turned: 0, leaf: null }, view: presetView('oblique', rtl), textures: tex };
  };

  // 預覽：與輸出同一套畫法，只是比較小
  useEffect(() => {
    const c = preview.current;
    if (!c || busy) return;
    if (kind === 'image' && opened) store?.want(imagePages);
    const k = ratioValue(kind === 'image' ? ratio : screen);
    const w = Math.round(k >= 1 ? 960 : 760 * k), h = Math.round(w / k);
    c.width = w;
    c.height = h;
    try { drawFrame(c.getContext('2d')!, renderer, w, h, frame(covers)); } catch (e) { setNote({ kind: 'error', text: busyText(e, '預覽畫不出來') }); }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [kind, format, ratio, screen, shadow, label, covers, base, store, drawn, busy]);

  const title = (fullTitle(project.content) || project.name).replace(/[\\/:*?"<>|]/g, '_');
  const vol = project.volumes.length > 1 ? `_${volumeName(project, volume)}` : '';
  const guard = () => { const current = useEditor.getState().project; assertOnlineFontOutputAllowed(current?.id === project.id ? current : project); };

  /** 大圖用較細的封面影像重畫一次。 */
  const sharpCovers = async (px: number) => (px <= 1300 ? covers : coverTextures(await renderMockupFaces(book, Math.min(2600, px), { flaps: true, art }), base.look.paper));

  const saveImage = async () => {
    setNote(null);
    setProgress(0);
    const c = document.createElement('canvas');
    try {
      guard();
      const { width, height } = imageSize(ratio, long);
      const tex = { ...covers, ...(await sharpCovers(long * 0.7)) };
      if (opened) await store?.load(imagePages);
      c.width = width;
      c.height = height;
      drawFrame(c.getContext('2d')!, renderer, width, height, frame(tex));
      const blob = await new Promise<Blob | null>((r) => c.toBlob(r, format === 'jpeg' ? 'image/jpeg' : 'image/png', 0.93));
      if (!blob) throw new Error('圖片太大，這台裝置無法輸出。請改用較小的尺寸。');
      guard();
      const name = `${title}${vol}_立體書${clear ? '_透明底' : ''}_${width}x${height}.${format === 'jpeg' ? 'jpg' : 'png'}`;
      save(name, blob);
      setNote({ kind: 'done', text: `已下載 ${name}` });
    } catch (e) {
      setNote({ kind: 'error', text: busyText(e, '圖片輸出失敗') });
    } finally {
      c.width = c.height = 0;
      setProgress(null);
    }
  };

  const saveVideo = async () => {
    setNote(null);
    setProgress(0);
    const ctl = (abort.current = new AbortController());
    try {
      guard();
      const { width, height } = videoSize(screen, short);
      const count = interior?.pages.length ?? 0;
      const script = clipScript(clip, rtl, interior ? showcaseSpreads(interior.pages) : []);
      const tex = { ...covers, ...(await sharpCovers(Math.min(width, height))) };
      if (store) await store.load(script.spreads.flatMap((k) => spreadPages(k, count)), ctl.signal);
      const out = await makeClip({
        renderer, script, width, height, leaves: Math.max(1, Math.ceil(count / 2)), covers: tex,
        frame: { ...base, look: { ...base.look, shadow: true }, label },
        page: (i) => store?.get(i), signal: ctl.signal, onProgress: setProgress,
      });
      guard();
      const name = `${title}${vol}_立體書_${CLIPS.find((x) => x.id === clip)!.label}_${width}x${height}.mp4`;
      save(name, out.blob);
      setNote({ kind: 'done', text: out.codec === 'H.264' ? `已下載 ${name}` : `已下載 ${name}。這個瀏覽器沒有 H.264，影片是 VP9 編碼，有些播放器打不開；需要的話請改用 Chrome、Edge 或 Safari 再做一次。` });
    } catch (e) {
      if (!(e instanceof DOMException && e.name === 'AbortError')) setNote({ kind: 'error', text: busyText(e, '影片輸出失敗') });
    } finally {
      abort.current = null;
      setProgress(null);
    }
  };

  const seg = <T extends string | number>(name: string, value: T, options: readonly { value: T; label: string }[], set: (v: T) => void) => (
    <div className="field">
      <span className="field-label">{name}</span>
      <div className="segmented" role="radiogroup" aria-label={name}>
        {options.map((o) => <button key={o.value} type="button" role="radio" aria-checked={o.value === value} className="segment" disabled={busy} onClick={() => set(o.value)}>{o.label}</button>)}
      </div>
    </div>
  );
  /** 還不能輸出的原因：封面正在重畫，或要用的內頁還沒排好 */
  const waiting = stale ? '封面更新中…' : (kind === 'video' ? clip === 'flip' : opened) && !interior ? '正文排版中…' : null;

  return (
    <dialog ref={dialog} className="dialog dialog-stage" aria-labelledby="stage-export-title" onClose={onClose} onCancel={(e) => { if (busy) { e.preventDefault(); abort.current?.abort(); } }}>
      <div className="dialog-body">
        <DialogHeader id="stage-export-title" title="輸出立體書" onClose={() => { abort.current?.abort(); dialog.current?.close(); }} />
        <div className="stage-export">
          <div className={`stage-preview${clear ? ' is-clear' : ''}`}><canvas ref={preview} role="img" aria-label="輸出預覽" /></div>
          <div className="stage-form">
            {seg('種類', kind, [{ value: 'image', label: '圖片' }, { value: 'video', label: '影片' }], (v: Kind) => { setKind(v); setNote(null); })}
            {kind === 'image' ? (
              <>
                {seg('格式', format, FORMATS.map((f) => ({ value: f.id, label: f.label })), setFormat)}
                {seg('圖片比例', ratio, IMAGE_RATIOS.map((r) => ({ value: r, label: r })), setRatio)}
                {seg('長邊', long, LONG.map((n) => ({ value: n, label: `${n} px` })), setLong)}
                <label className="toggle"><input type="checkbox" checked={shadow} disabled={busy} onChange={(e) => setShadow(e.target.checked)} /><span>保留影子</span></label>
              </>
            ) : (
              <>
                {seg('內容', clip, CLIPS.map((c) => ({ value: c.id, label: c.label })), setClip)}
                <p className="field-hint">{CLIPS.find((c) => c.id === clip)!.detail}</p>
                {seg('影片比例', screen, VIDEO_RATIOS.map((r) => ({ value: r, label: r })), setScreen)}
                {seg('解析度', short, SHORT, setShort)}
              </>
            )}
            <label className="toggle"><input type="checkbox" checked={label} disabled={busy} onChange={(e) => setLabel(e.target.checked)} /><span>右下角標示「螢幕示意，非印刷打樣」</span></label>
            {kind === 'image'
              ? <button type="button" className="btn btn-primary" disabled={busy || !!waiting} onClick={saveImage}>{busy ? '產生中…' : waiting ?? '下載圖片'}</button>
              : busy
                ? <button type="button" className="btn btn-outline" onClick={() => abort.current?.abort()}>取消</button>
                : <button type="button" className="btn btn-primary" disabled={!canEncode() || !!waiting} onClick={saveVideo}>{waiting ?? '製作影片'}</button>}
            {busy && kind === 'video' && <progress max={1} value={progress || undefined} aria-label="影片製作進度" />}
            {kind === 'video' && !canEncode() && <p className="note is-warn">這個瀏覽器不支援影片輸出。請用新版的 Chrome、Edge 或 Safari。</p>}
            {note && <p className={note.kind === 'error' ? 'dialog-alert' : 'note'} role={note.kind === 'error' ? 'alert' : 'status'}>{note.text}</p>}
            <p className="field-hint">圖片用目前的角度與翻到的頁。全程在這台電腦上完成，不會上傳。</p>
          </div>
        </div>
      </div>
    </dialog>
  );
}
