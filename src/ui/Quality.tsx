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
    out.push({ id: `cover-${i}`, name: '封面資料', volume: i, level: levelOf(cover.errors, cover.warnings), errors: cover.errors, warnings: cover.warnings, suggestions: 0, summary: countText({ ...cover, suggestions: 0 }), route: projectRoute(project.id, 'check', 'cover') });
    const lf = layout[i];
    if (lf) {
      const ls = summarizeFindings(lf);
      out.push({ id: `cover-layout-${i}`, name: '封面版面', volume: i, level: levelOf(ls.errors, ls.warnings), errors: ls.errors, warnings: ls.warnings, suggestions: 0, summary: `文字溢出、安全區與缺字：${countText({ ...ls, suggestions: 0 })}`, route: projectRoute(project.id, 'check', 'cover') });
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
    out.push({ id: `interior-${i}`, name: '正文稿件與圖片', volume: i, level: levelOf(ie, iw), errors: ie, warnings: iw, suggestions: 0, summary: countText({ errors: ie, warnings: iw, suggestions: 0 }), route: projectRoute(project.id, 'check', 'interior') });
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

export function QualityCenter({ project }: { project: Project }) {
  const q = useQuality(project);
  const multi = project.volumes.length > 1;
  const [filter, setFilter] = useState<QualityLevel | 'all'>('all');
  const [volumeFilter, setVolumeFilter] = useState('all');
  const shown = q.areas.filter((a) => (filter === 'all' || a.level === filter) && (volumeFilter === 'all' || a.volume === Number(volumeFilter)));
  return (
    <div className="setpage">
      <ProjectHeader project={project} title="品質檢查" />
      <main className="set-main quality">
        <header className="set-head">
          <h1>品質檢查</h1>
          <p className="note">封面、正文與校對的檢查結果集中在這裡。「需修正」會擋住輸出；「提醒」建議處理；「建議」是校對找到的可疑處，不擋輸出；「未執行」表示正文還沒排版，或封面版面還在量測。</p>
        </header>
        <CheckTabs project={project} current="overview" />
        <ul className="q-totals" aria-label="檢查結果統計">
          <li className="q-total q-error"><span className="num">{q.errors}</span>需修正</li>
          <li className="q-total q-warning"><span className="num">{q.warnings}</span>提醒</li>
          <li className="q-total q-suggestion"><span className="num">{q.suggestions}</span>建議</li>
          <li className="q-total q-not-run"><span className="num">{q.notRun}</span>未執行</li>
        </ul>
        <section className="deliver-group" aria-labelledby="q-areas">
          <h2 id="q-areas" className="group-title">檢查項目</h2>
          <div className="quality-filters">
            <label>檢查等級 <select className="input" value={filter} onChange={(e) => setFilter(e.target.value as typeof filter)}><option value="all">全部</option>{(Object.keys(LEVEL_LABEL) as QualityLevel[]).map((level) => <option key={level} value={level}>{LEVEL_LABEL[level]}</option>)}</select></label>
            {multi && <label>分冊 <select className="input" value={volumeFilter} onChange={(e) => setVolumeFilter(e.target.value)}><option value="all">全部分冊</option>{project.volumes.map((v, i) => <option key={v.id} value={i}>{volumeName(project, i)}</option>)}</select></label>}
            <span className="note num" role="status">{shown.length} / {q.areas.length} 項</span>
          </div>
          {shown.length === 0 && <p className="note">目前沒有符合篩選條件的檢查項目。</p>}
          <ul className="deliver-list">
            {shown.map((a) => (
              <li key={a.id} className="deliver-row q-row">
                <LevelBadge level={a.level} />
                <div>
                  <h3>{multi ? `${volumeName(project, a.volume)}・` : ''}{a.name}{a.stale && <span className="q-stale">已過期</span>}</h3>
                  <p className="note">{a.summary}</p>
                </div>
                <a className="btn btn-outline btn-sm" href={routeHref(a.route)} onClick={() => useEditor.getState().setVolume(a.volume)}>{a.level === 'not-run' ? '去執行' : a.stale ? '重新排版' : '查看'}</a>
              </li>
            ))}
          </ul>
        </section>
        <p className="note">一般 PDF 由瀏覽器以 RGB 輸出；封面另有 ICC CMYK 點陣 PDF/X-1a 結構輸出。此處的檢查不等同 PDF/X 合規預檢，請依印廠要求使用專業工具驗證。</p>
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
