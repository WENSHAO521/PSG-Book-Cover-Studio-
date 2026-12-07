import { useEffect, useRef, useState, type RefObject } from 'react';
import { flaps } from '../core/geometry';
import { bookOf, fullTitle } from '../core/project';
import type { Book, Project } from '../core/types';
import { Canvas } from './Canvas';
import { fieldRoute, navigate, routeHref, type SectionId } from './route';
import { SectionPanel, sectionOf } from './Sections';
import { INFO_LABEL, ProjectHeader } from './Shell';
import { PanelResizer } from './PanelResizer';
import { useEditor } from './store';
import { FrontThumb } from './Thumbs';
import { usePreflight } from './usePreflight';

type FormPanel = 'book' | 'volumes' | 'spec';

/**
 * 出版資訊的書目、分冊、開本與裝幀。
 * 左邊是出版資訊的分頁與本頁段落目錄，中間是表單；
 * 書目頁右邊是即時書目卡（這一欄印在哪裡、還缺什麼），分冊與開本頁右邊是封面展開圖，看書脊與勒口跟著變。
 */
export function InfoWorkbench({ project, panel }: { project: Project; panel: FormPanel }) {
  const volume = useEditor((s) => s.volume);
  const select = useEditor((s) => s.select);
  const book = bookOf(project, volume);
  const form = useRef<HTMLDivElement>(null);
  const pick = (field: string) => {
    select(field);
    const target = field.startsWith('set.') ? 'set' : (sectionOf(field, flaps(book.spec).back > 0) as SectionId);
    // 點到書名、作者、書號這類書目欄位就留在「書目」；其餘到它所屬的面板
    if (['cover', 'back'].includes(target) && panel === 'book') return;
    if (target !== panel) navigate(fieldRoute(project.id, target));
  };
  return (
    <div className={`workbench info-bench is-${panel}`}>
      <ProjectHeader project={project} title="出版資訊" />
      <InfoNav project={project} current={panel} form={form} />
      <aside className="panel panel-edit" aria-label="出版資訊">
        {panel !== 'book' && <PanelResizer />}
        <div className="panel-scroll info-form" ref={form}>
          <h1 className="info-title">{INFO_LABEL[panel]}</h1>
          <SectionPanel project={project} book={book} section={panel} />
        </div>
      </aside>
      {panel === 'book' ? <BibCard project={project} book={book} onPick={pick} /> : <Canvas book={book} onPick={pick} />}
    </div>
  );
}

/** 出版資訊的直排分頁；目前這一頁底下列出表單的段落，點一下捲過去。 */
export function InfoNav({ project, current, form }: { project: Project; current: keyof typeof INFO_LABEL; form?: RefObject<HTMLDivElement | null> }) {
  const [sections, setSections] = useState<string[]>([]);
  useEffect(() => {
    const el = form?.current;
    if (!el) return;
    const read = () => {
      const next = [...el.querySelectorAll('.group-title')].map((n) => n.textContent?.trim() ?? '').filter(Boolean);
      setSections((prev) => (prev.join('|') === next.join('|') ? prev : next));
    };
    read();
    const mo = new MutationObserver(read);
    mo.observe(el, { childList: true, subtree: true });
    return () => mo.disconnect();
  }, [form, current]);
  const jump = (i: number) => {
    const target = form?.current?.querySelectorAll<HTMLElement>('.group-title')[i]?.closest<HTMLElement>('.group');
    target?.scrollIntoView({ block: 'start', behavior: window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' });
  };
  const multi = project.volumes.length > 1;
  return (
    <nav className="info-nav" aria-label="出版資訊分頁">
      <p className="info-nav-head">出版資訊</p>
      <ul>
        {(Object.keys(INFO_LABEL) as (keyof typeof INFO_LABEL)[]).map((panel) => (
          <li key={panel}>
            <a className="info-nav-item" href={routeHref({ view: 'project', id: project.id, ws: 'info', panel })} aria-current={current === panel ? 'page' : undefined}>
              {INFO_LABEL[panel]}
              {panel === 'volumes' && multi && <span className="tab-count num">{project.volumes.length}</span>}
            </a>
            {current === panel && sections.length > 1 && (
              <ul className="info-nav-sub">
                {sections.map((t, i) => (
                  <li key={`${t}-${i}`}><button type="button" className="info-nav-anchor" onClick={() => jump(i)}>{t}</button></li>
                ))}
              </ul>
            )}
          </li>
        ))}
      </ul>
    </nav>
  );
}

/** 欄位名稱關鍵字 → 這一欄會印在哪些地方。 */
const USES: [RegExp, string[]][] = [
  [/^title|^subtitle|pinyin|connector/i, ['封面', '書脊', '扉頁', '版權頁', 'EPUB', 'ONIX']],
  [/contributor|author|role/i, ['封面', '書脊', '扉頁', '版權頁', 'EPUB', 'ONIX']],
  [/^isbn|epubIsbn/i, ['封底條碼', '版權頁', 'ONIX']],
  [/price|currency/i, ['封底', '版權頁', 'ONIX']],
  [/^series/i, ['封面色塊', '叢書扉頁', '版權頁']],
  [/publisher/i, ['封面', '書脊', '扉頁', '版權頁']],
  [/^meta/i, ['封底']],
];
const ALL_PLACES = ['封面', '書脊', '封底', '扉頁', '版權頁', 'EPUB', 'ONIX'];

/** 書目頁右側：封面縮圖與書目摘要、目前欄位印在哪裡、還沒完成的項目。 */
function BibCard({ project, book, onPick }: { project: Project; book: Book; onPick: (field: string) => void }) {
  const selected = useEditor((s) => s.selected);
  const outputMode = useEditor((s) => s.outputMode);
  const pre = usePreflight(project, outputMode, book.volumeIndex);
  const vol = project.volumes[book.volumeIndex]!;
  const uses = selected ? USES.find(([re]) => re.test(selected))?.[1] : undefined;
  const open = pre.findings.filter((f) => f.severity !== 'pass').slice(0, 6);
  return (
    <aside className="bib-card" aria-label="書目卡">
      <p className="bib-card-eyebrow">書目卡</p>
      <div className="bib-card-book">
        <div className="bib-card-thumb"><FrontThumb book={book} height={150} /></div>
        <div className="bib-card-meta">
          <p className="bib-card-title">{fullTitle(project.content) || project.name}</p>
          {project.content.subtitle && <p className="bib-card-sub">{project.content.subtitle}</p>}
          <dl>
            <dt>ISBN</dt><dd className="num">{vol.isbn || '未填'}</dd>
            <dt>定價</dt><dd className="num">{vol.price || '未填'}{vol.currency ? ` ${vol.currency}` : ''}</dd>
            <dt>開本</dt><dd className="num">{vol.spec.trimWidth} × {vol.spec.trimHeight} mm</dd>
            {project.content.publisherZh && <><dt>出版</dt><dd>{project.content.publisherZh}</dd></>}
          </dl>
        </div>
      </div>
      <section className="bib-card-part">
        <h2 className="bib-card-h">{uses ? '這一欄印在' : '書目資料印在'}</h2>
        <ul className="bib-uses">
          {ALL_PLACES.map((p) => {
            const on = uses ? uses.some((u) => u.startsWith(p)) : true;
            return <li key={p} className={on ? 'is-on' : undefined}>{p}</li>;
          })}
        </ul>
      </section>
      <section className="bib-card-part">
        <h2 className="bib-card-h">還沒完成</h2>
        {open.length === 0 ? <p className="note">書目資料都齊了。</p> : (
          <ul className="bib-todo">
            {open.map((f) => (
              <li key={f.id}>
                <button type="button" className={`bib-todo-item is-${f.severity}`} onClick={() => f.field && onPick(f.field)} disabled={!f.field}>
                  <span className="bib-todo-dot" aria-hidden="true" />
                  <span>{f.title}</span>
                </button>
              </li>
            ))}
          </ul>
        )}
      </section>
    </aside>
  );
}
