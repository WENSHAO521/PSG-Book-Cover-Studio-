import { jsx as _jsx, jsxs as _jsxs } from "react/jsx-runtime";
import { useState } from 'react';
import { colophonTerms, COLOPHON_TYPE_TEMPLATES, PUBLICATION_TYPES, REGION_IDS, regionName } from '../core/colophonTerms';
import { effectiveTypeStyle, recommendPublicationType, recommendTypeStyle, typeStyleLabel } from '../core/colophonStyles';
import { COMPLIANCE_AREAS, complianceReport } from '../core/compliance';
import { copyrightDefaults } from '../core/colophon';
import { assignmentReady, emptyIsbnAssignment, isbnAssignmentFor, isbnAssignmentStatus, isbnGroup, isbnUses } from '../core/isbn';
import { bibliographicTitle, volumeName } from '../core/project';
import { PUBLICATION_TYPE_LABELS, recordCovers, RIGHTS_STATUSES, SCOPE_LABELS, recordReady } from '../core/rights';
import { formatRegions, marketsOf, parseRegions } from '../core/rightsRegions';
import { Group } from './Sections';
import { useEditor } from './store';
import '../styles/contributors.css';
/**
 * 智能版權頁 2.0 的介面：出版合規檢查、出版類型與樣式、發行地區、ISBN 正式獲配、多法域權利矩陣。
 * 全部讀寫同一份書稿資料，檢查結果與正式輸出的阻擋條件是同一份報告（core/compliance.ts）。
 */
const LEVEL_LABEL = { error: '須處理', warn: '請核對', info: '提示' };
/** 出版合規檢查：須處理的項目會阻擋複製、列印、正文 PDF 與 EPUB 的正式輸出。 */
export function CompliancePanel({ project }) {
    const items = complianceReport(project);
    const errors = items.filter((x) => x.level === 'error');
    const [all, setAll] = useState(false);
    const shown = all ? items : items.filter((x) => x.level !== 'info');
    const areas = [...new Set(shown.map((x) => x.area))];
    return (_jsxs("section", { className: "cmp", "aria-label": "\u51FA\u7248\u5408\u898F\u6AA2\u67E5", "data-blocked": errors.length > 0, children: [_jsxs("div", { className: "cmp-head", children: [_jsx("h2", { className: "cmp-title", children: "\u51FA\u7248\u5408\u898F\u6AA2\u67E5" }), _jsx("span", { className: 'rr-state' + (errors.length ? ' is-warn' : ' is-done'), role: "status", children: errors.length ? `已阻擋正式輸出：${errors.length} 項須處理` : '可以正式輸出' })] }), shown.length === 0 ? _jsx("p", { className: "cmp-empty", children: "\u6B0A\u5229\u7D00\u9304\u3001\u51FA\u7248\u985E\u578B\u3001\u767C\u884C\u5730\u5340\u8207 ISBN \u5747\u672A\u767C\u73FE\u554F\u984C\u3002" }) : areas.map((area) => (_jsxs("div", { className: "cmp-area", children: [_jsx("h3", { children: COMPLIANCE_AREAS[area] }), _jsx("ul", { children: shown.filter((x) => x.area === area).map((x) => (_jsxs("li", { className: 'cmp-item is-' + x.level, children: [_jsx("span", { className: "cmp-level", children: LEVEL_LABEL[x.level] }), _jsx("span", { children: x.message })] }, x.message))) })] }, area))), items.some((x) => x.level === 'info') && (_jsx("button", { type: "button", className: "btn btn-quiet btn-sm", onClick: () => setAll(!all), children: all ? '隱藏提示' : `顯示提示（${items.filter((x) => x.level === 'info').length}）` }))] }));
}
/**
 * 出版類型（這本書是什麼出版物）與出版類型樣式（版權頁怎麼排）。
 * 權利狀態、授權方式與司法管轄區不在這裡設定：它們屬於權利紀錄與出版法域。
 */
export function PublicationTypeGroup({ project }) {
    const edit = useEditor((s) => s.edit);
    const col = project.content.colophon;
    const type = col.rights.publicationType;
    const suggested = recommendPublicationType(project);
    const style = effectiveTypeStyle(project);
    const autoStyle = recommendTypeStyle(project);
    return (_jsxs(Group, { title: "\u51FA\u7248\u985E\u578B\u8207\u7248\u6B0A\u9801\u6A23\u5F0F", children: [_jsxs("div", { className: "field-pair", children: [_jsxs("label", { className: "field", children: [_jsx("span", { className: "field-label", children: "\u51FA\u7248\u985E\u578B" }), _jsxs("select", { className: "input", name: "colophon.rights.publicationType", value: type ?? '', onChange: (e) => edit('content.colophon.rights.publicationType', (p) => {
                                    const v = e.target.value;
                                    if (v)
                                        p.content.colophon.rights.publicationType = v;
                                    else
                                        delete p.content.colophon.rights.publicationType;
                                }), children: [_jsx("option", { value: "", children: "\u672A\u6307\u5B9A" }), PUBLICATION_TYPES.map((t) => _jsx("option", { value: t, children: PUBLICATION_TYPE_LABELS[t] }, t))] })] }), _jsxs("label", { className: "field", children: [_jsx("span", { className: "field-label", children: "\u51FA\u7248\u985E\u578B\u6A23\u5F0F" }), _jsxs("select", { className: "input", name: "colophon.layout.typeTemplate", value: col.layout.typeTemplate ?? '', onChange: (e) => edit('content.colophon.layout.typeTemplate', (p) => {
                                    const v = e.target.value;
                                    if (v)
                                        p.content.colophon.layout.typeTemplate = v;
                                    else
                                        delete p.content.colophon.layout.typeTemplate;
                                }), children: [_jsxs("option", { value: "", children: ["\u81EA\u52D5\uFF08", typeStyleLabel(autoStyle), "\uFF09"] }), COLOPHON_TYPE_TEMPLATES.map((t) => _jsx("option", { value: t.id, children: t.label }, t.id))] })] })] }), type !== suggested && (_jsxs("p", { className: "field-hint cmp-suggest", children: ["\u4F9D\u8CA2\u737B\u8005\u8207\u539F\u8457\u8CC7\u6599\uFF0C\u5EFA\u8B70\u51FA\u7248\u985E\u578B\u70BA\u300C", PUBLICATION_TYPE_LABELS[suggested], "\u300D\u3002", _jsx("button", { type: "button", className: "btn btn-quiet btn-sm", onClick: () => edit('content.colophon.rights.publicationType', (p) => { p.content.colophon.rights.publicationType = suggested; }), children: "\u5957\u7528\u5EFA\u8B70" })] })), _jsxs("p", { className: "field-hint", children: ["\u51FA\u7248\u985E\u578B\u6C7A\u5B9A\u5FC5\u9808\u8A18\u9304\u54EA\u4E9B\u6B0A\u5229\uFF08\u4F8B\u5982\u6821\u52D8\u6574\u7406\u672C\u9808\u6709\u539F\u8457\u8207\u5B78\u8853\u6574\u7406\u5167\u5BB9\uFF09\uFF1B\u6A23\u5F0F\u53EA\u6C7A\u5B9A\u7248\u6B0A\u9801\u7684\u6B04\u4F4D\u3001\u7F72\u540D\u8207\u6B21\u5E8F\uFF0C", style.auto ? '目前依出版類型自動選用' : '已手動指定', "\u300C", typeStyleLabel(style.id), "\u300D\u3002\u6B0A\u5229\u72C0\u614B\u8207\u6388\u6B0A\u65B9\u5F0F\u5728\u6B0A\u5229\u7D00\u9304\u4E2D\u9010\u6CD5\u57DF\u8A18\u9304\u3002"] })] }));
}
/** 發行地區：勾選法域（寫回版權頁「發行市場」），無法辨識的文字保留。 */
export function MarketsField({ project }) {
    const edit = useEditor((s) => s.edit);
    const col = project.content.colophon;
    const parsed = parseRegions(col.distributionMarkets);
    const markets = marketsOf(col);
    const terms = colophonTerms('zh-Hant');
    const toggle = (id, on) => edit('content.colophon.distributionMarkets', (p) => {
        const cur = parseRegions(p.content.colophon.distributionMarkets);
        const ids = on ? [...cur.ids.filter((x) => x !== id), id] : cur.ids.filter((x) => x !== id);
        p.content.colophon.distributionMarkets = formatRegions(REGION_IDS.filter((x) => ids.includes(x)), cur.other);
    });
    return (_jsxs("fieldset", { className: "ctb-places cmp-markets", children: [_jsx("legend", { children: "\u767C\u884C\u5730\u5340\uFF08\u540C\u4E00\u539F\u8457\u5728\u5404\u767C\u884C\u5730\u5340\u7684\u6B0A\u5229\u9808\u5206\u5225\u8A18\u9304\uFF09" }), REGION_IDS.map((id) => (_jsxs("label", { className: "toggle", children: [_jsx("input", { type: "checkbox", name: 'colophon.markets.' + id, checked: parsed.ids.includes(id), onChange: (e) => toggle(id, e.target.checked) }), " ", terms.regions[id]] }, id))), !parsed.ids.length && _jsxs("p", { className: "field-hint", children: ["\u672A\u52FE\u9078\u6642\u4EE5\u51FA\u7248\u6CD5\u57DF\uFF08", markets.map((m) => regionName(terms, m)).join('、') || '未指定', "\uFF09\u70BA\u767C\u884C\u5730\u5340\u3002"] }), parsed.other.length > 0 && _jsxs("p", { className: "field-hint note-warn", children: ["\u7121\u6CD5\u8FA8\u8B58\u7684\u767C\u884C\u5730\u5340\uFF1A", parsed.other.join('、')] })] }));
}
function isbnTitle(project, use) {
    const title = bibliographicTitle(project.content, project.name);
    return use.product !== 'set' && project.volumes.length > 1 && use.volumeIndex !== undefined ? title + '．' + volumeName(project, use.volumeIndex) : title;
}
function IsbnRow({ project, use }) {
    const edit = useEditor((s) => s.edit);
    const col = project.content.colophon;
    const record = isbnAssignmentFor(col.isbnRecords, use);
    const status = isbnAssignmentStatus(col.isbnRecords, use);
    const group = isbnGroup(use.digits);
    const title = isbnTitle(project, use);
    const publisher = col.rights.publisher.trim() || copyrightDefaults(project).publisher;
    const label = use.product === 'set' ? '全套' : (project.volumes.length > 1 && use.volumeIndex !== undefined ? volumeName(project, use.volumeIndex) + ' ' : '') + (use.product === 'epub' ? 'EPUB' : '印刷版');
    const a = record ?? { ...emptyIsbnAssignment(use.digits, use.product, use.volumeId), agency: col.isbnAgency?.trim() || group?.agency || '' };
    const save = (next) => edit('content.colophon.isbnRecords.' + use.digits, (p) => {
        const list = (p.content.colophon.isbnRecords ?? []).filter((x) => x.isbn !== use.digits);
        p.content.colophon.isbnRecords = [...list, next];
    });
    // 任何改動都要重新確認
    const set = (k, v) => save({ ...a, [k]: v, confirmed: k === 'confirmed' ? v : false });
    const stateText = { invalid: '格式有誤', 'format-valid': '格式有效・未確認獲配', assigned: '已正式獲配', mismatch: '登記用途不符' }[status];
    const valid = status !== 'invalid';
    const [open, setOpen] = useState(status !== 'assigned');
    return (_jsxs("li", { className: "rr-card isbn-rec", "data-isbn": use.digits, "data-isbn-state": status, children: [_jsxs("div", { className: "rr-head", children: [_jsxs("button", { type: "button", className: "btn btn-quiet btn-sm rr-toggle", "aria-expanded": open, onClick: () => setOpen(!open), children: [_jsx("span", { children: label }), _jsx("span", { className: "rr-summary num", children: use.raw.trim() })] }), _jsx("span", { className: 'rr-state' + (status === 'assigned' ? ' is-done' : ' is-warn'), children: stateText })] }), open && valid && (_jsxs("div", { className: "rr-body", children: [group && _jsxs("p", { className: "field-hint", children: ["\u7D44\u5340\uFF1A", group.label, group.agency ? `（編配機構：${group.agency}）` : '', "\u3002\u4F9D\u7D44\u5340\u865F\u63A8\u5B9A\uFF0C\u4EE5\u7372\u914D\u901A\u77E5\u70BA\u6E96\u3002"] }), _jsxs("div", { className: "ctb-grid rr-grid", children: [_jsxs("label", { className: "rr-span", children: ["\u7DE8\u914D\u6A5F\u69CB", _jsx("input", { className: "input input-sm", "aria-label": `${label}書號編配機構`, value: a.agency, onChange: (e) => set('agency', e.target.value) })] }), _jsxs("label", { className: "rr-span", children: ["\u767B\u8A18\u51FA\u7248\u8005", _jsxs("span", { className: "rr-inline", children: [_jsx("input", { className: "input input-sm", "aria-label": `${label}書號登記出版者`, value: a.registrant, onChange: (e) => set('registrant', e.target.value) }), !a.registrant.trim() && publisher && _jsx("button", { type: "button", className: "btn btn-quiet btn-sm", onClick: () => set('registrant', publisher), children: "\u586B\u5165\u51FA\u7248\u8005" })] })] }), _jsxs("label", { children: ["\u7372\u914D\u65E5\u671F", _jsx("input", { className: "input input-sm", type: "date", "aria-label": `${label}書號獲配日期`, value: a.date, onChange: (e) => set('date', e.target.value) })] }), _jsxs("label", { className: "rr-span", children: ["\u7372\u914D\u901A\u77E5\u7DE8\u865F\u6216\u6587\u4EF6", _jsx("input", { className: "input input-sm", value: a.evidence, onChange: (e) => set('evidence', e.target.value) })] })] }), record?.confirmed && record.title && _jsxs("p", { className: "field-hint", children: ["\u78BA\u8A8D\u6642\u767B\u8A18\u66F8\u540D\uFF1A", record.title] }), _jsxs("label", { className: "toggle toggle-field", children: [_jsx("input", { type: "checkbox", checked: !!record?.confirmed && status !== 'mismatch', disabled: !assignmentReady(a), onChange: (e) => save({ ...a, product: use.product, ...(use.volumeId ? { volumeId: use.volumeId } : {}), title: e.target.checked ? title : a.title, confirmed: e.target.checked }) }), _jsxs("span", { children: ["\u5DF2\u6838\u5C0D\u7372\u914D\u901A\u77E5\uFF1A\u6B64\u66F8\u865F\u6B63\u5F0F\u7DE8\u914D\u7D66\u300C", title, "\u300D\u7684", label] })] }), status === 'mismatch' && _jsx("p", { className: "field-hint note-warn", children: "\u9019\u500B\u66F8\u865F\u7684\u7372\u914D\u7D00\u9304\u767B\u8A18\u5728\u5176\u4ED6\u51FA\u7248\u5F62\u5F0F\u6216\u5206\u518A\uFF1B\u8ACB\u6838\u5C0D\u5F8C\u91CD\u65B0\u78BA\u8A8D\u3002" })] }))] }));
}
/** ISBN 編配與正式獲配：每個實際使用的書號一列。 */
export function IsbnAssignmentsGroup({ project }) {
    const uses = isbnUses(project);
    return (_jsxs(Group, { title: "ISBN \u7DE8\u914D\u8207\u6B63\u5F0F\u7372\u914D", children: [_jsx("p", { className: "field-hint", children: "\u6821\u9A57\u78BC\u6B63\u78BA\u53EA\u4EE3\u8868\u300C\u683C\u5F0F\u6709\u6548\u300D\u3002\u6B63\u5F0F\u8F38\u51FA\u524D\uFF0C\u8ACB\u8A18\u9304\u6BCF\u500B\u66F8\u865F\u7684\u7DE8\u914D\u6A5F\u69CB\u8207\u7372\u914D\u8CC7\u6599\u4E26\u78BA\u8A8D\u66F8\u76EE\u6B78\u5C6C\u3002\u66F8\u865F\u672C\u8EAB\u5728\u5C01\u5E95\u3001\u5206\u518A\u8207\u5168\u5957\u9801\u9762\u586B\u5BEB\u3002" }), uses.length === 0 ? _jsx("p", { className: "field-hint", children: "\u5C1A\u672A\u586B\u5BEB\u4EFB\u4F55\u66F8\u865F\uFF1B\u7248\u6B0A\u9801\u6703\u986F\u793A\u300CISBN\uFF08\u5F85\u586B\uFF09\u300D\u3002" }) : (_jsx("ol", { className: "rr-list", children: uses.map((u) => _jsx(IsbnRow, { project: project, use: u }, u.product + (u.volumeId ?? '') + u.digits)) }))] }));
}
const SHORT = {
    copyright: '受保護', 'public-domain': '公有領域', licensed: '經授權', cc: 'CC', cc0: 'CC0', 'third-party-reserved': '第三方保留', pending: '待確認', custom: '自訂',
};
/** 多法域權利矩陣：權利範圍 × 發行地區，每格列出涵蓋該地區的紀錄（含媒介與確認狀態）。 */
export function RightsMatrix({ project }) {
    const col = project.content.colophon;
    const records = (col.rights.records ?? []).filter((r) => r.status !== 'not-applicable');
    const terms = colophonTerms('zh-Hant');
    const extra = records.flatMap((r) => parseRegions(r.jurisdiction).ids);
    const columns = [...new Set([...marketsOf(col), ...extra])].slice(0, 8);
    if (!records.length || !columns.length)
        return null;
    const scopes = [...new Set(records.map((r) => r.scope + '|' + r.scopeNote.trim()))];
    const markets = marketsOf(col);
    return (_jsxs("div", { className: "rm-wrap", children: [_jsxs("table", { className: "rm", "aria-label": "\u591A\u6CD5\u57DF\u6B0A\u5229\u77E9\u9663", children: [_jsx("thead", { children: _jsxs("tr", { children: [_jsx("th", { scope: "col", children: "\u6B0A\u5229\u7BC4\u570D" }), columns.map((c) => _jsx("th", { scope: "col", className: markets.includes(c) ? 'is-market' : '', children: regionName(terms, c) }, c))] }) }), _jsx("tbody", { children: scopes.map((key) => {
                            const [scope, note] = key.split('|');
                            const list = records.filter((r) => r.scope === scope && r.scopeNote.trim() === note);
                            return (_jsxs("tr", { children: [_jsxs("th", { scope: "row", children: [SCOPE_LABELS[scope], note ? `（${note}）` : ''] }), columns.map((c) => {
                                        const cell = list.filter((r) => recordCovers(r, c));
                                        return (_jsx("td", { "data-region": c, children: cell.length === 0 ? _jsx("span", { className: "rm-none", children: markets.includes(c) && scope === 'original-work' ? '未記錄' : '—' }) : cell.map((r) => (_jsxs("span", { className: 'rr-state' + (r.confirmed && recordReady(r) ? ' is-done' : ' is-warn'), title: RIGHTS_STATUSES.find((s) => s.id === r.status)?.label, children: [SHORT[r.status] ?? r.status, r.medium !== 'all' ? (r.medium === 'print' ? '・紙本' : '・電子') : ''] }, r.id))) }, c));
                                    })] }, key));
                        }) })] }), _jsx("p", { className: "field-hint", children: "\u7C97\u9AD4\u6B04\u70BA\u767C\u884C\u5730\u5340\u3002\u5713\u9EDE\uFF1A\u7DA0\uFF1D\u5DF2\u78BA\u8A8D\uFF0C\u6A59\uFF1D\u5F85\u6838\u5C0D\u3002\u540C\u4E00\u539F\u8457\u5728\u4E0D\u540C\u6CD5\u57DF\u53EF\u6709\u4E0D\u540C\u72C0\u614B\uFF1B\u540C\u4E00\u5730\u5340\u3001\u5A92\u4ECB\u3001\u671F\u9593\u7684\u72C0\u614B\u5FC5\u9808\u4E00\u81F4\u3002" })] }));
}
