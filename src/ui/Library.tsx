import { DialogHeader } from './DialogHeader';
import { useCallback, useDeferredValue, useEffect, useMemo, useRef, useState } from 'react';
import { authorNames, bookOf, createProject, createVolume, fullTitle, parseProject, ProjectFileError, uid } from '../core/project';
import { backupAgo, backupOverdue, formatBytes, lastBackupAt, markBackedUp, parseLibrary, projectBackups, serializeLibrary } from '../core/backup';
import { deleteProject, listProjects, listSeries, requestPersistence, saveProject, storageAvailable, storageUsage, type Persistence, type SeriesPreset } from '../core/storage';
import type { ChineseScript, Project } from '../core/types';
import { fromSeries } from '../core/series';
import { DEFAULT_TEMPLATE } from '../template/templates';
import { coverTemplateDef, coverTemplateLabel } from '../template/coverTemplates';
import { bibCsv, onix } from '../core/metadata';
import { download } from './download';
import { Icon, Wordmark } from './fields';
import { navigate, projectRoute, routeHref } from './route';
import { flushSave } from './saver';
import { FrontThumb, TemplateGallery } from './Thumbs';
import { OWN_BOOKS, applyOwnBook } from '../cover/masters/books';
import { useEditor } from './store';
import { THEME_LABEL, nextTheme, useTheme } from './theme';

type Load = { state: 'loading' } | { state: 'error'; message: string } | { state: 'ready'; items: Project[] };

const dateFmt = new Intl.DateTimeFormat('zh-Hant', { year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' });

function readLibraryPrefs(): { view: 'list' | 'grid'; sort: 'recent' | 'title' | 'created' } {
  try {
    const p = JSON.parse(localStorage.getItem('qjyw.library-ui') ?? '{}');
    return { view: p?.view === 'list' ? 'list' : 'grid', sort: p?.sort === 'title' || p?.sort === 'created' ? p.sort : 'recent' };
  } catch { return { view: 'grid', sort: 'recent' }; }
}

export function Library() {
  const [theme, setTheme] = useTheme();
  const [load, setLoad] = useState<Load>({ state: 'loading' });
  const [notice, setNotice] = useState<{ text: string; undo?: () => void } | null>(null);
  const [query, setQuery] = useState('');
  const [view, setView] = useState<'list' | 'grid'>(() => readLibraryPrefs().view);
  const [sort, setSort] = useState<'recent' | 'title' | 'created'>(() => readLibraryPrefs().sort);
  useEffect(() => {
    try { localStorage.setItem('qjyw.library-ui', JSON.stringify({ view, sort })); } catch { /* 偏好儲存非必要。 */ }
  }, [view, sort]);
  const [creating, setCreating] = useState(false);
  const [shelf, setShelf] = useState<string>('all');
  const file = useRef<HTMLInputElement>(null);
  const open = useEditor((s) => s.open);
  const [persist, setPersist] = useState<Persistence | null>(null);
  const [usage, setUsage] = useState<{ usage: number; quota: number } | null>(null);
  const [lastBackup, setLastBackup] = useState(lastBackupAt);
  useEffect(() => {
    void requestPersistence().then(setPersist);
  }, []);

  const refresh = useCallback(() => {
    if (!storageAvailable()) {
      setLoad({ state: 'error', message: '這個瀏覽器不能儲存書稿（可能是私密瀏覽模式）。請改用一般視窗開啟網站。' });
      return;
    }
    void storageUsage().then(setUsage);
    flushSave().then(listProjects).then(
      (items) => setLoad({ state: 'ready', items }),
      () => setLoad({ state: 'error', message: '書庫讀取失敗。請重新整理頁面；若仍失敗，可能是瀏覽器清除了網站資料。' }),
    );
  }, []);
  useEffect(refresh, [refresh]);

  useEffect(() => {
    if (!notice) return;
    const t = setTimeout(() => setNotice(null), 8000);
    return () => clearTimeout(t);
  }, [notice]);

  const start = async (p: Project) => {
    try {
      await saveProject(p);
    } catch (e) {
      setNotice({ text: e instanceof Error ? `無法建立書稿：${e.message}` : '無法建立書稿，請稍後再試。' });
      return;
    }
    open(p);
    navigate(projectRoute(p.id, 'cover'));
  };

  const duplicate = async (p: Project) => {
    const copy: Project = { ...structuredClone(p), id: uid(), name: `${p.name}（副本）`, createdAt: Date.now(), updatedAt: Date.now() };
    try {
      await saveProject(copy);
    } catch {
      setNotice({ text: '複製失敗，請稍後再試。' });
    }
    refresh();
  };

  const remove = async (p: Project) => {
    try {
      await deleteProject(p.id);
    } catch {
      setNotice({ text: '刪除失敗，請稍後再試。' });
      return;
    }
    refresh();
    setNotice({
      text: `已刪除「${p.name}」`,
      undo: async () => {
        await saveProject(p).catch(() => undefined);
        setNotice(null);
        refresh();
      },
    });
  };

  const exportAll = () => {
    if (load.state !== 'ready' || load.items.length === 0) return;
    const d = new Date();
    const stamp = `${d.getFullYear()}${String(d.getMonth() + 1).padStart(2, '0')}${String(d.getDate()).padStart(2, '0')}`;
    download(`全景印務書庫-${stamp}.qjyw-library.json`, serializeLibrary(load.items), 'application/json');
    markBackedUp();
    setLastBackup(lastBackupAt());
  };

  const importFile = async (f: File) => {
    try {
      const text = await f.text();
      const many = parseLibrary(text);
      if (many) {
        for (const p of many) await saveProject(p);
        setNotice({ text: `已從書庫備份匯入 ${many.length} 本書稿` });
        refresh();
        return;
      }
      const p = parseProject(text, { keepId: false });
      await start(p);
    } catch (e) {
      setNotice({ text: e instanceof ProjectFileError ? e.message : '無法讀取這個檔案。' });
    }
  };

  const items = useMemo(() => (load.state === 'ready' ? load.items : []), [load]);
  const q = useDeferredValue(query).trim().toLowerCase();
  const shown = useMemo(() => {
    const list = load.state === 'ready' ? load.items : [];
    const filtered = q
      ? list.filter((p) => `${p.name} ${fullTitle(p.content)} ${authorNames(p.content).join(' ')} ${p.volumes.map((v) => `${v.isbn} ${v.label}`).join(' ')}`.toLowerCase().includes(q))
      : list;
    const byShelf = filtered.filter((p) => shelf === 'all' ? true : shelf === 'multi' ? p.volumes.length > 1 : shelf === 'noisbn' ? p.volumes.some((v) => !v.isbn.trim()) : shelf.startsWith('series:') ? (p.content.seriesName ?? '').trim() === shelf.slice(7) : true);
    return [...byShelf].sort((a, b) => sort === 'title' ? a.name.localeCompare(b.name, 'zh-Hant') : sort === 'created' ? b.createdAt - a.createdAt : b.updatedAt - a.updatedAt);
  }, [load, q, sort, shelf]);
  const series = useMemo(() => [...new Set(items.map((p) => p.content.seriesName?.trim()).filter((x): x is string => !!x))], [items]);
  const recent = useMemo(() => [...items].sort((a, b) => b.updatedAt - a.updatedAt)[0], [items]);

  return (
    <div className="library">
      <header className="topbar">
        <a className="wordmark" href="#/" aria-label="全景印務">
          <Wordmark />
        </a>
        <span className="library-header-label">出版工作台</span>
        <button type="button" className="btn btn-quiet btn-sm library-theme" aria-label={`介面主題：${THEME_LABEL[theme]}`} onClick={() => setTheme(nextTheme(theme))}>{THEME_LABEL[theme]}</button>
      </header>
      <div className="library-body">
      <aside className="library-rail" aria-label="書庫分類">
        <p className="library-rail-head">書稿</p>
        <ul>
          {([['all', '全部書稿', items.length], ['multi', '多卷本', items.filter((p) => p.volumes.length > 1).length], ['noisbn', '缺 ISBN', items.filter((p) => p.volumes.some((v) => !v.isbn.trim())).length]] as const).map(([k, label, n]) => (
            <li key={k}><button type="button" className="library-rail-item" aria-pressed={shelf === k} onClick={() => setShelf(k)}>{label}<span className="num">{n}</span></button></li>
          ))}
        </ul>
        {series.length > 0 && <>
          <p className="library-rail-head">叢書</p>
          <ul>
            {series.map((name) => (
              <li key={name}><button type="button" className="library-rail-item" aria-pressed={shelf === `series:${name}`} onClick={() => setShelf(`series:${name}`)}>{name}<span className="num">{items.filter((p) => p.content.seriesName?.trim() === name).length}</span></button></li>
            ))}
          </ul>
        </>}
        <div className="library-rail-foot">
          {usage && usage.quota > 0 && <p className="note">本機已用 {formatBytes(usage.usage)}</p>}
          <p className="note" title={lastBackup ? dateFmt.format(lastBackup) : undefined}>上次備份：{backupAgo(lastBackup, Date.now())}</p>
        </div>
      </aside>
      <main className="library-main">
        <div className="library-head">
          <div className="library-heading"><h1>書庫</h1>{load.state === 'ready' ? <p className="library-summary" aria-label="書庫概況"><span><b className="num">{items.length}</b> 個出版專案</span><span><b className="num">{items.reduce((n, p) => n + p.volumes.length, 0)}</b> 冊</span><span><b className="num">{items.reduce((n, p) => n + p.volumes.filter((v) => !!v.isbn.trim()).length, 0)}</b> 冊已填 ISBN</span><span title={lastBackup ? dateFmt.format(lastBackup) : undefined}>上次備份 <b className="library-summary-text">{backupAgo(lastBackup, Date.now())}</b></span></p> : <p className="note">集中管理出版專案、分冊及書稿備份</p>}</div>
          <div className="library-actions">
            <button type="button" className="btn btn-outline" onClick={() => file.current?.click()}>
              匯入專案檔
            </button>
            <button type="button" className="btn btn-primary" onClick={() => setCreating(true)}>
              <Icon name="plus" /> 新建書稿
            </button>
            <input ref={file} type="file" accept=".json,application/json" hidden onChange={(e) => { const f = e.target.files?.[0]; if (f) importFile(f); e.target.value = ''; }} />
          </div>
        </div>

        {load.state === 'error' && <p className="banner banner-error" role="alert">{load.message}</p>}
        {load.state === 'ready' && backupOverdue(load.items, lastBackup, Date.now(), projectBackups()) && (
          <p className="banner banner-warn" role="status">
            <span>{lastBackup ? `距離上次備份已超過 7 天，期間有書稿修改過。` : '書庫還沒有備份過。'}書稿只存在這個瀏覽器裡，建議下載一份備份。</span>
            <button type="button" className="btn btn-outline btn-sm" onClick={exportAll}>下載全部書稿</button>
          </p>
        )}

        {load.state === 'loading' && (
          <div className="skeleton-table" aria-busy="true" aria-label="正在讀取書庫">
            {[0, 1, 2].map((i) => <div key={i} className="skeleton-row" />)}
          </div>
        )}

        {load.state === 'ready' && items.length === 0 && (
          <div className="empty">
            <h2>書庫是空的</h2>
            <p>挑一種封面模板，從範例文字開始最快：先看到完整樣貌，再把文字換成你的書。</p>
            <button type="button" className="btn btn-primary" onClick={() => setCreating(true)}>
              <Icon name="plus" /> 新建書稿
            </button>
          </div>
        )}

        {items.length > 0 && recent && !q && shelf === 'all' && <ContinueCard project={recent} onOpen={() => open(recent)} />}

        {items.length > 0 && (
          <>
            <h2 className="library-section-title">全部書稿</h2>
            <div className="library-filter">
              <label className="visually-hidden" htmlFor="book-search">搜尋書名、作者或 ISBN</label>
              <input id="book-search" className="input" type="search" name="q" placeholder="搜尋書名、作者或 ISBN" value={query} onChange={(e) => setQuery(e.target.value)} />
              <span className="muted num" role="status">{shown.length} / {items.length} 本</span>
              <div className="library-view-tools">
                <select className="input" aria-label="書庫排序" value={sort} onChange={(e) => setSort(e.target.value as typeof sort)}>
                  <option value="recent">最近編輯</option><option value="title">書名排序</option><option value="created">最近建立</option>
                </select>
                <div className="library-view-switch" role="group" aria-label="書庫視圖">
                  <button type="button" className="btn btn-quiet btn-sm" aria-pressed={view === 'grid'} onClick={() => setView('grid')}>書架</button>
                  <button type="button" className="btn btn-quiet btn-sm" aria-pressed={view === 'list'} onClick={() => setView('list')}>列表</button>
                </div>
              </div>
            </div>
            {view === 'list' ? <table className="book-table">
              <thead>
                <tr>
                  <th scope="col"><span className="visually-hidden">封面</span></th>
                  <th scope="col">書名</th>
                  <th scope="col">作者</th>
                  <th scope="col">模板</th>
                  <th scope="col">分冊</th>
                  <th scope="col">ISBN</th>
                  <th scope="col">最後編輯</th>
                  <th scope="col"><span className="visually-hidden">操作</span></th>
                </tr>
              </thead>
              <tbody>
                {shown.map((p) => (
                  <tr key={p.id}>
                    <td className="thumb-cell"><FrontThumb book={bookOf(p, 0)} height={80} /></td>
                    <td>
                      <a className="book-link" href={routeHref(projectRoute(p.id, 'cover'))} onClick={() => open(p)}>
                        {p.name || '未命名書稿'}
                      </a>
                      {fullTitle(p.content) && fullTitle(p.content) !== p.name && <span className="muted book-sub">{fullTitle(p.content)}</span>}
                    </td>
                    <td>{authorNames(p.content).join('、') || <span className="muted">未填</span>}</td>
                    <td className="nowrap">{coverTemplateLabel(p.style.template)}</td>
                    <td className="num nowrap">{p.volumes.length > 1 ? `${p.volumes.length} 冊` : <span className="muted">單冊</span>}</td>
                    <td className="num nowrap">{p.volumes[0]?.isbn || <span className="muted">未填</span>}</td>
                    <td className="num">{dateFmt.format(p.updatedAt)}</td>
                    <td className="row-tools">
                      <a className="btn btn-quiet btn-sm" href={routeHref(projectRoute(p.id, 'manuscript'))} onClick={() => open(p)}>稿件與正文</a>
                      <button type="button" className="btn btn-quiet btn-sm" onClick={() => duplicate(p)}>複製</button>
                      <button type="button" className="btn btn-quiet btn-sm btn-danger-text" onClick={() => remove(p)}>刪除</button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table> : <ul className="library-card-grid" aria-label="書稿卡片">
              {shown.map((p) => <li className="library-card" key={p.id}>
                <a className="library-card-preview" href={routeHref(projectRoute(p.id, 'cover'))} aria-label={`開啟${p.name || '未命名書稿'}`} onClick={() => open(p)}><FrontThumb book={bookOf(p, 0)} height={150} /></a>
                <div className="library-card-meta">
                  <a className="book-link" href={routeHref(projectRoute(p.id, 'cover'))} onClick={() => open(p)}>{p.name || '未命名書稿'}</a>
                  <span className="muted book-sub">{authorNames(p.content).join('、') || '作者未填'}</span>
                  <span className="note">{coverTemplateLabel(p.style.template)} · {p.volumes.length} 冊</span>
                  <span className="note num">{dateFmt.format(p.updatedAt)}</span>
                  <span className="note num">{p.volumes[0]?.isbn || 'ISBN 未填'}</span>
                </div>
                <div className="library-card-actions">
                  <a className="btn btn-quiet btn-sm" href={routeHref(projectRoute(p.id, 'manuscript'))} onClick={() => open(p)}>稿件與正文</a>
                  <button type="button" className="btn btn-quiet btn-sm" onClick={() => duplicate(p)}>複製</button>
                  <button type="button" className="btn btn-quiet btn-sm btn-danger-text" onClick={() => remove(p)}>刪除</button>
                </div>
              </li>)}
            </ul>}
            {shown.length === 0 && <p className="muted">沒有符合「{query}」的書。</p>}
          </>
        )}
        <div className="storage-bar library-foot">
          <p className="note">
            書稿存在你目前這個瀏覽器裡
            {persist === 'persisted' ? '，已向瀏覽器申請保留，空間不足時不會被自動清除' : persist === 'best-effort' ? '，瀏覽器沒有同意長期保留，空間不足時可能被清除，請定期備份' : ''}
            {usage && usage.quota > 0 ? `。已用 ${formatBytes(usage.usage)}，可用約 ${formatBytes(usage.quota)}` : ''}
            {lastBackup ? `。上次備份：${dateFmt.format(lastBackup)}` : ''}。換電腦時下載備份，到新環境用「匯入專案檔」讀回。
          </p>
          {items.length > 0 && (
            <div className="btn-row">
              <button type="button" className="btn btn-quiet btn-sm" onClick={exportAll}>下載全部書稿（{items.length} 本）</button>
              <button type="button" className="btn btn-quiet btn-sm" title="每冊一行，Excel 可直接開啟" onClick={() => download('全景印務書目.csv', bibCsv(items), 'text/csv')}>書目 CSV</button>
              <button type="button" className="btn btn-quiet btn-sm" title="ONIX 3.0，給發行通路與電商；只含已填 ISBN 的分冊" onClick={() => download('全景印務書目.onix.xml', onix(items, items[0]?.content.publisherZh ?? ''), 'application/xml')}>書目 ONIX</button>
            </div>
          )}
        </div>
      </main>
      </div>
      {creating && <NewBookDialog onClose={() => setCreating(false)} onCreate={(p) => { setCreating(false); start(p); }} />}
      {notice && (
        <div className="toast" role="status">
          <span>{notice.text}</span>
          {notice.undo && <button type="button" className="btn btn-quiet btn-sm toast-undo" onClick={notice.undo}>復原</button>}
        </div>
      )}
    </div>
  );
}

const STEP_LABEL: [ws: 'info' | 'manuscript' | 'cover' | 'layout' | 'check' | 'deliver', label: string][] = [
  ['info', '出版資訊'], ['manuscript', '稿件管理'], ['cover', '封面設計'], ['layout', '正文排版'], ['check', '品質檢查'], ['deliver', '出版交付'],
];

/** 書庫頂端的「繼續編輯」：最近編輯的一本書，附六個工作區的進度，點一下回到該步。 */
function ContinueCard({ project: p, onOpen }: { project: Project; onOpen: () => void }) {
  const chapters = p.interior?.chapters.length ?? 0;
  const pages = p.volumes[0]?.spec.pages ?? 0;
  const state: Record<string, [string, 'done' | 'todo']> = {
    info: p.volumes.every((v) => v.isbn.trim()) && fullTitle(p.content) ? ['書目已填', 'done'] : ['書目待補', 'todo'],
    manuscript: chapters ? [`${chapters} 章`, 'done'] : ['還沒有稿件', 'todo'],
    cover: [coverTemplateLabel(p.style.template), 'done'],
    layout: chapters && pages ? [`${pages} 頁`, 'done'] : ['還沒排版', 'todo'],
    check: ['交印前檢查', 'todo'],
    deliver: ['印刷檔與書目', 'todo'],
  };
  return (
    <section className="continue-card" aria-labelledby="continue-title">
      <a className="continue-thumb" href={routeHref(projectRoute(p.id, 'cover'))} onClick={onOpen} aria-label={`開啟${p.name || '未命名書稿'}的封面`}><FrontThumb book={bookOf(p, 0)} height={220} /></a>
      <div className="continue-body">
        <p className="continue-eyebrow">繼續編輯 · <span className="num">{dateFmt.format(p.updatedAt)}</span></p>
        <h2 id="continue-title" className="continue-title">{p.name || '未命名書稿'}</h2>
        <p className="muted">{authorNames(p.content).join('、') || '作者未填'}</p>
        <p className="note num">{p.volumes[0]!.spec.trimWidth} × {p.volumes[0]!.spec.trimHeight} mm · {p.volumes.length} 冊{p.volumes[0]?.isbn ? ` · ISBN ${p.volumes[0].isbn}` : ''}</p>
        <ol className="continue-steps">
          {STEP_LABEL.map(([ws, label], i) => (
            <li key={ws} className={`is-${state[ws]![1]}`}>
              <a href={routeHref(projectRoute(p.id, ws))} onClick={onOpen}>
                <span className="num continue-step-no">{String(i + 1).padStart(2, '0')}</span>
                <span className="continue-step-label">{label}</span>
                <span className="continue-step-meta">{state[ws]![0]}</span>
              </a>
            </li>
          ))}
        </ol>
      </div>
      <div className="continue-actions">
        <a className="btn btn-primary" href={routeHref(projectRoute(p.id, 'cover'))} onClick={onOpen}>繼續編輯</a>
        <a className="btn btn-outline" href={routeHref(projectRoute(p.id, 'manuscript'))} onClick={onOpen}>稿件與正文</a>
      </div>
    </section>
  );
}

const SCRIPT_KEY = 'psg.newBook.script';
/** 上一本新書選的用字；沒有紀錄時用簡體（與舊版範例相同）。 */
function lastScript(): ChineseScript {
  try { return localStorage.getItem(SCRIPT_KEY) === 'tc' ? 'tc' : 'sc'; } catch { return 'sc'; }
}
function rememberScript(script: ChineseScript) {
  try { localStorage.setItem(SCRIPT_KEY, script); } catch { /* 無痕視窗等不能存時下次用預設 */ }
}

/** 新建書稿：選模板、起點、用字與冊數。 */
function NewBookDialog({ onClose, onCreate }: { onClose: () => void; onCreate: (p: Project) => void }) {
  const ref = useRef<HTMLDialogElement>(null);
  const [template, setTemplate] = useState(DEFAULT_TEMPLATE);
  const [kind, setKind] = useState<'sample' | 'blank'>('sample');
  const [script, setScript] = useState<ChineseScript>(lastScript);
  const [volumes, setVolumes] = useState(1);
  const [withText, setWithText] = useState(true);
  const [series, setSeries] = useState<SeriesPreset[]>([]);
  const [seriesId, setSeriesId] = useState<string | null>(null);
  useEffect(() => {
    const d = ref.current;
    if (d && !d.open) d.showModal();
    void listSeries().then(setSeries, () => undefined);
  }, []);
  const preset = series.find((x) => x.id === seriesId);
  const preview = createProject('sample', template, undefined, script);
  const create = () => {
    const p = preset ? fromSeries(preset.seed, `${preset.name}・新書`) : createProject(kind, template, undefined, script);
    if (!preset) rememberScript(script);
    for (let i = 1; i < volumes; i++) p.volumes.push(createVolume(p.volumes[0]!.spec));
    if (volumes > 1) {
      const tc = p.style.script === 'tc';
      const labels = volumes === 2 ? (tc ? ['上冊', '下冊'] : ['上册', '下册']) : volumes === 3 ? (tc ? ['上冊', '中冊', '下冊'] : ['上册', '中册', '下册']) : null;
      p.volumes.forEach((v, i) => { v.label = labels?.[i] ?? `第 ${i + 1} 卷`; if (i > 0) v.isbn = ''; });
    }
    const done = (q: Project) => {
      if (!preset && kind === 'sample' && withText) void import('./sampleInterior').then(({ withSampleInterior }) => onCreate(withSampleInterior(q)));
      else onCreate(q);
    };
    // 範例文字用這款母版自己的範例書（樣張庫看到的書名、作者），不再一律是《中国发展战略》；簡體書稿轉成簡體
    const own = !preset && kind === 'sample' ? OWN_BOOKS[coverTemplateDef(template).id] : undefined;
    if (!own) return done(p);
    applyOwnBook(p.content, own, uid);
    p.name = [own.t1, own.conn, own.t2].filter(Boolean).join('');
    p.volumes.forEach((v) => { v.price = own.price; });
    if (p.style.script === 'tc') return done(p);
    void import('../interior/convertScript').then(async ({ loadConverter, convertProjectScript }) => {
      convertProjectScript(p, await loadConverter('cn'), 'cn', { quotes: true, meta: true });
      done(p);
    }, () => done(p));
  };
  return (
    <dialog ref={ref} className="dialog dialog-wide" aria-labelledby="new-title" onClose={onClose}>
      <form method="dialog" className="dialog-body" onSubmit={(e) => { e.preventDefault(); create(); }}>
        <DialogHeader id="new-title" title="新建書稿" closeLabel="關閉新建書稿" onClose={() => ref.current?.close()} />
        <fieldset className="group">
          <legend className="group-title">封面模板</legend>
          <TemplateGallery book={bookOf(preview, 0)} value={template} onPick={setTemplate} height={116} own />
          <p className="note">{coverTemplateLabel(template)}：{coverTemplateDef(template).note}。之後可在「樣式」隨時更換。</p>
        </fieldset>
        <div className="new-options">
          <fieldset className="group">
            <legend className="group-title">從哪裡開始</legend>
            <div className="segmented segmented-wrap" role="radiogroup" aria-label="起點">
              <button type="button" role="radio" aria-checked={!preset && kind === 'sample'} className="segment" onClick={() => { setSeriesId(null); setKind('sample'); }}>範例文字</button>
              <button type="button" role="radio" aria-checked={!preset && kind === 'blank'} className="segment" onClick={() => { setSeriesId(null); setKind('blank'); }}>空白</button>
              {series.map((x) => (
                <button key={x.id} type="button" role="radio" aria-checked={seriesId === x.id} className="segment" onClick={() => setSeriesId(x.id)}>書系：{x.name}</button>
              ))}
            </div>
            {!preset && kind === 'sample' && (
              <label className="toggle">
                <input type="checkbox" checked={withText} onChange={(e) => setWithText(e.target.checked)} />
                同時放入範例正文（前言、兩章與參考文獻，含圖表與注釋）
              </label>
            )}
            {preset && <p className="note">套用書系的模板、配色、開本、出版社與內文版式，上面選的封面模板不會用到。</p>}
          </fieldset>
          {!preset && (
            <fieldset className="group">
              <legend className="group-title">用字</legend>
              <div className="segmented" role="radiogroup" aria-label="用字">
                <button type="button" role="radio" aria-checked={script === 'tc'} className="segment" onClick={() => setScript('tc')}>繁體</button>
                <button type="button" role="radio" aria-checked={script === 'sc'} className="segment" onClick={() => setScript('sc')}>簡體</button>
              </div>
              <p className="note">決定{kind === 'sample' ? '範例文字、' : ''}封面與正文的用字和版權頁語言，之後可在出版資訊更改。預設跟上一本新書相同。</p>
            </fieldset>
          )}
          <fieldset className="group">
            <legend className="group-title">冊數</legend>
            <div className="stepper">
              <button type="button" className="icon-btn" aria-label="減少一冊" disabled={volumes <= 1} onClick={() => setVolumes(volumes - 1)}><Icon name="minus" /></button>
              <output className="num" aria-live="polite">{volumes === 1 ? '單冊' : `${volumes} 冊`}</output>
              <button type="button" className="icon-btn" aria-label="增加一冊" disabled={volumes >= 24} onClick={() => setVolumes(volumes + 1)}><Icon name="plus" /></button>
            </div>
          </fieldset>
        </div>
        <div className="dialog-actions">
          <button type="button" className="btn btn-quiet" onClick={() => ref.current?.close()}>取消</button>
          <button type="submit" className="btn btn-primary">建立並開始編輯</button>
        </div>
      </form>
    </dialog>
  );
}
