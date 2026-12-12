import { useEffect, useLayoutEffect, useMemo, useState, type CSSProperties, type Dispatch, type SetStateAction } from 'react';
import type { InteriorLayout } from '../core/types';
import { pageHTML, type ComposedVolume } from '../interior/compose';
import { bookClass, bookLang, bookVars, PX_PER_MM } from '../interior/engine';
import { COLOR_GROUPS, COLOR_OUTPUTS, colorGroupOf, compactFolios, monoDecider, monoPageHTML, monoVars, type ColorGroup, type ColorOutputState } from '../interior/mono';
import { ensureMonoStyles, scanColorPages } from '../interior/monoDom';
import { TextInput } from './fields';

const ids = new WeakMap<object, number>();
let nextId = 0;
const idOf = (o: object) => { let id = ids.get(o); if (id === undefined) { id = ++nextId; ids.set(o, id); } return id; };

/** 書本根元素的 class 與變數（輸出、找彩色頁、縮圖共用） */
export function printBook(layout: InteriorLayout, size: { width: number; height: number }, paper: string) {
  const style = { ...bookVars(layout, size), '--ip-paper-color': paper } as Record<string, string>;
  return { className: bookClass(layout), lang: bookLang(layout), style };
}

const THUMB_W = 92;

/**
 * 輸出正文對話框的「色彩」：原色、全黑白、彩色黑白混合。
 * 選黑白或混合時，先在畫面外照原色排一次，找出哪些頁有顏色（章首頁、彩色圖片、色字色線），
 * 混合輸出依分組勾選保留彩色的頁，其餘轉黑白；縮圖預覽實際輸出的樣子。
 */
export function ColorOutputPanel({ state, onChange, onDecide, layout, size, paper, results, ready }: {
  state: ColorOutputState;
  /** 每頁要不要轉黑白；混合輸出還沒找完彩色頁時是 null（先不能輸出） */
  onDecide: (isMono: ((volume: number, index: number) => boolean) | null) => void;
  onChange: Dispatch<SetStateAction<ColorOutputState>>;
  layout: InteriorLayout;
  size: { width: number; height: number };
  paper: string;
  results: ComposedVolume[];
  ready: boolean;
}) {
  // 對話框每次重繪都會給新的 layout 與 results 物件；內容沒變就沿用，免得重新找彩色頁
  const fresh = printBook(layout, size, paper);
  const bookKey = `${fresh.className}|${JSON.stringify(fresh.style)}`;
  const [held, setHeld] = useState({ bookKey, book: fresh, results });
  if (held.bookKey !== bookKey || held.results.length !== results.length || held.results.some((r, i) => r !== results[i])) setHeld({ bookKey, book: fresh, results });
  const { book } = held;
  const volumes = held.results;
  const flat = useMemo(() => volumes.flatMap((res, v) => res.pages.map((p, i) => ({
    html: pageHTML(p, i),
    folio: volumes.length > 1 ? `${v + 1}:${p.folio}` : p.folio,
    v,
    i,
  }))), [volumes]);
  const key = `${volumes.map(idOf).join(',')}|${held.bookKey}`;
  const scanned = state.scan?.key === key ? state.scan.pages : undefined;
  const [progress, setProgress] = useState(0);
  const active = state.mode !== 'color';
  const needScan = active && ready && !scanned && flat.length > 0;

  useEffect(() => {
    if (!needScan) return;
    const signal = { cancelled: false };
    setProgress(0);
    void scanColorPages(book, flat, setProgress, signal).then((pages) => {
      if (!signal.cancelled) onChange((s) => ({ ...s, scan: { key, pages } }));
    });
    return () => { signal.cancelled = true; };
  }, [needScan, book, flat, key, onChange]);

  useLayoutEffect(() => { if (active) ensureMonoStyles(); }, [active]);

  const view = useMemo(() => ({ ...state, scan: scanned ? { key, pages: scanned } : undefined }), [state, scanned, key]);
  const isMono = useMemo(() => monoDecider(view, volumes), [view, volumes]);
  const decided = state.mode === 'mixed' && !scanned ? null : isMono;
  useEffect(() => { onDecide(decided); }, [decided, onDecide]);
  const groups = Object.fromEntries(COLOR_GROUPS.map((g) => [g.id, [] as string[]])) as Record<ColorGroup, string[]>;
  for (const p of scanned ?? []) { const g = colorGroupOf(p); if (g) groups[g].push(p.folio); }
  const coloured = (scanned ?? []).filter((p) => colorGroupOf(p));
  const kept = flat.filter((p) => !isMono(p.v, p.i));
  const mv = useMemo(() => monoVars(book.style), [book.style]);

  // 縮圖：混合輸出各取兩頁保留彩色、兩頁轉黑白；全黑白取四頁原本有顏色的
  const withColor = new Set(coloured.map((p) => p.index));
  const converted = flat.filter((p, k) => withColor.has(k) && isMono(p.v, p.i));
  const thumbs = !scanned ? [] : state.mode === 'mixed' ? [...kept.slice(0, 2), ...converted.slice(0, 2)] : (converted.length ? converted : flat).slice(0, 4);
  const zoom = THUMB_W / (size.width * PX_PER_MM);

  const set = (patch: Partial<ColorOutputState>) => onChange((s) => ({ ...s, ...patch }));
  return (
    <section className="color-output" aria-labelledby="color-output-title">
      <h3 id="color-output-title" className="group-title">色彩</h3>
      <div className="mode-list" role="radiogroup" aria-label="輸出色彩">
        {COLOR_OUTPUTS.map((o) => (
          <button key={o.id} type="button" role="radio" aria-checked={state.mode === o.id} className="mode" onClick={() => set({ mode: o.id })}>
            <span className="mode-name">{o.name}</span>
            <span className="mode-detail">{o.detail}</span>
          </button>
        ))}
      </div>
      {active && !scanned && <p className="note field-hint" role="status">{ready ? `正在找有顏色的頁…（${progress} / ${flat.length}）` : '排版完成後找有顏色的頁…'}</p>}
      {active && scanned && state.mode === 'mono' && (
        <p className="note field-hint" role="status">
          {coloured.length ? <>原本有顏色的 <span className="num">{coloured.length}</span> 頁（{compactFolios(coloured.map((p) => p.folio))}）會轉成黑白。</> : '這本書沒有看得出顏色的頁。'}
          正文字一律純黑，其餘顏色換成同深淺的灰，紙色與章首底色不印，圖片轉灰階。
        </p>
      )}
      {active && scanned && state.mode === 'mixed' && (
        <>
          <fieldset className="color-groups" disabled={!!state.custom.trim()}>
            <legend className="visually-hidden">保留彩色的頁</legend>
            {COLOR_GROUPS.map((g) => (
              <label key={g.id} className="toggle">
                <input type="checkbox" name={`colorKeep-${g.id}`} checked={state.keep[g.id]} disabled={!groups[g.id].length} onChange={(e) => set({ keep: { ...state.keep, [g.id]: e.target.checked } })} />
                <span>
                  {g.name}保留彩色（<span className="num">{groups[g.id].length}</span> 頁{groups[g.id].length ? `：${compactFolios(groups[g.id])}` : ''}）
                  <span className="color-group-detail">{g.detail}</span>
                </span>
              </label>
            ))}
          </fieldset>
          <TextInput name="colorCustom" label="自己指定彩色頁（留空＝依上方勾選）" value={state.custom} onChange={(v) => set({ custom: v })} placeholder={volumes.length > 1 ? '例如 1, 2:15-16, iii（2:15＝第 2 冊第 15 頁）' : '例如 1, 15-16, iii, #5'} />
          <dl className="readout">
            <dt>彩色頁</dt><dd><span className="num">{kept.length}</span> 頁{kept.length ? `：${compactFolios(kept.map((p) => p.folio))}` : ''}</dd>
            <dt>黑白頁</dt><dd><span className="num">{flat.length - kept.length}</span> 頁</dd>
          </dl>
          <p className="note field-hint">黑白頁的顏色全部換成中性的黑與灰，印廠或 PDF 檢查軟體只會把上面的彩色頁算成彩色。交印時請把彩色頁的頁碼一併告訴印廠。</p>
        </>
      )}
      {active && thumbs.length > 0 && (
        <div className="color-thumbs" aria-label="輸出預覽">
          {thumbs.map((p) => {
            const mono = isMono(p.v, p.i);
            return (
              <figure key={`${p.v}-${p.i}`} className="color-thumb">
                <div className="color-thumb-page" style={{ width: THUMB_W, height: size.height * PX_PER_MM * zoom }}>
                  <div className={book.className} lang={book.lang} style={{ ...book.style, zoom } as CSSProperties} dangerouslySetInnerHTML={{ __html: mono ? monoPageHTML(p.html, mv) : p.html }} />
                </div>
                <figcaption>{p.folio}・{mono ? '黑白' : '彩色'}</figcaption>
              </figure>
            );
          })}
        </div>
      )}
    </section>
  );
}
