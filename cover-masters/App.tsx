import { createContext, useContext, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import type { CSSProperties, ReactNode, RefObject } from 'react';
import { checkComposition, checkSafety, SPINES, TRIMS, type PanelQuality, type SafetyIssue } from '../src/cover/engine';
import { ARTWORKS } from '../src/cover/masters/artworks';
import { PRESETS, sampleBook, type PresetId } from '../src/cover/masters/content';
import { MasterCover } from '../src/cover/engine/MasterCover';
import { geo, Guides } from '../src/cover/masters/Flat';
import { masterCode } from '../src/template/masters/registry';
import { MASTERS, masterById, SERIES } from '../src/cover/masters/registry';
import type { Geo, MasterDef, Part, SeriesId } from '../src/cover/masters/types';
import { useFontsVersion } from '../src/cover/masters/kit';
import { LAB_CASES, LAB_SPINES, SpineLab, type LabCase } from './SpineLab';

/* ---------------- 視圖 ---------------- */

type ViewId = 'front' | 'back' | 'spine' | 'flaps' | 'spread' | 'paperback' | 'case' | 'jacket' | 'set2' | 'setN' | 'all';
const VIEWS: { id: ViewId; label: string }[] = [
  { id: 'front', label: '封面' },
  { id: 'back', label: '封底' },
  { id: 'spine', label: '書脊' },
  { id: 'flaps', label: '勒口' },
  { id: 'spread', label: '展開（勒口平裝）' },
  { id: 'paperback', label: '平裝（無勒口）' },
  { id: 'case', label: '精裝書殼' },
  { id: 'jacket', label: '精裝護封' },
  { id: 'set2', label: '兩冊套書' },
  { id: 'setN', label: '五冊書脊' },
  { id: 'all', label: '全部視圖' },
];

const GALLERY_VIEWS = VIEWS.filter((v) => ['front', 'spread', 'paperback', 'case', 'jacket'].includes(v.id));

interface Opts {
  preset: PresetId;
  bw: boolean;
  noArt: boolean;
  guides: boolean;
  /** 開本與書脊（engine/geometry.ts 的 TRIMS、SPINES） */
  trim: string;
  spine: string;
  /** 顯示安全區檢查結果 */
  safe: boolean;
  /** 顯示母版預設隱藏的元素（驗收用） */
  showAll?: boolean;
}

interface State extends Opts {
  page: 'gallery' | 'detail' | 'compare' | 'spines';
  id: string;
  ids: string[];
  view: ViewId;
  series: SeriesId | 'all';
  zoom: number;
}

const DEFAULT: State = { page: 'gallery', id: 'pcm-wenheng', ids: [], view: 'front', series: 'all', zoom: 0.6, preset: 'std', bw: false, noArt: false, guides: false, trim: '16k', spine: 'std', safe: false };

function parse(): State {
  const h = location.hash.replace(/^#\/?/, '');
  const [path = '', query = ''] = h.split('?');
  const q = new URLSearchParams(query);
  const s: State = { ...DEFAULT };
  const [kind, arg] = path.split('/');
  if (kind === 'm' && arg && masterById(arg)) Object.assign(s, { page: 'detail', id: arg });
  if (kind === 'c' && arg) Object.assign(s, { page: 'compare', ids: arg.split(',').filter((x) => masterById(x)).slice(0, 3) });
  if (kind === 'spines') Object.assign(s, { page: 'spines', ids: (arg ?? '').split(',').filter((x) => masterById(x)) });
  const v = q.get('v') as ViewId | null;
  if (v && VIEWS.some((x) => x.id === v)) s.view = v;
  const p = q.get('p') as PresetId | null;
  if (p && PRESETS.some((x) => x.id === p)) s.preset = p;
  const sr = q.get('s');
  if (sr && SERIES.some((x) => x.id === sr)) s.series = sr as SeriesId;
  s.bw = q.has('bw');
  s.noArt = q.has('na');
  s.guides = q.has('g');
  s.safe = q.has('safe');
  s.showAll = q.has('all');
  const t = q.get('t');
  // 驗收矩陣：除了預設開本，也接受任意成品尺寸 t=寬x高（毫米），例如 t=130x190、極窄 t=100x210
  if (t && (TRIMS.some((x) => x.id === t) || customTrim(t))) s.trim = t;
  const sp = q.get('sp');
  if (sp && SPINES.some((x) => x.id === sp)) s.spine = sp;
  const z = Number(q.get('z'));
  if (z >= 0.2 && z <= 2) s.zoom = z;
  return s;
}

function toHash(s: State) {
  const q = new URLSearchParams();
  if (s.view !== 'front') q.set('v', s.view);
  if (s.preset !== 'std') q.set('p', s.preset);
  if (s.series !== 'all') q.set('s', s.series);
  if (s.bw) q.set('bw', '');
  if (s.noArt) q.set('na', '');
  if (s.guides) q.set('g', '');
  if (s.safe) q.set('safe', '');
  if (s.trim !== DEFAULT.trim) q.set('t', s.trim);
  if (s.spine !== DEFAULT.spine) q.set('sp', s.spine);
  if (s.zoom !== DEFAULT.zoom) q.set('z', String(s.zoom));
  const path = s.page === 'detail' ? `m/${s.id}` : s.page === 'compare' ? `c/${s.ids.join(',')}` : '';
  const qs = q.toString().replace(/=(&|$)/g, '$1');
  return `#/${path}${qs ? '?' + qs : ''}`;
}

/* ---------------- 渲染元件 ---------------- */


/** 自訂開本 t=寬x高（毫米，60–420）。 */
function customTrim(t: string): { W: number; H: number } | null {
  const m = /^(\d{2,3}(?:\.\d+)?)x(\d{2,3}(?:\.\d+)?)$/.exec(t);
  if (!m) return null;
  const W = Number(m[1]);
  const H = Number(m[2]);
  return W >= 60 && W <= 420 && H >= 60 && H <= 420 ? { W, H } : null;
}

const dims = (o: Opts) => {
  const t = TRIMS.find((x) => x.id === o.trim) ?? customTrim(o.trim) ?? TRIMS[0]!;
  return { W: t.W, H: t.H, S: SPINES.find((x) => x.id === o.spine)!.S };
};

/** 安全區檢查：渲染並量測後，把結果寫在 data-safety 上（e2e 讀取），開啟時顯示標籤。 */
function useSafety(ref: RefObject<HTMLDivElement | null>, deps: unknown[]) {
  const [issues, setIssues] = useState<SafetyIssue[] | null>(null);
  const [quality, setQuality] = useState<PanelQuality[] | null>(null);
  const fonts = useFontsVersion();
  useLayoutEffect(() => {
    let alive = true;
    const run = () => {
      const flat = ref.current?.querySelector<HTMLElement>('.cm-flat');
      if (!flat || !alive) return;
      // 文衡由 Jacket 渲染，沒有母版面板，不做此檢查
      if (flat.dataset.renderer === 'jacket') return setIssues([]);
      setIssues(checkSafety(flat));
      // 全景自適應排版引擎的構圖品質：碰撞、縮字下限、跨度、重心（驗收矩陣讀 data-quality）
      setQuality(checkComposition(flat));
    };
    const id = requestAnimationFrame(() => requestAnimationFrame(run));
    return () => {
      alive = false;
      cancelAnimationFrame(id);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [fonts, ...deps]);
  return { issues, quality };
}

/** 一份展開面（文衡經 MasterCover 走正式 Jacket，其他走母版定義）。 */
function AnyFlat({ def, g, o, vol = 0, vols = 1 }: { def: MasterDef; g: Geo; o: Opts; vol?: number; vols?: number }) {
  const ref = useRef<HTMLDivElement>(null);
  const book = useMemo(() => sampleBook({ masterId: def.id, templateId: def.id === 'pcm-wenheng' ? 'classic' : def.id, preset: o.preset, part: g.part, trim: dims(o), vols, vol, noArt: o.noArt, own: true }), [def.id, o.preset, g.part, o, vols, vol]);
  const { issues, quality } = useSafety(ref, [def.id, g.W, g.H, g.S, g.part, o.preset, o.noArt, vol, vols]);
  const crop = useContext(CropCtx);
  return (
    <div ref={ref} style={{ position: 'relative' }} data-safety={issues === null ? 'pending' : issues.length ? JSON.stringify(issues) : 'ok'} data-quality={quality ? JSON.stringify(quality) : undefined}>
      <MasterCover book={book} masterId={def.id} noArt={o.noArt} showAll={o.showAll} />
      {o.guides && <Guides g={g} />}
      {o.safe && issues && (
        <div className={'safe-tag' + (issues.length ? ' bad' : '')} style={tagAt(crop, g)} title={issues.map((i) => `${i.panel}：${i.kind === 'overflow' ? '放不下' : `超出 ${i.by} mm`} ${i.what}`).join('\n')}>
          {issues.length ? `安全區 ${issues.length} 處` : '安全區 ✓'}
        </div>
      )}
    </div>
  );
}

/** 裁切視窗（展開面座標，含出血，毫米）；安全區標籤要貼在看得到的範圍裡。 */
const CropCtx = createContext<{ x: number; y: number; w: number; scale: number } | null>(null);

/** 標籤放在裁切視窗右上角，並抵銷縮放，維持固定字級。 */
function tagAt(crop: { x: number; y: number; w: number; scale: number } | null, g: Geo): CSSProperties | undefined {
  if (!crop) return undefined;
  return { top: `calc(${crop.y}mm + 4px)`, right: `calc(${g.total + 2 * g.b - crop.x - crop.w}mm + 4px)`, transform: `scale(${1 / crop.scale})`, transformOrigin: '100% 0' };
}

/** 從展開面裁出一塊（座標以裁切線為原點，毫米）。 */
function Crop({ g, x, y, w, h, scale, children, label }: { g: Geo; x: number; y: number; w: number; h: number; scale: number; children: ReactNode; label?: string }) {
  return (
    <figure className="crop">
      <div className="crop-win" style={{ width: w * scale + 'mm', height: h * scale + 'mm' }}>
        <div style={{ position: 'absolute', left: -(x + g.b) * scale + 'mm', top: -(y + g.b) * scale + 'mm', transform: `scale(${scale})`, transformOrigin: '0 0' }}>
          <CropCtx.Provider value={{ x: x + g.b, y: y + g.b, w, scale }}>{children}</CropCtx.Provider>
        </div>
      </div>
      {label && <figcaption>{label}</figcaption>}
    </figure>
  );
}

function ViewSheet({ def, view, o, scale }: { def: MasterDef; view: Exclude<ViewId, 'all'>; o: Opts; scale: number }) {
  const part: Part = view === 'paperback' ? 'paperback' : view === 'case' ? 'case' : view === 'jacket' ? 'jacket' : 'flapped';
  const { W, H, S } = dims(o);
  const g = geo(part, W, H, S);
  const flat = (vol = 0, vols = 1) => <AnyFlat def={def} g={g} o={o} vol={vol} vols={vols} />;
  const trim = (key: 'front' | 'back' | 'spine' | 'ff' | 'bf', label?: string, vol = 0, vols = 1, sc = scale) => {
    const x = { front: g.x.front, back: g.x.back, spine: g.x.spine, ff: g.x.ff, bf: 0 }[key];
    const w = { front: g.W, back: g.W, spine: g.S, ff: g.Ff, bf: g.F }[key];
    return <Crop key={key + vol} g={g} x={x} y={0} w={w} h={g.H} scale={sc} label={label}>{flat(vol, vols)}</Crop>;
  };
  switch (view) {
    case 'front':
      return trim('front');
    case 'back':
      return trim('back');
    case 'spine':
      return trim('spine');
    case 'flaps':
      return (
        <div className="row">
          {trim('bf', '後勒口')}
          {trim('ff', '前勒口')}
        </div>
      );
    case 'spread':
    case 'paperback':
    case 'jacket':
    case 'case': {
      const pad = part === 'case' ? g.b : Math.min(g.b, 3);
      const size = `${g.W}×${g.H} mm、書脊 ${g.S} mm`;
      const note = part === 'case' ? `書殼展開（板面 ${size}），灰色為 ${g.b} mm 包邊，細虛線為書槽` : part === 'jacket' ? `精裝護封：板面 ${size}、勒口 ${g.F} mm` : part === 'paperback' ? `平裝無勒口 ${size}，含 ${g.b} mm 出血` : `勒口平裝展開 ${size}，含 ${g.b} mm 出血`;
      return (
        <Crop g={g} x={-pad} y={-pad} w={g.total + 2 * pad} h={g.H + 2 * pad} scale={scale * 0.5} label={note}>
          <AnyFlat def={def} g={g} o={{ ...o, guides: o.guides || part === 'case' }} />
        </Crop>
      );
    }
    case 'set2':
      return (
        <div className="row set">
          {[0, 1].map((v) => (
            <div className="book" key={v}>
              {trim('spine', undefined, v, 2, scale * 0.7)}
              {trim('front', `第 ${v + 1} 冊`, v, 2, scale * 0.7)}
            </div>
          ))}
        </div>
      );
    case 'setN':
      return (
        <div>
          <div className="row shelf">{[0, 1, 2, 3, 4].map((v) => trim('spine', undefined, v, 5, scale * 0.7))}</div>
          <div className="row">{[0, 1, 2, 3, 4].map((v) => trim('front', `第 ${v + 1} 冊`, v, 5, scale * 0.28))}</div>
        </div>
      );
  }
}

/* ---------------- 頁面 ---------------- */

const num = (d: MasterDef) => masterCode(d.no);

function Toolbar({ s, set, children }: { s: State; set: (p: Partial<State>) => void; children?: ReactNode }) {
  return (
    <div className="bar">
      {children}
      <span className="grp">
        內容
        {PRESETS.map((p) => (
          <button key={p.id} className={s.preset === p.id ? 'on' : ''} onClick={() => set({ preset: p.id })}>{p.label}</button>
        ))}
      </span>
      <label><input type="checkbox" checked={s.bw} onChange={(e) => set({ bw: e.target.checked })} />灰階</label>
      <label><input type="checkbox" checked={s.noArt} onChange={(e) => set({ noArt: e.target.checked })} />無裝飾</label>
      <label><input type="checkbox" checked={s.guides} onChange={(e) => set({ guides: e.target.checked })} />摺線</label>
      <label><input type="checkbox" checked={s.safe} onChange={(e) => set({ safe: e.target.checked })} />安全區檢查</label>
      <select aria-label="開本" value={s.trim} onChange={(e) => set({ trim: e.target.value })}>
        {TRIMS.map((t) => <option key={t.id} value={t.id}>{t.label}</option>)}
      </select>
      <select aria-label="書脊" value={s.spine} onChange={(e) => set({ spine: e.target.value })}>
        {SPINES.map((t) => <option key={t.id} value={t.id}>書脊 {t.label}</option>)}
      </select>
    </div>
  );
}

function Gallery({ s, set }: { s: State; set: (p: Partial<State>) => void }) {
  const list = s.series === 'all' ? MASTERS : MASTERS.filter((m) => m.series === s.series);
  const toggle = (id: string) => set({ ids: s.ids.includes(id) ? s.ids.filter((x) => x !== id) : [...s.ids, id].slice(-3) });
  return (
    <>
      <Toolbar s={s} set={set}>
        <span className="grp">
          <button className={s.series === 'all' ? 'on' : ''} onClick={() => set({ series: 'all' })}>全部 {MASTERS.length}</button>
          {SERIES.filter((x) => x.id !== 'brand').map((x) => (
            <button key={x.id} className={s.series === x.id ? 'on' : ''} onClick={() => set({ series: x.id })}>{x.zh}</button>
          ))}
        </span>
        <span className="grp">
          {GALLERY_VIEWS.map((v) => (
            <button key={v.id} className={s.view === v.id ? 'on' : ''} onClick={() => set({ view: v.id })}>{v.label}</button>
          ))}
        </span>
      </Toolbar>
      {s.ids.length > 0 && (
        <div className="cmpbar">
          已選 {s.ids.map((id) => masterById(id)!.zh).join('、')}
          <button onClick={() => set({ page: 'compare' })} disabled={s.ids.length < 2}>並排比較</button>
          <button onClick={() => set({ ids: [] })}>清除</button>
        </div>
      )}
      <main className={'grid' + (s.bw ? ' bw' : '')}>
        {list.map((m) => (
          <article key={m.id} className="card">
            <a href={toHash({ ...s, page: 'detail', id: m.id })} className="thumb">
              <ViewSheet def={m} view={GALLERY_VIEWS.some((v) => v.id === s.view) ? (s.view as Exclude<ViewId, 'all'>) : 'front'} o={s} scale={s.view === 'front' || s.view === 'all' ? 0.3 : 0.24} />
            </a>
            <div className="meta">
              <b>{num(m)} {m.zh}</b> <span>{m.en}</span>
              <label title="加入並排比較（最多 3 款）"><input type="checkbox" checked={s.ids.includes(m.id)} onChange={() => toggle(m.id)} />比較</label>
            </div>
          </article>
        ))}
      </main>
    </>
  );
}

function Credits({ def }: { def: MasterDef }) {
  const recs = ARTWORKS.filter((a) => def.art?.includes(a.id));
  if (!recs.length) return null;
  return (
    <section className="credits">
      <h3>館藏圖像（大都會藝術博物館開放資料，CC0）</h3>
      <ul>
        {recs.map((a) => (
          <li key={a.id}>
            <a href={a.sourcePage} target="_blank" rel="noreferrer">{a.title}</a>
            {a.artist ? `，${a.artist}` : ''}，{a.date}（{a.accessionNumber}）
            <span>原圖 {a.preview.width}×{a.preview.height} px</span>
            <span className="warn">待人工視覺審閱</span>
          </li>
        ))}
      </ul>
    </section>
  );
}

function Detail({ s, set }: { s: State; set: (p: Partial<State>) => void }) {
  const def = masterById(s.id)!;
  const ring = MASTERS;
  const i = ring.indexOf(def);
  const prev = ring[(i + ring.length - 1) % ring.length]!;
  const next = ring[(i + 1) % ring.length]!;
  const views = s.view === 'all' ? VIEWS.filter((v) => v.id !== 'all') : VIEWS.filter((v) => v.id === s.view);
  return (
    <>
      <Toolbar s={s} set={set}>
        <a className="back" href={toHash({ ...s, page: 'gallery' })}>← 圖庫</a>
        <a href={toHash({ ...s, id: prev.id })}>‹ {num(prev)} {prev.zh}</a>
        <a href={toHash({ ...s, id: next.id })}>{num(next)} {next.zh} ›</a>
      </Toolbar>
      <header className="dh">
        <h2>{num(def)} {def.zh} <em>{def.en}</em></h2>
        <p>
          <code>{def.id}</code>{def.id === 'pcm-wenheng' && '（相容舊 ID classic；由母版引擎渲染，版面沿用原有結構與 jacket.css，外觀不變）'} · {SERIES.find((x) => x.id === def.series)!.zh}系列
          {def.refs.length > 0 && <> · 參考案例 {def.refs.join('、')}</>}
        </p>
      </header>
      <div className="bar views">
        {VIEWS.map((v) => (
          <button key={v.id} className={s.view === v.id ? 'on' : ''} onClick={() => set({ view: v.id })}>{v.label}</button>
        ))}
        <label className="zoom">縮放 <input type="range" min={0.2} max={1.5} step={0.05} value={s.zoom} onChange={(e) => set({ zoom: Number(e.target.value) })} /> {Math.round(s.zoom * 100)}%</label>
      </div>
      <main className={'stage' + (s.bw ? ' bw' : '')}>
        {views.map((v) => (
          <section key={v.id} className="vs">
            {s.view === 'all' && <h4>{v.label}</h4>}
            <ViewSheet def={def} view={v.id as Exclude<ViewId, 'all'>} o={s} scale={s.zoom} />
          </section>
        ))}
      </main>
      <Credits def={def} />
    </>
  );
}

function Compare({ s, set }: { s: State; set: (p: Partial<State>) => void }) {
  const defs = s.ids.map((id) => masterById(id)!).filter(Boolean);
  return (
    <>
      <Toolbar s={s} set={set}>
        <a className="back" href={toHash({ ...s, page: 'gallery' })}>← 圖庫</a>
      </Toolbar>
      <div className="bar views">
        {VIEWS.filter((v) => v.id !== 'all').map((v) => (
          <button key={v.id} className={s.view === v.id ? 'on' : ''} onClick={() => set({ view: v.id })}>{v.label}</button>
        ))}
        <label className="zoom">縮放 <input type="range" min={0.2} max={1.5} step={0.05} value={s.zoom} onChange={(e) => set({ zoom: Number(e.target.value) })} /> {Math.round(s.zoom * 100)}%</label>
      </div>
      <main className={'compare' + (s.bw ? ' bw' : '')}>
        {defs.map((d) => (
          <section key={d.id}>
            <h4><a href={toHash({ ...s, page: 'detail', id: d.id })}>{num(d)} {d.zh}</a> <em>{d.en}</em></h4>
            <ViewSheet def={d} view={(s.view === 'all' ? 'front' : s.view) as Exclude<ViewId, 'all'>} o={s} scale={s.zoom} />
          </section>
        ))}
      </main>
    </>
  );
}

/** 書脊實驗室：#/spines[/id,id]?case=en&sp=5,10,28&z=0.5 */
function SpineLabPage() {
  const q = new URLSearchParams(location.hash.split('?')[1] ?? '');
  const arg = location.hash.replace(/^#\/?spines\/?/, '').split('?')[0] ?? '';
  const ids = arg.split(',').filter((x) => masterById(x));
  const k0 = q.get('case') as LabCase | null;
  const [kase, setKase] = useState<LabCase>(k0 && LAB_CASES.includes(k0) ? k0 : 'std');
  const sp = (q.get('sp') ?? '').split(',').map(Number).filter((n) => n >= 1 && n <= 120);
  const z = Number(q.get('z')) || 0.5;
  return <SpineLab ids={ids} kase={kase} spines={sp.length ? sp : LAB_SPINES} scale={z} setKase={setKase} tile={q.has('tile')} />;
}

export function App() {
  const [s, setS] = useState<State>(parse);
  useEffect(() => {
    const f = () => setS((old) => ({ ...parse(), ids: parse().page === 'compare' ? parse().ids : old.ids }));
    addEventListener('hashchange', f);
    return () => removeEventListener('hashchange', f);
  }, []);
  const set = (p: Partial<State>) => {
    const n = { ...s, ...p };
    setS(n);
    history.replaceState(null, '', toHash(n));
  };
  useEffect(() => {
    document.title = s.page === 'detail' ? `${masterById(s.id)!.zh} · PSG Cover Masters` : 'PSG Cover Masters 樣張庫';
  }, [s.page, s.id]);
  return (
    <>
      <header className="lib-head">
        <h1><a href="#/">PSG Cover Masters · 封面母版樣張庫</a></h1>
        <p>
          封面母版以 HTML 與 SVG 按 1:1 毫米尺寸排版，文字為可選取的真實文字，書名欄會自動縮字，放不下時標示「書名過長」。
          預設開本 170×240 mm、書脊 28 mm、勒口 80 mm，可切換其他開本與書脊厚度；精裝依一般精裝預設。勾選「安全區檢查」可看文字、條碼、標誌是否離裁切線、折線與書槽太近。館藏圖像均為大都會藝術博物館 CC0 作品，尚待人工審閱。美術試作尚待驗收。
        </p>
      </header>
      {s.page === 'gallery' && <Gallery s={s} set={set} />}
      {s.page === 'detail' && <Detail s={s} set={set} />}
      {s.page === 'compare' && <Compare s={s} set={set} />}
      {s.page === 'spines' && <SpineLabPage key={location.hash} />}
    </>
  );
}
