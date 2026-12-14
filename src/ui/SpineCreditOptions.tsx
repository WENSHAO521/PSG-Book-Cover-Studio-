import { useMemo } from 'react';
import { bookLanguageOf, creditLang } from '../core/project';
import { creditLines, displayName, spineShowsAll, type SpineCreditSettings } from '../core/contributors';
import type { Book, Project } from '../core/types';
import { spineInputOfBook } from '../cover/engine/spineInput';
import { computeSpineLayout } from '../cover/engine/spineLayout';
import { Field } from './fields';
import { projectRoute, routeHref } from './route';
import { useEditor } from './store';

const ARRANGEMENTS: [NonNullable<SpineCreditSettings['arrangement']>, string][] = [
  ['auto', '自動（依書脊寬度）'],
  ['single', '單列直排'],
  ['stack', '上下單列直排'],
  ['columns', '左右並列直排'],
  ['stackH', '上下橫排（姓名橫寫、上下堆疊）'],
  ['matrix', '多列矩陣'],
];
const ARR_NAME: Record<string, string> = Object.fromEntries(ARRANGEMENTS.map(([k, v]) => [k, v.replace(/（.*）$/, '')]));

type Abbrev = 'full' | NonNullable<SpineCreditSettings['abbreviate']>['mode'];

/** 數值欄：空白＝自動。 */
function Num({ label, value, onChange, step = 0.1, min, max, unit }: { label: string; value: number | undefined; onChange: (v: number | undefined) => void; step?: number; min: number; max: number; unit: string }) {
  return (
    <label>
      {label}
      <span className="input-unit">
        <input className="input input-sm num" type="number" inputMode="decimal" step={step} min={min} max={max} placeholder="自動" value={value ?? ''}
          onChange={(e) => {
            const v = e.target.value === '' ? undefined : Number(e.target.value);
            onChange(v === undefined || !Number.isFinite(v) ? undefined : Math.min(max, Math.max(min, v)));
          }} />
        <span className="muted">{unit}</span>
      </span>
    </label>
  );
}

/**
 * 書脊責任者署名設定（所有母版共用）。貢獻者本身只在「作者與貢獻者」編輯，這裡只決定書脊怎麼排：
 * 範圍、排列方式、責任方式共用或各自、簡略署名；進階設定收在下方。即時顯示目前書脊的排法與提示。
 */
export function SpineCreditOptions({ project, book }: { project: Project; book: Book }) {
  const edit = useEditor((s) => s.edit);
  const c = project.content;
  const s: SpineCreditSettings = c.credits?.spine ?? {};
  const set = (patch: Partial<SpineCreditSettings>) => edit('content.credits.spine', (p) => {
    const next: SpineCreditSettings = { ...(p.content.credits?.spine ?? {}), ...patch };
    for (const k of Object.keys(next) as (keyof SpineCreditSettings)[]) if (next[k] === undefined) delete next[k];
    const credits = { ...(p.content.credits ?? {}) };
    if (Object.keys(next).length) credits.spine = next;
    else delete credits.spine;
    p.content.credits = Object.keys(credits).length ? credits : undefined;
  });
  const lang = creditLang(c, bookLanguageOf(project), 'spine');
  const lines = creditLines(c.contributors, { placement: 'spine', lang, settings: c.credits });
  const people = [...new Set(lines.flatMap((l) => l.contributorIds))].flatMap((id) => {
    const who = c.contributors.find((x) => x.id === id);
    return who ? [{ id, name: displayName(who, lang) }] : [];
  });
  const L = useMemo(() => computeSpineLayout(spineInputOfBook(book)), [book]);
  const abbrev: Abbrev = s.abbreviate?.mode ?? 'full';
  const setAbbrev = (m: Abbrev) => set({ abbreviate: m === 'full' ? undefined : { mode: m, ...(m === 'selected' ? { ids: s.abbreviate?.ids ?? people.slice(0, 1).map((p) => p.id) } : {}), ...(m === 'custom' ? { text: s.abbreviate?.text ?? '' } : {}) } });
  const shared = (s.roleMode ?? 'shared') === 'shared';
  const C = L.credits;
  return (
    <div className="spine-credits" data-field-wrap="spineCredits">
      <Field name="spineCreditScope" label="書脊署名" hint={spineShowsAll(c.credits) ? '印出全部書脊署名組，例如「王亞南 著」與「宋成文 整理」。' : '只印主要署名組（舊版書稿的排法）。'}>
        {(id) => (
          <select id={id} className="input" value={spineShowsAll(c.credits) ? 'all' : 'primary'} onChange={(e) => set({ scope: e.target.value === 'primary' ? 'primary' : 'all' })}>
            <option value="all">全部署名（著、整理、導讀……）</option>
            <option value="primary">只印主要署名</option>
          </select>
        )}
      </Field>
      <Field name="spineCreditArrangement" label="多人排列" hint="上下橫排：姓名橫寫、一人一行，兩字名撐開與三字名同寬。">
        {(id) => (
          <select id={id} className="input" value={s.arrangement ?? 'auto'} onChange={(e) => set({ arrangement: e.target.value === 'auto' ? undefined : (e.target.value as SpineCreditSettings['arrangement']) })}>
            {ARRANGEMENTS.map(([k, v]) => <option key={k} value={k}>{v}</option>)}
          </select>
        )}
      </Field>
      <div className="ctb-grid">
        <label>責任方式
          <select className="input input-sm" value={s.roleMode ?? 'shared'} onChange={(e) => set({ roleMode: e.target.value === 'shared' ? undefined : (e.target.value as SpineCreditSettings['roleMode']) })}>
            <option value="shared">同組共用（置中於整組姓名）</option>
            <option value="each">每人各自標示</option>
            <option value="hidden">不印責任方式</option>
          </select>
        </label>
        {shared && (
          <label>責任方式位置
            <select className="input input-sm" value={s.rolePos ?? 'below'} onChange={(e) => set({ rolePos: e.target.value === 'below' ? undefined : (e.target.value as SpineCreditSettings['rolePos']) })}>
              <option value="below">姓名下方（之後）</option>
              <option value="above">姓名上方（之前）</option>
            </select>
          </label>
        )}
        <label>簡略署名
          <select className="input input-sm" value={abbrev} onChange={(e) => setAbbrev(e.target.value as Abbrev)}>
            <option value="full">完整署名（預設）</option>
            <option value="first">第一位＋等（等著、等編）</option>
            <option value="selected">只印指定的人＋等</option>
            <option value="primary">只印主要署名組</option>
            <option value="namesOnly">只印姓名</option>
            <option value="custom">自訂書脊署名文字</option>
          </select>
        </label>
        <label className="toggle">
          <input type="checkbox" checked={!!s.allowAutoAbbrev} onChange={(e) => set({ allowAutoAbbrev: e.target.checked || undefined })} />
          放不下時允許自動改為「第一位 等」
        </label>
      </div>
      {abbrev === 'selected' && (
        <fieldset className="ctb-places">
          <legend>書脊保留的貢獻者（其餘以「等」表示，資料不會刪除）</legend>
          {people.map((p) => (
            <label key={p.id} className="toggle">
              <input type="checkbox" checked={!!s.abbreviate?.ids?.includes(p.id)} onChange={(e) => {
                const ids = e.target.checked ? [...(s.abbreviate?.ids ?? []), p.id] : (s.abbreviate?.ids ?? []).filter((x) => x !== p.id);
                set({ abbreviate: { mode: 'selected', ids } });
              }} />
              {p.name}
            </label>
          ))}
        </fieldset>
      )}
      {abbrev === 'custom' && (
        <label className="ctb-custom">書脊署名文字（一行一組）
          <textarea className="input" rows={2} value={s.abbreviate?.text ?? ''} placeholder="王亞南 等著" onChange={(e) => set({ abbreviate: { mode: 'custom', text: e.target.value } })} />
        </label>
      )}
      <details className="ctb-settings-wrap">
        <summary>進階：順序、對齊、字級與間距</summary>
        <div className="ctb-grid">
          <label>左右並列順序
            <select className="input input-sm" value={s.order ?? 'rtl'} onChange={(e) => set({ order: e.target.value === 'ltr' ? 'ltr' : undefined })}>
              <option value="rtl">由右至左（直排傳統）</option>
              <option value="ltr">由左至右</option>
            </select>
          </label>
          <label>姓名對齊
            <select className="input input-sm" value={s.align ?? ''} onChange={(e) => set({ align: (e.target.value || undefined) as SpineCreditSettings['align'] })}>
              <option value="">自動</option>
              <option value="start">靠上／靠左</option>
              <option value="center">置中</option>
              <option value="end">靠下／靠右</option>
            </select>
          </label>
          <label>多組署名
            <select className="input input-sm" value={s.groupFlow ?? 'stack'} onChange={(e) => set({ groupFlow: e.target.value === 'side' ? 'side' : undefined })}>
              <option value="stack">上下接續</option>
              <option value="side">左右並列（放得下時）</option>
            </select>
          </label>
          <label className="toggle">
            <input type="checkbox" checked={s.justify ?? true} onChange={(e) => set({ justify: e.target.checked ? undefined : false })} />
            字數不同的姓名撐成等長
          </label>
          <Num label="矩陣每層列數" value={s.matrixCols} step={1} min={1} max={8} unit="列" onChange={(v) => set({ matrixCols: v === undefined ? undefined : Math.round(v) })} />
          <Num label="姓名字級比例" value={s.nameScale === undefined ? undefined : Math.round(s.nameScale * 100)} step={5} min={50} max={200} unit="%" onChange={(v) => set({ nameScale: v === undefined ? undefined : v / 100 })} />
          <Num label="責任方式字級比例" value={s.roleScale === undefined ? undefined : Math.round(s.roleScale * 100)} step={5} min={50} max={200} unit="%" onChange={(v) => set({ roleScale: v === undefined ? undefined : v / 100 })} />
          <Num label="固定字級" value={s.fixedPt} step={0.5} min={4} max={72} unit="pt" onChange={(v) => set({ fixedPt: v })} />
          <Num label="最小字級" value={s.minPt} step={0.5} min={4} max={24} unit="pt" onChange={(v) => set({ minPt: v })} />
          <Num label="姓名間距" value={s.nameGap} min={0} max={3} unit="字" onChange={(v) => set({ nameGap: v })} />
          <Num label="組間距" value={s.groupGap} min={0} max={4} unit="字" onChange={(v) => set({ groupGap: v })} />
          <Num label="責任方式間距" value={s.roleGap} min={0} max={3} unit="字" onChange={(v) => set({ roleGap: v })} />
          <Num label="列間距" value={s.colGap} min={0} max={4} unit="字" onChange={(v) => set({ colGap: v })} />
        </div>
        <p className="field-hint">字體、顏色與位置：在封面上點選書脊作者，用專業編輯調整；手動位置會保存，預覽與 PDF 相同。</p>
      </details>
      <div className="spine-credits-status" role="status" aria-live="polite">
        {C ? <p className="field-hint">目前排法：{ARR_NAME[C.arrangement]}，姓名 {C.pt.toFixed(1)} pt{C.abbreviated ? '，已簡略署名' : ''}。</p>
          : L.authors ? <p className="field-hint">目前排法：單組署名（{L.authors.rows.join('、')}{L.authors.role ? ' ' + L.authors.role : ''}）。</p> : null}
        {L.notes.filter((n) => /署名/.test(n)).map((n) => <p key={n} className="note">{n}</p>)}
        {L.creditSuggestion === 'abbreviate' && (
          <div className="note note-warn">
            <p>完整署名在這個書脊上放不下或字太小。系統不會自動省略作者。</p>
            <button type="button" className="btn btn-outline btn-sm" onClick={() => setAbbrev('first')}>改用「第一位 等」</button>
          </div>
        )}
      </div>
      <a className="btn btn-quiet btn-sm" href={routeHref(projectRoute(project.id, 'info', 'book'))}>在「書目」編輯作者與貢獻者</a>
    </div>
  );
}
