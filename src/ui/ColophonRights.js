import { jsx as _jsx, jsxs as _jsxs, Fragment as _Fragment } from "react/jsx-runtime";
import { useState } from 'react';
import { colophonTerms, REGION_IDS, regionName, RIGHTS_SCOPES } from '../core/colophonTerms';
import { displayName } from '../core/contributors';
import { PUBLICATION_LANGUAGES } from '../core/extras';
import { languageLabel, LANGUAGES } from '../core/languages';
import { colophonLang, uid } from '../core/project';
import { emptyOriginalWork, emptyRightsRecord, highRisk, PD_BASES, recordIssues, recordReady, RIGHTS_STATUSES, rightsConflicts, SCOPE_LABELS, } from '../core/rights';
import { Icon, move } from './fields';
import { copyrightDefaults } from '../core/colophon';
import { applySmartRights, markManual, restoreSmartRecord, smartRightsProposals, smartRightsStrings, staleRightsRecords } from '../core/smartRights';
import { RightsMatrix } from './ColophonCompliance';
import { effectiveCopyrightYear } from '../core/publishingRules';
import { clearLegacyRights, disableLegacyRights, enableLegacyRights, legacyPdConflict, legacyRightsState, legacyRightsStrings, legacyWorkScopes, migrateLegacyRights, restoreLegacyRights, } from '../core/legacyRights';
import { Group } from './Sections';
import { useEditor } from './store';
import '../styles/contributors.css';
/**
 * 版權頁的權利與語言設定（PSG Contributor & Rights 1.0）：
 * 版權頁語言與第二語言、出版類型、分範圍權利紀錄、原著與版本歷史。
 * 系統不依作者名單、逝世年份或出版者身份自動確認權利；公有領域必須人工填寫地區、依據並確認。
 */
const CC = ['BY', 'BY-SA', 'BY-ND', 'BY-NC', 'BY-NC-SA', 'BY-NC-ND'];
const MEDIA = [{ id: 'all', label: '紙本及電子版' }, { id: 'print', label: '僅紙本' }, { id: 'epub', label: '僅電子版' }];
const GRANTS = [{ id: 'unspecified', label: '未指定' }, { id: 'non-exclusive', label: '非專有' }, { id: 'exclusive', label: '專有' }];
const LANG_CHOICES = PUBLICATION_LANGUAGES;
function useColophonEdit() {
    const edit = useEditor((s) => s.edit);
    return edit;
}
/** 版權頁語言（第二語言、雙語排法、元數據語言）。出版類型與樣式在「出版類型與版權頁樣式」。 */
export function ColophonLanguageGroup({ project }) {
    const edit = useColophonEdit();
    const col = project.content.colophon;
    const lang = colophonLang(project);
    return (_jsxs(Group, { title: "\u7248\u6B0A\u9801\u8A9E\u8A00", children: [_jsxs("div", { className: "field-pair", children: [_jsxs("label", { className: "field", children: [_jsx("span", { className: "field-label", children: "\u7B2C\u4E8C\u8A9E\u8A00\uFF08\u96D9\u8A9E\u7248\u6B0A\u9801\uFF09" }), _jsxs("select", { className: "input", name: "colophon.language2", value: col.language2 ?? '', onChange: (e) => edit('content.colophon.language2', (p) => {
                                    const v = e.target.value;
                                    if (v)
                                        p.content.colophon.language2 = v;
                                    else
                                        delete p.content.colophon.language2;
                                }), children: [_jsx("option", { value: "", children: "\u4E0D\u4F7F\u7528" }), LANG_CHOICES.filter((l) => l.id !== lang).map((l) => _jsx("option", { value: l.id, children: l.label }, l.id))] })] }), col.language2 && (_jsxs("label", { className: "field", children: [_jsx("span", { className: "field-label", children: "\u96D9\u8A9E\u6392\u6CD5" }), _jsxs("select", { className: "input", name: "colophon.bilingual", value: col.bilingual ?? 'stack', onChange: (e) => edit('content.colophon.bilingual', (p) => {
                                    p.content.colophon.bilingual = e.target.value;
                                }), children: [_jsx("option", { value: "stack", children: "\u4E0A\u4E0B\u6392\u5217" }), _jsx("option", { value: "columns", children: "\u5DE6\u53F3\u5169\u6B04" }), _jsx("option", { value: "pages", children: "\u5206\u5169\u9801" })] })] })), _jsxs("label", { className: "field", children: [_jsx("span", { className: "field-label", children: "\u66F8\u76EE\u5143\u6578\u64DA\u8A9E\u8A00" }), _jsxs("select", { className: "input", name: "colophon.metadataLanguage", value: col.metadataLanguage ?? '', onChange: (e) => edit('content.colophon.metadataLanguage', (p) => {
                                    const v = e.target.value;
                                    if (v)
                                        p.content.colophon.metadataLanguage = v;
                                    else
                                        delete p.content.colophon.metadataLanguage;
                                }), children: [_jsx("option", { value: "", children: "\u8DDF\u96A8\u66F8\u7C4D\u8A9E\u8A00" }), LANG_CHOICES.map((l) => _jsx("option", { value: l.id, children: l.label }, l.id))] })] })] }), col.language2 && _jsxs("p", { className: "field-hint", children: ["\u7B2C\u4E8C\u8A9E\u8A00\u53EA\u6392\u81EA\u52D5\u7522\u751F\u7684\u6B04\u4F4D\u8207\u8072\u660E\uFF1B\u81EA\u8A02\u8072\u660E\u4E0D\u6703\u81EA\u52D5\u7FFB\u8B6F\u3002\u4E0A\u4E0B\u6392\u5217\u653E\u4E0D\u4E0B\u6642\uFF0C\u8ACB\u6539\u7528\u300C\u5206\u5169\u9801\u300D\u3002", LANGUAGES[col.language2].support.colophon === 'experimental' ? `${languageLabel(col.language2)}的版權頁用語仍以英文補足，正式出版前請人工核對。` : ''] })] }));
}
function RecordCard({ r, index, count, project, proposals, stale, onChange, onMove, onRemove }) {
    const [open, setOpen] = useState(!r.confirmed);
    const lang = colophonLang(project);
    const terms = colophonTerms(lang);
    const st = smartRightsStrings();
    const issues = recordIssues(r);
    const set = (k, v) => {
        // 人工修改：該欄位不再自動同步；任何內容改動都要重新人工確認
        const next = { ...markManual(r, k), [k]: v };
        if (k !== 'confirmed')
            next.confirmed = false;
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
    const isAuto = (f) => r.auto?.fields.includes(f);
    const autoMark = (f) => (isAuto(f) ? _jsx("span", { className: "rr-auto", children: st.auto }) : null);
    const publisher = project.content.colophon.rights.publisher.trim() || copyrightDefaults(project).publisher;
    const summary = [showHolder ? r.holder.trim() : '', showYear ? r.year.trim() : '', pd ? regionName(terms, r.jurisdiction) : ''].filter(Boolean).join(' · ');
    return (_jsxs("li", { className: "rr-card", "data-record": r.id, "data-auto": r.auto?.key, children: [_jsxs("div", { className: "rr-head", children: [_jsxs("button", { type: "button", className: "btn btn-quiet btn-sm rr-toggle", "aria-expanded": open, onClick: () => setOpen(!open), children: [_jsx(Icon, { name: "chevron" }), " ", _jsx("span", { children: name }), summary && _jsx("span", { className: "rr-summary", children: summary })] }), stale && _jsx("span", { className: "rr-state is-warn rr-stale", title: stale, children: "\u53EF\u80FD\u5DF2\u4E0D\u9069\u7528" }), _jsx("span", { className: 'rr-state' + (done ? ' is-done' : highRisk(r) ? ' is-warn' : ''), children: done ? '已確認' : r.status === 'pending' ? '待確認' : status + '・未核對' }), _jsxs("span", { className: "rr-actions", children: [_jsx("button", { type: "button", className: "btn btn-icon btn-quiet", "aria-label": `權利紀錄 ${n} 上移`, title: "\u4E0A\u79FB", disabled: index === 0, onClick: () => onMove(index - 1), children: _jsx(Icon, { name: "up" }) }), _jsx("button", { type: "button", className: "btn btn-icon btn-quiet", "aria-label": `權利紀錄 ${n} 下移`, title: "\u4E0B\u79FB", disabled: index === count - 1, onClick: () => onMove(index + 1), children: _jsx(Icon, { name: "down" }) }), _jsx("button", { type: "button", className: "btn btn-icon btn-quiet", "aria-label": `刪除權利紀錄 ${n}`, title: "\u522A\u9664", onClick: onRemove, children: _jsx(Icon, { name: "remove" }) })] })] }), open && (_jsxs("div", { className: "rr-body", children: [_jsxs("div", { className: "ctb-grid rr-grid", children: [_jsxs("label", { children: ["\u6B0A\u5229\u7BC4\u570D", _jsx("select", { className: "input input-sm", "aria-label": `權利紀錄 ${n} 範圍`, value: r.scope, onChange: (e) => set('scope', e.target.value), children: RIGHTS_SCOPES.map((s) => _jsx("option", { value: s, children: SCOPE_LABELS[s] }, s)) })] }), _jsxs("label", { children: ["\u7BC4\u570D\u8AAA\u660E", _jsx("input", { className: "input input-sm", placeholder: "\u4F8B\u5982\uFF1A\u7B2C\u4E09\u7AE0\u63D2\u5716", value: r.scopeNote, onChange: (e) => set('scopeNote', e.target.value) })] }), _jsxs("label", { className: "rr-span", children: [_jsxs("span", { children: ["\u6B0A\u5229\u72C0\u614B", autoMark('status')] }), _jsx("select", { className: "input input-sm", "aria-label": `權利紀錄 ${n} 狀態`, value: r.status, onChange: (e) => set('status', e.target.value), children: RIGHTS_STATUSES.map((s) => _jsx("option", { value: s.id, children: s.label }, s.id)) })] }), r.status === 'custom' && _jsxs("label", { children: ["\u81EA\u8A02\u72C0\u614B", _jsx("input", { className: "input input-sm", value: r.customStatus, onChange: (e) => set('customStatus', e.target.value) })] }), showHolder && (_jsxs("label", { className: "rr-span", children: [_jsxs("span", { children: ["\u6B0A\u5229\u4EBA", autoMark('holder')] }), _jsxs("span", { className: "rr-inline", children: [_jsx("input", { className: "input input-sm", "aria-label": `權利紀錄 ${n} 權利人`, value: r.holder, onChange: (e) => set('holder', e.target.value) }), !r.holder.trim() && publisher && _jsx("button", { type: "button", className: "btn btn-quiet btn-sm", onClick: () => set('holder', publisher), children: st.fillPublisher })] })] })), showYear && _jsxs("label", { children: [_jsxs("span", { children: ["\u6B0A\u5229\u5E74\u4EFD", autoMark('year')] }), _jsx("input", { className: "input input-sm num", inputMode: "numeric", "aria-label": `權利紀錄 ${n} 年份`, placeholder: "2027", value: r.year, onChange: (e) => set('year', e.target.value) })] }), r.status === 'cc' && (_jsxs("label", { children: ["CC \u6388\u6B0A", _jsx("select", { className: "input input-sm", value: r.licence, onChange: (e) => set('licence', e.target.value), children: CC.map((id) => _jsxs("option", { value: id, children: ["CC ", id, " 4.0"] }, id)) })] })), r.status === 'licensed' && (_jsxs("label", { children: ["\u6388\u6B0A\u65B9\u5F0F", _jsx("select", { className: "input input-sm", value: r.grant, onChange: (e) => set('grant', e.target.value), children: GRANTS.map((g) => _jsx("option", { value: g.id, children: g.label }, g.id)) })] })), _jsxs("label", { className: "rr-span", children: [_jsxs("span", { children: ["\u9069\u7528\u6CD5\u57DF", autoMark('jurisdiction')] }), _jsx("input", { className: "input input-sm", "aria-label": `權利紀錄 ${n} 適用地區`, list: "rr-regions", placeholder: pd ? '必填，可多個：HK, CN' : '選填，可多個：HK, CN；留空＝未限定', value: r.jurisdiction, onChange: (e) => set('jurisdiction', e.target.value) })] }), pd && (_jsxs("label", { className: "rr-span", children: ["\u516C\u6709\u9818\u57DF\u4F9D\u64DA\u985E\u5225", _jsxs("select", { className: "input input-sm", "aria-label": `權利紀錄 ${n} 公有領域依據類別`, value: r.pdBasis ?? '', onChange: (e) => set('pdBasis', (e.target.value || undefined)), children: [_jsx("option", { value: "", children: "\u8ACB\u9078\u64C7" }), PD_BASES.map((b) => _jsx("option", { value: b.id, children: b.label }, b.id))] })] }))] }), stale && (_jsxs("p", { className: "rr-issues rr-stale-note", children: [stale, !r.confirmed && _jsx("button", { type: "button", className: "btn btn-quiet btn-sm", onClick: onRemove, children: "\u79FB\u9664\u9019\u7B46\u7D00\u9304" })] })), (pd || r.status === 'licensed') && (_jsxs("label", { className: "rr-wide", children: [pd ? '公有領域認定依據（必填，例如法條與期限計算）' : '授權依據', _jsx("textarea", { className: "input", rows: 2, "aria-label": `權利紀錄 ${n} 依據`, value: r.basis, onChange: (e) => set('basis', e.target.value) })] })), _jsxs("details", { className: "rr-advanced", children: [_jsx("summary", { children: st.advanced }), _jsxs("div", { className: "ctb-grid rr-grid", children: [_jsxs("label", { children: ["\u767C\u884C\u5730\u5340", _jsx("input", { className: "input input-sm", value: r.territory, onChange: (e) => set('territory', e.target.value) })] }), _jsxs("label", { className: "rr-span", children: [_jsxs("span", { children: ["\u9069\u7528\u7248\u672C", autoMark('medium')] }), _jsx("select", { className: "input input-sm", value: r.medium, onChange: (e) => set('medium', e.target.value), children: MEDIA.map((m) => _jsx("option", { value: m.id, children: m.label }, m.id)) })] }), r.status === 'licensed' && _jsxs(_Fragment, { children: [_jsxs("label", { children: ["\u8D77\u59CB\u65E5\u671F", _jsx("input", { className: "input input-sm", type: "date", value: r.start, onChange: (e) => set('start', e.target.value) })] }), _jsxs("label", { children: ["\u7D42\u6B62\u65E5\u671F", _jsx("input", { className: "input input-sm", type: "date", value: r.end, onChange: (e) => set('end', e.target.value) })] })] }), _jsxs("label", { children: ["\u6838\u67E5\u65E5\u671F", _jsx("input", { className: "input input-sm", type: "date", value: r.verified, onChange: (e) => set('verified', e.target.value) })] }), _jsxs("label", { className: "rr-span", children: ["\u8B49\u660E\u6587\u4EF6", _jsx("input", { className: "input input-sm", placeholder: "\u5408\u7D04\u7DE8\u865F\u3001\u6A94\u6848\u4F4D\u7F6E", value: r.evidence, onChange: (e) => set('evidence', e.target.value) })] })] }), project.content.contributors.length > 0 && (_jsxs("fieldset", { className: "ctb-places", children: [_jsx("legend", { children: "\u76F8\u95DC\u8CA2\u737B\u8005\uFF08\u4E0D\u4EE3\u8868\u4ED6\u5011\u662F\u6B0A\u5229\u4EBA\uFF09" }), project.content.contributors.map((c) => (_jsxs("label", { className: "toggle", children: [_jsx("input", { type: "checkbox", checked: r.contributorIds.includes(c.id), onChange: (e) => set('contributorIds', e.target.checked ? [...r.contributorIds, c.id] : r.contributorIds.filter((x) => x !== c.id)) }), displayName(c, lang) || '（未命名）'] }, c.id)))] })), [lang, project.content.colophon.language2].filter((l) => !!l).map((l) => (_jsxs("label", { className: "rr-wide", children: ["\u81EA\u8A02\u516C\u958B\u8072\u660E\uFF08", languageLabel(l), "\uFF0C\u9078\u586B\uFF1B\u7559\u7A7A\uFF1D\u81EA\u52D5\u7522\u751F\uFF09", _jsx("textarea", { className: "input", rows: 2, lang: l, dir: LANGUAGES[l].dir, value: r.publicText[l] ?? '', onChange: (e) => set('publicText', { ...r.publicText, [l]: e.target.value || undefined }) })] }, l)))] }), todo.length > 0 && _jsx("ul", { className: "rr-issues", children: todo.map((i) => _jsx("li", { children: i.replace(/^[^：]+：/, '') }, i)) }), _jsxs("div", { className: "rr-foot", children: [_jsxs("label", { className: "toggle toggle-field", children: [_jsx("input", { type: "checkbox", checked: r.confirmed, disabled: !recordReady(r), onChange: (e) => set('confirmed', e.target.checked) }), _jsxs("span", { children: ["\u6211\u5DF2\u6838\u5C0D\u6B64\u6B0A\u5229\u7D00\u9304", pd ? `（在${regionName(terms, r.jurisdiction) || '所填地區'}屬公有領域）` : ''] })] }), r.auto && !r.confirmed && proposals.some((x) => x.key === r.auto.key) && (_jsx("button", { type: "button", className: "btn btn-quiet btn-sm", onClick: () => onChange(restoreSmartRecord(r, proposals)), children: st.restore }))] })] }))] }));
}
/** 分範圍的權利紀錄編輯器；版權聲明方式選「依權利紀錄生成」時使用。 */
export function RightsRecordsEditor({ project }) {
    const edit = useColophonEdit();
    const rights = project.content.colophon.rights;
    const records = rights.records ?? [];
    const setRecords = (next) => edit('content.colophon.rights.records', (p) => { p.content.colophon.rights.records = next; });
    // 舊版權利人衝突由下方「舊版權利資料」區塊顯示並提供處理按鈕，這裡只列紀錄之間的矛盾
    const conflicts = rightsConflicts(records);
    const lang = colophonLang(project);
    const terms = colophonTerms(lang);
    const st = smartRightsStrings();
    const unconfirmed = records.filter(highRisk).length;
    const proposals = smartRightsProposals(project);
    const stale = staleRightsRecords(records, proposals, project.content.colophon.jurisdiction);
    const [result, setResult] = useState('');
    const configure = (mode) => {
        const out = applySmartRights(records, proposals, mode, uid);
        if (out.added || out.updated)
            setRecords(out.records);
        setResult(out.added || out.updated || out.kept ? st.result(out.added, out.updated, out.kept) : st.nothing);
    };
    const confirmedCount = records.filter((r) => r.confirmed && recordReady(r)).length;
    return (_jsxs("div", { className: "rr", "data-field-wrap": "rights-records", children: [_jsxs("div", { className: "rr-smart", children: [_jsx("button", { type: "button", className: "btn btn-outline btn-sm", onClick: () => configure('sync'), children: st.configure }), _jsx("button", { type: "button", className: "btn btn-quiet btn-sm", onClick: () => configure('fill'), children: st.fillOnly })] }), result && _jsx("p", { className: "rr-result", role: "status", children: result }), _jsx("p", { className: "field-hint", children: st.hint }), _jsx("datalist", { id: "rr-regions", children: REGION_IDS.map((id) => _jsx("option", { value: id, children: terms.regions[id] }, id)) }), _jsx(LegacyRightsPanel, { project: project }), conflicts.length > 0 && _jsx("ul", { className: "note note-warn", role: "alert", children: conflicts.map((c) => _jsx("li", { children: c }, c)) }), _jsx(RightsMatrix, { project: project }), records.length > 0 && _jsxs("p", { className: "rr-overview", children: [_jsxs("span", { className: 'rr-state' + (unconfirmed ? ' is-warn' : ' is-done'), children: [confirmedCount, " / ", records.length, " \u7B46\u5DF2\u78BA\u8A8D"] }), unconfirmed > 0 && _jsx("span", { children: "\u6B63\u5F0F\u8F38\u51FA\u524D\u9700\u9010\u7B46\u6838\u5C0D\uFF0C\u8349\u7A3F\u6703\u6A19\u793A\u300C\u5F85\u6838\u67E5\u300D\u3002" })] }), _jsx("ol", { className: "rr-list", children: records.map((r, i) => (_jsx(RecordCard, { r: r, index: i, count: records.length, project: project, proposals: proposals, stale: stale.find((x) => x.id === r.id)?.reason, onChange: (next) => setRecords(records.map((x) => (x.id === r.id ? next : x))), onMove: (to) => setRecords(move(records, i, to)), onRemove: () => setRecords(records.filter((x) => x.id !== r.id)) }, r.id))) }), _jsxs("button", { type: "button", className: "btn btn-quiet", onClick: () => setRecords([...records, emptyRightsRecord(uid())]), children: [_jsx(Icon, { name: "plus" }), " \u65B0\u589E\u6B0A\u5229\u7D00\u9304"] }), _jsx("p", { className: "field-hint", children: "\u516C\u6709\u9818\u57DF\u8207 CC0 \u662F\u4E0D\u540C\u72C0\u614B\u3002\u7CFB\u7D71\u4E0D\u6703\u4F9D\u4F5C\u8005\u901D\u4E16\u5E74\u4EFD\u81EA\u52D5\u5224\u5B9A\u516C\u6709\u9818\u57DF\uFF0C\u4E5F\u4E0D\u6703\u4EE5\u65B0\u7248\u540D\u7FA9\u91CD\u65B0\u4E3B\u5F35\u539F\u8457\u8457\u4F5C\u6B0A\u3002" })] }));
}
/** 原著與版本歷史（翻譯、重刊、校勘、修訂版用）。 */
export function OriginalWorkGroup({ project }) {
    const edit = useColophonEdit();
    const o = project.content.original;
    const lang = colophonLang(project);
    const set = (k, v) => edit('content.original.' + k, (p) => {
        const next = { ...(p.content.original ?? emptyOriginalWork()), [k]: v };
        if (k === 'firstPublished')
            next.firstPublishedConfirmed = false;
        p.content.original = next;
    });
    if (!o) {
        return (_jsxs(Group, { title: "\u539F\u8457\u8207\u7248\u672C\u6B77\u53F2", children: [_jsx("p", { className: "field-hint", children: "\u7FFB\u8B6F\u3001\u91CD\u520A\u3001\u6821\u52D8\u6574\u7406\u3001\u4FEE\u8A02\u7248\u9700\u8981\u8A18\u9304\u539F\u8457\u8CC7\u8A0A\u3002" }), _jsxs("button", { type: "button", className: "btn btn-outline btn-sm", onClick: () => edit('content.original', (p) => { p.content.original = emptyOriginalWork(); }), children: [_jsx(Icon, { name: "plus" }), " \u586B\u5BEB\u539F\u8457\u8CC7\u8A0A"] })] }));
    }
    const text = (k, label, placeholder) => (_jsxs("label", { children: [label, _jsx("input", { className: "input input-sm", value: String(o[k] ?? ''), placeholder: placeholder, onChange: (e) => set(k, e.target.value) })] }, k));
    return (_jsxs(Group, { title: "\u539F\u8457\u8207\u7248\u672C\u6B77\u53F2", children: [_jsxs("div", { className: "ctb-grid ow-grid", children: [text('title', '原著書名'), _jsxs("label", { children: ["\u539F\u8457\u8A9E\u8A00", _jsxs("select", { className: "input input-sm", value: o.language ?? '', onChange: (e) => set('language', (e.target.value || undefined)), children: [_jsx("option", { value: "", children: "\u672A\u6307\u5B9A" }), LANG_CHOICES.map((l) => _jsx("option", { value: l.id, children: l.label }, l.id))] })] }), text('firstPublished', '原著首次出版', '1948 或 1948-01'), text('publisher', '原出版者'), text('place', '原出版地'), text('edition', '原版本'), text('baseText', '整理底本'), text('editionYear', '本版出版年份'), text('identifier', '原版 ISBN 或識別碼')] }), project.content.contributors.length > 0 ? (_jsxs("fieldset", { className: "ctb-places", children: [_jsx("legend", { children: "\u539F\u8457\u4F5C\u8005" }), project.content.contributors.map((c) => (_jsxs("label", { className: "toggle", children: [_jsx("input", { type: "checkbox", checked: o.authorIds.includes(c.id), onChange: (e) => set('authorIds', e.target.checked ? [...o.authorIds, c.id] : o.authorIds.filter((x) => x !== c.id)) }), displayName(c, lang) || '（未命名）'] }, c.id)))] })) : text('authorText', '原著作者'), _jsx(EditionHistory, { history: o.history ?? [], onChange: (h) => set('history', h) }), _jsxs("label", { className: "rr-wide", children: ["\u53C3\u6821\u7248\u672C\uFF08\u4E00\u884C\u4E00\u500B\uFF09", _jsx("textarea", { className: "input", rows: 2, value: o.collated, onChange: (e) => set('collated', e.target.value) })] }), _jsxs("label", { className: "rr-wide", children: ["\u6574\u7406\u8AAA\u660E", _jsx("textarea", { className: "input", rows: 2, value: o.notes, onChange: (e) => set('notes', e.target.value) })] }), _jsxs("label", { className: "rr-wide", children: ["\u6587\u737B\u4F86\u6E90", _jsx("textarea", { className: "input", rows: 2, value: o.sources, onChange: (e) => set('sources', e.target.value) })] }), _jsxs("label", { className: "toggle toggle-field", children: [_jsx("input", { type: "checkbox", checked: o.firstPublishedConfirmed, disabled: !o.firstPublished.trim(), onChange: (e) => set('firstPublishedConfirmed', e.target.checked) }), _jsx("span", { children: "\u9996\u6B21\u51FA\u7248\u5E74\u4EFD\u5DF2\u6838\u5C0D\u539F\u59CB\u6587\u737B" })] }), _jsx("p", { className: "field-hint", children: "\u6B77\u53F2\u5E74\u4EFD\u7531\u4F60\u586B\u5BEB\uFF0C\u7CFB\u7D71\u4E0D\u6703\u5728\u8DE8\u5E74\u5EA6\u958B\u555F\u6642\u81EA\u52D5\u66F4\u6539\u3002" }), _jsx("button", { type: "button", className: "btn btn-quiet btn-sm", onClick: () => edit('content.original', (p) => { delete p.content.original; }), children: "\u79FB\u9664\u539F\u8457\u8CC7\u8A0A" })] }));
}
/** 版本歷史：初版之後的重要版本（初版寫在「原著首次出版」，不必重複）。 */
function EditionHistory({ history, onChange }) {
    const setAt = (i, k, v) => onChange(history.map((e, j) => (j === i ? { ...e, [k]: v } : e)));
    return (_jsxs("fieldset", { className: "ctb-places ow-history", children: [_jsx("legend", { children: "\u7248\u672C\u6B77\u53F2\uFF08\u521D\u7248\u4E4B\u5F8C\u7684\u91CD\u8981\u7248\u672C\uFF09" }), history.map((e, i) => (_jsxs("div", { className: "ow-history-row", children: [_jsx("input", { className: "input input-sm num", "aria-label": `版本 ${i + 1} 年份`, placeholder: "1981", value: e.year, onChange: (x) => setAt(i, 'year', x.target.value) }), _jsx("input", { className: "input input-sm", "aria-label": `版本 ${i + 1} 出版者`, placeholder: "\u51FA\u7248\u8005", value: e.publisher, onChange: (x) => setAt(i, 'publisher', x.target.value) }), _jsx("input", { className: "input input-sm", "aria-label": `版本 ${i + 1} 說明`, placeholder: "\u4FEE\u8A02\u7248", value: e.label, onChange: (x) => setAt(i, 'label', x.target.value) }), _jsx("button", { type: "button", className: "btn btn-icon btn-quiet", "aria-label": `刪除版本 ${i + 1}`, onClick: () => onChange(history.filter((_, j) => j !== i)), children: _jsx(Icon, { name: "remove" }) })] }, i))), _jsxs("button", { type: "button", className: "btn btn-quiet btn-sm", onClick: () => onChange([...history, { year: '', label: '', publisher: '' }]), children: [_jsx(Icon, { name: "plus" }), " \u65B0\u589E\u7248\u672C"] })] }));
}
/**
 * 舊版權利欄位處理：核對（列出原值）、遷移成權利紀錄、停用、清除（保留備份）、從備份恢復。
 * 不改動貢獻者與既有權利紀錄；遷移出的紀錄一律未確認。
 */
export function LegacyRightsPanel({ project }) {
    const edit = useColophonEdit();
    const col = project.content.colophon;
    const rights = col.rights;
    const state = legacyRightsState(rights);
    const records = rights.records ?? [];
    const scopes = legacyWorkScopes(records);
    const [scope, setScope] = useState(scopes[0]);
    const workScope = scopes.includes(scope) ? scope : scopes[0];
    const t = legacyRightsStrings();
    if (state === 'none')
        return null;
    // 不是依權利紀錄生成時，舊欄位本來就是有效資料：只在停用或有備份時出現
    if (rights.mode !== 'records' && state === 'pending')
        return null;
    const apply = (fn) => edit('content.colophon.rights', (p) => { p.content.colophon.rights = fn(p.content.colophon.rights); });
    const now = () => new Date().toISOString();
    const shown = state === 'cleared' ? rights.legacyBackup : rights;
    const rows = [
        [t.workHolder, shown.workHolder], [t.workYear, shown.workYear], [t.editionHolder, shown.editionHolder], [t.editionYear, shown.editionYear],
    ];
    const conflict = legacyPdConflict(rights);
    const message = state === 'cleared' ? (rights.legacyBackup.action === 'migrated' ? t.migrated : t.cleared)
        : state === 'disabled' ? t.disabled : conflict ? t.pdConflict : t.pending;
    return (_jsxs("section", { className: "rr-legacy", "data-legacy-state": state, "aria-label": t.title, children: [_jsx("div", { className: "rr-legacy-head", children: _jsx("span", { className: 'rr-state' + (state === 'pending' ? ' is-warn' : ''), children: t.title }) }), _jsx("p", { className: 'rr-legacy-note' + (conflict ? ' is-warn' : ''), role: conflict ? 'alert' : 'status', children: message }), _jsx("dl", { className: "rr-legacy-values", children: rows.filter(([, v]) => v.trim()).map(([k, v]) => _jsxs("div", { children: [_jsx("dt", { children: k }), _jsx("dd", { children: v })] }, k)) }), _jsxs("div", { className: "rr-legacy-actions", children: [state === 'pending' && _jsxs(_Fragment, { children: [shown.workHolder.trim() && (_jsxs("label", { className: "rr-legacy-scope", children: [t.migrateTo, _jsx("select", { className: "input input-sm", value: workScope, onChange: (e) => setScope(e.target.value), children: scopes.map((sc) => _jsx("option", { value: sc, children: SCOPE_LABELS[sc] }, sc)) })] })), _jsx("button", { type: "button", className: "btn btn-outline btn-sm", onClick: () => {
                                    // 舊欄位年份留空時沿用版權頁的自動年份（與舊版聲明相同）
                                    const year = effectiveCopyrightYear(col, '');
                                    const years = { work: year, edition: year };
                                    apply((r) => migrateLegacyRights(r, { workScope, years, now: now(), newId: uid }));
                                }, children: t.migrate }), _jsx("button", { type: "button", className: "btn btn-quiet btn-sm", onClick: () => apply(disableLegacyRights), children: t.disable }), _jsx("button", { type: "button", className: "btn btn-quiet btn-sm", onClick: () => apply((r) => clearLegacyRights(r, now())), children: t.clear })] }), state === 'disabled' && _jsxs(_Fragment, { children: [_jsx("button", { type: "button", className: "btn btn-quiet btn-sm", onClick: () => apply(enableLegacyRights), children: t.enable }), _jsx("button", { type: "button", className: "btn btn-quiet btn-sm", onClick: () => apply((r) => clearLegacyRights(r, now())), children: t.clear })] }), state === 'cleared' && _jsx("button", { type: "button", className: "btn btn-quiet btn-sm", onClick: () => apply(restoreLegacyRights), children: t.restore })] }), _jsx("p", { className: "field-hint", children: t.untouched })] }));
}
