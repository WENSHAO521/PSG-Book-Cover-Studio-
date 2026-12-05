import { useState } from 'react';
import { COLOPHON_TYPE_TEMPLATES, colophonTerms, PUBLICATION_TYPES, REGION_IDS, regionName, RIGHTS_SCOPES } from '../core/colophonTerms';
import { displayName } from '../core/contributors';
import { PUBLICATION_LANGUAGES } from '../core/extras';
import { languageLabel, LANGUAGES, type LanguageTag } from '../core/languages';
import { colophonLang, uid } from '../core/project';
import {
  emptyOriginalWork, emptyRightsRecord, highRisk, PUBLICATION_TYPE_LABELS, recordIssues, recordReady, RIGHTS_STATUSES, rightsConflicts,
  SCOPE_LABELS, type OriginalWork, type PublicationType, type RightsRecord,
} from '../core/rights';
import type { CreativeCommons, Project } from '../core/types';
import { Icon } from './fields';
import { Group } from './Sections';
import { useEditor } from './store';
import '../styles/contributors.css';

/**
 * 版權頁的權利與語言設定（PSG Contributor & Rights 1.0）：
 * 版權頁語言與第二語言、出版類型、分範圍權利紀錄、原著與版本歷史。
 * 系統不依作者名單、逝世年份或出版者身份自動確認權利；公有領域必須人工填寫地區、依據並確認。
 */

const CC: CreativeCommons[] = ['BY', 'BY-SA', 'BY-ND', 'BY-NC', 'BY-NC-SA', 'BY-NC-ND'];
const MEDIA = [{ id: 'all', label: '紙本及電子版' }, { id: 'print', label: '僅紙本' }, { id: 'epub', label: '僅電子版' }] as const;
const GRANTS = [{ id: 'unspecified', label: '未指定' }, { id: 'non-exclusive', label: '非專有' }, { id: 'exclusive', label: '專有' }] as const;

/** 出版類型建議建立的權利範圍（只是新增空白紀錄，狀態一律「待確認」）。 */
const TYPE_SCOPES: Record<PublicationType, RightsRecord['scope'][]> = {
  original: ['original-work', 'typography'],
  translation: ['original-work', 'translation', 'typography'],
  revised: ['original-work', 'revision', 'typography'],
  'pd-reprint': ['original-work', 'typography'],
  'critical-edition': ['original-work', 'editorial', 'introduction', 'typography'],
  annotated: ['original-work', 'annotation', 'introduction', 'typography'],
  facsimile: ['original-work', 'typography'],
  composite: ['original-work', 'third-party', 'typography'],
  'open-access': ['original-work', 'typography'],
};

const LANG_CHOICES = PUBLICATION_LANGUAGES;

function useColophonEdit() {
  const edit = useEditor((s) => s.edit);
  return edit;
}

/** 版權頁語言（第二語言、雙語排法、元數據語言）與出版類型樣式。 */
export function ColophonLanguageGroup({ project }: { project: Project }) {
  const edit = useColophonEdit();
  const col = project.content.colophon;
  const lang = colophonLang(project);
  return (
    <Group title="版權頁語言與出版類型">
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
        <label className="field">
          <span className="field-label">出版類型樣式</span>
          <select className="input" name="colophon.layout.typeTemplate" value={col.layout.typeTemplate ?? ''} onChange={(e) => edit('content.colophon.layout.typeTemplate', (p) => {
            const v = e.target.value as NonNullable<typeof col.layout.typeTemplate>;
            if (v) p.content.colophon.layout.typeTemplate = v; else delete p.content.colophon.layout.typeTemplate;
          })}>
            <option value="">標準（不調整）</option>
            {COLOPHON_TYPE_TEMPLATES.map((t) => <option key={t.id} value={t.id}>{t.label}</option>)}
          </select>
        </label>
      </div>
      {col.language2 && <p className="field-hint">第二語言只排自動產生的欄位與聲明；自訂聲明不會自動翻譯。上下排列放不下時，請改用「分兩頁」。{LANGUAGES[col.language2].support.colophon === 'experimental' ? `${languageLabel(col.language2)}的版權頁用語仍以英文補足，正式出版前請人工核對。` : ''}</p>}
      <p className="field-hint">出版類型樣式只調整資訊次序（例如翻譯書把原著資訊排前），不會確認任何權利狀態。</p>
    </Group>
  );
}

function RecordCard({ r, index, project, onChange, onRemove }: {
  r: RightsRecord; index: number; project: Project; onChange: (r: RightsRecord) => void; onRemove: () => void;
}) {
  const [open, setOpen] = useState(!r.confirmed);
  const lang = colophonLang(project);
  const terms = colophonTerms(lang);
  const issues = recordIssues(r);
  const set = <K extends keyof RightsRecord>(k: K, v: RightsRecord[K]) => {
    const next = { ...r, [k]: v };
    // 任何內容改動都要重新人工確認
    if (k !== 'confirmed') next.confirmed = false;
    onChange(next);
  };
  const n = index + 1;
  const name = SCOPE_LABELS[r.scope] + (r.scopeNote.trim() ? `（${r.scopeNote.trim()}）` : '');
  const status = RIGHTS_STATUSES.find((s) => s.id === r.status)?.label ?? r.status;
  const done = r.confirmed && recordReady(r);
  // 待確認已寫在標題列，下方只列其他要補的資料
  const todo = issues.filter((i) => !i.endsWith('權利狀態待確認。'));
  return (
    <li className="rr-card" data-record={r.id}>
      <div className="rr-head">
        <button type="button" className="btn btn-quiet btn-sm rr-toggle" aria-expanded={open} onClick={() => setOpen(!open)}>
          <Icon name="chevron" /> <span>{name}</span>
        </button>
        <span className={'rr-state' + (done ? ' is-done' : highRisk(r) ? ' is-warn' : '')}>{done ? '已確認' : r.status === 'pending' ? '待確認' : status + '・未核對'}</span>
        <button type="button" className="btn btn-icon btn-quiet" aria-label={`刪除權利紀錄 ${n}`} onClick={onRemove}><Icon name="remove" /></button>
      </div>
      {open && (
        <div className="rr-body">
          <div className="ctb-grid rr-grid">
            <label>權利範圍
              <select className="input input-sm" aria-label={`權利紀錄 ${n} 範圍`} value={r.scope} onChange={(e) => set('scope', e.target.value as RightsRecord['scope'])}>
                {RIGHTS_SCOPES.map((s) => <option key={s} value={s}>{SCOPE_LABELS[s]}</option>)}
              </select>
            </label>
            <label>範圍說明<input className="input input-sm" placeholder="例如：第三章插圖" value={r.scopeNote} onChange={(e) => set('scopeNote', e.target.value)} /></label>
            <label className="rr-span">權利狀態
              <select className="input input-sm" aria-label={`權利紀錄 ${n} 狀態`} value={r.status} onChange={(e) => set('status', e.target.value as RightsRecord['status'])}>
                {RIGHTS_STATUSES.map((s) => <option key={s.id} value={s.id}>{s.label}</option>)}
              </select>
            </label>
            {r.status === 'custom' && <label>自訂狀態<input className="input input-sm" value={r.customStatus} onChange={(e) => set('customStatus', e.target.value)} /></label>}
            {r.status !== 'public-domain' && r.status !== 'not-applicable' && r.status !== 'cc0' && (
              <label>權利人<input className="input input-sm" aria-label={`權利紀錄 ${n} 權利人`} value={r.holder} onChange={(e) => set('holder', e.target.value)} /></label>
            )}
            {r.status !== 'not-applicable' && <label>權利年份<input className="input input-sm num" inputMode="numeric" aria-label={`權利紀錄 ${n} 年份`} placeholder="2027" value={r.year} onChange={(e) => set('year', e.target.value)} /></label>}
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
            <label>適用地區
              <input className="input input-sm" aria-label={`權利紀錄 ${n} 適用地區`} list="rr-regions" placeholder={r.status === 'public-domain' ? '必填，例如 HK' : '選填'} value={r.jurisdiction} onChange={(e) => set('jurisdiction', e.target.value)} />
            </label>
            <label>發行地區<input className="input input-sm" value={r.territory} onChange={(e) => set('territory', e.target.value)} /></label>
            <label className="rr-span">適用版本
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
          {(r.status === 'public-domain' || r.status === 'licensed') && (
            <label className="rr-wide">{r.status === 'public-domain' ? '公有領域認定依據（必填，例如法條與期限計算）' : '授權依據'}
              <textarea className="input" rows={2} aria-label={`權利紀錄 ${n} 依據`} value={r.basis} onChange={(e) => set('basis', e.target.value)} />
            </label>
          )}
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
          <label className="rr-wide">公開聲明（{languageLabel(lang)}，選填；留空＝自動產生）
            <textarea className="input" rows={2} dir={LANGUAGES[lang].dir} value={r.publicText[lang] ?? ''} onChange={(e) => set('publicText', { ...r.publicText, [lang]: e.target.value || undefined })} />
          </label>
          {todo.length > 0 && <ul className="rr-issues">{todo.map((i) => <li key={i}>{i.replace(/^[^：]+：/, '')}</li>)}</ul>}
          <label className="toggle toggle-field">
            <input type="checkbox" checked={r.confirmed} disabled={!recordReady(r)} onChange={(e) => set('confirmed', e.target.checked)} />
            <span>我已核對此權利紀錄{r.status === 'public-domain' ? `（在${regionName(terms, r.jurisdiction) || '所填地區'}屬公有領域）` : ''}</span>
          </label>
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
  const type = rights.publicationType;
  const setRecords = (next: RightsRecord[]) => edit('content.colophon.rights.records', (p) => { p.content.colophon.rights.records = next; });
  const conflicts = rightsConflicts(records, { workHolder: rights.workHolder, mode: rights.mode });
  const lang = colophonLang(project);
  const terms = colophonTerms(lang);
  const unconfirmed = records.filter(highRisk).length;
  return (
    <div className="rr" data-field-wrap="rights-records">
      <label className="field">
        <span className="field-label">出版類型</span>
        <select className="input" name="colophon.rights.publicationType" value={type ?? ''} onChange={(e) => edit('content.colophon.rights.publicationType', (p) => {
          const v = e.target.value as PublicationType;
          if (v) p.content.colophon.rights.publicationType = v; else delete p.content.colophon.rights.publicationType;
        })}>
          <option value="">未指定</option>
          {PUBLICATION_TYPES.map((t) => <option key={t} value={t}>{PUBLICATION_TYPE_LABELS[t]}</option>)}
        </select>
      </label>
      {type && (
        <button type="button" className="btn btn-outline btn-sm" onClick={() => {
          const have = new Set(records.map((r) => r.scope));
          const add = TYPE_SCOPES[type].filter((s) => !have.has(s)).map((s) => emptyRightsRecord(uid(), s));
          if (add.length) setRecords([...records, ...add]);
        }}>依出版類型建立權利紀錄（狀態先設為待確認）</button>
      )}
      <datalist id="rr-regions">{REGION_IDS.map((id) => <option key={id} value={id}>{terms.regions[id]}</option>)}</datalist>
      {conflicts.length > 0 && <ul className="note note-warn" role="alert">{conflicts.map((c) => <li key={c}>{c}</li>)}</ul>}
      {unconfirmed > 0 && <p className="note note-warn" role="status">{unconfirmed} 筆權利紀錄尚未確認或資料不全；正式輸出前需逐筆核對，草稿會標示「待核查」。</p>}
      <ol className="rr-list">
        {records.map((r, i) => (
          <RecordCard key={r.id} r={r} index={i} project={project}
            onChange={(next) => setRecords(records.map((x) => (x.id === r.id ? next : x)))}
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
