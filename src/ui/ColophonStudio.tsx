import { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { colophonPlain, colophonText } from '../core/colophon';
import { colophonBlockHTML } from '../core/colophonPage';
import { bookOf, volumeName } from '../core/project';
import { loadProject } from '../core/storage';
import type { Colophon, Project } from '../core/types';
import { useAutosave, useShortcuts, VolumeSwitcher } from './Editor';
import { Icon, ListInput, NumberInput, TextArea, TextInput, Wordmark } from './fields';
import { Group } from './Sections';
import { useEditor } from './store';
import { StudioSwitch } from './StudioSwitch';

/** 版權頁內容。封面、內文、全套與「版權頁」頁面都用這一份 HTML，排法只在 colophon.css。 */
export function ColophonBlock({ project, volume }: { project: Project; volume: number }) {
  return <div className="cp-host" dangerouslySetInnerHTML={{ __html: colophonBlockHTML(project, volume) }} />;
}

/** 成品尺寸的版權頁（列印與「版權頁」頁面的預覽）。 */
export function ColophonSheet({ project, volume }: { project: Project; volume: number }) {
  const spec = bookOf(project, volume).block;
  return (
    <div className="cp-page" style={{ width: `${spec.trimWidth}mm`, height: `${spec.trimHeight}mm` }}
      dangerouslySetInnerHTML={{ __html: colophonBlockHTML(project, volume) }} />
  );
}

/** 小預覽卡：封面「版權頁」分頁與「全套」頁用，字級與正式版權頁相同，只是不畫整頁。 */
export function ColophonCard({ project, volume }: { project: Project; volume: number }) {
  return (
    <div className="cp-card" aria-label="版權頁預覽">
      <ColophonBlock project={project} volume={volume} />
    </div>
  );
}

/** 複製文字與列印 PDF。列印時把成品尺寸的版權頁放進 #print-root。 */
export function useColophonActions(project: Project, volume: number) {
  const setPrintKind = useEditor((s) => s.setPrintKind);
  const [copied, setCopied] = useState(false);
  const text = colophonText(project, volume);
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(colophonPlain(text));
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      setCopied(false);
    }
  };
  const print = () => {
    setPrintKind('colophon');
    const reset = () => {
      setPrintKind('jacket');
      window.removeEventListener('afterprint', reset);
    };
    window.addEventListener('afterprint', reset);
    // 版權頁的文字可能還沒顯示過，先按內容把宋體切片下載完再列印
    const loads = document.fonts
      ? Promise.all(['400', '700'].flatMap((w) => ['Noto Serif SC', 'QJ Latin Serif'].map((f) => document.fonts.load(`${w} 12px "${f}"`, colophonPlain(text)))))
      : Promise.resolve();
    requestAnimationFrame(() => requestAnimationFrame(() => { void loads.catch(() => null).then(() => window.print()); }));
  };
  return { copied, copy, print };
}

/** 列印用：成品尺寸的 @page 與版權頁。 */
export function ColophonPrintRoot({ project, volume }: { project: Project; volume: number }) {
  const host = document.getElementById('print-root');
  const kind = useEditor((s) => s.printKind);
  const spec = bookOf(project, volume).block;
  useEffect(() => {
    const style = document.getElementById('page-rule');
    if (style && kind === 'colophon') style.textContent = `@page colophon{size:${spec.trimWidth}mm ${spec.trimHeight}mm;margin:0}`;
  }, [kind, spec.trimWidth, spec.trimHeight]);
  if (!host || kind !== 'colophon') return null;
  return createPortal(<ColophonSheet project={project} volume={volume} />, host);
}

function ColophonButtons({ project, volume }: { project: Project; volume: number }) {
  const { copied, copy, print } = useColophonActions(project, volume);
  return (
    <div className="btn-row">
      <button type="button" className="btn btn-outline btn-sm" onClick={copy}>
        <Icon name={copied ? 'check' : 'copy'} /> {copied ? '已複製' : '複製文字'}
      </button>
      <button type="button" className="btn btn-outline btn-sm" onClick={print}>列印版權頁 PDF</button>
    </div>
  );
}

/** 封面工作區「版權頁」分頁：預覽，欄位在「版權頁」頁面填寫。 */
export function ColophonSummary({ project, volume }: { project: Project; volume: number }) {
  const href = `#/colophon/${encodeURIComponent(project.id)}`;
  return (
    <div className="cp-summary">
      <p className="note">封面與內文共用同一張版權頁：在「版權頁」頁面填寫一次，這裡、內文排版的書頁和列印 PDF 都會一起更新。</p>
      <a className="btn btn-primary btn-sm" href={href}>到「版權頁」頁面編輯</a>
      <ColophonCard project={project} volume={volume} />
      <ColophonButtons project={project} volume={volume} />
    </div>
  );
}

/** 「版權頁」頁面：封面與內文共用的版權頁，左邊填寫，右邊是成品尺寸的頁面。 */
export function ColophonStudio({ id }: { id: string }) {
  const project = useEditor((s) => s.project);
  const open = useEditor((s) => s.open);
  const [state, setState] = useState<'loading' | 'missing' | 'error' | 'ready'>(project?.id === id ? 'ready' : 'loading');
  useEffect(() => {
    if (useEditor.getState().project?.id === id) {
      setState('ready');
      return;
    }
    let alive = true;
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
  return <ColophonWorkbench project={project} />;
}

function ColophonWorkbench({ project }: { project: Project }) {
  const rawVolume = useEditor((s) => s.volume);
  const volume = Math.min(rawVolume, project.volumes.length - 1);
  useAutosave(project);
  useShortcuts();
  const id = encodeURIComponent(project.id);
  const multi = project.volumes.length > 1;
  const interiorOn = project.interior?.front.colophon ?? true;
  return (
    <div className="setpage">
      <ColophonTopBar project={project} />
      <main className="set-main">
        <header className="set-head">
          <h1>版權頁</h1>
          <p className="note">
            封面工作區與內文排版共用這一張版權頁：同一份資料、同一種排法。書名、作者、出版社、ISBN、定價、開本與頁數直接取自書稿{multi ? `，目前顯示「${volumeName(project, volume)}」` : ''}；CIP 資料以國家圖書館核發的內容為準。
          </p>
        </header>
        <div className="set-grid cp-grid">
          <div className="set-form">
            <ColophonFields project={project} volume={volume} />
            <p className="note cp-links">
              書名、作者與出版社在封面的<a href={`#/book/${id}/cover`}>「封面」</a>、ISBN 與定價在<a href={`#/book/${id}/back`}>「封底」</a>{multi ? <>與<a href={`#/set/${id}`}>「全套」</a></> : null}、開本與頁數在<a href={`#/book/${id}/spec`}>「開本」</a>修改。
              內文排版{interiorOn ? '會把這一頁排在扉頁背面' : <>目前<a href={`#/layout/${id}/pages`}>關閉了版權頁</a></>}。
            </p>
          </div>
          <aside className="cp-preview" aria-label="版權頁預覽">
            <div className="cp-preview-page"><ColophonSheet project={project} volume={volume} /></div>
            <ColophonButtons project={project} volume={volume} />
          </aside>
        </div>
      </main>
      <ColophonPrintRoot project={project} volume={volume} />
    </div>
  );
}

function ColophonTopBar({ project }: { project: Project }) {
  const edit = useEditor((s) => s.edit);
  const undo = useEditor((s) => s.undo);
  const redo = useEditor((s) => s.redo);
  const canUndo = useEditor((s) => s.past.length > 0);
  const canRedo = useEditor((s) => s.future.length > 0);
  const saveState = useEditor((s) => s.saveState);
  const saveText = { idle: '', saving: '儲存中', saved: '已儲存', error: '無法儲存，請下載專案檔備份' }[saveState];
  return (
    <header className="topbar">
      <a className="wordmark" href="#/" aria-label="回到書庫">
        <Icon name="back" />
        <Wordmark />
      </a>
      <div className="topbar-doc">
        <input className="doc-name" name="projectName" aria-label="書稿名稱" value={project.name} onChange={(e) => edit('name', (p) => { p.name = e.target.value; })} />
        <span className={`save-state${saveState === 'error' ? ' is-error' : ''}`} role="status">{saveText}</span>
      </div>
      <StudioSwitch project={project} current="colophon" />
      {project.volumes.length > 1 && <VolumeSwitcher project={project} />}
      <div className="topbar-actions">
        <button type="button" className="icon-btn" aria-label="復原" title="復原（Ctrl+Z）" disabled={!canUndo} onClick={undo}><Icon name="undo" /></button>
        <button type="button" className="icon-btn" aria-label="重做" title="重做（Ctrl+Shift+Z）" disabled={!canRedo} onClick={redo}><Icon name="redo" /></button>
      </div>
    </header>
  );
}

/** 版權頁欄位（全書共用，只有字數可以分冊）。 */
export function ColophonFields({ project, volume = 0 }: { project: Project; volume?: number }) {
  const edit = useEditor((s) => s.edit);
  const multi = project.volumes.length > 1;
  const v = Math.min(volume, project.volumes.length - 1);
  const setVolWords = (w: string) => edit(`volumes.${v}.wordCount`, (p) => { const vol = p.volumes[v]!; if (w.trim()) vol.wordCount = w; else delete vol.wordCount; });
  const col = project.content.colophon;
  const set = <K extends keyof Colophon>(k: K, v: Colophon[K]) => edit(`content.colophon.${k}`, (p) => { p.content.colophon[k] = v; });
  return (
    <>
      <Group title="CIP 資料">
        <div className="field-pair">
          <TextInput name="colophon.place" label="出版地" value={col.place} onChange={(v) => set('place', v)} />
          <TextInput name="colophon.date" label="出版年月" value={col.date} onChange={(v) => set('date', v)} placeholder="2026.1" />
        </div>
        <ListInput name="colophon.subjects" label="主題詞" items={col.subjects} single addLabel="新增主題詞" onChange={(v) => set('subjects', v)} hint="例如：发展战略—研究—中国" />
        <div className="field-pair">
          <TextInput name="colophon.clc" label="中圖分類號" mono value={col.clc} onChange={(v) => set('clc', v)} placeholder="D601" />
          <TextInput name="colophon.cipNumber" label="CIP 核字號" value={col.cipNumber} onChange={(v) => set('cipNumber', v)} placeholder="（2026）第 012345 号" />
        </div>
      </Group>
      <Group title="版權頁">
        <div className="field-pair">
          <TextInput name="colophon.editor" label="責任編輯" value={col.editor} onChange={(v) => set('editor', v)} />
          <TextInput name="colophon.designer" label="封面設計" value={col.designer} onChange={(v) => set('designer', v)} />
        </div>
        <TextInput name="colophon.printer" label="印刷廠" value={col.printer} onChange={(v) => set('printer', v)} />
        <label className="toggle toggle-field">
          <input type="checkbox" name="colophon.mark" checked={col.mark} onChange={(e) => set('mark', e.target.checked)} />
          <span>提到全景印務的那一行旁邊放全景印務標誌</span>
        </label>
        <div className="field-pair">
          <NumberInput name="colophon.sheetsPerSheet" label="開數" value={col.sheetsPerSheet} min={1} max={128} step={1} unit="開" onChange={(v) => set('sheetsPerSheet', v)} hint="用來算印張" />
          {!multi && <TextInput name="colophon.wordCount" label="字數" value={col.wordCount} onChange={(w) => set('wordCount', w)} placeholder="320 千字" />}
        </div>
        {multi && (
          <div className="field-pair">
            <TextInput name="volumes.wordCount" label={`字數（${volumeName(project, v)}）`} value={project.volumes[v]!.wordCount ?? ''} onChange={setVolWords} placeholder={col.wordCount || '296 千字'} hint="本冊字數；留空時只印全套字數" />
            <TextInput name="colophon.wordCount" label="全套字數" value={col.wordCount} onChange={(w) => set('wordCount', w)} placeholder="394 千字" hint="各冊都填了本冊字數時，另印一行全套字數" />
          </div>
        )}
        <div className="field-pair">
          <TextInput name="colophon.edition" label="版次" value={col.edition} onChange={(v) => set('edition', v)} />
          <TextInput name="colophon.printing" label="印次" value={col.printing} onChange={(v) => set('printing', v)} />
        </div>
        <TextArea name="colophon.notice" label="版權聲明" rows={2} value={col.notice} onChange={(v) => set('notice', v)} />
      </Group>
    </>
  );
}
