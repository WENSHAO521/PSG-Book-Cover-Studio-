import { bibCsv, onix } from '../core/metadata';
import { volumeUsesSetIsbn } from '../core/bookset';
import { bookOf, fullTitle, volumeName } from '../core/project';
import type { Binding, Project } from '../core/types';
import { download } from './download';
import { downloadProject } from './SaveStatus';
import { navigate, projectRoute, requestAction, type PendingAction, type Workspace } from './route';
import { ProjectHeader } from './Shell';
import { levelOf, useQuality } from './Quality';
import { routeHref } from './route';
import { useTypesetPages } from './usePreflight';
import { useEditor } from './store';
import { writeVolumePages } from './pageSync';
import { PrintPackage } from './PrintPackage';
import { IccRecommend } from './IccRecommend';
import { BookPreview } from './BookPreview';
import { useState } from 'react';
import { FrontThumb } from './Thumbs';
import { Icon } from './fields';

interface Output {
  /** 對應的檢查項目（QualityArea.id 的前綴）；沒有就不顯示狀態 */
  areas: string[];
  name: string;
  /** 格式與規格，一行 */
  format: string;
  /** 開啟對應的輸出流程；或直接下載 */
  open?: { ws: Workspace; panel?: string; action: PendingAction };
  download?: () => void;
  label: string;
}

/** 交付物各自的輸出流程沒有改動，這裡依去向分組，把入口集中。 */
function outputGroups(project: Project, title: string): { id: string; name: string; note: string; items: Output[] }[] {
  return [
    { id: 'print', name: '交印廠', note: '封面、正文與版權頁的印刷檔', items: [
      { areas: ['cover-'], name: '封面印刷 PDF', format: 'PDF/X-1a · CMYK · 出血＋裁切標記 · 校樣、特殊工藝版', open: { ws: 'cover', action: 'cover-export' }, label: '開啟封面輸出' },
      { areas: ['interior-', 'interior-pages-'], name: '正文印刷 PDF', format: 'PDF · 出血 · 校樣', open: { ws: 'layout', panel: 'design', action: 'interior-print' }, label: '開啟正文輸出' },
      { areas: [], name: '版權頁', format: '單頁 PDF · 與封面、正文共用資料', open: { ws: 'info', panel: 'colophon', action: 'colophon-print' }, label: '列印版權頁' },
    ] },
    { id: 'trade', name: '交發行', note: '書目資料給發行通路與電商', items: [
      { areas: [], name: '書目 ONIX 3.0', format: 'XML · 只含已填 ISBN 的分冊', download: () => download(`${title}.onix.xml`, onix([project], project.content.publisherZh), 'application/xml'), label: '下載 ONIX' },
      { areas: [], name: '書目 CSV', format: 'CSV · UTF-8 · 每冊一行', download: () => download(`${title}_書目.csv`, bibCsv([project]), 'text/csv'), label: '下載 CSV' },
    ] },
    { id: 'ebook', name: '電子書', note: '上架電子書平台', items: [
      { areas: ['interior-', 'interior-pages-'], name: 'EPUB 3', format: '含目錄與註釋連結', open: { ws: 'layout', panel: 'design', action: 'interior-print' }, label: '開啟 EPUB 輸出' },
      { areas: ['interior-', 'interior-pages-'], name: '電子版 PDF', format: '固定版式 · 正封面與封底 · 發行檢查與書籤', open: { ws: 'layout', panel: 'design', action: 'ebook-pdf' }, label: '開啟電子版輸出' },
    ] },
  ];
}

const BINDING_LABEL: Record<Binding, string> = { flapped: '平裝帶勒口', paperback: '平裝' };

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
  const go = (o: NonNullable<Output['open']>) => {
    requestAction(o.action);
    navigate(projectRoute(project.id, o.ws, o.panel));
  };
  const multi = project.volumes.length > 1;
  const level = q.errors || q.warnings ? levelOf(q.errors, q.warnings) : q.notRun ? 'not-run' : 'pass';
  const STATUS_TEXT: Record<string, string> = { error: '需修正', warning: '有提醒', 'not-run': '未檢查', pass: '可輸出', suggestion: '可輸出' };
  const steps: [string, 'done' | 'current' | 'todo' | 'blocked'][] = [
    ['交付前檢查', q.errors ? 'blocked' : 'done'],
    ['逐項輸出', q.errors ? 'todo' : 'current'],
    ['打包交印', 'todo'],
  ];
  return (
    <div className="setpage deliver-bench">
      <ProjectHeader project={project} title="出版交付" />
      <main className="dl-split">
        <div className="dl-main deliver">
          <header className="dl-head">
            <h1>出版交付</h1>
            <ol className="dl-steps" aria-label="交付步驟">
              {steps.map(([name, st], i) => (
                <li key={name} className={`dl-step is-${st}`} aria-current={st === 'current' ? 'step' : undefined}>
                  <span className="dl-step-no" aria-hidden="true">{st === 'done' ? <Icon name="check" /> : i + 1}</span>{name}
                </li>
              ))}
            </ol>
          </header>

          {outputGroups(project, title).map((g) => (
            <section key={g.id} className="dl-card dl-group" aria-labelledby={`dl-${g.id}`}>
              <div className="dl-group-head"><h2 id={`dl-${g.id}`} className="group-title">{g.name}</h2><span className="note">{g.note}</span></div>
              <ul className="dl-rows">
                {g.items.map((o) => {
                  const st = status(o) ?? 'pass';
                  return (
                    <li key={o.name} className="dl-row">
                      <span className="dl-row-name">{o.name}</span>
                      <span className="dl-row-format">{o.format}</span>
                      <span className={`dl-row-state is-${st}`}><span className="q-dot" aria-hidden="true" />{STATUS_TEXT[st]}</span>
                      <button type="button" className="btn btn-outline btn-sm" aria-label={o.label}
                        onClick={() => (o.open ? go(o.open) : o.download?.())}>{o.download ? '下載' : '輸出'}</button>
                    </li>
                  );
                })}
              </ul>
            </section>
          ))}

          <section id="dl-icc" className="dl-card dl-group" aria-labelledby="dl-icc-h">
            <div className="dl-group-head"><h2 id="dl-icc-h" className="group-title">印刷色彩條件</h2><span className="note">依印刷地區與紙種推薦 PSG 自建 ICC（CC0），正文與封面交印時可一併交給印廠</span></div>
            <IccRecommend usage="interior" />
          </section>

          <section id="dl-package" className="dl-card dl-group" aria-labelledby="dl-package-h">
            <div className="dl-group-head"><h2 id="dl-package-h" className="group-title">交印包</h2><span className="note">把輸出的 PDF 加框並打包成一個 ZIP，附印製規格單</span></div>
            <PrintPackage project={project} />
          </section>

          <p className="dl-backup note">
            專案備份不是交付物，只用來在另一台電腦還原這本書。
            <button type="button" className="link-btn" onClick={() => downloadProject(project)}>下載這本書的專案檔（.qjyw.json）</button>
          </p>
        </div>

        <aside className="dl-sheet" aria-label="交印單">
          <div className="dl-sheet-book">
            <div className="dl-sheet-thumb"><FrontThumb book={bookOf(project, 0)} height={120} /></div>
            <div>
              <p className="dl-sheet-eyebrow">交印單</p>
              <p className="dl-sheet-title">{fullTitle(project.content) || project.name}</p>
              <p className="dl-sheet-sub muted">{multi ? `${project.volumes.length} 冊` : '本書'}</p>
            </div>
          </div>
          {project.volumes.map((v, i) => {
            const b = bookOf(project, i);
            const t = typeset[v.id];
            const even = t ? t + (t % 2) : 0;
            return (
              <dl key={v.id} className="dl-spec" aria-label={multi ? volumeName(project, i) : '本書'}>
                {multi && <p className="dl-spec-vol">{volumeName(project, i)}</p>}
                <dt>成品尺寸</dt><dd className="num">{b.block.trimWidth} × {b.block.trimHeight} mm</dd>
                <dt>裝幀</dt><dd>{b.block.hardcover?.enabled ? '精裝' : BINDING_LABEL[b.block.binding] ?? b.block.binding}{b.block.bindingSide === 'right' ? '・右翻' : ''}</dd>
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
                <dt>出血</dt><dd className="num">{b.block.bleed} mm</dd>
                <dt>ISBN</dt><dd className="num">{b.isbn || <span className="muted">{volumeUsesSetIsbn(project, i) ? '沿用全套書號' : '未填'}</span>}</dd>
                <dt>定價</dt><dd className="num">{[b.price, b.set?.price].filter(Boolean).join('；') || <span className="muted">未填</span>}</dd>
              </dl>
            );
          })}
          <section className={`q-banner q-${level}`} aria-label="交付前檢查">
            <p>
              <strong>交付前檢查：</strong>
              {q.errors ? `${q.errors} 項需修正，輸出前要先處理` : q.warnings ? `沒有需修正的項目，${q.warnings} 項提醒` : '沒有需修正或提醒的項目'}
              {q.notRun ? `；${q.notRun} 項還沒檢查（正文要先排版）` : ''}。
            </p>
            <a className="link-btn" href={routeHref(projectRoute(project.id, 'check', 'overview'))}>回到品質檢查</a>
          </section>
          <div className="dl-sheet-actions">
            {multi && (
              <select className="input select-compact" title={volumeName(project, previewVolume)} aria-label="預覽哪一冊" value={previewVolume} onChange={(e) => setPreviewVolume(Number(e.target.value))}>
                {project.volumes.map((v, i) => <option key={v.id} value={i}>{volumeName(project, i)}</option>)}
              </select>
            )}
            <p className="note">先在上方逐項輸出 PDF，再拖進交印包打包成一個 ZIP。</p>
            <button type="button" className="btn btn-primary" onClick={() => document.getElementById('dl-package')?.scrollIntoView({ behavior: 'smooth', block: 'start' })}>打包交印包</button>
            <button type="button" className="btn btn-outline" title="從封面、扉頁、版權頁、目錄一路翻到正文與封底" onClick={() => setPreviewing(true)}>開啟整書預覽</button>
          </div>
          {previewing && <BookPreview project={project} volume={previewVolume} onClose={() => setPreviewing(false)} />}
        </aside>
        {q.probe}
      </main>
    </div>
  );
}
