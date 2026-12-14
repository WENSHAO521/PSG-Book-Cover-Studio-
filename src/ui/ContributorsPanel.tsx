import { useId, useMemo, useState, type ReactNode } from 'react';
import {
  creditLines, displayName, mapLegacyRole, needsLocalName, newContributor, PLACEMENTS, rolesAt,
  type Contributor, type ContributorRole, type CreditSettings, type Placement,
} from '../core/contributors';
import { ALL_LANGUAGES, CORE_LANGUAGES, isLanguageTag, LANGUAGES, languageLabel, type LanguageTag } from '../core/languages';
import { bookLanguageOf, colophonLang, creditLang, uid } from '../core/project';
import { isRoleId, ONIX_LIST_17, ROLE_CATEGORIES, ROLE_IDS, roleName, ROLES, type RoleId } from '../core/roles';
import type { Project } from '../core/types';
import { Icon, move, useSortableRows } from './fields';
import { useEditor } from './store';
import '../styles/contributors.css';

/**
 * 「作者與貢獻者」工作區：唯一的作者資料入口。封面、書脊、扉頁、版權頁、ONIX、CSV、EPUB 都由這裡的資料經署名引擎產生。
 * 所有修改走編輯器的 edit()，可撤銷與重做。
 */

const PERSON_LANGS: LanguageTag[] = [...CORE_LANGUAGES];

function RolePicker({ value, onChange, label }: { value: ContributorRole['role']; onChange: (v: ContributorRole['role']) => void; label: string }) {
  return (
    <select className="input input-sm" aria-label={label} value={value} onChange={(e) => onChange(e.target.value as ContributorRole['role'])}>
      {ROLE_CATEGORIES.map((cat) => (
        <optgroup key={cat.id} label={cat.label}>
          {ROLE_IDS.filter((id) => ROLES[id].category === cat.id).map((id) => <option key={id} value={id}>{roleName(id)}</option>)}
        </optgroup>
      ))}
      <option value="custom">自訂角色</option>
    </select>
  );
}

function LangSelect({ value, onChange, label, follow, langs = ALL_LANGUAGES }: { value: LanguageTag | undefined; onChange: (v: LanguageTag | undefined) => void; label: string; follow?: string; langs?: readonly LanguageTag[] }) {
  return (
    <select className="input input-sm" aria-label={label} value={value ?? ''} onChange={(e) => onChange(isLanguageTag(e.target.value) ? e.target.value : undefined)}>
      {follow !== undefined && <option value="">{follow}</option>}
      {langs.map((l) => <option key={l} value={l}>{languageLabel(l)}</option>)}
    </select>
  );
}

function ContributorCard({ c, index, project, selected, onSelect, onChange, onRemove, onDuplicate, sortProps, grip }: {
  c: Contributor; index: number; project: Project; selected: boolean; onSelect: () => void;
  onChange: (c: Contributor) => void; onRemove: () => void; onDuplicate: () => void;
  sortProps: ReturnType<ReturnType<typeof useSortableRows<HTMLOListElement>>['rowProps']>; grip: ReactNode;
}) {
  const [open, setOpen] = useState(false);
  const book = bookLanguageOf(project);
  const n = index + 1;
  const set = <K extends keyof Contributor>(k: K, v: Contributor[K]) => onChange({ ...c, [k]: v });
  const setRole = (i: number, r: ContributorRole) => set('roles', c.roles.map((x, j) => (j === i ? r : x)));
  const langsShown = [...new Set<LanguageTag>([book, colophonLang(project), ...PERSON_LANGS.filter((l) => c.names?.[l]), ...(Object.keys(c.names ?? {}) as LanguageTag[]).filter((l) => c.names?.[l])])];
  const placementState = (p: Placement) => (c.show?.[p] === undefined ? 'auto' : c.show[p] ? 'on' : 'off');
  const setPlacement = (p: Placement, v: string) => {
    const show = { ...(c.show ?? {}) };
    if (v === 'auto') delete show[p]; else show[p] = v === 'on';
    onChange({ ...c, show: Object.keys(show).length ? show : undefined } as Contributor);
  };
  const review = c.roles.some((r) => r.review);
  if (!selected) {
    const summary = c.roles.map((r) => (r.role === 'custom' ? (r.labels?.[book] ?? r.legacy ?? '自訂') : roleName(r.role))).join('、');
    return (
      <li className={'ctb-row' + (review ? ' ctb-review' : '')} data-contributor={c.id} {...sortProps}>
        {grip}
        <button type="button" className="ctb-row-main ui-quiet-disclosure" aria-expanded={false} aria-label={`編輯貢獻者 ${n}：${c.name || '未填姓名'}`} onClick={onSelect}>
          <span className="ctb-row-identity">
            <span className="ctb-row-name ui-disclosure-title">{c.name || <span className="muted">未填姓名</span>}</span>
            {(c.primary ?? 0) === 0 && index === 0 && <span className="ctb-row-main-badge" title="第一位為主要署名">主</span>}
          </span>
          <span className="ctb-row-role">{c.kind === 'organization' ? '機構' : '個人'} · {summary}</span>
          <span className={'ctb-row-bio' + (c.bio ? '' : ' is-empty')}>{c.bio || '簡介未填'}</span>
        </button>
      </li>
    );
  }
  return (
    <li className={'ctb-card' + (review ? ' ctb-review' : '')} data-contributor={c.id} {...sortProps}>
      <div className="ctb-head">
        {grip}
        <select className="input input-sm ctb-kind" aria-label={`貢獻者 ${n} 類型`} value={c.kind} onChange={(e) => set('kind', e.target.value === 'organization' ? 'organization' : 'person')}>
          <option value="person">個人</option>
          <option value="organization">機構</option>
        </select>
        <input className="input" name={`contributor-name-${index}`} aria-label={`貢獻者 ${n} 原始姓名`} placeholder={c.kind === 'organization' ? '機構名稱' : '原始姓名'} value={c.name}
          onChange={(e) => set('name', e.target.value)} />
        <div className="row-actions">
          <button type="button" className="btn btn-quiet btn-sm" onClick={onSelect}>收合</button>
          <button type="button" className="btn btn-icon btn-quiet" aria-label={`複製貢獻者 ${n}`} title="複製" onClick={onDuplicate}><Icon name="copy" /></button>
          <button type="button" className="btn btn-icon btn-quiet" aria-label={`刪除貢獻者 ${n}`} onClick={onRemove}><Icon name="remove" /></button>
        </div>
      </div>
      <div className="ctb-roles" role="group" aria-label={`貢獻者 ${n} 角色`}>
        {c.roles.map((r, i) => (
          <span className={'ctb-role' + (r.review ? ' is-review' : '')} key={i}>
            <label className="ctb-primary" title="主要角色">
              <input type="radio" name={`primary-${c.id}`} checked={(c.primary ?? 0) === i} onChange={() => set('primary', i || undefined)} aria-label={`主要角色 ${i + 1}`} />
            </label>
            <RolePicker label={`貢獻者 ${n} 角色 ${i + 1}`} value={r.role} onChange={(v) => setRole(i, v === 'custom' ? { role: 'custom', labels: r.labels ?? { [book]: r.legacy ?? '' } } : { role: v as RoleId })} />
            {r.role === 'custom' && (
              <>
                <input className="input input-sm" aria-label="自訂角色名稱" placeholder="角色名稱" value={r.labels?.[book] ?? ''} onChange={(e) => setRole(i, { ...r, labels: { ...(r.labels ?? {}), [book]: e.target.value } })} />
                <input className="input input-sm ctb-onix" aria-label="ONIX 代碼" placeholder="ONIX（選填）" value={r.onix ?? ''}
                  title={r.onix && !ONIX_LIST_17.has(r.onix) ? '不是 ONIX List 17 的代碼，輸出時不會使用' : 'ONIX List 17 代碼，例如 A01'}
                  onChange={(e) => setRole(i, { ...r, onix: e.target.value.toUpperCase().trim() || undefined })} />
              </>
            )}
            {r.review && <span className="badge badge-warn" title={`舊資料的著作方式「${r.legacy ?? ''}」無法自動對應`}>待確認</span>}
            {r.review && <button type="button" className="btn btn-quiet btn-sm" onClick={() => setRole(i, { ...r, review: undefined })}>確認</button>}
            {c.roles.length > 1 && <button type="button" className="btn btn-icon btn-quiet" aria-label="刪除此角色" onClick={() => set('roles', c.roles.filter((_, j) => j !== i))}><Icon name="remove" /></button>}
            {i > 0 && <button type="button" className="btn btn-icon btn-quiet" aria-label="角色前移" onClick={() => set('roles', move(c.roles, i, i - 1))}><Icon name="up" /></button>}
          </span>
        ))}
        <button type="button" className="btn btn-quiet btn-sm" onClick={() => set('roles', [...c.roles, { role: 'introduction' }])}><Icon name="plus" /> 角色</button>
      </div>
      <textarea className="input" rows={2} aria-label={`貢獻者 ${n} 簡介`} placeholder="簡介（後勒口、作者簡介頁）" value={c.bio} onChange={(e) => set('bio', e.target.value)} />
      <button type="button" className="btn btn-quiet btn-sm ctb-more" aria-expanded={open} onClick={() => setOpen(!open)}>{open ? '收起詳細資料' : '多語言姓名、識別碼與顯示位置'}</button>
      {open && (
        <div className="ctb-detail">
          <div className="ctb-grid">
            <label>原始姓名語言<LangSelect label="原始姓名語言" value={c.nameLang} follow="未指定" onChange={(v) => set('nameLang', v)} /></label>
            <label>姓<input className="input input-sm" value={c.family ?? ''} onChange={(e) => set('family', e.target.value || undefined)} /></label>
            <label>名<input className="input input-sm" value={c.given ?? ''} onChange={(e) => set('given', e.target.value || undefined)} /></label>
            <label>羅馬字姓名<input className="input input-sm" placeholder="Wang Yanan" value={c.romanized ?? ''} onChange={(e) => set('romanized', e.target.value || undefined)} /></label>
            <label>筆名／出版署名<input className="input input-sm" value={c.pseudonym ?? ''} onChange={(e) => set('pseudonym', e.target.value || undefined)} /></label>
            <label className="toggle"><input type="checkbox" checked={!!c.usePseudonym} onChange={(e) => set('usePseudonym', e.target.checked || undefined)} /> 印刷署名用筆名</label>
            <label>所屬機構<input className="input input-sm" value={c.affiliation ?? ''} onChange={(e) => set('affiliation', e.target.value || undefined)} /></label>
            <label>國家或地區<input className="input input-sm" value={c.country ?? ''} onChange={(e) => set('country', e.target.value || undefined)} /></label>
            <label>出生年<input className="input input-sm num" value={c.born ?? ''} onChange={(e) => set('born', e.target.value || undefined)} /></label>
            <label>逝世年<input className="input input-sm num" value={c.died ?? ''} onChange={(e) => set('died', e.target.value || undefined)} /></label>
            <label>ORCID<input className="input input-sm num" placeholder="0000-0000-0000-0000" value={c.orcid ?? ''} onChange={(e) => set('orcid', e.target.value || undefined)} /></label>
            <label>ISNI<input className="input input-sm num" value={c.isni ?? ''} onChange={(e) => set('isni', e.target.value || undefined)} /></label>
            <label>署名分組<input className="input input-sm" placeholder="不分組" value={c.group ?? ''} onChange={(e) => set('group', e.target.value.trim() ? e.target.value : undefined)} /></label>
            <label>書脊字級 %<input className="input input-sm num" type="number" min={60} max={140} step={5} placeholder="100" value={c.spineScale === undefined ? '' : Math.round(c.spineScale * 100)}
              onChange={(e) => { const v = Number(e.target.value); set('spineScale', e.target.value === '' || !Number.isFinite(v) ? undefined : Math.min(1.4, Math.max(0.6, v / 100))); }} /></label>
          </div>
          <p className="field-hint">署名分組：同一責任方式但要分開排的人填不同分組名稱。書脊字級只影響此人在書脊的姓名大小。</p>
          <p className="field-hint">逝世年份只作參考：系統不會據此自動認定公有領域。</p>
          <table className="ctb-names">
            <caption>多語言姓名（系統不自動翻譯或覆寫；空白時印原始姓名）</caption>
            <thead><tr><th>語言</th><th>顯示姓名</th><th>簡介</th><th>自訂署名</th></tr></thead>
            <tbody>
              {langsShown.map((l) => (
                <tr key={l} className={needsLocalName(c, l) ? 'is-missing' : ''}>
                  <th scope="row">{languageLabel(l)}</th>
                  <td><input className="input input-sm" aria-label={`${LANGUAGES[l].name}姓名`} placeholder={displayName(c, l)} dir={LANGUAGES[l].dir} value={c.names?.[l]?.display ?? ''}
                    onChange={(e) => set('names', { ...(c.names ?? {}), [l]: { ...(c.names?.[l] ?? {}), display: e.target.value || undefined } })} /></td>
                  <td><input className="input input-sm" aria-label={`${LANGUAGES[l].name}簡介`} dir={LANGUAGES[l].dir} value={c.bios?.[l] ?? ''}
                    onChange={(e) => set('bios', { ...(c.bios ?? {}), [l]: e.target.value || undefined } as Contributor['bios'])} /></td>
                  <td><input className="input input-sm" aria-label={`${LANGUAGES[l].name}自訂署名`} placeholder="自動" dir={LANGUAGES[l].dir} value={c.custom?.[l] ?? ''}
                    onChange={(e) => set('custom', { ...(c.custom ?? {}), [l]: e.target.value || undefined } as Contributor['custom'])} /></td>
                </tr>
              ))}
            </tbody>
          </table>
          <label className="ctb-addlang">新增語言版本
            <LangSelect label="新增語言版本" value={undefined} follow="選擇語言" onChange={(l) => l && set('names', { ...(c.names ?? {}), [l]: c.names?.[l] ?? { display: '' } })} />
          </label>
          <fieldset className="ctb-places">
            <legend>出版位置（自動＝依角色預設；印刷位置的設定不影響 ONIX、CSV、EPUB 是否收錄）</legend>
            {PLACEMENTS.map((p) => (
              <label key={p.id}>
                <span>{p.label}{rolesAt(c, p.id).length ? '' : '・不列'}</span>
                <select className="input input-sm" value={placementState(p.id)} onChange={(e) => setPlacement(p.id, e.target.value)}>
                  <option value="auto">自動</option><option value="on">顯示</option><option value="off">不顯示</option>
                </select>
              </label>
            ))}
          </fieldset>
          {project.volumes.length > 1 && (
            <fieldset className="ctb-places">
              <legend>分冊適用範圍（都不勾＝全部分冊）</legend>
              {project.volumes.map((v, i) => (
                <label key={v.id} className="toggle">
                  <input type="checkbox" checked={!!c.volumes?.includes(v.id)} onChange={(e) => {
                    const next = e.target.checked ? [...(c.volumes ?? []), v.id] : (c.volumes ?? []).filter((x) => x !== v.id);
                    onChange({ ...c, volumes: next.length ? next : undefined } as Contributor);
                  }} />
                  {v.label.trim() || `第 ${i + 1} 冊`}
                </label>
              ))}
            </fieldset>
          )}
          {(project.interior?.chapters.length ?? 0) > 0 && (
            <label>篇章責任者（只負責這些章，不進整書署名）
              <select className="input input-sm" multiple size={Math.min(6, project.interior!.chapters.length)} value={c.chapters ?? []}
                onChange={(e) => { const ids = [...e.target.selectedOptions].map((o) => o.value); onChange({ ...c, chapters: ids.length ? ids : undefined } as Contributor); }}>
                {project.interior!.chapters.map((ch) => <option key={ch.id} value={ch.id}>{(/^#\s+(.+)$/m.exec(ch.md)?.[1] ?? ch.id).slice(0, 40)}</option>)}
              </select>
            </label>
          )}
        </div>
      )}
    </li>
  );
}

/** 批量匯入：每行「姓名｜角色｜簡介」，角色用中文（著、整理、導讀……）或角色 ID，多個角色用「、」分隔。 */
export function parseBatch(text: string, lang: LanguageTag, makeId: () => string): Contributor[] {
  return text.split(/\r?\n/).map((line) => line.trim()).filter(Boolean).map((line) => {
    const [name = '', roleText = '著', bio = ''] = line.split(/\s*[|｜\t]\s*/);
    const roles = roleText.split(/[、,，]/).map((x) => x.trim()).filter(Boolean).map((x) => (isRoleId(x) ? { role: x } as ContributorRole : mapLegacyRole(x === '導讀' || x === '导读' ? 'introduction' : x, lang).role));
    const fixed = roles.map((r) => (r.role === 'custom' && r.legacy === 'introduction' ? { role: 'introduction' as const } : r));
    return { ...newContributor(makeId(), name), nameLang: lang, bio, roles: fixed.length ? fixed : [{ role: 'author' }] };
  });
}

function CreditSettingsGroup({ project }: { project: Project }) {
  const edit = useEditor((s) => s.edit);
  const c = project.content;
  const s = c.credits ?? {};
  const book = bookLanguageOf(project);
  const setS = (patch: Partial<CreditSettings>) => edit('content.credits', (p) => {
    const next: CreditSettings = { ...(p.content.credits ?? {}), ...patch };
    for (const k of Object.keys(next) as (keyof CreditSettings)[]) if (next[k] === undefined || next[k] === false) delete next[k];
    p.content.credits = Object.keys(next).length ? next : undefined;
  });
  const setCustom = (k: 'cover' | 'spine' | 'titlePage', v: string) => setS({ custom: { ...(s.custom ?? {}), [k]: v || undefined } });
  return (
    <div className="ctb-settings">
      <div className="ctb-grid">
        <label>封面署名語言<LangSelect label="封面署名語言" value={s.coverLang} follow={`跟隨書籍語言（${LANGUAGES[book].name}）`} onChange={(v) => setS({ coverLang: v })} /></label>
        <label>書脊署名語言<LangSelect label="書脊署名語言" value={s.spineLang} follow="跟隨書籍語言" onChange={(v) => setS({ spineLang: v })} /></label>
        <label>扉頁署名語言<LangSelect label="扉頁署名語言" value={s.titleLang} follow="跟隨書籍語言" onChange={(v) => setS({ titleLang: v })} /></label>
        <label>封面並列第二語言<LangSelect label="封面並列第二語言" value={s.coverLang2} follow="不並列" onChange={(v) => setS({ coverLang2: v })} /></label>
        <label>署名方式
          <select className="input input-sm" value={s.layout ?? 'grouped'} onChange={(e) => setS({ layout: e.target.value === 'perPerson' ? 'perPerson' : undefined })}>
            <option value="grouped">相同角色合併、不同角色分行</option><option value="perPerson">每人一行</option>
          </select>
        </label>
        <label>中日韓署名順序
          <select className="input input-sm" value={s.order ?? 'nameFirst'} onChange={(e) => setS({ order: e.target.value === 'roleFirst' ? 'roleFirst' : undefined })}>
            <option value="nameFirst">姓名在前（王亞南 著）</option><option value="roleFirst">角色在前（主編 王亞南）</option>
          </select>
        </label>
        <label className="toggle"><input type="checkbox" checked={!!s.hideRoles} onChange={(e) => setS({ hideRoles: e.target.checked })} /> 隱藏角色名稱</label>
        <label className="toggle"><input type="checkbox" checked={!!s.hideSecondary} onChange={(e) => setS({ hideSecondary: e.target.checked })} /> 封面、書脊只印主要署名</label>
      </div>
      {(['cover', 'spine', 'titlePage'] as const).map((k) => (
        <label key={k} className="ctb-custom">
          {k === 'cover' ? '封面自訂署名' : k === 'spine' ? '書脊自訂署名' : '扉頁自訂署名'}（一行一組）
          <textarea className="input" rows={2} value={s.custom?.[k] ?? ''} placeholder="留空＝自動署名" onChange={(e) => setCustom(k, e.target.value)} />
          {s.custom?.[k] && <button type="button" className="btn btn-quiet btn-sm" onClick={() => setCustom(k, '')}>恢復自動署名</button>}
        </label>
      ))}
    </div>
  );
}

function Preview({ project }: { project: Project }) {
  const c = project.content;
  const book = bookLanguageOf(project);
  const [lang, setLang] = useState<LanguageTag | ''>('');
  const rows: { label: string; placement: Placement; lang: LanguageTag }[] = lang
    ? (['cover', 'spine', 'titlePage', 'colophon'] as const).map((p) => ({ label: PLACEMENTS.find((x) => x.id === p)!.label, placement: p, lang }))
    : [
      { label: '封面', placement: 'cover', lang: creditLang(c, book, 'cover') },
      { label: '書脊', placement: 'spine', lang: creditLang(c, book, 'spine') },
      { label: '扉頁', placement: 'titlePage', lang: creditLang(c, book, 'titlePage') },
      { label: '版權頁', placement: 'colophon', lang: colophonLang(project) },
    ];
  return (
    <div className="ctb-preview" aria-live="polite">
      <div className="ctb-preview-head">
        <strong>署名即時預覽</strong>
        <LangSelect label="預覽語言" value={lang || undefined} follow="依各位置的設定" onChange={(v) => setLang(v ?? '')} />
      </div>
      <dl>
        {rows.map((r) => {
          const lines = creditLines(c.contributors, { placement: r.placement, lang: r.lang, settings: c.credits });
          return (
            <div key={r.placement + r.lang}>
              <dt>{r.label}<span className="muted">・{LANGUAGES[r.lang].name}</span></dt>
              <dd dir={LANGUAGES[r.lang].dir}>{lines.length ? lines.map((l, i) => <span key={i} className={l.primary ? 'is-primary' : ''}>{l.text}</span>) : <span className="muted">（不顯示）</span>}</dd>
            </div>
          );
        })}
      </dl>
    </div>
  );
}

export function ContributorsPanel({ project }: { project: Project }) {
  const edit = useEditor((s) => s.edit);
  const undo = useEditor((s) => s.undo);
  const redo = useEditor((s) => s.redo);
  const c = project.content;
  const list = c.contributors;
  const book = bookLanguageOf(project);
  const [batch, setBatch] = useState<string | null>(null);
  const [sel, setSel] = useState<string | null>(null);
  const setList = (next: Contributor[], reorder = false) => edit(reorder ? 'content.contributors.reorder' : 'content.contributors', (p) => { p.content.contributors = next; }, { coalesce: !reorder });
  const sortId = useId();
  const sort = useSortableRows<HTMLOListElement>({ id: sortId, label: '貢獻者', count: list.length,
    onMove: (from, to) => setList(move(list, from, to), true) });
  const review = useMemo(() => list.filter((x) => x.roles.some((r) => r.review)).length, [list]);
  return (
    <div className="ctb" data-field-wrap="authors">
      <div className="ctb-toolbar">
        <span className="muted num">{list.length} 位</span>
        <span className="ctb-sig">署名預覽：{creditLines(c.contributors, { placement: 'cover', lang: creditLang(c, book, 'cover'), settings: c.credits }).map((l) => l.text).join('　') || '（不顯示）'}</span>
        <button type="button" className="btn btn-quiet btn-sm" onClick={undo} title="撤銷（Ctrl+Z）">撤銷</button>
        <button type="button" className="btn btn-quiet btn-sm" onClick={redo} title="重做">重做</button>
      </div>
      {review > 0 && <p className="note note-warn" role="status">有 {review} 位貢獻者的角色來自舊資料、無法自動對應，請確認後再正式出版。</p>}
      <ol className="ctb-list" ref={sort.root} aria-label="作者與貢獻者排序">
        {list.map((x, i) => (
          <ContributorCard key={x.id} c={x} index={i} project={project} selected={sel === x.id} onSelect={() => setSel(sel === x.id ? null : x.id)}
            onChange={(next) => setList(list.map((y) => (y.id === x.id ? next : y)))}
            onRemove={() => setList(list.filter((y) => y.id !== x.id))}
            onDuplicate={() => setList([...list.slice(0, i + 1), { ...structuredClone(x), id: uid(), name: x.name + '（副本）' }, ...list.slice(i + 1)])}
            sortProps={sort.rowProps(i)} grip={sort.grip(i)} />
        ))}
      </ol>
      {sort.help}
      <div className="ctb-add">
        <button type="button" className="btn btn-quiet" onClick={() => { const n = { ...newContributor(uid()), nameLang: book }; setList([...list, n]); setSel(n.id); }}><Icon name="plus" /> 新增個人</button>
        <button type="button" className="btn btn-quiet" onClick={() => { const n = { ...newContributor(uid(), '', 'corporate-author'), kind: 'organization' as const, nameLang: book }; setList([...list, n]); setSel(n.id); }}><Icon name="plus" /> 新增機構</button>
        <button type="button" className="btn btn-quiet" onClick={() => setBatch(batch === null ? '' : null)}>批量匯入</button>
      </div>
      {batch !== null && (
        <div className="ctb-batch">
          <textarea className="input" rows={4} aria-label="批量匯入貢獻者" placeholder={'每行一位：姓名｜角色｜簡介\n王亞南｜著\n宋成文｜整理、導讀｜經濟學博士'} value={batch} onChange={(e) => setBatch(e.target.value)} />
          <button type="button" className="btn btn-outline btn-sm" disabled={!batch.trim()} onClick={() => { setList([...list, ...parseBatch(batch, book, uid)]); setBatch(null); }}>加入</button>
        </div>
      )}
      <details className="ctb-settings-wrap">
        <summary>署名設定（語言、合併方式、自訂署名）</summary>
        <CreditSettingsGroup project={project} />
      </details>
      <details className="ctb-settings-wrap">
        <summary>各位置署名預覽（封面、書脊、扉頁、版權頁）</summary>
        <Preview project={project} />
      </details>
    </div>
  );
}
