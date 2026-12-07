import { useMemo, useState } from 'react';
import { renderLayout } from '../interior/styles';
import { flaps } from '../core/geometry';
import { chapterTitle } from '../core/interior';
import { checkContent, SEVERITY_ORDER, summarizeFindings, type Finding } from '../core/preflight';
import { bookOf, volumeName } from '../core/project';
import type { Project } from '../core/types';
import { checkInterior, glyphFindings, withGlyphs, type InteriorFinding } from '../interior/check';
import { proofread } from '../interior/proof';
import { volumeChapters } from '../interior/useTypeset';
import { typesetSignature } from '../interior/signature';
import { fieldRoute, navigate, projectRoute, routeHref, type Route, type SectionId } from './route';
import { sectionOf } from './Sections';
import { ProjectHeader } from './Shell';
import { Icon } from './fields';
import { useEditor } from './store';
import { useTypesetChecks, useTypesetPages } from './usePreflight';
import { fontFaces, useFontCssLoaded } from './fontCss';
import type { TypesetCheck } from '../core/storage';
import { useCoverLayout } from './CoverLayoutProbe';

/**
 * 品質檢查中心。等級：需修正（擋輸出）、提醒（建議處理）、建議（校對等可疑處，不擋輸出）、未執行（正文還沒排版，或封面版面還在背景量測）。
 * 這裡只彙整現有的檢查，不另立規則：封面資料檢查同 core/preflight，正文同 interior/check，校對同 interior/proof。
 */
export type QualityLevel = 'error' | 'warning' | 'suggestion' | 'not-run' | 'pass';
export const LEVEL_LABEL: Record<QualityLevel, string> = { error: '需修正', warning: '提醒', suggestion: '建議', 'not-run': '未執行', pass: '通過' };

export interface QualityArea {
  id: string;
  name: string;
  volume: number;
  level: QualityLevel;
  errors: number;
  warnings: number;
  suggestions: number;
  summary: string;
  route: Route;
  /** 結果來自上次排版，之後稿件或版式改過 */
  stale?: boolean;
  /** 待處理的個別項目（封面與正文稿件檢查才有）；field 可跳到對應欄位 */
  items?: { id: string; severity: string; title: string; detail: string; field?: string }[];
}

export function levelOf(errors: number, warnings: number, suggestions = 0): QualityLevel {
  return errors ? 'error' : warnings ? 'warning' : suggestions ? 'suggestion' : 'pass';
}

const countText = (a: { errors: number; warnings: number; suggestions: number }) =>
  [a.errors && `${a.errors} 項需修正`, a.warnings && `${a.warnings} 項提醒`, a.suggestions && `${a.suggestions} 處建議`].filter(Boolean).join('，') || '沒有待處理的項目';

/** 彙整每冊的封面、正文與校對檢查結果。 */
export function qualityAreas(project: Project, typeset: Record<string, number>, checks: Record<string, TypesetCheck> = {}, fonts: Iterable<FontFace> = [], layout: Record<number, Finding[] | undefined> = {}): QualityArea[] {
  const interior = project.interior ?? null;
  const out: QualityArea[] = [];
  project.volumes.forEach((_, i) => {
    const cover = summarizeFindings(checkContent(project, 'print', i, typeset));
    const coverItems = checkContent(project, 'print', i, typeset).filter((x) => x.severity !== 'pass');
    out.push({ id: `cover-${i}`, name: '封面資料', volume: i, level: levelOf(cover.errors, cover.warnings), errors: cover.errors, warnings: cover.warnings, suggestions: 0, summary: countText({ ...cover, suggestions: 0 }), route: projectRoute(project.id, 'check', 'cover'), items: coverItems });
    const lf = layout[i];
    if (lf) {
      const ls = summarizeFindings(lf);
      out.push({ id: `cover-layout-${i}`, name: '封面版面', volume: i, level: levelOf(ls.errors, ls.warnings), errors: ls.errors, warnings: ls.warnings, suggestions: 0, summary: `文字溢出、安全區與缺字：${countText({ ...ls, suggestions: 0 })}`, route: projectRoute(project.id, 'check', 'cover'), items: lf.filter((x) => x.severity !== 'pass') });
    } else
      out.push({ id: `cover-layout-${i}`, name: '封面版面', volume: i, level: 'not-run', errors: 0, warnings: 0, suggestions: 0, summary: '正在量測文字是否排得下、有沒有超出出血…', route: projectRoute(project.id, 'check', 'cover') });
    if (!interior || interior.chapters.length === 0) {
      out.push({ id: `interior-${i}`, name: '正文', volume: i, level: 'not-run', errors: 0, warnings: 0, suggestions: 0, summary: '還沒有稿件', route: projectRoute(project.id, 'manuscript', 'text') });
      return;
    }
    const chapters = volumeChapters(interior, i);
    const spec = bookOf(project, i).block;
    const f = withGlyphs(checkInterior({ chapters, allChapters: interior.chapters, images: interior.images, layout: renderLayout(interior), size: { width: spec.trimWidth, height: spec.trimHeight }, result: null, overlays: interior.overlays, edition: interior.edition?.mode, printSpec: interior.printImages }), glyphFindings(chapters, interior.layout, fonts));
    const ie = f.filter((x) => x.severity === 'error').length;
    const iw = f.filter((x) => x.severity === 'warning').length;
    out.push({ id: `interior-${i}`, name: '正文稿件與圖片', volume: i, level: levelOf(ie, iw), errors: ie, warnings: iw, suggestions: 0, summary: countText({ errors: ie, warnings: iw, suggestions: 0 }), route: projectRoute(project.id, 'check', 'interior'), items: f.filter((x) => x.severity !== 'pass').map((x) => ({ id: x.id, severity: x.severity, title: x.title, detail: x.detail })) });
    const pages = typeset[project.volumes[i]!.id];
    const pc = checks[project.volumes[i]!.id];
    if (pc) {
      const when = new Date(pc.at).toLocaleString('zh-Hant', { month: 'numeric', day: 'numeric', hour: '2-digit', minute: '2-digit' });
      // 稿件或版式在排版後改過：結果照舊列出，但標明已過期並導去重新排版
      const stale = !!pc.sig && pc.sig !== typesetSignature(project, i);
      out.push({ id: `interior-pages-${i}`, name: '正文分頁', volume: i, level: levelOf(pc.errors, pc.warnings), errors: pc.errors, warnings: pc.warnings, suggestions: 0, stale, summary: `${when} 排版 ${pc.pages} 頁：${countText({ errors: pc.errors, warnings: pc.warnings, suggestions: 0 })}${stale ? '。稿件或版式在排版後改過，結果可能已過期，請重新排版' : ''}`, route: projectRoute(project.id, stale ? 'layout' : 'check', stale ? 'design' : 'interior') });
    } else
      out.push({ id: `interior-pages-${i}`, name: '正文分頁', volume: i, level: 'not-run', errors: 0, warnings: 0, suggestions: 0, summary: pages ? `上次排版 ${pages} 頁；溢出頁與連續空白頁在正文檢查分頁排版後列出` : '排版後才能檢查溢出頁與連續空白頁', route: projectRoute(project.id, 'check', 'interior') });
    const hits = proofread(chapters.map((c) => ({ id: c.id, md: c.md, title: chapterTitle(c.md) })), interior.layout.script).length;
    out.push({ id: `proof-${i}`, name: '校對', volume: i, level: levelOf(0, 0, hits), errors: 0, warnings: 0, suggestions: hits, summary: hits ? `${hits} 處可疑（簡繁、異體、成對標點、誤疊字），不擋輸出` : '沒有發現可疑之處', route: projectRoute(project.id, 'check', 'interior') });
  });
  return out;
}

export function useQuality(project: Project) {
  const typeset = useTypesetPages(project.id);
  const checks = useTypesetChecks(project.id);
  const fontsReady = useFontCssLoaded();
  const { results, probe } = useCoverLayout(project);
  const quality = useMemo(() => {
    // 書稿改過、還沒重新量測的分冊沿用上次結果，避免數字一直跳；第一次量完前顯示「量測中」
    const layout = Object.fromEntries(Object.entries(results).map(([i, r]) => [i, r.findings]));
    const areas = qualityAreas(project, typeset, checks, fontFaces(fontsReady), layout);
    const sum = (k: 'errors' | 'warnings' | 'suggestions') => areas.reduce((n, a) => n + a[k], 0);
    return { areas, errors: sum('errors'), warnings: sum('warnings'), suggestions: sum('suggestions'), notRun: areas.filter((a) => a.level === 'not-run').length };
  }, [project, typeset, checks, fontsReady, results]);
  return { ...quality, probe, layout: results };
}

const ACTION_LABEL = (a: QualityArea) => (a.level === 'not-run' ? '去執行' : a.stale ? '重新排版' : '查看');
const LEVEL_RANK: Record<QualityLevel, number> = { error: 0, warning: 1, suggestion: 2, 'not-run': 3, pass: 4 };

/** 品質檢查清單裡的一列：有個別問題的檢查拆成一列一題，沒有的（通過、未執行、分頁、校對）整項一列。 */
interface QualityEntry {
  key: string;
  group: 'cover' | 'interior';
  level: QualityLevel;
  title: string;
  detail: string;
  area: QualityArea;
  field?: string;
}

function qualityEntries(areas: QualityArea[]): QualityEntry[] {
  const out: QualityEntry[] = [];
  for (const a of areas) {
    const group = a.id.startsWith('cover') ? 'cover' : 'interior';
    if (a.items?.length) {
      for (const it of a.items) out.push({ key: `${a.id}:${it.id}`, group, level: it.severity === 'error' ? 'error' : it.severity === 'warning' ? 'warning' : 'suggestion', title: it.title, detail: it.detail, area: a, field: it.field });
    } else out.push({ key: a.id, group, level: a.level, title: a.name, detail: a.summary, area: a });
  }
  return out;
}

const GROUP_LABEL = { cover: '封面', interior: '正文' } as const;

/** 品質檢查總覽：左邊統計（可篩選）與依封面、正文分組的問題清單，右邊是選中那一題的說明與處理方式。 */
export function QualityCenter({ project }: { project: Project }) {
  const q = useQuality(project);
  const select = useEditor((s) => s.select);
  const multi = project.volumes.length > 1;
  const [filter, setFilter] = useState<QualityLevel | 'all'>('all');
  const [volumeFilter, setVolumeFilter] = useState('all');
  const [picked, setPicked] = useState<string | null>(null);
  const entries = useMemo(() => qualityEntries(q.areas), [q.areas]);
  const inVolume = entries.filter((e) => volumeFilter === 'all' || e.area.volume === Number(volumeFilter));
  const shown = inVolume.filter((e) => filter === 'all' || e.level === filter);
  const ordered = (['cover', 'interior'] as const).flatMap((g) => shown.filter((e) => e.group === g).sort((x, y) => LEVEL_RANK[x.level] - LEVEL_RANK[y.level]));
  const current = ordered.find((e) => e.key === picked) ?? ordered[0];
  const at = current ? ordered.indexOf(current) : -1;
  const goField = (volume: number, field: string) => {
    useEditor.getState().setVolume(volume);
    select(field);
    const book = bookOf(project, volume);
    const target = field.startsWith('set.') ? 'set' : sectionOf(field, flaps(book.spec).back > 0);
    navigate(fieldRoute(project.id, target as SectionId | 'set'));
  };
  const count = (level: QualityLevel) => inVolume.filter((e) => e.level === level).length;
  const totals: QualityLevel[] = ['error', 'warning', 'suggestion', 'pass'];
  const step = (d: number) => { const e = ordered[at + d]; if (e) setPicked(e.key); };
  const viewIn = current && (current.group === 'cover'
    ? { href: routeHref(projectRoute(project.id, 'cover', 'cover')), label: '在封面設計中查看' }
    : { href: routeHref(projectRoute(project.id, 'layout', 'design')), label: '在正文排版中查看' });
  return (
    <div className="setpage quality-bench">
      <ProjectHeader project={project} title="品質檢查" />
      <main className="q-split">
        <section className="q-list-col" aria-label="檢查項目">
          <header className="q-list-head">
            <h1>品質檢查</h1>
            <span className="q-live muted">即時檢查{q.notRun ? ` · ${q.notRun} 項未執行` : ''}</span>
          </header>
          <ul className="q-totals" aria-label="檢查結果統計（按一下只看這一級）">
            {totals.map((level) => (
              <li key={level} className={`q-total q-${level}`}>
                <button type="button" className="q-total-btn" aria-pressed={filter === level} onClick={() => setFilter(filter === level ? 'all' : level)}>
                  <span className="q-total-n num">{count(level)}</span>
                  <span className="q-total-label"><span className="q-dot" aria-hidden="true" />{LEVEL_LABEL[level]}</span>
                </button>
              </li>
            ))}
          </ul>
          {(multi || filter !== 'all') && (
            <div className="quality-filters">
              {multi && <label>分冊 <select className="input" value={volumeFilter} onChange={(e) => setVolumeFilter(e.target.value)}><option value="all">全部分冊</option>{project.volumes.map((v, i) => <option key={v.id} value={i}>{volumeName(project, i)}</option>)}</select></label>}
              {filter !== 'all' && <button type="button" className="link-btn" onClick={() => setFilter('all')}>顯示全部（目前只看{LEVEL_LABEL[filter]}）</button>}
            </div>
          )}
          {ordered.length === 0 && <p className="note q-empty">{filter === 'all' ? '沒有可顯示的檢查項目。' : `沒有「${LEVEL_LABEL[filter]}」的項目。`}</p>}
          {(['cover', 'interior'] as const).map((g) => {
            const list = ordered.filter((e) => e.group === g);
            if (!list.length) return null;
            return (
              <div key={g} className="q-group">
                <h2 className="q-group-title">{GROUP_LABEL[g]}</h2>
                <ul className="q-list">
                  {list.map((e) => (
                    <li key={e.key}>
                      <button type="button" className={`q-row is-${e.level}`} aria-current={current?.key === e.key ? 'true' : undefined} onClick={() => setPicked(e.key)}>
                        <span className="q-dot" aria-label={LEVEL_LABEL[e.level]} />
                        <span className="q-row-text">
                          <span className="q-row-title">{multi ? `${volumeName(project, e.area.volume)}・` : ''}{e.title}{e.area.stale && <span className="q-stale">已過期</span>}</span>
                          <span className="q-row-sub">{e.detail}</span>
                        </span>
                      </button>
                    </li>
                  ))}
                </ul>
              </div>
            );
          })}
          <p className="note q-foot">一般 PDF 由瀏覽器以 RGB 輸出；封面另有 ICC CMYK 點陣 PDF/X-1a 結構輸出。此處的檢查不等同 PDF/X 合規預檢，請依印廠要求使用專業工具驗證。</p>
        </section>
        <section className="q-detail" aria-label="檢查詳情" aria-live="polite">
          {current ? (
            <>
              <div className="q-detail-bar">
                <p className={`q-detail-meta is-${current.level}`}>
                  <span className="q-dot" aria-hidden="true" /><span className="q-detail-level">{LEVEL_LABEL[current.level]}</span>
                  <span className="muted">{multi ? `${volumeName(project, current.area.volume)} · ` : ''}{GROUP_LABEL[current.group]} · {current.area.name}</span>
                </p>
                <div className="q-pager">
                  <span className="num muted">{at + 1} / {ordered.length}</span>
                  <button type="button" className="icon-btn" aria-label="上一項" disabled={at <= 0} onClick={() => step(-1)}><Icon name="up" /></button>
                  <button type="button" className="icon-btn" aria-label="下一項" disabled={at >= ordered.length - 1} onClick={() => step(1)}><Icon name="down" /></button>
                </div>
              </div>
              <h2 className="q-detail-title">{current.title}</h2>
              <p className="q-detail-summary">{current.detail}</p>
              {current.key !== current.area.id && <p className="note">{current.area.name}：{current.area.summary}</p>}
              <div className="btn-row q-detail-actions">
                {current.field
                  ? <button type="button" className="btn btn-primary" onClick={() => goField(current.area.volume, current.field!)}>前往修改</button>
                  : <a className="btn btn-primary" href={routeHref(current.area.route)} onClick={() => useEditor.getState().setVolume(current.area.volume)}>{ACTION_LABEL(current.area)}</a>}
                {viewIn && <a className="btn btn-outline" href={viewIn.href} onClick={() => useEditor.getState().setVolume(current.area.volume)}>{viewIn.label}</a>}
                <a className="btn btn-quiet" href={routeHref(projectRoute(project.id, 'check', current.group === 'cover' ? 'cover' : 'interior'))} onClick={() => useEditor.getState().setVolume(current.area.volume)}>{GROUP_LABEL[current.group]}完整檢查清單</a>
              </div>
            </>
          ) : <p className="note">沒有可顯示的檢查項目。</p>}
          <section className="q-areas" aria-labelledby="q-areas-title">
            <h2 id="q-areas-title" className="q-areas-title">各項檢查一覽</h2>
            <ul className="q-areas-list">
              {q.areas.filter((a) => volumeFilter === 'all' || a.volume === Number(volumeFilter)).map((a) => {
                const first = entries.find((e) => e.area.id === a.id);
                return (
                  <li key={a.id}>
                    <button type="button" className={`q-area is-${a.level}`} aria-current={current?.area.id === a.id ? 'true' : undefined}
                      onClick={() => { if (first) { setFilter('all'); setPicked(first.key); } }}>
                      <span className="q-dot" aria-hidden="true" />
                      <span className="q-area-name">{multi ? `${volumeName(project, a.volume)}・` : ''}{a.name}</span>
                      <span className="q-area-state">{LEVEL_LABEL[a.level]}</span>
                      <span className="q-area-sum">{a.summary}</span>
                    </button>
                  </li>
                );
              })}
            </ul>
          </section>
        </section>
        {q.probe}
      </main>
    </div>
  );
}

const SEVERITY_LABEL = { error: '需修正', warning: '提醒', pass: '通過' } as const;

/** 封面的資料檢查（不需要畫布）；版面量測仍在封面設計右側。 */
export function CoverCheck({ project }: { project: Project }) {
  const select = useEditor((s) => s.select);
  const outputMode = useEditor((s) => s.outputMode);
  const typeset = useTypesetPages(project.id);
  const { results: layout, probe } = useCoverLayout(project);
  const volumes = useMemo(
    () => project.volumes.map((_, i) => [...checkContent(project, outputMode, i, typeset), ...(layout[i]?.findings ?? [])].sort((a, b) => SEVERITY_ORDER[a.severity] - SEVERITY_ORDER[b.severity])),
    [project, outputMode, typeset, layout],
  );
  const multi = project.volumes.length > 1;
  const pick = (volume: number, f: Finding) => {
    if (!f.field) return;
    useEditor.getState().setVolume(volume);
    select(f.field);
    const book = bookOf(project, volume);
    const target = f.field.startsWith('set.') ? 'set' : sectionOf(f.field, flaps(book.spec).back > 0);
    navigate(fieldRoute(project.id, target as SectionId | 'set'));
  };
  return (
    <div className="setpage">
      <ProjectHeader project={project} title="品質檢查" />
      <main className="set-main quality">
        <header className="set-head">
          <a className="lo-back" href={routeHref(projectRoute(project.id, 'check', 'overview'))}><Icon name="back" /> 品質檢查總覽</a>
          <h1>封面完整檢查</h1>
          <p className="note">書名、ISBN、條碼、定價、書脊寬度與圖片解析度等資料檢查，以及文字是否排得下、有沒有超出安全區、有沒有缺字的版面量測（與<a href={routeHref(projectRoute(project.id, 'cover', 'cover'))}>封面設計</a>右側的印前檢查相同）。點項目名稱可跳到對應欄位。</p>
        </header>
        {volumes.map((findings, i) => {
          const open = findings.filter((f) => f.severity !== 'pass');
          const passed = findings.filter((f) => f.severity === 'pass');
          return (
            <section key={project.volumes[i]!.id} className="deliver-group" aria-labelledby={`qc-${i}`}>
              <h2 id={`qc-${i}`} className="group-title">{multi ? volumeName(project, i) : '本書'}<span className="muted num">{'　'}{open.length ? `${open.length} 項待處理` : '沒有待處理的項目'}{layout[i] ? '' : '（版面量測中）'}</span></h2>
              <ul className="check-list">
                {open.map((f) => <CoverItem key={f.id} f={f} onPick={() => pick(i, f)} />)}
              </ul>
              {passed.length > 0 && (
                <details className="check-passed">
                  <summary>已通過 <span className="num">{passed.length}</span> 項</summary>
                  <ul className="check-list">{passed.map((f) => <CoverItem key={f.id} f={f} onPick={() => pick(i, f)} />)}</ul>
                </details>
              )}
            </section>
          );
        })}
        {probe}
      </main>
    </div>
  );
}

function CoverItem({ f, onPick }: { f: Finding | InteriorFinding; onPick: () => void }) {
  return (
    <li className={`check check-${f.severity}`}>
      <span className="check-badge">{SEVERITY_LABEL[f.severity]}</span>
      <div className="check-body">
        {'field' in f && f.field ? <button type="button" className="check-title link-btn" onClick={onPick}>{f.title}</button> : <p className="check-title">{f.title}</p>}
        <p className="check-detail">{f.detail}</p>
      </div>
    </li>
  );
}
