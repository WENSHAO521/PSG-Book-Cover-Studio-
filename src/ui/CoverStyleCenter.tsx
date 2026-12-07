import { memo, useDeferredValue, useEffect, useMemo, useRef, useState } from 'react';
import type { CSSProperties, ReactNode } from 'react';
import { geometry, PX_PER_MM } from '../core/geometry';
import type { Book } from '../core/types';
import { CoverBody } from '../template/CoverBody';
import { ART_LABEL, artOf, filterCovers, TONE_LABEL, toneOf, type CoverArt, type CoverCategory, type CoverTone } from '../template/coverSearch';
import { coverTemplateDef, PICKABLE, pickableOf, type PickableMaster } from '../template/coverTemplates';
import { COVER_SERIES, MASTER_SPECS, masterCode } from '../template/masters';
import { DialogHeader } from './DialogHeader';
import { Icon } from './fields';
import { COMMON_COVERS, useCoverPrefs } from './coverPrefs';
import { Bookshelf, FrontThumb, SpineThumb } from './Thumbs';
import { useLazyMount } from './useLazyMount';

/**
 * 封面樣式中心（Cover-07）。
 * 側欄：目前母版、最近使用（或常用）、收藏與「瀏覽全部」。
 * 瀏覽對話框：書系、收藏、最近使用分類，色調與圖像類型篩選，關鍵字搜尋（名稱、ID、設計規格），
 * 封面／展開／書脊／套書四種預覽、黑白預覽、最多三款並排比較，直接套用。
 */

export type CoverView = 'front' | 'spread' | 'spine' | 'set';
const VIEWS: [CoverView, string][] = [['front', '封面'], ['spread', '展開'], ['spine', '書脊'], ['set', '套書']];
const COMPARE_MAX = 3;

/** 預覽用的書稿：換上母版與它的預設配色，文字與開本照目前書稿。 */
export function previewOf(book: Book, templateId: string): Book {
  const def = coverTemplateDef(templateId);
  return { ...book, style: { ...book.style, template: def.id, palette: def.palette } };
}

/** 套書預覽的各冊：書稿本身有多冊就用各冊，否則模擬上中下三冊。 */
export function setBooks(books: Book[]): Book[] {
  if (books.length > 1) return books;
  const b = books[0]!;
  const labels = b.style.script === 'tc' ? ['上冊', '中冊', '下冊'] : ['上册', '中册', '下册'];
  return labels.map((volumeLabel, i) => ({ ...b, volumeLabel, volumeIndex: i, volumeCount: 3, spineOffset: i * b.spec.spine, spineTotal: 3 * b.spec.spine }));
}

/** 進入視窗附近才渲染（每格都是完整展開面）。 */
function Lazy({ width, height, bg, children }: { width: number; height: number; bg: string; children: ReactNode }) {
  const ref = useRef<HTMLDivElement>(null);
  const seen = useLazyMount(ref, '300px');
  return seen ? <>{children}</> : <div ref={ref} className="thumb" style={{ width, height, background: bg }} aria-hidden="true" />;
}

/** 整張展開面縮圖（淨尺寸，不含出血）。 */
const SpreadThumb = memo(function SpreadThumb({ book, height }: { book: Book; height: number }) {
  const g = geometry(book.spec, 'digital');
  const scale = height / (g.trim.height * PX_PER_MM);
  return (
    <div className="thumb" style={{ width: g.trim.width * PX_PER_MM * scale, height }} aria-hidden="true">
      <div style={{ transform: `scale(${scale})`, transformOrigin: '0 0' }}>
        <CoverBody book={book} thumb />
      </div>
    </div>
  );
});

/** 依預覽方式畫一款母版。 */
export function CoverPreview({ books, view, height }: { books: Book[]; view: CoverView; height: number }) {
  const book = books[0]!;
  const g = geometry(book.spec, 'digital');
  const ratio = (mm: number) => (mm / g.trim.height) * height;
  const front = g.panels.find((p) => p.key === 'front')!.width;
  const width = view === 'spread' ? ratio(g.trim.width) : view === 'spine' ? ratio(book.spec.spine) : view === 'set' ? ratio(book.spec.spine) * books.length + 16 : ratio(front);
  return (
    <Lazy width={width} height={height} bg={book.style.palette.paper}>
      {view === 'front' && <FrontThumb book={book} height={height} />}
      {view === 'spread' && <SpreadThumb book={book} height={height} />}
      {view === 'spine' && <SpineThumb book={book} height={height} />}
      {view === 'set' && <Bookshelf books={books} height={height} />}
    </Lazy>
  );
}

function FavButton({ id, name }: { id: string; name: string }) {
  const on = useCoverPrefs((s) => s.favorites.includes(id));
  const toggle = useCoverPrefs((s) => s.toggleFavorite);
  return (
    <button type="button" className={`icon-btn tpl-fav${on ? ' is-on' : ''}`} aria-pressed={on} aria-label={on ? `取消收藏${name}` : `收藏${name}`} title={on ? '取消收藏' : '收藏'} onClick={() => toggle(id)}>
      <Icon name="star" />
    </button>
  );
}

const seriesName = (p: PickableMaster) => COVER_SERIES.find((s) => s.id === p.master.series)?.zh ?? '';
const label = (p: PickableMaster) => `${masterCode(p.master.no)} ${p.master.name.zh}`;

function Card({ p, books, current, onPick, height, view = 'front', browser = false }: { p: PickableMaster; books: Book[]; current: boolean; onPick: () => void; height: number; view?: CoverView; browser?: boolean }) {
  const preview = useMemo(() => books.map((b) => previewOf(b, p.templateId)), [books, p.templateId]);
  const thumb = <CoverPreview books={preview} view={view} height={height} />;
  return (
    <button type="button" role="radio" aria-checked={current} className="gallery-item" data-template={p.templateId} onClick={onPick} title={`${label(p)} ${p.master.name.en}`}>
      {browser ? <span className="cover-stage" aria-hidden="true">{thumb}</span> : thumb}
      <span className="gallery-name">
        <span><span className="gallery-no num">{masterCode(p.master.no)}</span>{p.master.name.zh}</span>
        {browser && current && <span className="cover-card-current">使用中</span>}
      </span>
    </button>
  );
}

/** 瀏覽視窗每種預覽方式的卡片最小寬度與縮圖最大高度（px）；縮圖依開本比例縮到放得進卡片。 */
const CARD: Record<CoverView, { min: number; max: number }> = {
  front: { min: 152, max: 176 },
  spread: { min: 340, max: 150 },
  spine: { min: 92, max: 210 },
  set: { min: 188, max: 190 },
};
const STAGE_PAD = 16;

/** 讓所有卡片的縮圖等高、且寬度不超過卡片：取該預覽方式的最大高度與「卡片內寬 ÷ 縮圖長寬比」較小者。 */
export function fitThumbHeight(books: Book[], view: CoverView): number {
  const book = books[0]!;
  const g = geometry(book.spec, 'digital');
  const front = g.panels.find((p) => p.key === 'front')!.width;
  const widthMm = view === 'spread' ? g.trim.width : view === 'spine' ? book.spec.spine : view === 'set' ? book.spec.spine * books.length : front;
  const { min, max } = CARD[view];
  const inner = min - 2 * STAGE_PAD - (view === 'set' ? 16 : 0);
  return Math.floor(Math.min(max, (inner * g.trim.height) / Math.max(widthMm, 0.1)));
}

/**
 * 樣式面板上的封面母版區：目前母版、最近使用或常用、收藏，以及瀏覽全部的入口。
 * 書稿仍在用退役模板時，目前母版顯示舊版模板名稱並說明。
 */
export function CoverMasterPicker({ book, books, value, onPick }: { book: Book; books: Book[]; value: string; onPick: (id: string) => void }) {
  const [browsing, setBrowsing] = useState(false);
  const { favorites, recent, used } = useCoverPrefs();
  const deferred = useDeferredValue(book);
  const one = useMemo(() => [deferred], [deferred]);
  const cur = pickableOf(value);
  const legacy = cur ? null : coverTemplateDef(value);
  const pick = (id: string) => {
    used(id);
    onPick(id);
  };
  const recentIds = recent.filter((id) => id !== value && pickableOf(id)).slice(0, 6);
  const quick = (recentIds.length ? recentIds : COMMON_COVERS.filter((id) => id !== value && pickableOf(id))).slice(0, 6);
  const favIds = favorites.filter((id) => id !== value && pickableOf(id));
  const row = (title: string, ids: string[]) =>
    ids.length > 0 && (
      <div className="ip-gallery-group">
        <p className="ip-gallery-label">{title}</p>
        <div className="gallery" role="radiogroup" aria-label={`${title}的封面母版`}>
          {ids.map((id) => <Card key={id} p={pickableOf(id)!} books={one} current={false} onPick={() => pick(id)} height={104} />)}
        </div>
      </div>
    );
  return (
    <>
      <div className="tpl-current cover-current">
        <button type="button" className="gallery-item" aria-label="瀏覽全部封面母版" onClick={() => setBrowsing(true)}>
          <CoverPreview books={one} view="front" height={140} />
        </button>
        <div className="tpl-current-info">
          <p className="tpl-current-name">
            <span>{cur ? label(cur) : `${legacy!.name}（舊版模板）`}</span>
            {cur && <FavButton id={cur.templateId} name={cur.master.name.zh} />}
          </p>
          <p className="muted tpl-meta">
            {cur ? `${seriesName(cur)}・${cur.master.name.en}・${ART_LABEL[artOf(cur.master)]}` : '已退出選單，可繼續使用；換成其他母版後無法再選回'}
          </p>
          {cur && <p className="note">{MASTER_SPECS[cur.master.id]?.layout}</p>}
          <div className="tpl-current-actions">
            <button type="button" className="btn btn-outline btn-sm" onClick={() => setBrowsing(true)}>瀏覽全部 {PICKABLE.length} 款母版</button>
          </div>
        </div>
      </div>
      {row(recentIds.length ? '最近使用' : '常用', quick)}
      {row('收藏', favIds)}
      <p className="note">換母版會一併換上它的預設配色，文字與開本不變，可以復原。</p>
      {browsing && <CoverBrowser books={books} value={value} onPick={(id) => { pick(id); setBrowsing(false); }} onClose={() => setBrowsing(false)} />}
    </>
  );
}

const COMPARE_ROWS: [string, (p: PickableMaster) => ReactNode][] = [
  ['書系', (p) => `${seriesName(p)}・${masterCode(p.master.no)}`],
  ['骨架', (p) => MASTER_SPECS[p.master.id]?.layout],
  ['書名', (p) => MASTER_SPECS[p.master.id]?.title],
  ['圖像', (p) => MASTER_SPECS[p.master.id]?.image],
  ['色調', (p) => TONE_LABEL[toneOf(p.master)]],
  ['預設配色', (p) => (
    <span className="cover-swatches">
      {Object.entries(p.master.swatch).map(([k, c]) => <i key={k} style={{ background: c }} title={`${k} ${c}`} />)}
    </span>
  )],
  ['參考案例', (p) => (p.master.refs.length ? p.master.refs.join('、') : '既有正式出版物')],
  ['版本', (p) => p.master.version],
];

export function CoverBrowser({ books, value, onPick, onClose }: { books: Book[]; value: string; onPick: (id: string) => void; onClose: () => void }) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const d = ref.current;
    if (d && !d.open) d.showModal();
  }, []);
  const { favorites, recent } = useCoverPrefs();
  const [q, setQ] = useState('');
  const [category, setCategory] = useState<CoverCategory>('all');
  const [tone, setTone] = useState<'' | CoverTone>('');
  const [art, setArt] = useState<'' | CoverArt>('');
  const [view, setView] = useState<CoverView>('front');
  const [bw, setBw] = useState(false);
  const [compare, setCompare] = useState<string[]>([]);
  const deferredQ = useDeferredValue(q);
  const shelf = useMemo(() => (view === 'set' ? setBooks(books) : books.slice(0, 1)), [books, view]);
  const list = useMemo(() => filterCovers(PICKABLE, { q: deferredQ, category, tone: tone || undefined, art: art || undefined }, favorites, recent), [deferredQ, category, tone, art, favorites, recent]);
  const count = (c: CoverCategory) => filterCovers(PICKABLE, { category: c }, favorites, recent).length;
  const cats: [CoverCategory, string][] = [['all', '全部'], ['favorites', '收藏'], ['recent', '最近使用'], ...COVER_SERIES.filter((s) => s.id !== 'legacy').map((s) => [s.id, s.zh] as [CoverCategory, string])];
  const toggleCompare = (id: string) => setCompare((c) => (c.includes(id) ? c.filter((x) => x !== id) : c.length >= COMPARE_MAX ? c : [...c, id]));
  const compared = compare.map((id) => pickableOf(id)).filter((p): p is PickableMaster => !!p);
  const reset = () => { setQ(''); setCategory('all'); setTone(''); setArt(''); };
  const height = useMemo(() => fitThumbHeight(shelf, view), [shelf, view]);
  return (
    <dialog ref={ref} className="dialog dialog-wide tpl-browser cover-browser" aria-labelledby="cover-browser-title" onClose={onClose}>
      <div className="dialog-body">
        <DialogHeader id="cover-browser-title" title="封面母版" closeLabel="關閉" onClose={() => ref.current?.close()} />
        <div className="tpl-filters cover-filters">
          <input className="input" type="search" placeholder="搜尋名稱、英文名、書系或構圖，例如：山水、星圖、燙金、Atlas" aria-label="搜尋封面母版" value={q} onChange={(e) => setQ(e.target.value)} />
          <select className="input" aria-label="色調" value={tone} onChange={(e) => setTone(e.target.value as typeof tone)}>
            <option value="">全部色調</option>
            {(Object.keys(TONE_LABEL) as CoverTone[]).map((t) => <option key={t} value={t}>{TONE_LABEL[t]}</option>)}
          </select>
          <select className="input" aria-label="圖像" value={art} onChange={(e) => setArt(e.target.value as typeof art)}>
            <option value="">全部圖像</option>
            {(Object.keys(ART_LABEL) as CoverArt[]).map((a) => <option key={a} value={a}>{ART_LABEL[a]}</option>)}
          </select>
        </div>
        <div className="tpl-cats chip-row" role="group" aria-label="封面母版分類">
          {cats.map(([id, name]) => (
            <button key={id} type="button" aria-pressed={category === id} className="chip" onClick={() => setCategory(id)}>
              {name}<span className="num muted"> {count(id)}</span>
            </button>
          ))}
        </div>
        <div className="tpl-results-bar">
          <p className="muted tpl-count" aria-live="polite">{list.length} 款{compare.length > 0 ? `・已選 ${compare.length} 款比較（最多 ${COMPARE_MAX} 款）` : '・勾選「比較」可並排看兩三款'}</p>
          {compare.length > 0 && <button type="button" className="btn btn-quiet btn-sm" onClick={() => setCompare([])}>清除比較</button>}
          <div className="tpl-view-switch" role="group" aria-label="預覽方式">
            {VIEWS.map(([v, name]) => (
              <button key={v} type="button" className="chip" aria-pressed={view === v} onClick={() => setView(v)}>{name}</button>
            ))}
          </div>
          <label className="toggle">
            <input type="checkbox" checked={bw} onChange={(e) => setBw(e.target.checked)} />
            <span>黑白預覽</span>
          </label>
        </div>
        {list.length === 0 ? (
          <div className="tpl-empty">
            <p>沒有符合條件的母版。</p>
            <button type="button" className="btn btn-quiet btn-sm" onClick={reset}>清除篩選</button>
          </div>
        ) : (
          <div className={`tpl-grid cover-grid view-${view}${bw ? ' is-bw' : ''}`} role="radiogroup" aria-label="封面母版" style={{ '--card-min': `${CARD[view].min}px`, '--stage-h': `${height + 2 * STAGE_PAD}px` } as CSSProperties}>
            {list.map((p) => (
              <div key={p.templateId} className="tpl-cell">
                <Card p={p} books={shelf} current={p.templateId === value} onPick={() => onPick(p.templateId)} height={height} view={view} browser />
                <p className="tpl-cell-meta muted" title={`${seriesName(p)}・${p.master.name.en}`}>{p.master.name.en}</p>
                <div className="tpl-cell-actions">
                  <FavButton id={p.templateId} name={p.master.name.zh} />
                  <label className="tpl-compare">
                    <input type="checkbox" aria-label={`比較${p.master.name.zh}`} checked={compare.includes(p.templateId)} disabled={!compare.includes(p.templateId) && compare.length >= COMPARE_MAX} onChange={() => toggleCompare(p.templateId)} />
                    比較
                  </label>
                </div>
              </div>
            ))}
          </div>
        )}
        {compared.length >= 2 && (
          <section className="tpl-compare-view" aria-labelledby="cover-compare-title">
            <h3 id="cover-compare-title">並排比較</h3>
            <div className="table-scroll">
              <table className={`tpl-compare-table${bw ? ' is-bw' : ''}`}>
                <thead>
                  <tr>
                    <th scope="col"><span className="visually-hidden">項目</span></th>
                    {compared.map((p) => (
                      <th key={p.templateId} scope="col">
                        <CoverPreview books={books.slice(0, 1).map((b) => previewOf(b, p.templateId))} view={view === 'set' ? 'front' : view} height={200} />
                        <span className="tpl-compare-name">{label(p)}</span>
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {COMPARE_ROWS.map(([k, f]) => (
                    <tr key={k}>
                      <th scope="row">{k}</th>
                      {compared.map((p) => <td key={p.templateId}>{f(p)}</td>)}
                    </tr>
                  ))}
                  <tr>
                    <th scope="row"><span className="visually-hidden">套用</span></th>
                    {compared.map((p) => (
                      <td key={p.templateId}><button type="button" className="btn btn-outline btn-sm" onClick={() => onPick(p.templateId)}>套用{p.master.name.zh}</button></td>
                    ))}
                  </tr>
                </tbody>
              </table>
            </div>
          </section>
        )}
      </div>
    </dialog>
  );
}

/**
 * 封面工作區底部的母版膠片條：目前母版、收藏、最近使用（沒有就用常用）排成一列，點一下直接套用；
 * 完整的 158 款在「瀏覽全部」視窗。縮圖進入視窗附近才渲染。
 */
export function CoverFilmstrip({ book, books, value, onPick }: { book: Book; books: Book[]; value: string; onPick: (id: string) => void }) {
  const [browsing, setBrowsing] = useState(false);
  const { favorites, recent, used } = useCoverPrefs();
  const deferred = useDeferredValue(book);
  const one = useMemo(() => [deferred], [deferred]);
  const pick = (id: string) => {
    used(id);
    onPick(id);
  };
  const ids = useMemo(() => {
    const out: string[] = [];
    const add = (id: string) => { if (!out.includes(id) && pickableOf(id)) out.push(id); };
    add(value);
    favorites.forEach(add);
    recent.forEach(add);
    COMMON_COVERS.forEach(add);
    for (const m of PICKABLE) { if (out.length >= 14) break; add(m.templateId); }
    return out.slice(0, 14);
  }, [value, favorites, recent]);
  return (
    <section className="cover-film" aria-label="封面母版">
      <div className="cover-film-head">
        <h2 className="cover-film-title">封面母版</h2>
        <span className="muted num">{PICKABLE.length} 款</span>
        <button type="button" className="btn btn-quiet btn-sm cover-film-all" onClick={() => setBrowsing(true)}>瀏覽全部母版<Icon name="chevron" /></button>
      </div>
      <div className="gallery cover-film-row" role="radiogroup" aria-label="常用與收藏的封面母版">
        {ids.map((id) => (
          <LazyCard key={id}>
            <Card p={pickableOf(id)!} books={one} current={id === value || pickableOf(value)?.templateId === id} onPick={() => pick(id)} height={92} />
          </LazyCard>
        ))}
      </div>
      {browsing && <CoverBrowser books={books} value={value} onPick={(id) => { pick(id); setBrowsing(false); }} onClose={() => setBrowsing(false)} />}
    </section>
  );
}

function LazyCard({ children }: { children: ReactNode }) {
  const ref = useRef<HTMLDivElement>(null);
  const seen = useLazyMount(ref, '200px');
  return <div ref={ref} className="cover-film-cell">{seen ? children : <span className="cover-film-ph" aria-hidden="true" />}</div>;
}
