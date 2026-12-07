import { bibCsv, onix } from '../core/metadata';
import { bookOf, fullTitle, volumeName } from '../core/project';
import type { Project } from '../core/types';
import { download } from './download';
import { downloadProject } from './SaveStatus';
import { navigate, projectRoute, requestAction, type PendingAction, type Workspace } from './route';
import { ProjectHeader } from './Shell';
import { LEVEL_LABEL, levelOf, useQuality } from './Quality';
import { routeHref } from './route';
import { useTypesetPages } from './usePreflight';
import { useEditor } from './store';
import { writeVolumePages } from './pageSync';
import { PrintPackage } from './PrintPackage';
import { BookPreview } from './BookPreview';
import { useState } from 'react';
import { FrontThumb } from './Thumbs';

interface Output {
  /** 對應的檢查項目（QualityArea.id 的前綴） */
  areas: string[];
  name: string;
  what: string;
  open: { ws: Workspace; panel?: string; action: PendingAction; label: string };
}

/** 交付物各自的輸出流程沒有改動，這裡把入口集中，並列出每冊的印刷規格。 */
const OUTPUTS: Output[] = [
  {
    areas: ['cover-'],
    name: '封面',
    what: '封面印刷 PDF（含出血與裁切標記）、校樣、電子版、精裝書殼與護封、燙金／燙銀／UV／擊凸等特殊工藝版、CMYK 轉換、預覽圖片、印製規格單',
    open: { ws: 'cover', action: 'cover-export', label: '開啟封面輸出' },
  },
  {
    areas: ['interior-', 'interior-pages-'],
    name: '正文',
    what: '正文印刷 PDF、校樣、電子版 PDF（含書籤）、EPUB 3',
    open: { ws: 'layout', panel: 'design', action: 'interior-print', label: '開啟正文輸出' },
  },
  {
    areas: [],
    name: '版權頁',
    what: '單獨列印的版權頁 PDF（與封面、正文共用同一份資料）',
    open: { ws: 'info', panel: 'colophon', action: 'colophon-print', label: '列印版權頁' },
  },
];

const BINDING_LABEL: Record<string, string> = { flapped: '平裝帶勒口', paperback: '平裝' };

export function DeliverWorkspace({ project }: { project: Project }) {
  const title = (fullTitle(project.content) || project.name).replace(/[\\/:*?"<>|]/g, '_');
  const q = useQuality(project);
  const typeset = useTypesetPages(project.id);
  const edit = useEditor((s) => s.edit);
  const [previewing, setPreviewing] = useState(false);
  const [previewVolume, setPreviewVolume] = useState(0);
  const status = (o: Output) => {
    const hit = q.areas.filter((a) => o.areas.some((p) => a.id.startsWith(p)));
    if (!hit.length) return null;
    const e = hit.reduce((n, a) => n + a.errors, 0);
    const w = hit.reduce((n, a) => n + a.warnings, 0);
    return e || w ? levelOf(e, w) : hit.some((a) => a.level === 'not-run') ? 'not-run' : levelOf(e, w);
  };
  const go = (o: Output['open']) => {
    requestAction(o.action);
    navigate(projectRoute(project.id, o.ws, o.panel));
  };
  const multi = project.volumes.length > 1;
  const level = q.errors || q.warnings ? levelOf(q.errors, q.warnings) : q.notRun ? 'not-run' : 'pass';
  return (
    <div className="setpage deliver-bench">
      <ProjectHeader project={project} title="出版交付" />
      <main className="dl-split">
        <div className="dl-main deliver">
          <header className="dl-head">
            <h1>出版交付</h1>
            <p className="note">交給印廠、發行通路與電子書平台的檔案都從這裡開始。一般 PDF 為 RGB；封面另支援 ICC CMYK 點陣 PDF/X-1a 結構輸出。正式交印前請依印廠規格完成專業預檢。</p>
          </header>

          <section className="dl-group" aria-labelledby="dl-print">
            <div className="dl-group-head"><h2 id="dl-print" className="group-title">交印廠與電子書</h2><span className="note">封面、正文、版權頁的印刷檔與 EPUB</span></div>
            <ul className="deliver-list">
              {OUTPUTS.map((o) => (
                <li key={o.name} className="deliver-row">
                  <div>
                    <h3>{o.name}{(() => { const st = status(o); return st && <span className={`check-badge q-${st}`}>{LEVEL_LABEL[st]}</span>; })()}</h3>
                    <p className="note">{o.what}</p>
                  </div>
                  <button type="button" className="btn btn-outline" onClick={() => go(o.open)}>{o.open.label}</button>
                </li>
              ))}
            </ul>
          </section>

          <section className="dl-group" aria-labelledby="dl-package">
            <div className="dl-group-head"><h2 id="dl-package" className="group-title">一鍵交印包</h2><span className="note">把輸出的 PDF 加框並打包成一個 ZIP</span></div>
            <div className="dl-card"><PrintPackage project={project} /></div>
          </section>

          <section className="dl-group" aria-labelledby="dl-bib">
            <div className="dl-group-head"><h2 id="dl-bib" className="group-title">交發行</h2><span className="note">書目資料給發行通路與電商</span></div>
            <ul className="deliver-list">
              <li className="deliver-row">
                <div>
                  <h3>書目 CSV</h3>
                  <p className="note">每冊一行，Excel 可直接開啟。</p>
                </div>
                <button type="button" className="btn btn-outline" onClick={() => download(`${title}_書目.csv`, bibCsv([project]), 'text/csv')}>下載</button>
              </li>
              <li className="deliver-row">
                <div>
                  <h3>ONIX 3.0</h3>
                  <p className="note">給發行通路與電商；只含已填 ISBN 的分冊。</p>
                </div>
                <button type="button" className="btn btn-outline" onClick={() => download(`${title}.onix.xml`, onix([project], project.content.publisherZh), 'application/xml')}>下載</button>
              </li>
            </ul>
          </section>

          <section className="dl-group deliver-backup" aria-labelledby="dl-backup">
            <div className="dl-group-head"><h2 id="dl-backup" className="group-title">專案備份</h2></div>
            <p className="note">備份不是交付物：專案檔只用來在另一台電腦或瀏覽器還原這本書，含封面、內文、圖片與版本快照。全部書稿一次備份在書庫頁。</p>
            <button type="button" className="btn btn-quiet" onClick={() => downloadProject(project)}>下載這本書的專案檔（.qjyw.json）</button>
          </section>
        </div>

        <aside className="dl-sheet" aria-label="交印單">
          <p className="dl-sheet-eyebrow">交印單</p>
          <div className="dl-sheet-book">
            <div className="dl-sheet-thumb"><FrontThumb book={bookOf(project, 0)} height={120} /></div>
            <p className="dl-sheet-title">{fullTitle(project.content) || project.name}</p>
          </div>
          <section className={`q-banner q-${level}`} aria-label="交付前檢查">
            <p>
              <strong>交付前檢查：</strong>
              {q.errors ? `${q.errors} 項需修正，輸出前要先處理` : q.warnings ? `沒有需修正的項目，${q.warnings} 項提醒` : '沒有需修正或提醒的項目'}
              {q.notRun ? `；${q.notRun} 項還沒檢查（正文要先排版）` : ''}。
            </p>
            <a className="btn btn-outline btn-sm" href={routeHref(projectRoute(project.id, 'check', 'overview'))}>開啟品質檢查</a>
          </section>
          <h2 id="dl-spec" className="dl-sheet-h">印刷規格</h2>
          {project.volumes.map((v, i) => {
            const b = bookOf(project, i);
            const t = typeset[v.id];
            const even = t ? t + (t % 2) : 0;
            return (
              <dl key={v.id} className="dl-spec" aria-label={multi ? volumeName(project, i) : '本書'}>
                {multi && <p className="dl-spec-vol">{volumeName(project, i)}</p>}
                <dt>成品尺寸</dt><dd className="num">{b.block.trimWidth} × {b.block.trimHeight} mm</dd>
                <dt>裝幀</dt><dd>{b.block.hardcover?.enabled ? '精裝' : BINDING_LABEL[b.block.binding] ?? b.block.binding}</dd>
                <dt>頁數</dt>
                <dd className="num">
                  {b.block.pages || <span className="muted">未填</span>}
                  {even > 0 && even !== v.spec.pages && (
                    <span className="deliver-sync">
                      <span className="q-warn-text">{v.spec.pagesManual ? '手動填寫，' : ''}正文排出 {even} 頁</span>
                      <button type="button" className="btn btn-quiet btn-sm" onClick={() => writeVolumePages(edit, i, even)}>改用排版頁數</button>
                    </span>
                  )}
                </dd>
                <dt>書脊</dt><dd className="num">{b.block.spine} mm</dd>
                <dt>ISBN</dt><dd className="num">{b.isbn || <span className="muted">未填</span>}</dd>
                <dt>定價</dt><dd className="num">{b.price || <span className="muted">未填</span>}</dd>
              </dl>
            );
          })}
          <div className="dl-sheet-actions">
            {multi && (
              <select className="input" aria-label="預覽哪一冊" value={previewVolume} onChange={(e) => setPreviewVolume(Number(e.target.value))}>
                {project.volumes.map((v, i) => <option key={v.id} value={i}>{volumeName(project, i)}</option>)}
              </select>
            )}
            <button type="button" className="btn btn-primary" onClick={() => setPreviewing(true)}>開啟整書預覽</button>
            <p className="note">從封面、扉頁、版權頁、目錄一路翻到正文與封底，確認封面母版和正文模板搭不搭。</p>
          </div>
          {previewing && <BookPreview project={project} volume={previewVolume} onClose={() => setPreviewing(false)} />}
        </aside>
        {q.probe}
      </main>
    </div>
  );
}
