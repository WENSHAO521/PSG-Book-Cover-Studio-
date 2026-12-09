import { useState } from 'react';
import { colophonTerms, COLOPHON_TYPE_TEMPLATES, PUBLICATION_TYPES, REGION_IDS, regionName, type ColophonTypeTemplate } from '../core/colophonTerms';
import { effectiveTypeStyle, recommendPublicationType, recommendTypeStyle, typeStyleLabel } from '../core/colophonStyles';
import { COMPLIANCE_AREAS, complianceReport, type ComplianceItem } from '../core/compliance';
import { copyrightDefaults } from '../core/colophon';
import { assignmentReady, emptyIsbnAssignment, isbnAssignmentFor, isbnAssignmentStatus, isbnGroup, isbnUses, type IsbnAssignment, type IsbnUse } from '../core/isbn';
import { bibliographicTitle, volumeName } from '../core/project';
import { PUBLICATION_TYPE_LABELS, recordCovers, RIGHTS_STATUSES, SCOPE_LABELS, recordReady, type PublicationType, type RightsRecord } from '../core/rights';
import { formatRegions, marketsOf, parseRegions } from '../core/rightsRegions';
import type { Project } from '../core/types';
import { Group } from './Sections';
import { useEditor } from './store';
import { projectRoute, routeHref } from './route';
import '../styles/contributors.css';

/**
 * 智能版權頁 2.0 的介面：出版合規檢查、出版類型與樣式、發行地區、ISBN 正式獲配、多法域權利矩陣。
 * 全部讀寫同一份書稿資料，檢查結果與正式輸出的阻擋條件是同一份報告（core/compliance.ts）。
 */

const LEVEL_LABEL: Record<ComplianceItem['level'], string> = { error: '須處理', warn: '請核對', info: '提示' };

/** 出版合規檢查：須處理的項目會阻擋複製、列印、正文 PDF 與 EPUB 的正式輸出。 */
export function CompliancePanel({ project }: { project: Project }) {
  const items = complianceReport(project);
  const errors = items.filter((x) => x.level === 'error');
  const [all, setAll] = useState(false);
  const shown = all ? items : items.filter((x) => x.level !== 'info');
  const areas = [...new Set(shown.map((x) => x.area))];
  return (
    <section className="cmp" aria-label="出版合規檢查" data-blocked={errors.length > 0}>
      <div className="cmp-head">
        <h2 className="cmp-title">出版合規檢查</h2>
        <span className={'rr-state' + (errors.length ? ' is-warn' : ' is-done')} role="status">
          {errors.length ? `已阻擋正式輸出：${errors.length} 項須處理` : '可以正式輸出'}
        </span>
      </div>
      {shown.length === 0 ? <p className="cmp-empty">權利紀錄、出版類型、發行地區與 ISBN 均未發現問題。</p> : areas.map((area) => (
        <div className="cmp-area" key={area}>
          <h3>{COMPLIANCE_AREAS[area]}</h3>
          <ul>
            {shown.filter((x) => x.area === area).map((x) => (
              <li key={x.message} className={'cmp-item is-' + x.level}><span className="cmp-level">{LEVEL_LABEL[x.level]}</span><span>{x.message}</span></li>
            ))}
          </ul>
        </div>
      ))}
      {items.some((x) => x.level === 'info') && (
        <button type="button" className="btn btn-quiet btn-sm" onClick={() => setAll(!all)}>{all ? '隱藏提示' : `顯示提示（${items.filter((x) => x.level === 'info').length}）`}</button>
      )}
    </section>
  );
}

/**
 * 出版類型（這本書是什麼出版物）與出版類型樣式（版權頁怎麼排）。
 * 權利狀態、授權方式與司法管轄區不在這裡設定：它們屬於權利紀錄與出版法域。
 */
export function PublicationTypeGroup({ project }: { project: Project }) {
  const edit = useEditor((s) => s.edit);
  const col = project.content.colophon;
  const type = col.rights.publicationType;
  const suggested = recommendPublicationType(project);
  const style = effectiveTypeStyle(project);
  const autoStyle = recommendTypeStyle(project);
  return (
    <Group title="出版類型與版權頁樣式">
      <div className="field-pair publication-type-pair">
        <label className="field">
          <span className="field-label">出版類型</span>
          <select className="input" name="colophon.rights.publicationType" title={type ? PUBLICATION_TYPE_LABELS[type] : "未指定"} value={type ?? ''} onChange={(e) => edit('content.colophon.rights.publicationType', (p) => {
            const v = e.target.value as PublicationType;
            if (v) p.content.colophon.rights.publicationType = v; else delete p.content.colophon.rights.publicationType;
          })}>
            <option value="">未指定</option>
            {PUBLICATION_TYPES.map((t) => <option key={t} value={t}>{PUBLICATION_TYPE_LABELS[t]}</option>)}
          </select>
        </label>
        <label className="field">
          <span className="field-label">出版類型樣式</span>
          <select className="input" name="colophon.layout.typeTemplate" title={col.layout.typeTemplate ? typeStyleLabel(col.layout.typeTemplate) : `自動（${typeStyleLabel(autoStyle)}）`} value={col.layout.typeTemplate ?? ''} onChange={(e) => edit('content.colophon.layout.typeTemplate', (p) => {
            const v = e.target.value as ColophonTypeTemplate;
            if (v) p.content.colophon.layout.typeTemplate = v; else delete p.content.colophon.layout.typeTemplate;
          })}>
            <option value="">自動（{typeStyleLabel(autoStyle)}）</option>
            {COLOPHON_TYPE_TEMPLATES.map((t) => <option key={t.id} value={t.id}>{t.label}</option>)}
          </select>
        </label>
      </div>
      {type !== suggested && (
        <p className="field-hint cmp-suggest">
          依貢獻者與原著資料，建議出版類型為「{PUBLICATION_TYPE_LABELS[suggested]}」。
          <button type="button" className="btn btn-quiet btn-sm" onClick={() => edit('content.colophon.rights.publicationType', (p) => { p.content.colophon.rights.publicationType = suggested; })}>套用建議</button>
        </p>
      )}
      <p className="field-hint">
        出版類型決定必須記錄哪些權利（例如校勘整理本須有原著與學術整理內容）；樣式只決定版權頁的欄位、署名與次序，{style.auto ? '目前依出版類型自動選用' : '已手動指定'}「{typeStyleLabel(style.id)}」。權利狀態與授權方式在權利紀錄中逐法域記錄。
      </p>
    </Group>
  );
}

/** 發行地區：勾選法域（寫回版權頁「發行市場」），無法辨識的文字保留。 */
export function MarketsField({ project }: { project: Project }) {
  const edit = useEditor((s) => s.edit);
  const col = project.content.colophon;
  const parsed = parseRegions(col.distributionMarkets);
  const markets = marketsOf(col);
  const terms = colophonTerms('zh-Hant');
  const toggle = (id: string, on: boolean) => edit('content.colophon.distributionMarkets', (p) => {
    const cur = parseRegions(p.content.colophon.distributionMarkets);
    const ids = on ? [...cur.ids.filter((x) => x !== id), id] : cur.ids.filter((x) => x !== id);
    p.content.colophon.distributionMarkets = formatRegions(REGION_IDS.filter((x) => ids.includes(x)), cur.other);
  });
  const removeOther = (o: string) => edit('content.colophon.distributionMarkets', (p) => {
    const cur = parseRegions(p.content.colophon.distributionMarkets);
    p.content.colophon.distributionMarkets = formatRegions(REGION_IDS.filter((x) => cur.ids.includes(x)), cur.other.filter((x) => x !== o));
  });
  return (
    <fieldset className="ctb-places cmp-markets">
      <legend>發行地區（同一原著在各發行地區的權利須分別記錄）</legend>
      {REGION_IDS.map((id) => (
        <label key={id} className="toggle">
          <input type="checkbox" name={'colophon.markets.' + id} checked={parsed.ids.includes(id)} onChange={(e) => toggle(id, e.target.checked)} /> {terms.regions[id]}
        </label>
      ))}
      {!parsed.ids.length && <p className="field-hint">未勾選時以出版法域（{markets.map((m) => regionName(terms, m)).join('、') || '未指定'}）為發行地區。</p>}
      {parsed.other.length > 0 && (
        <p className="field-hint note-warn cmp-markets-other">
          無法辨識的發行地區（請改用上面的勾選，或移除）：
          {parsed.other.map((o) => (
            <button key={o} type="button" className="btn btn-quiet btn-sm" aria-label={`移除發行地區「${o}」`} onClick={() => removeOther(o)}>{o} ×</button>
          ))}
        </p>
      )}
    </fieldset>
  );
}

function isbnTitle(project: Project, use: IsbnUse) {
  const title = bibliographicTitle(project.content, project.name);
  return use.product !== 'set' && project.volumes.length > 1 && use.volumeIndex !== undefined ? title + '．' + volumeName(project, use.volumeIndex) : title;
}

function IsbnRow({ project, use }: { project: Project; use: IsbnUse }) {
  const edit = useEditor((s) => s.edit);
  const col = project.content.colophon;
  const record = isbnAssignmentFor(col.isbnRecords, use);
  const status = isbnAssignmentStatus(col.isbnRecords, use);
  const group = isbnGroup(use.digits);
  const title = isbnTitle(project, use);
  const publisher = col.rights.publisher.trim() || copyrightDefaults(project).publisher;
  const label = use.product === 'set' ? '全套' : (project.volumes.length > 1 && use.volumeIndex !== undefined ? volumeName(project, use.volumeIndex) + ' ' : '') + (use.product === 'epub' ? 'EPUB' : use.product === 'pdf' ? 'PDF' : '印刷版');
  const a: IsbnAssignment = record ?? { ...emptyIsbnAssignment(use.digits, use.product, use.volumeId), agency: col.isbnAgency?.trim() || group?.agency || '' };
  const save = (next: IsbnAssignment) => edit('content.colophon.isbnRecords.' + use.digits, (p) => {
    const list = (p.content.colophon.isbnRecords ?? []).filter((x) => x.isbn !== use.digits);
    p.content.colophon.isbnRecords = [...list, next];
  });
  // 任何改動都要重新確認
  const set = <K extends keyof IsbnAssignment>(k: K, v: IsbnAssignment[K]) => save({ ...a, [k]: v, confirmed: k === 'confirmed' ? (v as boolean) : false });
  const stateText = { invalid: '格式有誤', 'format-valid': '格式有效・未確認獲配', assigned: '已正式獲配', mismatch: '登記用途不符' }[status];
  const valid = status !== 'invalid';
  const [open, setOpen] = useState(status !== 'assigned');
  return (
    <li className="rr-card isbn-rec" data-isbn={use.digits} data-isbn-state={status}>
      <div className="rr-head">
        <button type="button" className="btn btn-quiet btn-sm rr-toggle" aria-expanded={open} onClick={() => setOpen(!open)}>
          <span className="rr-label"><span>{label}</span><span className="rr-summary num">{use.raw.trim()}</span></span>
        </button>
        <span className={'rr-state' + (status === 'assigned' ? ' is-done' : ' is-warn')}>{stateText}</span>
      </div>
      {open && valid && (
        <div className="rr-body">
          {group && <p className="field-hint">組區：{group.label}{group.agency ? `（編配機構：${group.agency}）` : ''}。依組區號推定，以獲配通知為準。</p>}
          <div className="ctb-grid rr-grid">
            <label className="rr-span">編配機構<input className="input input-sm" aria-label={`${label}書號編配機構`} value={a.agency} onChange={(e) => set('agency', e.target.value)} /></label>
            <label className="rr-span">登記出版者
              <span className="rr-inline">
                <input className="input input-sm" aria-label={`${label}書號登記出版者`} value={a.registrant} onChange={(e) => set('registrant', e.target.value)} />
                {!a.registrant.trim() && publisher && <button type="button" className="btn btn-quiet btn-sm" onClick={() => set('registrant', publisher)}>填入出版者</button>}
              </span>
            </label>
            <label>獲配日期<input className="input input-sm" type="date" aria-label={`${label}書號獲配日期`} value={a.date} onChange={(e) => set('date', e.target.value)} /></label>
            <label className="rr-span">獲配通知編號或文件<input className="input input-sm" value={a.evidence} onChange={(e) => set('evidence', e.target.value)} /></label>
          </div>
          {record?.confirmed && record.title && <p className="field-hint">確認時登記書名：{record.title}</p>}
          <label className="toggle toggle-field">
            <input type="checkbox" checked={!!record?.confirmed && status !== 'mismatch'} disabled={!assignmentReady(a)}
              onChange={(e) => save({ ...a, product: use.product, ...(use.volumeId ? { volumeId: use.volumeId } : {}), title: e.target.checked ? title : a.title, confirmed: e.target.checked })} />
            <span>已核對獲配通知：此書號正式編配給「{title}」的{label}</span>
          </label>
          {status === 'mismatch' && <p className="field-hint note-warn">這個書號的獲配紀錄登記在其他出版形式或分冊；請核對後重新確認。</p>}
        </div>
      )}
    </li>
  );
}

/** ISBN 編配與正式獲配：每個實際使用的書號一列。 */
export function IsbnAssignmentsGroup({ project }: { project: Project }) {
  const uses = isbnUses(project);
  return (
    <Group title="ISBN 編配與正式獲配">
      <p className="field-hint">校驗碼正確只代表「格式有效」。正式輸出前，請記錄每個書號的編配機構與獲配資料並確認書目歸屬。印刷版、PDF 與 EPUB 書號及定價統一在<a href={routeHref(projectRoute(project.id, 'info', 'book'))}>「書目」的書號與定價</a>填寫。</p>
      {uses.length === 0 ? <p className="field-hint">尚未填寫任何書號。印刷版顯示待填提示；未編配書號的電子版不顯示 ISBN。</p> : (
        <ol className="rr-list">{uses.map((u) => <IsbnRow key={u.product + (u.volumeId ?? '') + u.digits} project={project} use={u} />)}</ol>
      )}
    </Group>
  );
}

const SHORT: Partial<Record<RightsRecord['status'], string>> = {
  copyright: '受保護', 'public-domain': '公有領域', licensed: '經授權', cc: 'CC', cc0: 'CC0', 'third-party-reserved': '第三方保留', pending: '待確認', custom: '自訂',
};

/** 多法域權利矩陣：權利範圍 × 發行地區，每格列出涵蓋該地區的紀錄（含媒介與確認狀態）。 */
export function RightsMatrix({ project }: { project: Project }) {
  const col = project.content.colophon;
  const records = (col.rights.records ?? []).filter((r) => r.status !== 'not-applicable');
  const terms = colophonTerms('zh-Hant');
  const extra = records.flatMap((r) => parseRegions(r.jurisdiction).ids);
  const columns = [...new Set([...marketsOf(col), ...extra])].slice(0, 8);
  if (!records.length || !columns.length) return null;
  const scopes = [...new Set(records.map((r) => r.scope + '|' + r.scopeNote.trim()))];
  const markets = marketsOf(col);
  return (
    <div className="rm-wrap">
      <div className="rm-scroll" role="region" aria-label="多法域權利矩陣表格" tabIndex={0}>
      <table className="rm" aria-label="多法域權利矩陣">
        <thead>
          <tr><th scope="col">權利範圍</th>{columns.map((c) => <th scope="col" key={c} className={markets.includes(c) ? 'is-market' : ''}>{regionName(terms, c)}</th>)}</tr>
        </thead>
        <tbody>
          {scopes.map((key) => {
            const [scope, note] = key.split('|') as [RightsRecord['scope'], string];
            const list = records.filter((r) => r.scope === scope && r.scopeNote.trim() === note);
            return (
              <tr key={key}>
                <th scope="row">{SCOPE_LABELS[scope]}{note ? `（${note}）` : ''}</th>
                {columns.map((c) => {
                  const cell = list.filter((r) => recordCovers(r, c));
                  return (
                    <td key={c} data-region={c}>
                      {cell.length === 0 ? <span className="rm-none">{markets.includes(c) && scope === 'original-work' ? '未記錄' : '—'}</span> : cell.map((r) => (
                        <span key={r.id} className={'rr-state' + (r.confirmed && recordReady(r) ? ' is-done' : ' is-warn')}
                          title={RIGHTS_STATUSES.find((s) => s.id === r.status)?.label}>
                          {SHORT[r.status] ?? r.status}{r.medium !== 'all' ? (r.medium === 'print' ? '・紙本' : '・電子') : ''}
                        </span>
                      ))}
                    </td>
                  );
                })}
              </tr>
            );
          })}
        </tbody>
      </table>
      </div>
      <p className="field-hint">粗體欄為發行地區。圓點：綠＝已確認，橙＝待核對。同一原著在不同法域可有不同狀態；同一地區、媒介、期間的狀態必須一致。</p>
    </div>
  );
}
