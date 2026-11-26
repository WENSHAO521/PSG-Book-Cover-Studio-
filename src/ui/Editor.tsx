import { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { geometry } from '../core/geometry';
import type { Finding } from '../core/preflight';
import { serializeProject } from '../core/project';
import { loadProject, saveProject } from '../core/storage';
import type { OutputMode, Project } from '../core/types';
import { Sheet } from '../template/Sheet';
import { fileTitle, MODE_LABEL, pageRule, standaloneHtml } from '../template/standalone';
import { Canvas } from './Canvas';
import { download } from './download';
import { Icon } from './fields';
import { navigate } from './route';
import type { SectionId } from './route';
import { SECTION_LABEL, SectionPanel, sectionOf } from './Sections';
import { useEditor } from './store';
import { usePreflight } from './usePreflight';

const SECTIONS = Object.keys(SECTION_LABEL) as SectionId[];

export function Editor({ id, section }: { id: string; section: SectionId }) {
  const project = useEditor((s) => s.project);
  const open = useEditor((s) => s.open);
  const [state, setState] = useState<'loading' | 'missing' | 'error' | 'ready'>(project?.id === id ? 'ready' : 'loading');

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
          <p>{state === 'missing' ? '它可能已被刪除，或存在另一個瀏覽器裡。' : '瀏覽器的本機儲存無法讀取。請重新整理後再試。'}</p>
          <a className="btn btn-primary" href="#/">
            回到書庫
          </a>
        </div>
      );
    }
    return <div className="editor-skeleton" aria-busy="true" aria-label="正在開啟書稿" />;
  }
  return <Workbench project={project} section={section} />;
}

function Workbench({ project, section }: { project: Project; section: SectionId }) {
  const select = useEditor((s) => s.select);
  const outputMode = useEditor((s) => s.outputMode);
  const pre = usePreflight(project, outputMode);
  const [exporting, setExporting] = useState(false);
  useAutosave(project);
  useShortcuts();

  const go = (s: SectionId) => navigate({ view: 'editor', id: project.id, section: s }, true);
  const pick = (field: string) => {
    select(field);
    const target = sectionOf(field);
    if (target !== section) go(target);
  };

  return (
    <div className="workbench">
      <TopBar project={project} errors={pre.errors} warnings={pre.warnings} onExport={() => setExporting(true)} />
      <aside className="panel panel-edit" aria-label="編輯">
        <nav className="tabs" aria-label="編輯分頁">
          {SECTIONS.map((s) => (
            <a key={s} className="tab" href={`#/book/${encodeURIComponent(project.id)}/${s}`} aria-current={s === section ? 'page' : undefined}
              onClick={(e) => { e.preventDefault(); go(s); }}>
              {SECTION_LABEL[s]}
            </a>
          ))}
        </nav>
        <div className="panel-scroll">
          <SectionPanel project={project} section={section} />
        </div>
      </aside>
      <Canvas project={project} onPick={pick} />
      <aside className="panel panel-check" aria-label="印前檢查">
        <Preflight findings={pre.findings} errors={pre.errors} warnings={pre.warnings} onPick={pick} />
      </aside>
      {exporting && <ExportDialog project={project} onClose={() => setExporting(false)} />}
      <PrintRoot project={project} mode={outputMode} />
    </div>
  );
}

function TopBar({ project, errors, warnings, onExport }: { project: Project; errors: number; warnings: number; onExport: () => void }) {
  const edit = useEditor((s) => s.edit);
  const undo = useEditor((s) => s.undo);
  const redo = useEditor((s) => s.redo);
  const canUndo = useEditor((s) => s.past.length > 0);
  const canRedo = useEditor((s) => s.future.length > 0);
  const saveState = useEditor((s) => s.saveState);
  const saveText = { idle: '', saving: '儲存中', saved: '已儲存在本機', error: '無法儲存，請下載專案檔備份' }[saveState];
  return (
    <header className="topbar">
      <a className="wordmark" href="#/" aria-label="回到書庫">
        <b>PSG</b> 書封工作室
      </a>
      <div className="topbar-doc">
        <input className="doc-name" name="projectName" aria-label="書稿名稱" value={project.name} onChange={(e) => edit('name', (p) => { p.name = e.target.value; })} />
        <span className={`save-state${saveState === 'error' ? ' is-error' : ''}`} role="status">{saveText}</span>
      </div>
      <div className="topbar-actions">
        <button type="button" className="icon-btn" aria-label="復原" title="復原（Ctrl+Z）" disabled={!canUndo} onClick={undo}>
          <Icon name="undo" />
        </button>
        <button type="button" className="icon-btn" aria-label="重做" title="重做（Ctrl+Shift+Z）" disabled={!canRedo} onClick={redo}>
          <Icon name="redo" />
        </button>
        <span className={`check-chip${errors ? ' is-error' : warnings ? ' is-warn' : ''}`}>
          {errors ? `${errors} 項需修正` : warnings ? `${warnings} 項提醒` : '印前檢查通過'}
        </span>
        <button type="button" className="btn btn-primary" onClick={onExport}>
          輸出
        </button>
      </div>
    </header>
  );
}

const SEVERITY_LABEL = { error: '需修正', warning: '提醒', pass: '通過' } as const;

function Preflight({ findings, errors, warnings, onPick }: { findings: Finding[]; errors: number; warnings: number; onPick: (f: string) => void }) {
  return (
    <>
      <div className="check-head">
        <h2>印前檢查</h2>
        <p className="check-sum num">
          {errors} 項需修正，{warnings} 項提醒
        </p>
      </div>
      <ul className="check-list">
        {findings.map((f) => (
          <li key={f.id} className={`check check-${f.severity}`}>
            <span className="check-badge">{SEVERITY_LABEL[f.severity]}</span>
            <div className="check-body">
              {f.field ? (
                <button type="button" className="check-title link-btn" onClick={() => onPick(f.field!)}>
                  {f.title}
                </button>
              ) : (
                <p className="check-title">{f.title}</p>
              )}
              <p className="check-detail">{f.detail}</p>
            </div>
          </li>
        ))}
      </ul>
      <p className="note check-foot">輸出為 RGB 向量 PDF。若印廠要求 CMYK 或 PDF/X-4，請在 Acrobat Pro 轉換並保留 TrimBox 與 BleedBox。</p>
    </>
  );
}

const MODE_DETAIL: Record<OutputMode, string> = {
  print: '含出血，交印刷廠製版',
  proof: '含出血、裁切線、折線與安全區，給作者與編輯核對',
  digital: '淨尺寸，不含出血，給網站或電子書',
};

function ExportDialog({ project, onClose }: { project: Project; onClose: () => void }) {
  const ref = useRef<HTMLDialogElement>(null);
  const mode = useEditor((s) => s.outputMode);
  const setMode = useEditor((s) => s.setOutputMode);
  const pre = usePreflight(project, mode);
  const g = geometry(project.spec, mode);
  const blocked = mode !== 'digital' && pre.errors > 0;

  useEffect(() => {
    const d = ref.current;
    if (d && !d.open) d.showModal();
  }, []);

  const print = () => {
    const title = document.title;
    document.title = fileTitle(project, mode);
    const restore = () => {
      document.title = title;
      window.removeEventListener('afterprint', restore);
    };
    window.addEventListener('afterprint', restore);
    ref.current?.close();
    requestAnimationFrame(() => requestAnimationFrame(() => window.print()));
  };

  return (
    <dialog ref={ref} className="dialog" aria-labelledby="export-title" onClose={onClose}>
      <form method="dialog" className="dialog-body" onSubmit={(e) => e.preventDefault()}>
        <h2 id="export-title">輸出</h2>
        <div className="mode-list" role="radiogroup" aria-label="輸出版本">
          {(Object.keys(MODE_LABEL) as OutputMode[]).map((m) => (
            <button key={m} type="button" role="radio" aria-checked={mode === m} className="mode" onClick={() => setMode(m)}>
              <span className="mode-name">{MODE_LABEL[m]}</span>
              <span className="mode-detail">{MODE_DETAIL[m]}</span>
            </button>
          ))}
        </div>
        <dl className="readout">
          <dt>頁面尺寸</dt>
          <dd className="num">{g.page.width} × {g.page.height} mm，單頁</dd>
          <dt>印前檢查</dt>
          <dd>{pre.errors ? `${pre.errors} 項需修正` : '沒有需修正的項目'}{pre.warnings ? `，${pre.warnings} 項提醒` : ''}</dd>
        </dl>
        {blocked && <p className="dialog-alert" role="alert">印刷版與校樣版需要先修正印前檢查的問題。電子版不受限制。</p>}
        <p className="note">
          列印視窗請選「另存為 PDF」，紙張選「自訂」或保持預設，縮放 100%，關閉頁首頁尾並開啟背景圖形。頁面尺寸已由檔案指定。
        </p>
        <div className="dialog-actions">
          <button type="button" className="btn btn-quiet" onClick={() => ref.current?.close()}>
            取消
          </button>
          <button type="button" className="btn btn-outline" onClick={() => download(`${project.name || 'book'}.psg.json`, serializeProject(project), 'application/json')}>
            下載專案檔
          </button>
          <button type="button" className="btn btn-outline" disabled={blocked} onClick={() => download(`${fileTitle(project, mode)}.html`, standaloneHtml(project, mode), 'text/html')}>
            下載獨立 HTML
          </button>
          <button type="button" className="btn btn-primary" disabled={blocked} onClick={print}>
            列印為 PDF
          </button>
        </div>
      </form>
    </dialog>
  );
}

/** 列印時只輸出這一張印張；螢幕上隱藏。 */
function PrintRoot({ project, mode }: { project: Project; mode: OutputMode }) {
  const host = document.getElementById('print-root');
  useEffect(() => {
    const style = document.getElementById('page-rule');
    if (style) style.textContent = pageRule(project, mode);
  }, [project, mode]);
  return host ? createPortal(<Sheet project={project} mode={mode} />, host) : null;
}

function useAutosave(project: Project) {
  const setSaveState = useEditor((s) => s.setSaveState);
  const first = useRef(true);
  useEffect(() => {
    if (first.current) {
      first.current = false;
      return;
    }
    setSaveState('saving');
    const t = setTimeout(() => {
      saveProject(project).then(() => setSaveState('saved'), () => setSaveState('error'));
    }, 500);
    return () => clearTimeout(t);
  }, [project, setSaveState]);
}

function useShortcuts() {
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
      }
    };
    window.addEventListener('keydown', on);
    return () => window.removeEventListener('keydown', on);
  }, []);
}
