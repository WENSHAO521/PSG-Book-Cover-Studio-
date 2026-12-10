import { useState } from 'react';
import { colophonTerms, REGION_IDS, regionName, RIGHTS_SCOPES } from '../core/colophonTerms';
import { displayName } from '../core/contributors';
import { PUBLICATION_LANGUAGES } from '../core/extras';
import { languageLabel, LANGUAGES, type LanguageTag } from '../core/languages';
import { colophonLang, uid } from '../core/project';
import {
  emptyOriginalWork, emptyRightsRecord, highRisk, PD_BASES, recordIssues, recordReady, RIGHTS_STATUSES, rightsConflicts,
  SCOPE_LABELS, type EditionEvent, type OriginalWork, type RightsRecord,
} from '../core/rights';
import type { CreativeCommons, Project } from '../core/types';
import { Icon, move } from './fields';
import { copyrightDefaults } from '../core/colophon';
import { applySmartRights, markManual, restoreSmartRecord, smartRightsProposals, smartRightsStrings, staleRightsRecords, type SmartField, type SmartProposal } from '../core/smartRights';
import { RightsMatrix } from './ColophonCompliance';
import { effectiveCopyrightYear } from '../core/publishingRules';
import {
  clearLegacyRights, disableLegacyRights, enableLegacyRights, legacyPdConflict, legacyRightsState, legacyRightsStrings, legacyWorkScopes, migrateLegacyRights, restoreLegacyRights,
} from '../core/legacyRights';
import { Group } from './Sections';
import { useEditor } from './store';
import '../styles/contributors.css';

/**
 * 版權頁的權利與語言設定（PSG Contributor & Rights 1.0）：
 * 版權頁語言與第二語言、出版類型、分範圍權利紀錄、原著與版本歷史。
 * 系統不依作者名單、逝世年份或出版者身份自動確認權利；公有領域必須人工填寫地區、依據並確認。
 */

const CC: CreativeCommons[] = ['BY', 'BY-SA', 'BY-ND', 'BY-NC', 'BY-NC-SA', 'BY-NC-ND'];
const MEDIA = [{ id: 'all', label: '紙本及電子版' }, { id: 'print', label: '僅紙本' }, { id: 'epub', label: '僅電子版（PDF／EPUB）' }] as const;
const GRANTS = [{ id: 'unspecified', label: '未指定' }, { id: 'non-exclusive', label: '非專有' }, { id: 'exclusive', label: '專有' }] as const;

const LANG_CHOICES = PUBLICATION_LANGUAGES;

function useColophonEdit() {
  const edit = useEditor((s) => s.edit);
  return edit;
}

/** 版權頁語言（第二語言、雙語排法、元數據語言）。出版類型與樣式在「出版類型與版權頁樣式」。 */
export function ColophonLanguageGroup({ project }: { project: Project }) {
  const edit = useColophonEdit();
  const col = project.content.colophon;
  const lang = colophonLang(project);
  return (
    <Group title="版權頁語言">
      <div className="field-pair">
        <label className="field">
          <span className="field-label">第二語言（雙語版權頁）</span>
          <select className="input" name="colophon.language2" value={col.language2 ?? ''} onChange={(e) => edit('content.colophon.language2', (p) => {
            const v = e.target.value as LanguageTag;
            if (v) p.content.colophon.language2 = v; else delete p.content.colophon.language2;
          })}>
            <option value="">不使用</option>
            {LANG_CHOICES.filter((l) => l.id !== lang).map((l) => <option key={l.id} value={l.id}>{l.label}</option>)}
          </select>
        </label>
        {col.language2 && (
          <label className="field">
            <span className="field-label">雙語排法</span>
            <select className="input" name="colophon.bilingual" value={col.bilingual ?? 'stack'} onChange={(e) => edit('content.colophon.bilingual', (p) => {
              p.content.colophon.bilingual = e.target.value as 'stack' | 'columns' | 'pages';
            })}>
              <option value="stack">上下排列</option><option value="columns">左右兩欄</option><option value="pages">分兩頁</option>
            </select>
          </label>
        )}
        <label className="field">
          <span className="field-label">書目元數據語言</span>
          <select className="input" name="colophon.metadataLanguage" value={col.metadataLanguage ?? ''} onChange={(e) => edit('content.colophon.metadataLanguage', (p) => {
            const v = e.target.value as LanguageTag;
            if (v) p.content.colophon.metadataLanguage = v; else delete p.content.colophon.metadataLanguage;
          })}>
            <option value="">跟隨書籍語言</option>
            {LANG_CHOICES.map((l) => <option key={l.id} value={l.id}>{l.label}</option>)}
          </select>
        </label>
      </div>
      {col.language2 && <p className="field-hint">第二語言只排自動產生的欄位與聲明；自訂聲明不會自動翻譯。上下排列放不下時，請改用「分兩頁」。{LANGUAGES[col.language2].support.colophon === 'experimental' ? `${languageLabel(col.language2)}的版權頁用語仍以英文補足，正式出版前請人工核對。` : ''}</p>}
    </Group>
  );
}

function RecordCard({ r, index, count, project, proposals, stale, onChange, onMove, onRemove }: {
  r: RightsRecord; index: number; count: number; project: Project; proposals: SmartProposal[]; stale?: string;
  onChange: (r: RightsRecord) => void; onMove: (to: number) => void; onRemove: () => void;
}) {
  const [open, setOpen] = useState(!r.confirmed);
  const lang = colophonLang(project);
  const terms = colophonTerms(lang);
  const st = smartRightsStrings();
  const issues = recordIssues(r);
  const set = <K extends keyof RightsRecord>(k: K, v: RightsRecord[K]) => {
    // 人工修改：該欄位不再自動同步；任何內容改動都要重新人工確認
    const next = { ...markManual(r, k), [k]: v };
    if (k !== 'confirmed') next.confirmed = false;
    if (next.scope !== 'typography' || next.medium !== 'print') delete next.includePdf;
    onChange(next);
  };
  const n = index + 1;
  const name = SCOPE_LABELS[r.scope] + (r.scopeNote.trim() ? `（${r.scopeNote.trim()}）` : '');
  const status = RIGHTS_STATUSES.find((s) => s.id === r.status)?.label ?? r.status;
  const done = r.confirmed && recordReady(r);
  // 待確認已寫在標題列，下方只列其他要補的資料
  const todo = issues.filter((i) => !i.endsWith('權利狀態待確認。'));
  const pd = r.status === 'public-domain';
  const showHolder = !pd && r.status !== 'not-applicable' && r.status !== 'cc0';
  const showYear = !pd && r.status !== 'not-applicable' && r.status !== 'pending';
  const isAuto = (f: SmartField) => r.auto?.fields.includes(f);
  const autoMark = (f: SmartField) => (isAuto(f) ? <span className="rr-auto">{st.auto}</span> : null);
  const publisher = project.content.colophon.rights.publisher.trim() || copyrightDefaults(project).publisher;
  const summary = [showHolder ? r.holder.trim() : '', showYear ? r.year.trim() : '', pd ? regionName(terms, r.jurisdiction) : ''].filter(Boolean).join(' · ');
  return (
    <li className="rr-card" data-record={r.id} data-auto={r.auto?.key}>
      <div className="rr-head">
        <button type="button" className="btn btn-quiet btn-sm rr-toggle ui-quiet-disclosure" aria-expanded={open} onClick={() => setOpen(!open)}>
          <Icon name="chevron" /> <span className="rr-label"><span className="ui-disclosure-title">{name}</span>{summary && <span className="rr-summary">{summary}</span>}</span>
        </button>
        {stale && <span className="rr-state is-warn rr-stale" title={stale}>可能已不適用</span>}
        <span className={'rr-state' + (done ? ' is-done' : highRisk(r) ? ' is-warn' : '')}>{done ? '已確認' : r.status === 'pending' ? '待確認' : status + '・未核對'}</span>
        <span className="rr-actions">
          <button type="button" className="btn btn-icon btn-quiet" aria-label={`權利紀錄 ${n} 上移`} title="上移" disabled={index === 0} onClick={() => onMove(index - 1)}><Icon name="up" /></button>
          <button type="button" className="btn btn-icon btn-quiet" aria-label={`權利紀錄 ${n} 下移`} title="下移" disabled={index === count - 1} onClick={() => onMove(index + 1)}><Icon name="down" /></button>
          <button type="button" className="btn btn-icon btn-quiet" aria-label={`刪除權利紀錄 ${n}`} title="刪除" onClick={onRemove}><Icon name="remove" /></button>
        </span>
      </div>
      {r.scope === 'typography' && r.medium === 'print' && r.status !== 'not-applicable' && <div className="rr-body">
        <label className="toggle"><input type="checkbox" checked={r.includePdf === true} onChange={e=>{set('includePdf',e.target.checked);setOpen(true);}}/><span>同一版式設計權利亦適用固定版式 PDF</span></label>
        <p className="field-hint">{r.includePdf ? '已選擇紙本及 PDF；須確認權利紀錄後才正式輸出。不延伸至 EPUB。' : '目前僅紙本。確認權利及版式一致後，方可勾選並重新確認。'}</p>
      </div>}
      {open && (
        <div className="rr-body">
          <div className="ctb-grid rr-grid">
            <label>權利範圍
              <select className="input input-sm" aria-label={`權利紀錄 ${n} 範圍`} value={r.scope} onChange={(e) => set('scope', e.target.value as RightsRecord['scope'])}>
                {RIGHTS_SCOPES.map((s) => <option key={s} value={s}>{SCOPE_LABELS[s]}</option>)}
              </select>
            </label>
            <label>範圍說明<input className="input input-sm" placeholder="例如：第三章插圖" value={r.scopeNote} onChange={(e) => set('scopeNote', e.target.value)} /></label>
            <label className="rr-span"><span>權利狀態{autoMark('status')}</span>
              <select className="input input-sm" aria-label={`權利紀錄 ${n} 狀態`} value={r.status} onChange={(e) => set('status', e.target.value as RightsRecord['status'])}>
                {RIGHTS_STATUSES.map((s) => <option key={s.id} value={s.id}>{s.label}</option>)}
              </select>
            </label>
            {r.status === 'custom' && <label>自訂狀態<input className="input input-sm" value={r.customStatus} onChange={(e) => set('customStatus', e.target.value)} /></label>}
            {showHolder && (
              <label className="rr-span"><span>權利人{autoMark('holder')}</span>
                <span className="rr-inline">
                  <input className="input input-sm" aria-label={`權利紀錄 ${n} 權利人`} value={r.holder} onChange={(e) => set('holder', e.target.value)} />
                  {!r.holder.trim() && publisher && <button type="button" className="btn btn-quiet btn-sm" onClick={() => set('holder', publisher)}>{st.fillPublisher}</button>}
                </span>
              </label>
            )}
            {showYear && <label><span>權利年份{autoMark('year')}</span><input className="input input-sm num" inputMode="numeric" aria-label={`權利紀錄 ${n} 年份`} placeholder="2027" value={r.year} onChange={(e) => set('year', e.target.value)} /></label>}
            {r.status === 'cc' && (
              <label>CC 授權
                <select className="input input-sm" value={r.licence} onChange={(e) => set('licence', e.target.value as CreativeCommons)}>
                  {CC.map((id) => <option key={id} value={id}>CC {id} 4.0</option>)}
                </select>
              </label>
            )}
            {r.status === 'licensed' && (
              <label>授權方式
                <select className="input input-sm" value={r.grant} onChange={(e) => set('grant', e.target.value as RightsRecord['grant'])}>
                  {GRANTS.map((g) => <option key={g.id} value={g.id}>{g.label}</option>)}
                </select>
              </label>
            )}
            <label className="rr-span"><span>適用法域{autoMark('jurisdiction')}</span>
              <input className="input input-sm" aria-label={`權利紀錄 ${n} 適用地區`} list="rr-regions" placeholder={pd ? '必填，可多個：HK, CN' : '選填，可多個：HK, CN；留空＝未限定'} value={r.jurisdiction} onChange={(e) => set('jurisdiction', e.target.value)} />
            </label>
            {pd && (
              <label className="rr-span">公有領域依據類別
                <select className="input input-sm" aria-label={`權利紀錄 ${n} 公有領域依據類別`} value={r.pdBasis ?? ''} onChange={(e) => set('pdBasis', (e.target.value || undefined) as RightsRecord['pdBasis'])}>
                  <option value="">請選擇</option>
                  {PD_BASES.map((b) => <option key={b.id} value={b.id}>{b.label}</option>)}
                </select>
              </label>
            )}
          </div>
          {stale && (
            <p className="rr-issues rr-stale-note">{stale}
              {!r.confirmed && <button type="button" className="btn btn-quiet btn-sm" onClick={onRemove}>移除這筆紀錄</button>}
            </p>
          )}
          {(pd || r.status === 'licensed') && (
            <label className="rr-wide">{pd ? '公有領域認定依據（必填，例如法條與期限計算）' : '授權依據'}
              <textarea className="input" rows={2} aria-label={`權利紀錄 ${n} 依據`} value={r.basis} onChange={(e) => set('basis', e.target.value)} />
            </label>
          )}
          <details className="rr-advanced">
            <summary>{st.advanced}</summary>
            <div className="ctb-grid rr-grid">
              <label>發行地區<input className="input input-sm" value={r.territory} onChange={(e) => set('territory', e.target.value)} /></label>
              <label className="rr-span"><span>適用版本{autoMark('medium')}</span>
                <select className="input input-sm" value={r.medium} onChange={(e) => set('medium', e.target.value as RightsRecord['medium'])}>
                  {MEDIA.map((m) => <option key={m.id} value={m.id}>{m.label}</option>)}
                </select>
              </label>
              {r.status === 'licensed' && <>
                <label>起始日期<input className="input input-sm" type="date" value={r.start} onChange={(e) => set('start', e.target.value)} /></label>
                <label>終止日期<input className="input input-sm" type="date" value={r.end} onChange={(e) => set('end', e.target.value)} /></label>
              </>}
              <label>核查日期<input className="input input-sm" type="date" value={r.verified} onChange={(e) => set('verified', e.target.value)} /></label>
              <label className="rr-span">證明文件<input className="input input-sm" placeholder="合約編號、檔案位置" value={r.evidence} onChange={(e) => set('evidence', e.target.value)} /></label>
            </div>
            {project.content.contributors.length > 0 && (
              <fieldset className="ctb-places">
                <legend>相關貢獻者（不代表他們是權利人）</legend>
                {project.content.contributors.map((c) => (
                  <label key={c.id} className="toggle">
                    <input type="checkbox" checked={r.contributorIds.includes(c.id)} onChange={(e) => set('contributorIds', e.target.checked ? [...r.contributorIds, c.id] : r.contributorIds.filter((x) => x !== c.id))} />
                    {displayName(c, lang) || '（未命名）'}
                  </label>
                ))}
              </fieldset>
            )}
            {[lang, project.content.colophon.language2].filter((l): l is LanguageTag => !!l).map((l) => (
              <label key={l} className="rr-wide">自訂公開聲明（{languageLabel(l)}，選填；留空＝自動產生）
                <textarea className="input" rows={2} lang={l} dir={LANGUAGES[l].dir} value={r.publicText[l] ?? ''} onChange={(e) => set('publicText', { ...r.publicText, [l]: e.target.value || undefined })} />
              </label>
            ))}
          </details>
          {todo.length > 0 && <ul className="rr-issues">{todo.map((i) => <li key={i}>{i.replace(/^[^：]+：/, '')}</li>)}</ul>}
          <div className="rr-foot">
            <label className="toggle toggle-field">
              <input type="checkbox" checked={r.confirmed} disabled={!recordReady(r)} onChange={(e) => set('confirmed', e.target.checked)} />
              <span>我已核對此權利紀錄{pd ? `（在${regionName(terms, r.jurisdiction) || '所填地區'}屬公有領域）` : ''}</span>
            </label>
            {r.auto && !r.confirmed && proposals.some((x) => x.key === r.auto!.key) && (
              <button type="button" className="btn btn-quiet btn-sm" onClick={() => onChange(restoreSmartRecord(r, proposals))}>{st.restore}</button>
            )}
          </div>
        </div>
      )}
    </li>
  );
}

/** 分範圍的權利紀錄編輯器；版權聲明方式選「依權利紀錄生成」時使用。 */
export function RightsRecordsEditor({ project }: { project: Project }) {
  const edit = useColophonEdit();
  const rights = project.content.colophon.rights;
  const records = rights.records ?? [];
  const setRecords = (next: RightsRecord[]) => edit('content.colophon.rights.records', (p) => { p.content.colophon.rights.records = next; });
  // 舊版權利人衝突由下方「舊版權利資料」區塊顯示並提供處理按鈕，這裡只列紀錄之間的矛盾
  const conflicts = rightsConflicts(records);
  const lang = colophonLang(project);
  const terms = colophonTerms(lang);
  const st = smartRightsStrings();
  const unconfirmed = records.filter(highRisk).length;
  const proposals = smartRightsProposals(project);
  const stale = staleRightsRecords(records, proposals, project.content.colophon.jurisdiction);
  const [result, setResult] = useState('');
  const configure = (mode: 'sync' | 'fill') => {
    const out = applySmartRights(records, proposals, mode, uid);
    if (out.added || out.updated) setRecords(out.records);
    setResult(out.added || out.updated || out.kept ? st.result(out.added, out.updated, out.kept) : st.nothing);
  };
  const confirmedCount = records.filter((r) => r.confirmed && recordReady(r)).length;
  return (
    <div className="rr" data-field-wrap="rights-records">
      <div className="rr-smart">
        <button type="button" className="btn btn-outline btn-sm" onClick={() => configure('sync')}>{st.configure}</button>
        <button type="button" className="btn btn-quiet btn-sm" onClick={() => configure('fill')}>{st.fillOnly}</button>
      </div>
      {result && <p className="rr-result" role="status">{result}</p>}
      <p className="field-hint">{st.hint}</p>
      <datalist id="rr-regions">{REGION_IDS.map((id) => <option key={id} value={id}>{terms.regions[id]}</option>)}</datalist>
      <LegacyRightsPanel project={project} />
      {conflicts.length > 0 && <ul className="note note-warn" role="alert">{conflicts.map((c) => <li key={c}>{c}</li>)}</ul>}
      <RightsMatrix project={project} />
      {records.length > 0 && <p className="rr-overview"><span className={'rr-state' + (unconfirmed ? ' is-warn' : ' is-done')}>{confirmedCount} / {records.length} 筆已確認</span>{unconfirmed > 0 && <span>正式輸出前需逐筆核對，草稿會標示「待核查」。</span>}</p>}
      <ol className="rr-list">
        {records.map((r, i) => (
          <RecordCard key={r.id} r={r} index={i} count={records.length} project={project} proposals={proposals} stale={stale.find((x) => x.id === r.id)?.reason}
            onChange={(next) => setRecords(records.map((x) => (x.id === r.id ? next : x)))}
            onMove={(to) => setRecords(move(records, i, to))}
            onRemove={() => setRecords(records.filter((x) => x.id !== r.id))} />
        ))}
      </ol>
      <button type="button" className="btn btn-quiet" onClick={() => setRecords([...records, emptyRightsRecord(uid())])}><Icon name="plus" /> 新增權利紀錄</button>
      <p className="field-hint">公有領域與 CC0 是不同狀態。系統不會依作者逝世年份自動判定公有領域，也不會以新版名義重新主張原著著作權。</p>
    </div>
  );
}

/** 原著與版本歷史（翻譯、重刊、校勘、修訂版用）。 */
export function OriginalWorkGroup({ project }: { project: Project }) {
  const edit = useColophonEdit();
  const o = project.content.original;
  const lang = colophonLang(project);
  const set = <K extends keyof OriginalWork>(k: K, v: OriginalWork[K]) => edit('content.original.' + k, (p) => {
    const next = { ...(p.content.original ?? emptyOriginalWork()), [k]: v };
    if (k === 'firstPublished') next.firstPublishedConfirmed = false;
    p.content.original = next;
  });
  if (!o) {
    return (
      <Group title="原著與版本歷史">
        <p className="field-hint">翻譯、重刊、校勘整理、修訂版需要記錄原著資訊。</p>
        <button type="button" className="btn btn-outline btn-sm" onClick={() => edit('content.original', (p) => { p.content.original = emptyOriginalWork(); })}>
          <Icon name="plus" /> 填寫原著資訊
        </button>
      </Group>
    );
  }
  const text = (k: keyof OriginalWork, label: string, placeholder?: string) => (
    <label key={k}>{label}<input className="input input-sm" value={String(o[k] ?? '')} placeholder={placeholder} onChange={(e) => set(k, e.target.value as never)} /></label>
  );
  return (
    <Group title="原著與版本歷史">
      <div className="ctb-grid ow-grid">
        {text('title', '原著書名')}
        <label>原著語言
          <select className="input input-sm" value={o.language ?? ''} onChange={(e) => set('language', (e.target.value || undefined) as LanguageTag | undefined)}>
            <option value="">未指定</option>
            {LANG_CHOICES.map((l) => <option key={l.id} value={l.id}>{l.label}</option>)}
          </select>
        </label>
        {text('firstPublished', '原著首次出版', '1948 或 1948-01')}
        {text('publisher', '原出版者')}
        {text('place', '原出版地')}
        {text('edition', '原版本')}
        {text('baseText', '整理底本')}
        {text('editionYear', '本版出版年份')}
        {text('identifier', '原版 ISBN 或識別碼')}
      </div>
      {project.content.contributors.length > 0 ? (
        <fieldset className="ctb-places">
          <legend>原著作者</legend>
          {project.content.contributors.map((c) => (
            <label key={c.id} className="toggle">
              <input type="checkbox" checked={o.authorIds.includes(c.id)} onChange={(e) => set('authorIds', e.target.checked ? [...o.authorIds, c.id] : o.authorIds.filter((x) => x !== c.id))} />
              {displayName(c, lang) || '（未命名）'}
            </label>
          ))}
        </fieldset>
      ) : text('authorText', '原著作者')}
      <EditionHistory history={o.history ?? []} onChange={(h) => set('history', h)} />
      <label className="rr-wide">參校版本（一行一個）<textarea className="input" rows={2} value={o.collated} onChange={(e) => set('collated', e.target.value)} /></label>
      <label className="rr-wide">整理說明<textarea className="input" rows={2} value={o.notes} onChange={(e) => set('notes', e.target.value)} /></label>
      <label className="rr-wide">文獻來源<textarea className="input" rows={2} value={o.sources} onChange={(e) => set('sources', e.target.value)} /></label>
      <label className="toggle toggle-field">
        <input type="checkbox" checked={o.firstPublishedConfirmed} disabled={!o.firstPublished.trim()} onChange={(e) => set('firstPublishedConfirmed', e.target.checked)} />
        <span>首次出版年份已核對原始文獻</span>
      </label>
      <p className="field-hint">歷史年份由你填寫，系統不會在跨年度開啟時自動更改。</p>
      <button type="button" className="btn btn-quiet btn-sm" onClick={() => edit('content.original', (p) => { delete p.content.original; })}>移除原著資訊</button>
    </Group>
  );
}

/** 版本歷史：初版之後的重要版本（初版寫在「原著首次出版」，不必重複）。 */
function EditionHistory({ history, onChange }: { history: EditionEvent[]; onChange: (h: EditionEvent[]) => void }) {
  const setAt = (i: number, k: keyof EditionEvent, v: string) => onChange(history.map((e, j) => (j === i ? { ...e, [k]: v } : e)));
  return (
    <fieldset className="ctb-places ow-history">
      <legend>版本歷史（初版之後的重要版本）</legend>
      {history.map((e, i) => (
        <div key={i} className="ow-history-row">
          <input className="input input-sm num" aria-label={`版本 ${i + 1} 年份`} placeholder="1981" value={e.year} onChange={(x) => setAt(i, 'year', x.target.value)} />
          <input className="input input-sm" aria-label={`版本 ${i + 1} 出版者`} placeholder="出版者" value={e.publisher} onChange={(x) => setAt(i, 'publisher', x.target.value)} />
          <input className="input input-sm" aria-label={`版本 ${i + 1} 說明`} placeholder="修訂版" value={e.label} onChange={(x) => setAt(i, 'label', x.target.value)} />
          <button type="button" className="btn btn-icon btn-quiet" aria-label={`刪除版本 ${i + 1}`} onClick={() => onChange(history.filter((_, j) => j !== i))}><Icon name="remove" /></button>
        </div>
      ))}
      <button type="button" className="btn btn-quiet btn-sm" onClick={() => onChange([...history, { year: '', label: '', publisher: '' }])}><Icon name="plus" /> 新增版本</button>
    </fieldset>
  );
}

/**
 * 舊版權利欄位處理：核對（列出原值）、遷移成權利紀錄、停用、清除（保留備份）、從備份恢復。
 * 不改動貢獻者與既有權利紀錄；遷移出的紀錄一律未確認。
 */
export function LegacyRightsPanel({ project }: { project: Project }) {
  const edit = useColophonEdit();
  const col = project.content.colophon;
  const rights = col.rights;
  const state = legacyRightsState(rights);
  const records = rights.records ?? [];
  const scopes = legacyWorkScopes(records);
  const [scope, setScope] = useState<RightsRecord['scope']>(scopes[0]!);
  const workScope = scopes.includes(scope) ? scope : scopes[0]!;
  const t = legacyRightsStrings();
  if (state === 'none') return null;
  // 不是依權利紀錄生成時，舊欄位本來就是有效資料：只在停用或有備份時出現
  if (rights.mode !== 'records' && state === 'pending') return null;
  const apply = (fn: (r: typeof rights) => typeof rights) => edit('content.colophon.rights', (p) => { p.content.colophon.rights = fn(p.content.colophon.rights); });
  const now = () => new Date().toISOString();
  const shown = state === 'cleared' ? rights.legacyBackup! : rights;
  const rows: [string, string][] = [
    [t.workHolder, shown.workHolder], [t.workYear, shown.workYear], [t.editionHolder, shown.editionHolder], [t.editionYear, shown.editionYear],
  ];
  const conflict = legacyPdConflict(rights);
  const message = state === 'cleared' ? (rights.legacyBackup!.action === 'migrated' ? t.migrated : t.cleared)
    : state === 'disabled' ? t.disabled : conflict ? t.pdConflict : t.pending;
  return (
    <section className="rr-legacy" data-legacy-state={state} aria-label={t.title}>
      <div className="rr-legacy-head">
        <span className={'rr-state' + (state === 'pending' ? ' is-warn' : '')}>{t.title}</span>
      </div>
      <p className={'rr-legacy-note' + (conflict ? ' is-warn' : '')} role={conflict ? 'alert' : 'status'}>{message}</p>
      <dl className="rr-legacy-values">
        {rows.filter(([, v]) => v.trim()).map(([k, v]) => <div key={k}><dt>{k}</dt><dd>{v}</dd></div>)}
      </dl>
      <div className="rr-legacy-actions">
        {state === 'pending' && <>
          {shown.workHolder.trim() && (
            <label className="rr-legacy-scope">{t.migrateTo}
              <select className="input input-sm" value={workScope} onChange={(e) => setScope(e.target.value as RightsRecord['scope'])}>
                {scopes.map((sc) => <option key={sc} value={sc}>{SCOPE_LABELS[sc]}</option>)}
              </select>
            </label>
          )}
          <button type="button" className="btn btn-outline btn-sm" onClick={() => {
            // 舊欄位年份留空時沿用版權頁的自動年份（與舊版聲明相同）
            const year = effectiveCopyrightYear(col, '');
            const years = { work: year, edition: year };
            apply((r) => migrateLegacyRights(r, { workScope, years, now: now(), newId: uid }));
          }}>{t.migrate}</button>
          <button type="button" className="btn btn-quiet btn-sm" onClick={() => apply(disableLegacyRights)}>{t.disable}</button>
          <button type="button" className="btn btn-quiet btn-sm" onClick={() => apply((r) => clearLegacyRights(r, now()))}>{t.clear}</button>
        </>}
        {state === 'disabled' && <>
          <button type="button" className="btn btn-quiet btn-sm" onClick={() => apply(enableLegacyRights)}>{t.enable}</button>
          <button type="button" className="btn btn-quiet btn-sm" onClick={() => apply((r) => clearLegacyRights(r, now()))}>{t.clear}</button>
        </>}
        {state === 'cleared' && <button type="button" className="btn btn-quiet btn-sm" onClick={() => apply(restoreLegacyRights)}>{t.restore}</button>}
      </div>
      <p className="field-hint">{t.untouched}</p>
    </section>
  );
}
