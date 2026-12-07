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
import { ProjectHeader, WorkspaceTabs } from './Shell';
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

const CHECK_LABEL = { overview: '總覽', interior: '正文', cover: '封面' } as const;

export function CheckTabs({ project, current }: { project: Project; current: keyof typeof CHECK_LABEL }) {
  return (
    <WorkspaceTabs label="品質檢查分頁" items={(Object.keys(CHECK_LABEL) as (keyof typeof CHECK_LABEL)[]).map((panel) => ({
      href: routeHref(projectRoute(project.id, 'check', panel)),
      label: CHECK_LABEL[panel],
      current: current === panel,
    }))} />
  );
}

function LevelBadge({ level }: { level: QualityLevel }) {
  return <span className={`check-badge q-${level}`}>{LEVEL_LABEL[level]}</span>;
}

const ACTION_LABEL = (a: QualityArea) => (a.level === 'not-run' ? '去執行' : a.stale ? '重新排版' : '查看');
const LEVEL_RANK: Record<QualityLevel, number> = { error: 0, warning: 1, suggestion: 2, 'not-run': 3, pass: 4 };

/** 品質檢查總覽：左邊是檢查項目清單，右邊是選中項目的詳情、待處理的個別項目與處理入口。 */
export function QualityCenter({ project }: { project: Project }) {
  const q = useQuality(project);
  const select = useEditor((s) => s.select);
  const multi = project.volumes.length > 1;
  const [filter, setFilter] = useState<QualityLevel | 'all'>('all');
  const [volumeFilter, setVolumeFilter] = useState('all');
  const [picked, setPicked] = useState<string | null>(null);
  const shown = q.areas.filter((a) => (filter === 'all' || a.level === filter) && (volumeFilter === 'all' || a.volume === Number(volumeFilter)));
  // 沒選過就先看最需要處理的一項
  const first = [...shown].sort((x, y) => LEVEL_RANK[x.level] - LEVEL_RANK[y.level])[0];
  const current = shown.find((a) => a.id === picked) ?? first;
  const goField = (volume: number, field: string) => {
    useEditor.getState().setVolume(volume);
    select(field);
    const book = bookOf(project, volume);
    const target = field.startsWith('set.') ? 'set' : sectionOf(field, flaps(book.spec).back > 0);
    navigate(fieldRoute(project.id, target as SectionId | 'set'));
  };
  const totals: [QualityLevel, number][] = [['error', q.errors], ['warning', q.warnings], ['suggestion', q.suggestions], ['not-run', q.notRun]];
  return (
    <div className="setpage quality-bench">
      <ProjectHeader project={project} title="品質檢查" />
      <main className="q-split">
        <section className="q-list-col" aria-label="檢查項目">
          <header className="q-list-head">
            <h1>品質檢查</h1>
            <CheckTabs project={project} current="overview" />
          </header>
          <ul className="q-totals" aria-label="檢查結果統計">
            {totals.map(([level, n]) => (
              <li key={level} className={`q-total q-${level}`}>
                <button type="button" className="q-total-btn" aria-pressed={filter === level} onClick={() => setFilter(filter === level ? 'all' : level)}>
                  <span className="num">{n}</span>{LEVEL_LABEL[level]}
                </button>
              </li>
            ))}
          </ul>
          <div className="quality-filters">
            <label>檢查等級 <select className="input" value={filter} onChange={(e) => setFilter(e.target.value as typeof filter)}><option value="all">全部</option>{(Object.keys(LEVEL_LABEL) as QualityLevel[]).map((level) => <option key={level} value={level}>{LEVEL_LABEL[level]}</option>)}</select></label>
            {multi && <label>分冊 <select className="input" value={volumeFilter} onChange={(e) => setVolumeFilter(e.target.value)}><option value="all">全部分冊</option>{project.volumes.map((v, i) => <option key={v.id} value={i}>{volumeName(project, i)}</option>)}</select></label>}
            <span className="note num" role="status">{shown.length} / {q.areas.length} 項</span>
          </div>
          {shown.length === 0 && <p className="note">目前沒有符合篩選條件的檢查項目。</p>}
          <ul className="q-list">
            {shown.map((a) => (
              <li key={a.id}>
                <button type="button" className={`q-row is-${a.level}`} aria-current={current?.id === a.id ? 'true' : undefined} onClick={() => setPicked(a.id)}>
                  <LevelBadge level={a.level} />
                  <span className="q-row-text">
                    <span className="q-row-title">{multi ? `${volumeName(project, a.volume)}・` : ''}{a.name}{a.stale && <span className="q-stale">已過期</span>}</span>
                    <span className="note">{a.summary}</span>
                  </span>
                </button>
              </li>
            ))}
          </ul>
          <p className="note q-foot">一般 PDF 由瀏覽器以 RGB 輸出；封面另有 ICC CMYK 點陣 PDF/X-1a 結構輸出。此處的檢查不等同 PDF/X 合規預檢，請依印廠要求使用專業工具驗證。</p>
        </section>
        <section className="q-detail" aria-label="檢查詳情" aria-live="polite">
          {current ? (
            <>
              <p className="q-detail-meta"><LevelBadge level={current.level} />{multi && <span className="muted">{volumeName(project, current.volume)}</span>}</p>
              <h2 className="q-detail-title">{current.name}</h2>
              <p className="q-detail-summary">{current.summary}</p>
              {current.items && current.items.length > 0 && (
                <ul className="q-items">
                  {current.items.map((f) => (
                    <li key={f.id} className={`q-item is-${f.severity}`}>
                      <span className="q-item-dot" aria-hidden="true" />
                      <div>
                        {f.field ? <button type="button" className="q-item-title link-btn" onClick={() => goField(current.volume, f.field!)}>{f.title}</button> : <p className="q-item-title">{f.title}</p>}
                        <p className="note">{f.detail}</p>
                      </div>
                    </li>
                  ))}
                </ul>
              )}
              <div className="btn-row q-detail-actions">
                <a className="btn btn-primary" href={routeHref(current.route)} onClick={() => useEditor.getState().setVolume(current.volume)}>{ACTION_LABEL(current)}</a>
              </div>
            </>
          ) : <p className="note">沒有可顯示的檢查項目。</p>}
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
          <h1>封面檢查</h1>
          <p className="note">書名、ISBN、條碼、定價、書脊寬度與圖片解析度等資料檢查，以及文字是否排得下、有沒有超出安全區、有沒有缺字的版面量測（與<a href={routeHref(projectRoute(project.id, 'cover', 'cover'))}>封面設計</a>右側的印前檢查相同）。點項目名稱可跳到對應欄位。</p>
        </header>
        <CheckTabs project={project} current="cover" />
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
