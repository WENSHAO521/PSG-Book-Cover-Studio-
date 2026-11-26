import { useCallback, useEffect, useRef, useState } from 'react';
import { geometry, PX_PER_MM } from '../core/geometry';
import { authorNames, createProject, fullTitle, parseProject, ProjectFileError, uid } from '../core/project';
import { deleteProject, listProjects, saveProject, storageAvailable } from '../core/storage';
import type { Project } from '../core/types';
import { Jacket } from '../template/Jacket';
import { navigate } from './route';
import { useEditor } from './store';

type Load = { state: 'loading' } | { state: 'error'; message: string } | { state: 'ready'; items: Project[] };

const dateFmt = new Intl.DateTimeFormat('zh-Hant', { year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' });

export function Library() {
  const [load, setLoad] = useState<Load>({ state: 'loading' });
  const [notice, setNotice] = useState<{ text: string; undo?: () => void } | null>(null);
  const [query, setQuery] = useState('');
  const file = useRef<HTMLInputElement>(null);
  const open = useEditor((s) => s.open);

  const refresh = useCallback(() => {
    if (!storageAvailable()) {
      setLoad({ state: 'error', message: '這個瀏覽器不能儲存書稿（可能是私密瀏覽模式）。請改用一般視窗開啟網站。' });
      return;
    }
    listProjects().then(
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
    navigate({ view: 'editor', id: p.id, section: 'cover' });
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

  const importFile = async (f: File) => {
    try {
      const p = parseProject(await f.text(), { keepId: false });
      await start(p);
    } catch (e) {
      setNotice({ text: e instanceof ProjectFileError ? e.message : '無法讀取這個檔案。' });
    }
  };

  const items = load.state === 'ready' ? load.items : [];
  const q = query.trim().toLowerCase();
  const shown = q ? items.filter((p) => `${p.name} ${fullTitle(p.content)} ${authorNames(p.content).join(' ')} ${p.content.isbn}`.toLowerCase().includes(q)) : items;

  return (
    <div className="library">
      <header className="topbar">
        <a className="wordmark" href="#/" aria-label="PSG 書封工作室">
          <b>PSG</b> 書封工作室
        </a>
      </header>
      <main className="library-main">
        <div className="library-head">
          <h1>書庫</h1>
          <div className="library-actions">
            <button type="button" className="btn btn-outline" onClick={() => file.current?.click()}>
              匯入專案檔
            </button>
            <button type="button" className="btn btn-outline" onClick={() => start(createProject('sample'))}>
              從範例新建
            </button>
            <button type="button" className="btn btn-primary" onClick={() => start(createProject('blank'))}>
              新建書稿
            </button>
            <input ref={file} type="file" accept=".json,application/json" hidden onChange={(e) => { const f = e.target.files?.[0]; if (f) importFile(f); e.target.value = ''; }} />
          </div>
        </div>

        {load.state === 'error' && <p className="banner banner-error" role="alert">{load.message}</p>}

        {load.state === 'loading' && (
          <div className="skeleton-table" aria-busy="true" aria-label="正在讀取書庫">
            {[0, 1, 2].map((i) => <div key={i} className="skeleton-row" />)}
          </div>
        )}

        {load.state === 'ready' && items.length === 0 && (
          <div className="empty">
            <h2>書庫是空的</h2>
            <p>從原版範例開始，可以看到模板的完整樣貌，再把文字換成你的書。</p>
            <button type="button" className="btn btn-primary" onClick={() => start(createProject('sample'))}>
              從範例新建
            </button>
          </div>
        )}

        {items.length > 0 && (
          <>
            <div className="library-filter">
              <label className="visually-hidden" htmlFor="book-search">搜尋書名、作者或 ISBN</label>
              <input id="book-search" className="input" type="search" name="q" placeholder="搜尋書名、作者或 ISBN" value={query} onChange={(e) => setQuery(e.target.value)} />
              <span className="muted num">{shown.length} / {items.length} 本</span>
            </div>
            <table className="book-table">
              <thead>
                <tr>
                  <th scope="col"><span className="visually-hidden">封面</span></th>
                  <th scope="col">書名</th>
                  <th scope="col">作者</th>
                  <th scope="col">ISBN</th>
                  <th scope="col">最後編輯</th>
                  <th scope="col"><span className="visually-hidden">操作</span></th>
                </tr>
              </thead>
              <tbody>
                {shown.map((p) => (
                  <tr key={p.id}>
                    <td className="thumb-cell"><Thumb project={p} /></td>
                    <td>
                      <a className="book-link" href={`#/book/${encodeURIComponent(p.id)}/cover`} onClick={() => open(p)}>
                        {p.name || '未命名書稿'}
                      </a>
                      {fullTitle(p.content) && fullTitle(p.content) !== p.name && <span className="muted book-sub">{fullTitle(p.content)}</span>}
                    </td>
                    <td>{authorNames(p.content).join('、') || <span className="muted">未填</span>}</td>
                    <td className="num">{p.content.isbn || <span className="muted">未填</span>}</td>
                    <td className="num">{dateFmt.format(p.updatedAt)}</td>
                    <td className="row-tools">
                      <button type="button" className="btn btn-quiet btn-sm" onClick={() => duplicate(p)}>複製</button>
                      <button type="button" className="btn btn-quiet btn-sm" onClick={() => remove(p)}>刪除</button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
            {shown.length === 0 && <p className="muted">沒有符合「{query}」的書。</p>}
          </>
        )}
        <p className="note library-foot">書稿存在你目前這個瀏覽器裡，換電腦或清除瀏覽資料前，請在編輯畫面的「輸出」下載專案檔，到新環境再匯入。</p>
      </main>
      {notice && (
        <div className="toast" role="status">
          <span>{notice.text}</span>
          {notice.undo && <button type="button" className="btn btn-quiet btn-sm toast-undo" onClick={notice.undo}>復原</button>}
        </div>
      )}
    </div>
  );
}

/** 書庫縮圖：只顯示封面這一面。 */
function Thumb({ project }: { project: Project }) {
  const g = geometry(project.spec, 'digital');
  const front = g.panels.find((p) => p.key === 'front')!;
  const H = 72;
  const scale = H / (g.trim.height * PX_PER_MM);
  return (
    <div className="thumb" style={{ width: front.width * PX_PER_MM * scale, height: H }} aria-hidden="true">
      <div style={{ transform: `translateX(${-front.x * PX_PER_MM * scale}px) scale(${scale})`, transformOrigin: '0 0' }}>
        <Jacket project={project} />
      </div>
    </div>
  );
}
