import { DialogHeader } from './DialogHeader';
import { useContext, useEffect, useRef, useState, type CSSProperties, type ReactNode } from 'react';
import { loadProject } from '../core/storage';
import type { Project } from '../core/types';
import { Icon, Wordmark } from './fields';
import { useAutoPageSync } from './pageSync';
import { navigate, projectRoute, routeHref, WORKSPACE_PANELS, WORKSPACES, type Route, type Workspace } from './route';
import { SaveStatus } from './SaveStatus';
import { useEditor } from './store';
import { volumeName } from '../core/project';
import { flushSave, scheduleSave } from './saver';
import { VersionsDialog } from './Versions';
import { THEME_LABEL, nextTheme, useTheme } from './theme';
import { useLayoutPrefs, useWorkspacePanelWidth, WorkspaceLayoutContext } from './layoutPrefs';

export const WORKSPACE_LABEL: Record<Workspace, string> = {
  info: '出版資訊',
  manuscript: '稿件管理',
  cover: '封面設計',
  layout: '正文排版',
  check: '品質檢查',
  deliver: '出版交付',
};

const WORKSPACE_HINT: Record<Workspace, string> = {
  info: '書目、分冊、開本與裝幀、版權頁、全套書號與定價',
  manuscript: '各章稿件、插圖、查找與替換',
  cover: '封面、書脊、封底、勒口與樣式（點畫布區域即切到對應分頁）',
  layout: '版式模板、書前與頁碼、文獻、索引',
  check: '封面、正文與校對的檢查總覽',
  deliver: '印刷 PDF、EPUB、圖片、書目與專案檔',
};

/** 每個工作區最後停留的面板，切換工作區再回來時回到原處。 */
const lastPanel = new Map<string, string>();

/**
 * 書稿工作區的共用外框：只載入一次書稿，自動儲存與快捷鍵只掛一次，
 * 左側是全局導航，右側是目前的工作區。切換工作區不會重新讀取書稿。
 */
export function ProjectFrame({ route, children }: { route: Extract<Route, { view: 'project' }>; children: (project: Project) => ReactNode }) {
  const project = useEditor((s) => s.project);
  const open = useEditor((s) => s.open);
  const id = route.id;
  const [state, setState] = useState<'loading' | 'missing' | 'error' | 'ready'>(project?.id === id ? 'ready' : 'loading');
  useEffect(() => {
    lastPanel.set(`${route.id}/${route.ws}`, route.panel);
  }, [route.id, route.ws, route.panel]);
  useEffect(() => {
    if (useEditor.getState().project?.id === id) {
      setState('ready');
      return;
    }
    let alive = true;
    setState('loading');
    loadProject(id)
      .then((p) => {
        if (!alive) return;
        if (p) {
          open(p);
          setState('ready');
        } else setState('missing');
      })
      .catch(() => alive && setState('error'));
    return () => {
      alive = false;
    };
  }, [id, open]);

  if (state === 'loading' || !project || project.id !== id) {
    if (state === 'missing' || state === 'error') {
      return (
        <div className="empty-page">
          <h1>{state === 'missing' ? '找不到這本書' : '書稿讀取失敗'}</h1>
          <p>{state === 'missing' ? '它可能已被刪除，或存在另一個瀏覽器裡。' : '書稿讀取失敗，請重新整理後再試。'}</p>
          <a className="btn btn-primary" href="#/">回到書庫</a>
        </div>
      );
    }
    return <div className="editor-skeleton" aria-busy="true" aria-label="正在開啟書稿" />;
  }
  return (
    <WorkspaceLayoutContext.Provider value={route.ws}>
      <ShellFrame>
        <GlobalNav project={project} current={route.ws} />
        <div className="shell-main">
          <Session project={project} />
          <AutoPageSync project={project} />
          {children(project)}
        </div>
      </ShellFrame>
    </WorkspaceLayoutContext.Provider>
  );
}

/** 開書時用上次排版的頁數同步開本（沒有畫面）。 */
function AutoPageSync({ project }: { project: Project }) {
  useAutoPageSync(project);
  return null;
}

/** 外框套上面板寬度與專注模式。 */
function ShellFrame({ children }: { children: ReactNode }) {
  const panelW = useWorkspacePanelWidth();
  const focus = useLayoutPrefs((s) => s.focus);
  const navCompact = useLayoutPrefs((s) => s.navCompact);
  return (
    <div className={`shell${focus ? ' is-focus' : ''}${navCompact ? ' is-nav-compact' : ''}`} style={panelW ? ({ '--panel-w': `${panelW}px` } as CSSProperties) : undefined}>
      {children}
    </div>
  );
}

/** 自動儲存與快捷鍵：整個書稿只掛一次。 */
function Session({ project }: { project: Project }) {
  useAutosave(project);
  useShortcuts();
  return null;
}

export function workspaceHref(projectId: string, ws: Workspace) {
  const panel = lastPanel.get(`${projectId}/${ws}`) ?? WORKSPACE_PANELS[ws][0]!;
  return routeHref({ view: 'project', id: projectId, ws, panel });
}

const NAV_ICON: Record<Workspace | 'library', string> = {
  library: 'M4 4h4v16H4zM11 4h4v16h-4zM17 5.5l3.3-.8 2.8 14.5-3.3.8z',
  info: 'M6 3h12a1 1 0 011 1v16a1 1 0 01-1 1H6a1 1 0 01-1-1V4a1 1 0 011-1zM8.5 7.5h7M8.5 12h7M8.5 16.5h4',
  manuscript: 'M6 3h8l5 5v12a1 1 0 01-1 1H6a1 1 0 01-1-1V4a1 1 0 011-1zM14 3v5h5M8.5 12h7M8.5 16h7',
  cover: 'M3 5h18a1 1 0 011 1v12a1 1 0 01-1 1H3a1 1 0 01-1-1V6a1 1 0 011-1zM10 5v14M14 5v14M5 9h2M17 9h2',
  layout: 'M5 3h14a1 1 0 011 1v16a1 1 0 01-1 1H5a1 1 0 01-1-1V4a1 1 0 011-1zM8 7h8M8 10.5h3M13 10.5h3M8 14h3M13 14h3M8 17.5h3M13 17.5h3',
  check: 'M12 3l8 3v5c0 5-3.6 8.4-8 10-4.4-1.6-8-5-8-10V6zM8.5 11.5l2.5 2.5 4.5-4.5',
  deliver: 'M4 16v4a1 1 0 001 1h14a1 1 0 001-1v-4M12 3v12M7 10l5 5 5-5',
};

function NavIcon({ d }: { d: string }) {
  return (
    <svg className="icon" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d={d} />
    </svg>
  );
}

/** 左側的全局導航：書庫與六個書稿工作區，底下是介面主題。 */
export function GlobalNav({ project, current }: { project: Project; current: Workspace }) {
  const [theme, setTheme] = useTheme();
  const navCompact = useLayoutPrefs((s) => s.navCompact);
  const toggleNavCompact = useLayoutPrefs((s) => s.toggleNavCompact);
  return (
    <nav className="gnav" aria-label="工作區">
      <a className="gnav-item gnav-home" href="#/" aria-label="書庫" title="回到書庫">
        <NavIcon d={NAV_ICON.library} />
        <span>書庫</span>
      </a>
      <ul className="gnav-list">
        {WORKSPACES.map((ws) => (
          <li key={ws}>
            <a className="gnav-item" href={workspaceHref(project.id, ws)} aria-current={ws === current ? 'page' : undefined} aria-label={WORKSPACE_LABEL[ws]} title={`${WORKSPACE_LABEL[ws]}：${WORKSPACE_HINT[ws]}`}>
              <NavIcon d={NAV_ICON[ws]} />
              <span>{WORKSPACE_LABEL[ws]}</span>
            </a>
          </li>
        ))}
      </ul>
      <button type="button" className="gnav-item gnav-density" aria-label="緊湊導航" aria-pressed={navCompact} title={navCompact ? '展開導航' : '收窄導航'} onClick={toggleNavCompact}>
        <NavIcon d={navCompact ? "M3 4h18v16H3zM9 4v16M13 9l3 3-3 3" : "M3 4h18v16H3zM9 4v16M16 9l-3 3 3 3"} />
        <span>{navCompact ? '展開' : '收窄'}</span>
      </button>
      <button type="button" className="gnav-item gnav-theme" aria-label={`介面主題：${THEME_LABEL[theme]}`} onClick={() => setTheme(nextTheme(theme))} title={`介面主題：${THEME_LABEL[theme]}（紙張預覽一律為白紙）`}>
        <NavIcon d={theme === 'dark' ? 'M20.5 14.5A8.5 8.5 0 019.5 3.5 9 9 0 1020.5 14.5z' : theme === 'light' ? 'M12 8a4 4 0 100 8 4 4 0 000-8zM12 2v3M12 19v3M2 12h3M19 12h3M5 5l2 2M17 17l2 2M5 19l2-2M17 7l2-2' : 'M3 4h18v12H3zM8 21h8M12 16v5'} />
        <span>{THEME_LABEL[theme]}</span>
      </button>
    </nav>
  );
}

/**
 * 各工作區共用的頂列：標誌、書稿名稱、儲存狀態、分冊切換、復原、重做與版本快照；
 * 工作區自己的主要操作（輸出、檢查狀態等）放在 children。
 */
export function ProjectHeader({ project, title, children }: { project: Project; title: string; children?: ReactNode }) {
  const edit = useEditor((s) => s.edit);
  const undo = useEditor((s) => s.undo);
  const redo = useEditor((s) => s.redo);
  const canUndo = useEditor((s) => s.past.length > 0);
  const canRedo = useEditor((s) => s.future.length > 0);
  const [versions, setVersions] = useState(false);
  const [commands, setCommands] = useState(false);
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (!(e.ctrlKey || e.metaKey) || e.altKey || e.shiftKey || e.key.toLowerCase() !== 'k' || e.isComposing || document.querySelector('dialog[open]')) return;
      const target = e.target;
      if (target instanceof HTMLElement && target.closest('input, textarea, select, [contenteditable="true"]')) return;
      e.preventDefault();
      setCommands(true);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);
  const focus = useLayoutPrefs((s) => s.focus);
  const toggleFocus = useLayoutPrefs((s) => s.toggleFocus);
  return (
    <header className="topbar">
      <a className="wordmark" href="#/" aria-label="回到書庫">
        <Wordmark />
      </a>
      <div className="topbar-doc">
        <div className="doc-identity">
          <span className="topbar-ws">{title}</span>
          <input className="doc-name" name="projectName" aria-label="書稿名稱" value={project.name} onChange={(e) => edit('name', (p) => { p.name = e.target.value; })} />
        </div>
        <SaveStatus project={project} />
      </div>
      {project.volumes.length > 1 && <VolumeSwitcher project={project} />}
      <div className="topbar-actions">
        <button type="button" className="icon-btn" aria-label="快速命令" title="快速命令（Ctrl / Cmd + K）" onClick={() => setCommands(true)}>
          <svg className="icon" width="16" height="16" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.5" aria-hidden="true"><circle cx="7" cy="7" r="4.5" /><path d="m10.5 10.5 3 3" /></svg>
        </button>
        <button type="button" className="icon-btn" aria-label="復原" title="復原（Ctrl+Z）" disabled={!canUndo} onClick={undo}>
          <Icon name="undo" />
        </button>
        <button type="button" className="icon-btn" aria-label="重做" title="重做（Ctrl+Shift+Z）" disabled={!canRedo} onClick={redo}>
          <Icon name="redo" />
        </button>
        <button type="button" className="icon-btn" aria-label="版本快照" title="版本快照" onClick={() => setVersions(true)}>
          <Icon name="history" />
        </button>
        <button type="button" className="icon-btn" aria-label="專注模式" aria-pressed={focus} title={focus ? '顯示面板' : '專注模式：收起面板，只看畫布或書頁'} onClick={toggleFocus}>
          <Icon name="focus" />
        </button>
        {children}
      </div>
      {versions && <VersionsDialog project={project} onClose={() => setVersions(false)} />}
      {commands && <CommandDialog project={project} onClose={() => setCommands(false)} onVersions={() => setVersions(true)} />}
    </header>
  );
}


/** 命令搜尋只調用現有路由及操作，不改動出版資料。 */
function CommandDialog({ project, onClose, onVersions }: { project: Project; onClose: () => void; onVersions: () => void }) {
  const ref = useRef<HTMLDialogElement>(null);
  const search = useRef<HTMLInputElement>(null);
  const workspace = useContext(WorkspaceLayoutContext);
  const [query, setQuery] = useState('');
  const canUndo = useEditor((s) => s.past.length > 0);
  const canRedo = useEditor((s) => s.future.length > 0);
  useEffect(() => {
    const dialog = ref.current;
    if (dialog && !dialog.open) dialog.showModal();
    search.current?.focus();
  }, []);
  const commands: { label: string; detail: string; run: () => void; disabled?: boolean }[] = [
    { label: '返回書庫', detail: '專案管理', run: () => navigate({ view: 'library' }) },
    ...WORKSPACES.map((ws) => ({ label: WORKSPACE_LABEL[ws], detail: WORKSPACE_HINT[ws], run: () => navigate(projectRoute(project.id, ws, lastPanel.get(`${project.id}/${ws}`))) })),
    { label: '立即儲存', detail: 'Ctrl / Cmd + S', run: () => { void flushSave(); } },
    { label: '復原', detail: 'Ctrl / Cmd + Z', disabled: !canUndo, run: () => useEditor.getState().undo() },
    { label: '重做', detail: 'Ctrl / Cmd + Shift + Z', disabled: !canRedo, run: () => useEditor.getState().redo() },
    { label: '版本快照', detail: '版本管理', run: onVersions },
    { label: '切換專注模式', detail: '收合或顯示工作面板', run: () => useLayoutPrefs.getState().toggleFocus() },
    { label: '恢復編輯面板寬度', detail: '使用預設寬度', run: () => useLayoutPrefs.getState().setPanelW(null, workspace) },
    { label: '切換緊湊導航', detail: '調整工作區導航寬度', run: () => useLayoutPrefs.getState().toggleNavCompact() },
  ];
  const q = query.trim().toLocaleLowerCase();
  const shown = commands.filter((c) => (c.label + ' ' + c.detail).toLocaleLowerCase().includes(q));
  const execute = (c: (typeof commands)[number]) => {
    if (c.disabled) return;
    ref.current?.close();
    onClose();
    c.run();
  };
  return (
    <dialog className="dialog command-dialog" ref={ref} aria-labelledby="command-title" onClose={onClose}>
      <div className="dialog-body">
        <DialogHeader id="command-title" title="快速命令" closeLabel="關閉快速命令" onClose={() => ref.current?.close()} />
        <input ref={search} className="input" type="search" aria-label="搜尋命令" placeholder="搜尋工作區或操作…" value={query}
          onChange={(e) => setQuery(e.target.value)} onKeyDown={(e) => {
            if (e.key === 'Enter' && !e.nativeEvent.isComposing) {
              e.preventDefault();
              const first = shown.find((c) => !c.disabled);
              if (first) execute(first);
            }
          }} />
        <ul className="command-list" aria-label="可用命令">
          {shown.map((c) => <li key={c.label}><button type="button" className="command-item" disabled={c.disabled} onClick={() => execute(c)}><strong>{c.label}</strong><span className="note">{c.detail}</span></button></li>)}
        </ul>
        {shown.length === 0 && <p className="note" role="status">沒有相符命令。</p>}
        <p className="note">Enter 執行第一個可用結果 · Tab 選擇其他命令 · Esc 關閉</p>
      </div>
    </dialog>
  );
}

/** 工作區內的子面板分頁（例如出版資訊的「版權頁／全套書號與定價」）。 */
export function WorkspaceTabs({ label, items }: { label: string; items: { href: string; label: ReactNode; current: boolean; onClick?: () => void }[] }) {
  return (
    <nav className="tabs" aria-label={label}>
      {items.map((it) => (
        <a key={it.href} className="tab" href={it.href} aria-current={it.current ? 'page' : undefined}
          onClick={it.onClick ? (e) => { e.preventDefault(); it.onClick!(); } : undefined}>
          {it.label}
        </a>
      ))}
    </nav>
  );
}

/** 頂列的分冊切換：畫布、封底書號與開本都跟著目前分冊。 */
export function VolumeSwitcher({ project }: { project: Project }) {
  const volume = useEditor((s) => s.volume);
  const setVolume = useEditor((s) => s.setVolume);
  const count = project.volumes.length;
  return (
    <div className="vol-switch" role="group" aria-label="切換分冊">
      <button type="button" className="icon-btn" aria-label="上一冊" disabled={volume === 0} onClick={() => setVolume(volume - 1)}>
        <Icon name="back" />
      </button>
      <label className="visually-hidden" htmlFor="vol-select">目前分冊</label>
      <select id="vol-select" className="vol-select" value={volume} onChange={(e) => setVolume(Number(e.target.value))}>
        {project.volumes.map((v, i) => (
          <option key={v.id} value={i}>{volumeName(project, i)}</option>
        ))}
      </select>
      <span className="vol-of num">{volume + 1}/{count}</span>
      <button type="button" className="icon-btn" aria-label="下一冊" disabled={volume === count - 1} onClick={() => setVolume(volume + 1)}>
        <Icon name="chevron" />
      </button>
    </div>
  );
}


export function useAutosave(project: Project) {
  const id = project.id;
  useEffect(() => {
    // 直接訂閱資料變更，避免頁面切換時 React 跳過中間畫格而遺失最後一筆輸入。
    const unsubscribe = useEditor.subscribe((next, previous) => {
      if (next.project?.id === id && previous.project?.id === id && next.project !== previous.project) scheduleSave(next.project);
    });
    return () => { unsubscribe(); void flushSave(); };
  }, [id]);
}

export function useShortcuts() {
  useEffect(() => {
    const on = (e: KeyboardEvent) => {
      if (!(e.metaKey || e.ctrlKey)) return;
      const k = e.key.toLowerCase();
      if (k === 'z') {
        e.preventDefault();
        if (e.shiftKey) useEditor.getState().redo();
        else useEditor.getState().undo();
      } else if (k === 'y') {
        e.preventDefault();
        useEditor.getState().redo();
      } else if (k === 's') {
        // 已經自動儲存；Ctrl+S 立即寫入，不跳出瀏覽器的「另存網頁」
        e.preventDefault();
        void flushSave();
      }
    };
    window.addEventListener('keydown', on);
    return () => window.removeEventListener('keydown', on);
  }, []);
}

/** 出版資訊工作區的子面板。 */
export const INFO_LABEL = { book: '書目', volumes: '分冊', spec: '開本與裝幀', colophon: '版權頁', set: '全套書號與定價' } as const;
export function InfoTabs({ project, current }: { project: Project; current: keyof typeof INFO_LABEL }) {
  const multi = project.volumes.length > 1;
  return (
    <WorkspaceTabs label="出版資訊分頁" items={(Object.keys(INFO_LABEL) as (keyof typeof INFO_LABEL)[]).map((panel) => ({
      href: routeHref({ view: 'project', id: project.id, ws: 'info', panel }),
      label: <>{INFO_LABEL[panel]}{panel === 'volumes' && multi && <span className="tab-count num">{project.volumes.length}</span>}</>,
      current: current === panel,
    }))} />
  );
}
