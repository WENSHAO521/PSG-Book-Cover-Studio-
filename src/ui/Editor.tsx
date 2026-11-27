import { useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { flaps, geometry } from '../core/geometry';
import type { Finding } from '../core/preflight';
import { authorNames, bookOf, fullTitle, volumeName } from '../core/project';
import { loadProject } from '../core/storage';
import type { Book, OutputMode, Project } from '../core/types';
import { Sheet } from '../template/Sheet';
import { fileTitle, MODE_LABEL, pageRules } from '../template/output';
import { Canvas } from './Canvas';
import { Icon, Wordmark } from './fields';
import { navigate } from './route';
import { flushSave, scheduleSave } from './saver';
import type { SectionId } from './route';
import { SECTION_LABEL, SectionPanel, sectionOf } from './Sections';
import { VersionsDialog } from './Versions';
import { ImageExport } from './ImageExport';
import { ColophonSheet } from './ColophonStudio';
import { specSheet } from '../core/specsheet';
import { download } from './download';
import { PdfFinish } from './PdfFinish';
import { CmykExport } from './CmykExport';
import { hardcoverOf } from '../core/hardcover';
import { plateLabel, usedProcesses } from '../template/finishes';
import { downloadProject, SaveStatus } from './SaveStatus';
import { useEditor } from './store';
import { StudioSwitch } from './StudioSwitch';
import { usePreflight, useVolumeSummaries } from './usePreflight';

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
          <p>{state === 'missing' ? '它可能已被刪除，或存在另一個瀏覽器裡。' : '書稿讀取失敗，請重新整理後再試。'}</p>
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
  const volume = useEditor((s) => s.volume);
  const book = bookOf(project, volume);
  const pre = usePreflight(project, outputMode, book.volumeIndex);
  const summaries = useVolumeSummaries(project, outputMode);
  const [exporting, setExporting] = useState(false);
  const [versions, setVersions] = useState(false);
  useAutosave(project);
  useShortcuts();

  const openExport = () => {
    // 上次選了「全部分冊」且冊數沒變就沿用，否則預設只輸出目前這一冊
    const { printVolumes, setPrintVolumes } = useEditor.getState();
    const all = project.volumes.length > 1 && printVolumes.length === project.volumes.length;
    if (!all) setPrintVolumes([book.volumeIndex]);
    setExporting(true);
  };
  const go = (s: SectionId) => navigate({ view: 'editor', id: project.id, section: s }, true);
  const pick = (field: string) => {
    select(field);
    // 全套書號與定價在獨立的「全套」頁
    if (field.startsWith('set.')) return navigate({ view: 'set', id: project.id });
    const target = sectionOf(field, flaps(book.spec).back > 0);
    if (target !== section) go(target);
  };

  return (
    <div className="workbench">
      <TopBar project={project} errors={pre.errors} warnings={pre.warnings} onExport={openExport} onVersions={() => setVersions(true)} />
      <aside className="panel panel-edit" aria-label="編輯">
        <nav className="tabs" aria-label="編輯分頁">
          {SECTIONS.map((s) => (
            <a key={s} className="tab" href={`#/book/${encodeURIComponent(project.id)}/${s}`} aria-current={s === section ? 'page' : undefined}
              onClick={(e) => { e.preventDefault(); go(s); }}>
              {SECTION_LABEL[s]}
              {s === 'volumes' && project.volumes.length > 1 && <span className="tab-count num">{project.volumes.length}</span>}
            </a>
          ))}
        </nav>
        <div className="panel-scroll">
          <SectionPanel project={project} book={book} section={section} />
        </div>
      </aside>
      <Canvas book={book} onPick={pick} />
      <aside className="panel panel-check" aria-label="印前檢查">
        <Preflight project={project} book={book} findings={pre.findings} errors={pre.errors} warnings={pre.warnings} summaries={summaries} onPick={pick} />
      </aside>
      {exporting && <ExportDialog project={project} onClose={() => setExporting(false)} />}
      {versions && <VersionsDialog project={project} onClose={() => setVersions(false)} />}
      <PrintRoot project={project} mode={outputMode} />
    </div>
  );
}

function TopBar({ project, errors, warnings, onExport, onVersions }: { project: Project; errors: number; warnings: number; onExport: () => void; onVersions: () => void }) {
  const edit = useEditor((s) => s.edit);
  const undo = useEditor((s) => s.undo);
  const redo = useEditor((s) => s.redo);
  const canUndo = useEditor((s) => s.past.length > 0);
  const canRedo = useEditor((s) => s.future.length > 0);
  return (
    <header className="topbar">
      <a className="wordmark" href="#/" aria-label="回到書庫">
        <Icon name="back" />
        <Wordmark />
      </a>
      <div className="topbar-doc">
        <input className="doc-name" name="projectName" aria-label="書稿名稱" value={project.name} onChange={(e) => edit('name', (p) => { p.name = e.target.value; })} />
        <SaveStatus project={project} />
      </div>
      <StudioSwitch project={project} current="cover" />
      {project.volumes.length > 1 && <VolumeSwitcher project={project} />}
      <div className="topbar-actions">
        <button type="button" className="icon-btn" aria-label="復原" title="復原（Ctrl+Z）" disabled={!canUndo} onClick={undo}>
          <Icon name="undo" />
        </button>
        <button type="button" className="icon-btn" aria-label="重做" title="重做（Ctrl+Shift+Z）" disabled={!canRedo} onClick={redo}>
          <Icon name="redo" />
        </button>
        <button type="button" className="icon-btn" aria-label="版本快照" title="版本快照" onClick={onVersions}>
          <Icon name="history" />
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

const SEVERITY_LABEL = { error: '需修正', warning: '提醒', pass: '通過' } as const;

function Preflight({ project, book, findings, errors, warnings, summaries, onPick }: {
  project: Project; book: Book; findings: Finding[]; errors: number; warnings: number;
  summaries: { errors: number; warnings: number }[]; onPick: (f: string) => void;
}) {
  const setVolume = useEditor((s) => s.setVolume);
  const open = findings.filter((f) => f.severity !== 'pass');
  const passed = findings.filter((f) => f.severity === 'pass');
  const multi = project.volumes.length > 1;
  return (
    <>
      <div className="check-head">
        <h2>印前檢查</h2>
        <p className="check-sum">
          {multi ? `${volumeName(project, book.volumeIndex)}：` : ''}
          {errors || warnings ? <span className="num">{errors} 項需修正，{warnings} 項提醒</span> : '沒有待處理的項目'}
        </p>
      </div>
      {open.length > 0 && (
        <ul className="check-list">
          {open.map((f) => <CheckItem key={f.id} f={f} onPick={onPick} />)}
        </ul>
      )}
      {passed.length > 0 && (
        <details className="check-passed">
          <summary>已通過 <span className="num">{passed.length}</span> 項</summary>
          <ul className="check-list">
            {passed.map((f) => <CheckItem key={f.id} f={f} onPick={onPick} />)}
          </ul>
        </details>
      )}
      {multi && (
        <section className="vol-summary" aria-labelledby="vol-summary-title">
          <h3 id="vol-summary-title">各分冊</h3>
          <ul>
            {project.volumes.map((v, i) => {
              const s = summaries[i] ?? { errors: 0, warnings: 0 };
              const current = i === book.volumeIndex;
              return (
                <li key={v.id}>
                  <button type="button" className="vol-row" aria-current={current ? 'true' : undefined} onClick={() => setVolume(i)}>
                    <span className="vol-row-name">{volumeName(project, i)}</span>
                    <span className={`vol-row-state${s.errors ? ' is-error' : s.warnings ? ' is-warn' : ''}`}>
                      {s.errors ? `${s.errors} 項需修正` : s.warnings ? `${s.warnings} 項提醒` : '通過'}
                    </span>
                  </button>
                </li>
              );
            })}
          </ul>
          <p className="note">其他分冊只列出資料檢查；文字是否排得下，切換到該冊後才會檢查。</p>
        </section>
      )}
      <p className="note check-foot">輸出為 RGB 向量 PDF。存好後在「輸出」的第二步加上裁切框與出血框；印廠要求 CMYK 或 PDF/X-4 時，再用 Acrobat Pro 轉換。</p>
    </>
  );
}

function CheckItem({ f, onPick }: { f: Finding; onPick: (field: string) => void }) {
  return (
    <li className={`check check-${f.severity}`}>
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
  const volume = useEditor((s) => s.volume);
  const printVolumes = useEditor((s) => s.printVolumes);
  const setPrintVolumes = useEditor((s) => s.setPrintVolumes);
  const printPart = useEditor((s) => s.printPart);
  const setPrintPart = useEditor((s) => s.setPrintPart);
  const printPlate = useEditor((s) => s.printPlate);
  const setPrintPlate = useEditor((s) => s.setPrintPlate);
  const processes = usedProcesses(project.style);
  const plate = mode !== 'digital' && printPlate && (printPlate === 'dieline' || processes.includes(printPlate)) ? printPlate : null;
  const pre = usePreflight(project, mode, volume);
  const summaries = useVolumeSummaries(project, mode);
  const multi = project.volumes.length > 1;
  const all = project.volumes.map((_, i) => i);
  const scope: 'one' | 'all' = multi && printVolumes.length === project.volumes.length ? 'all' : 'one';


  const targets = scope === 'all' ? all : [volume];
  const errors = targets.reduce((n, i) => n + (i === volume ? pre.errors : (summaries[i]?.errors ?? 0)), 0);
  const warnings = targets.reduce((n, i) => n + (i === volume ? pre.warnings : (summaries[i]?.warnings ?? 0)), 0);
  const checking = mode !== 'digital' && pre.pending;
  const blocked = mode !== 'digital' && errors > 0;
  // 精裝：有勒口的是護封，另可輸出書殼；無勒口精裝只有書殼
  const hardcover = targets.some((i) => hardcoverOf(project.volumes[i]!.spec));
  const withJacket = targets.some((i) => hardcoverOf(project.volumes[i]!.spec) && project.volumes[i]!.spec.binding === 'flapped');
  const part = withJacket ? printPart : undefined;
  const sizes = [...new Set(targets.map((i) => { const g = geometry(bookOf(project, i, part).spec, mode); return `${g.page.width} × ${g.page.height}`; }))];

  useEffect(() => {
    const d = ref.current;
    if (d && !d.open) d.showModal();
  }, []);

  const print = () => {
    setPrintVolumes(targets);
    const title = document.title;
    document.title = fileTitle(project, mode, targets, part, plate);
    const restore = () => {
      document.title = title;
      window.removeEventListener('afterprint', restore);
    };
    window.addEventListener('afterprint', restore);
    ref.current?.close();
    // 等所有字型切片下載完再列印，避免 PDF 裡出現代替字型
    requestAnimationFrame(() => requestAnimationFrame(() => { void (document.fonts?.ready ?? Promise.resolve()).then(() => window.print()); }));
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
        {withJacket && (
          <div className="segmented" role="radiogroup" aria-label="精裝輸出">
            <button type="button" role="radio" aria-checked={printPart === 'jacket'} className="segment" onClick={() => setPrintPart('jacket')}>護封（帶勒口）</button>
            <button type="button" role="radio" aria-checked={printPart === 'case'} className="segment" onClick={() => setPrintPart('case')}>書殼（包邊、書槽）</button>
          </div>
        )}
        {mode !== 'digital' && (
          <div className="segmented segmented-wrap" role="radiogroup" aria-label="印刷內容">
            <button type="button" role="radio" aria-checked={!plate} className="segment" onClick={() => setPrintPlate(null)}>彩色印刷</button>
            {processes.map((p) => (
              <button key={p} type="button" role="radio" aria-checked={plate === p} className="segment" onClick={() => setPrintPlate(p)}>{plateLabel(p)}</button>
            ))}
            <button type="button" role="radio" aria-checked={plate === 'dieline'} className="segment" onClick={() => setPrintPlate('dieline')}>刀模版</button>
          </div>
        )}
        {plate && mode !== 'digital' && (
          <p className="note">{plate === 'dieline' ? '刀模與加工參考版：只有裁切線、出血線、折線（精裝另有書槽），與封面同尺寸，給印廠核對。' : `${plateLabel(plate)}：要加工的元素印成 100% 黑，其餘留白，尺寸與位置和彩色版完全相同。CMYK 輸出時只用黑版。`}</p>
        )}
        {hardcover && !withJacket && <p className="note">精裝無護封：輸出的是書殼，四周出血為包邊寬，校樣版另標出書槽。</p>}
        {multi && (
          <div className="segmented" role="radiogroup" aria-label="輸出範圍">
            <button type="button" role="radio" aria-checked={scope === 'one'} className="segment" onClick={() => setPrintVolumes([volume])}>
              只輸出{volumeName(project, volume)}
            </button>
            <button type="button" role="radio" aria-checked={scope === 'all'} className="segment" onClick={() => setPrintVolumes(all)}>
              全部 {project.volumes.length} 冊，合成一個 PDF
            </button>
          </div>
        )}
        <dl className="readout">
          <dt>頁面尺寸</dt>
          <dd className="num">{sizes.join('、')} mm，{targets.length > 1 ? `共 ${targets.length} 頁，每冊一頁` : '單頁'}</dd>
          <dt>印前檢查</dt>
          <dd>{errors ? `${errors} 項需修正` : '沒有需修正的項目'}{warnings ? `，${warnings} 項提醒` : ''}</dd>
        </dl>
        {blocked && <p className="dialog-alert" role="alert">印刷版與校樣版需要先修正印前檢查的問題{scope === 'all' ? '（看右側「各分冊」）' : ''}。電子版不受限制。</p>}
        <p className="note">
          列印視窗請選「另存為 PDF」，縮放 100%，關閉頁首頁尾並開啟背景圖形。頁面尺寸已由檔案指定{targets.length > 1 ? '，各冊開本不同時每頁尺寸也會不同' : ''}。
        </p>
        <div className="dialog-actions">
          <button type="button" className="btn btn-quiet" onClick={() => ref.current?.close()}>
            取消
          </button>
          <button type="button" className="btn btn-outline" onClick={() => download(`${fullTitle(project.content) || project.name}_印製規格單.txt`, specSheet(project), 'text/plain')}>
            印製規格單
          </button>
          <button type="button" className="btn btn-outline" onClick={() => downloadProject(project)}>
            下載專案檔
          </button>
          <button type="button" className="btn btn-primary" disabled={blocked || checking} onClick={print}>
            {checking ? '檢查中' : '列印為 PDF'}
          </button>
        </div>
        {mode !== 'digital' && (
          <PdfFinish
            filename={`${fileTitle(project, mode, targets, part, plate)}_交印.pdf`}
            options={{
              targets: targets.map((i) => { const g = geometry(bookOf(project, i, part).spec, mode); return { trimWidth: g.trim.width, trimHeight: g.trim.height, bleed: g.bleed, insets: [g.offset], label: `${volumeName(project, i)}${part === 'case' ? '書殼' : '封面'}` }; }),
              title: `${fullTitle(project.content) || project.name}（封面）`,
              author: authorNames(project.content).join('、'),
              subject: project.content.subtitle,
              keywords: project.content.keywords,
            }}
          />
        )}
        {mode === 'print' && <CmykExport project={project} volumes={targets} part={part} plate={plate} blocked={blocked || checking} />}
        <ImageExport project={project} volume={volume} />
      </form>
    </dialog>
  );
}

/** 列印時輸出選定分冊的印張，每冊一頁；螢幕上隱藏。 */
function PrintRoot({ project, mode }: { project: Project; mode: OutputMode }) {
  const host = document.getElementById('print-root');
  const volume = useEditor((s) => s.volume);
  const chosen = useEditor((s) => s.printVolumes);
  const count = project.volumes.length;
  const volumes = useMemo(() => (chosen.length > 1 ? chosen.filter((i) => i < count) : [volume]), [chosen, count, volume]);
  const kind = useEditor((s) => s.printKind);
  const printPart = useEditor((s) => s.printPart);
  const printPlate = useEditor((s) => s.printPlate);
  useEffect(() => {
    const style = document.getElementById('page-rule');
    if (!style) return;
    if (kind === 'colophon') {
      const spec = bookOf(project, volume).block;
      style.textContent = `@page colophon{size:${spec.trimWidth}mm ${spec.trimHeight}mm;margin:0}`;
    } else style.textContent = pageRules(project, mode, volumes, printPart);
  }, [project, mode, volumes, kind, volume, printPart]);
  if (!host) return null;
  if (kind === 'colophon') return createPortal(<ColophonSheet project={project} volume={volume} />, host);
  return createPortal(volumes.map((i) => <Sheet key={i} book={bookOf(project, i, printPart)} mode={mode} page={`vol${i}`} plate={mode !== 'digital' && printPlate && (printPlate === 'dieline' || usedProcesses(project.style).includes(printPlate)) ? printPlate : undefined} />), host);
}

export function useAutosave(project: Project) {
  const first = useRef(true);
  useEffect(() => {
    if (first.current) {
      first.current = false;
      return;
    }
    scheduleSave(project);
  }, [project]);
  // 離開編輯器時立刻寫入，不等排程
  useEffect(() => () => void flushSave(), []);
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
