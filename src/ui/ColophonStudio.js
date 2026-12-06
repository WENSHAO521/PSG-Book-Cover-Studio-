import { jsx as _jsx, Fragment as _Fragment, jsxs as _jsxs } from "react/jsx-runtime";
import { formalOutputErrors } from '../core/compliance';
import { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { colophonPlain, colophonText, copyrightDefaults, creativeCommonsStatement, standardCopyrightStatement, volumePrintSpec } from '../core/colophon';
import { colophonBlockHTML, colophonOverflows, colophonSecondHTML, loadColophonFonts } from '../core/colophonPage';
import { CATALOG_MODES, CC_LICENSES, COLOPHON_LAYOUT_RANGE, PUBLICATION_LANGUAGES } from '../core/extras';
import { chapterTitle, interiorOf } from '../core/interior';
import { validateIsbn } from '../core/isbn';
import { currencyOf } from '../core/bookset';
import { COLOPHON_TEMPLATES, copyrightRecordReady, effectiveCopyrightYear, DEPOSIT_STATES, defaultLegalDeposit, depositIssues, JURISDICTION_CHOICES, officialCatalogReady, PSG_PERMISSIONS, publicationRules, publishingIssues, RIGHTS_MEDIA, supplementalRightReady, SUPPLEMENTAL_RIGHTS, emptySupplementalRight } from '../core/publishingRules';
import { authorNames, bookLanguageOf, bookOf, colophonLang, uid, volumeName } from '../core/project';
import { isCjk, languageLabel } from '../core/languages';
import { InfoTabs, ProjectHeader } from './Shell';
import { projectRoute, routeHref, takeAction } from './route';
import { PanelResizer } from './PanelResizer';
import { Field, Icon, ListInput, NumberInput, TextArea, TextInput } from './fields';
import { Group } from './Sections';
import { ColophonLanguageGroup, LegacyRightsPanel, OriginalWorkGroup, RightsRecordsEditor } from './ColophonRights';
import { CompliancePanel, IsbnAssignmentsGroup, MarketsField, PublicationTypeGroup } from './ColophonCompliance';
import { useEditor } from './store';
/** 版權頁內容。封面、內文、全套與「版權頁」頁面都用這一份 HTML，排法只在 colophon.css。 */
export function ColophonBlock({ project, volume }) {
    return _jsx("div", { className: "cp-host", dangerouslySetInnerHTML: { __html: colophonBlockHTML(project, volume) } });
}
/** 成品尺寸的版權頁（列印與「版權頁」頁面的預覽）。 */
export function ColophonSheet({ project, volume, draftPreview = false, page = 1 }) {
    const spec = bookOf(project, volume).block;
    const html = page === 2 ? colophonSecondHTML(project, volume, draftPreview) : colophonBlockHTML(project, volume, draftPreview);
    if (!html)
        return null;
    return (_jsx("div", { className: "cp-page", "data-page": page, style: { width: `${spec.trimWidth}mm`, height: `${spec.trimHeight}mm` }, dangerouslySetInnerHTML: { __html: html } }));
}
/** 小預覽卡：封面「版權頁」分頁與「全套」頁用，字級與正式版權頁相同，只是不畫整頁。 */
export function ColophonCard({ project, volume }) {
    return (_jsx("div", { className: "cp-card", "aria-label": "\u7248\u6B0A\u9801\u9810\u89BD", children: _jsx(ColophonBlock, { project: project, volume: volume }) }));
}
/** 複製文字與列印 PDF。列印時把成品尺寸的版權頁放進 #print-root。 */
export function useColophonActions(project, volume) {
    const setPrintKind = useEditor((s) => s.setPrintKind);
    const [copied, setCopied] = useState(false);
    const text = colophonText(project, volume);
    const copy = async () => {
        const errors = formalOutputErrors(project, 'print', volume);
        if (errors.length) {
            setCopied(false);
            window.alert(errors.join('\n'));
            return;
        }
        try {
            await navigator.clipboard.writeText(colophonPlain(text));
            setCopied(true);
            setTimeout(() => setCopied(false), 2000);
        }
        catch {
            setCopied(false);
        }
    };
    const print = async () => {
        const errors = formalOutputErrors(project, 'print', volume);
        if (errors.length) {
            window.alert(errors.join('\n'));
            return;
        }
        await loadColophonFonts(project, volume).catch(() => undefined);
        if (colophonOverflows(project, volume)) {
            window.alert('版權頁文字超出版心，請調整內容或版式後再列印。');
            return;
        }
        setPrintKind('colophon');
        const reset = () => {
            setPrintKind('jacket');
            window.removeEventListener('afterprint', reset);
        };
        window.addEventListener('afterprint', reset);
        requestAnimationFrame(() => requestAnimationFrame(() => window.print()));
    };
    return { copied, copy, print };
}
/** 列印用：成品尺寸的 @page 與版權頁。 */
export function ColophonPrintRoot({ project, volume }) {
    const host = document.getElementById('print-root');
    const kind = useEditor((s) => s.printKind);
    const spec = bookOf(project, volume).block;
    useEffect(() => {
        const style = document.getElementById('page-rule');
        if (style && kind === 'colophon')
            style.textContent = `@page colophon{size:${spec.trimWidth}mm ${spec.trimHeight}mm;margin:0}`;
    }, [kind, spec.trimWidth, spec.trimHeight]);
    if (!host || kind !== 'colophon')
        return null;
    // 雙語「分兩頁」時第二語言另印一頁
    return createPortal(_jsxs(_Fragment, { children: [_jsx(ColophonSheet, { project: project, volume: volume }), _jsx(ColophonSheet, { project: project, volume: volume, page: 2 })] }), host);
}
function ColophonButtons({ project, volume }) {
    const { copied, copy, print } = useColophonActions(project, volume);
    return (_jsxs("div", { className: "btn-row", children: [_jsxs("button", { type: "button", className: "btn btn-outline btn-sm", onClick: copy, children: [_jsx(Icon, { name: copied ? 'check' : 'copy' }), " ", copied ? '已複製' : '複製文字'] }), _jsx("button", { type: "button", className: "btn btn-outline btn-sm", onClick: print, children: "\u5217\u5370\u7248\u6B0A\u9801 PDF" })] }));
}
/** 封面工作區「版權頁」分頁：預覽，欄位在「版權頁」頁面填寫。 */
export function ColophonSummary({ project, volume }) {
    const href = `#/p/${encodeURIComponent(project.id)}/info/colophon`;
    return (_jsxs("div", { className: "cp-summary", children: [_jsx("p", { className: "note", children: "\u5C01\u9762\u8207\u5167\u6587\u5171\u7528\u540C\u4E00\u5F35\u7248\u6B0A\u9801\uFF1A\u5728\u300C\u7248\u6B0A\u9801\u300D\u9801\u9762\u586B\u5BEB\u4E00\u6B21\uFF0C\u9019\u88E1\u3001\u5167\u6587\u6392\u7248\u7684\u66F8\u9801\u548C\u5217\u5370 PDF \u90FD\u6703\u4E00\u8D77\u66F4\u65B0\u3002" }), _jsx("a", { className: "btn btn-primary btn-sm", href: href, children: "\u5230\u300C\u7248\u6B0A\u9801\u300D\u9801\u9762\u7DE8\u8F2F" }), _jsx(ColophonCard, { project: project, volume: volume }), _jsx(ColophonButtons, { project: project, volume: volume })] }));
}
/** 「版權頁」頁面：封面與內文共用的版權頁，左邊填寫，右邊是成品尺寸的頁面。 */
export function ColophonStudio({ project }) {
    const rawVolume = useEditor((s) => s.volume);
    const volume = Math.min(rawVolume, project.volumes.length - 1);
    const { print } = useColophonActions(project, volume);
    const overflow = useColophonOverflow(project, volume, true, true);
    const { jurisdiction, rights } = project.content.colophon;
    const pendingLicence = jurisdiction !== 'legacy' && rights.mode === 'cc' && !rights.licenseConfirmed;
    // 從出版交付中心過來時直接列印
    useEffect(() => {
        if (takeAction('colophon-print'))
            void print();
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, []);
    const id = project.id;
    const multi = project.volumes.length > 1;
    const interiorOn = project.interior?.front.colophon ?? true;
    return (_jsxs("div", { className: "workbench info-bench", children: [_jsx(ProjectHeader, { project: project, title: "\u51FA\u7248\u8CC7\u8A0A" }), _jsxs("aside", { className: "panel panel-edit", "aria-label": "\u7248\u6B0A\u9801", children: [_jsx(PanelResizer, {}), _jsx(InfoTabs, { project: project, current: "colophon" }), _jsxs("div", { className: "panel-scroll", children: [_jsx("h1", { className: "info-panel-title", children: "\u7248\u6B0A\u9801" }), _jsxs("p", { className: "note", children: ["\u5C01\u9762\u3001\u5167\u6587\u8207\u51FA\u7248\u4EA4\u4ED8\u4F9D\u5171\u7528\u51FA\u7248\u8CC7\u6599\u7522\u751F\u7248\u6B0A\u9801", multi ? `，目前顯示「${volumeName(project, volume)}」` : '', "\u3002"] }), _jsxs("div", { className: "cp-form", children: [_jsx(CompliancePanel, { project: project }), _jsx(ColophonFields, { project: project, volume: volume }), _jsxs("p", { className: "note cp-links", children: ["\u66F8\u540D\u3001\u4F5C\u8005\u8207\u51FA\u7248\u793E\u5728\u51FA\u7248\u8CC7\u8A0A\u7684", _jsx("a", { href: routeHref(projectRoute(id, 'info', 'book')), children: "\u300C\u66F8\u76EE\u300D" }), "\u3001ISBN \u8207\u5B9A\u50F9\u5728\u5C01\u9762\u8A2D\u8A08\u7684", _jsx("a", { href: routeHref(projectRoute(id, 'cover', 'back')), children: "\u300C\u5C01\u5E95\u300D" }), multi ? _jsxs(_Fragment, { children: ["\u8207", _jsx("a", { href: routeHref(projectRoute(id, 'info', 'set')), children: "\u300C\u5168\u5957\u66F8\u865F\u8207\u5B9A\u50F9\u300D" })] }) : null, "\u3001\u958B\u672C\u8207\u9801\u6578\u5728", _jsx("a", { href: routeHref(projectRoute(id, 'info', 'spec')), children: "\u300C\u958B\u672C\u8207\u88DD\u5E40\u300D" }), "\u4FEE\u6539\u3002 \u5167\u6587\u6392\u7248", interiorOn ? '會把這一頁排在扉頁背面' : _jsxs(_Fragment, { children: ["\u76EE\u524D", _jsx("a", { href: routeHref(projectRoute(id, 'layout', 'pages')), children: "\u95DC\u9589\u4E86\u7248\u6B0A\u9801" })] }), "\u3002"] })] })] })] }), _jsx("section", { className: "canvas info-canvas", "aria-label": "\u7248\u6B0A\u9801\u9810\u89BD", children: _jsxs("div", { className: "cp-preview", children: [pendingLicence && _jsx("p", { className: "note", role: "status", children: "\u6388\u6B0A\u8349\u7A3F\u9810\u89BD\uFF1ACreative Commons \u6388\u6B0A\u5C1A\u672A\u78BA\u8A8D\uFF0C\u78BA\u8A8D\u524D\u4E0D\u53EF\u8907\u88FD\u6216\u6B63\u5F0F\u8F38\u51FA\u3002" }), _jsx("div", { className: "cp-preview-page", children: _jsx(ColophonSheet, { project: project, volume: volume, draftPreview: true }) }), project.content.colophon.bilingual === 'pages' && colophonSecondHTML(project, volume, true) && (_jsx("div", { className: "cp-preview-page", children: _jsx(ColophonSheet, { project: project, volume: volume, draftPreview: true, page: 2 }) })), overflow && _jsx("p", { className: "dialog-alert", role: "alert", children: "\u7248\u6B0A\u9801\u6587\u5B57\u8D85\u51FA\u7248\u5FC3\u3002\u8ACB\u7CBE\u7C21\u6587\u5B57\u6216\u8ABF\u6574\u7248\u5F0F\u3002" }), _jsx(ColophonButtons, { project: project, volume: volume })] }) }), _jsx(ColophonPrintRoot, { project: project, volume: volume })] }));
}
export function useColophonOverflow(project, volume, enabled = true, draftPreview = false) {
    const [fit, setFit] = useState();
    useEffect(() => {
        if (!enabled)
            return;
        let active = true;
        const measure = () => {
            if (active)
                setFit({ project, volume, overflow: colophonOverflows(project, volume, draftPreview) });
        };
        measure();
        void loadColophonFonts(project, volume, draftPreview).catch(() => undefined).then(measure);
        return () => { active = false; };
    }, [project, volume, enabled, draftPreview]);
    return enabled && fit?.project === project && fit.volume === volume && fit.overflow;
}
function Select({ name, label, value, choices, onChange, hint }) {
    return (_jsx(Field, { name: name, label: label, hint: hint, children: (id) => _jsx("select", { id: id, name: name, className: "input", value: value, "aria-describedby": id + '-hint', onChange: (e) => { const choice = choices.find(({ id }) => id === e.target.value); if (choice)
                onChange(choice.id); }, children: choices.map((choice) => _jsx("option", { value: choice.id, children: choice.label }, choice.id)) }) }));
}
const LICENSE_MODES = [
    { id: 'reserved', label: '標準版權聲明（保留權利）' },
    { id: 'cc', label: 'Creative Commons 開放授權' },
    { id: 'custom', label: '自訂版權聲明' },
    { id: 'records', label: '依權利紀錄生成（分範圍管理）' },
];
const MARK_MODES = [
    { id: 'none', label: '不顯示' }, { id: 'mono', label: '單色' }, { id: 'color', label: '彩色' },
];
const LAYOUT_FIELDS = [
    { id: 'fontSize', label: '字號', step: 0.5, unit: 'pt' },
    { id: 'leading', label: '行距', step: 0.05, unit: '倍' },
    { id: 'paragraphGap', label: '段距', step: 0.5, unit: 'mm' },
    { id: 'marginTop', label: '上邊距', step: 1, unit: 'mm' },
    { id: 'marginSide', label: '左右邊距', step: 1, unit: 'mm' },
    { id: 'marginBottom', label: '下邊距', step: 1, unit: 'mm' },
];
export function CurrencyInput({ name, price, value, onChange }) {
    const [draft, setDraft] = useState(null);
    const typed = (draft ?? value ?? '').trim().toUpperCase();
    const valid = !typed || /^[A-Z]{3}$/.test(typed);
    const source = currencyOf(price);
    return _jsx(Field, { name: name, label: "\u5B9A\u50F9\u5E63\u5225", hint: value ? '人工覆寫' : source ? '自動帶入：' + source : '輸入 ISO 4217 代碼，例如 HKD、CNY、USD。', error: valid ? null : '請輸入三個英文字母', children: (id) => _jsx("input", { id: id, name: name, className: "input num", value: draft ?? value ?? '', maxLength: 3, placeholder: source || 'HKD', "aria-describedby": id + '-hint', "aria-invalid": !valid, onChange: (e) => {
                const next = e.target.value.toUpperCase();
                setDraft(next);
                if (!next || /^[A-Z]{3}$/.test(next))
                    onChange(next || undefined);
            }, onBlur: () => setDraft(null) }) });
}
/** 書目、製作、授權與版式沿用同一份書稿資料。 */
export function ColophonFields({ project, volume = 0 }) {
    const edit = useEditor((s) => s.edit);
    const multi = project.volumes.length > 1;
    const book = bookOf(project, volume);
    const v = book.volumeIndex;
    const vol = project.volumes[v];
    const col = project.content.colophon;
    const { catalog, rights, layout } = col;
    const { profile, sources } = publicationRules(col.jurisdiction);
    const legacy = col.jurisdiction === 'legacy';
    const editionTerm = profile?.edition?.terms['zh-Hant'] ?? '排印編排版權';
    const issues = publishingIssues(col);
    const [professional, setProfessional] = useState(false);
    const auto = copyrightDefaults(project);
    const lang = colophonLang(project);
    const authors = authorNames(project.content).join(isCjk(lang) ? '、' : ', ');
    const [importError, setImportError] = useState(false);
    const print = volumePrintSpec(project, v);
    const set = (key, value) => edit('content.colophon.' + key, (p) => {
        const c = p.content.colophon;
        c[key] = value;
        if (key === 'language')
            c.followBook = false;
        if (key === 'jurisdiction') {
            c.catalog.confirmed = false;
        }
    });
    const setCatalog = (key, value) => edit('content.colophon.catalog.' + key, (p) => { p.content.colophon.catalog[key] = value; });
    const setRights = (key, value) => edit('content.colophon.rights.' + key, (p) => {
        const colophon = p.content.colophon;
        const next = colophon.rights;
        next[key] = value;
        if (key === 'mode' && value === 'custom' && !colophon.notice.trim()) {
            colophon.notice = standardCopyrightStatement(colophonLang(p), colophon.jurisdiction === 'legacy' ? undefined : colophon.jurisdiction);
        }
        if (key === 'mode' || key === 'cc')
            next.licenseConfirmed = false;
    });
    const setLayout = (key, value) => edit('content.colophon.layout.' + key, (p) => { p.content.colophon.layout[key] = value; });
    const setVol = (key, value) => edit('volumes.' + v + '.' + key, (p) => { p.volumes[v][key] = value; });
    const deposit = vol.legalDeposit ?? defaultLegalDeposit();
    const today = new Intl.DateTimeFormat('sv-SE', { timeZone: 'Asia/Hong_Kong', dateStyle: 'short' }).format();
    const setDeposit = (key, value) => edit('volumes.' + v + '.legalDeposit.' + key, (p) => {
        const target = p.volumes[v];
        const next = target.legalDeposit ?? defaultLegalDeposit();
        next[key] = value;
        target.legalDeposit = next;
    });
    const hasRole = (role) => project.content.contributors.some((c) => c.roles.some((r) => r.role === role && !r.review));
    const fromContributors = { editor: hasRole('responsible-editor'), designer: hasRole('cover-designer') };
    const autoHint = (manual, fallback) => manual ? '人工覆寫' : fallback ? '自動帶入：' + fallback : '未填寫';
    return (_jsxs(_Fragment, { children: [_jsxs(Group, { title: "\u51FA\u7248\u5730\u5340\u8207\u898F\u5247", children: [_jsx(Select, { name: "colophon.jurisdiction", label: "\u51FA\u7248\u6CD5\u57DF", value: col.jurisdiction, choices: JURISDICTION_CHOICES, onChange: (value) => set('jurisdiction', value), hint: "\u6C7A\u5B9A\u7248\u6B0A\u8072\u660E\u63A1\u7528\u7684\u6CD5\u5F8B\u7528\u8A9E\u8207\u689D\u6587\u3002" }), _jsx(MarketsField, { project: project }), _jsxs("label", { className: "toggle toggle-field", children: [_jsx("input", { type: "checkbox", checked: professional, onChange: (e) => setProfessional(e.target.checked) }), " ", _jsx("span", { children: "\u986F\u793A\u5C08\u696D\u51FA\u7248\u6B04\u4F4D" })] }), professional && _jsxs(_Fragment, { children: [_jsx(TextInput, { name: "colophon.firstPublishedPlace", label: "\u9996\u6B21\u51FA\u7248\u5730", value: col.firstPublishedPlace ?? '', onChange: (value) => set('firstPublishedPlace', value) }), _jsx(TextInput, { name: "colophon.printingPlace", label: "\u5370\u5237\u5730", value: col.printingPlace ?? '', onChange: (value) => set('printingPlace', value) }), _jsx(TextInput, { name: "colophon.contractLaw", label: "\u51FA\u7248\u5408\u540C\u9069\u7528\u6CD5\u5F8B", value: col.contractLaw ?? '', onChange: (value) => set('contractLaw', value) }), sources.map((source) => _jsxs("p", { className: "field-hint", children: [_jsxs("a", { href: source.url, target: "_blank", rel: "noreferrer", children: [source.name, " ", source.provision] }), " \u00B7 \u6838\u67E5\u65E5\u671F ", source.reviewed] }, source.url)), profile?.deposit && _jsxs("p", { className: "field-hint", children: [profile.deposit.conditions, " \u671F\u9650\u70BA ", profile.deposit.months, " \u500B\u6708\uFF0C\u4EA4\u4ED8 ", profile.deposit.copies, " \u4EFD\u81F3", profile.deposit.agency, "\u3002"] })] }), sources.length > 0 && _jsx("p", { className: "field-hint", children: "\u5DF2\u6838\u67E5\u672C\u914D\u7F6E\u5217\u51FA\u7684\u898F\u5247\uFF0C\u5176\u4ED6\u51FA\u7248\u8981\u6C42\u9700\u9010\u9805\u6838\u5C0D\u3002" }), issues.length > 0 && _jsx("ul", { className: "note", children: issues.map((issue) => _jsx("li", { children: issue }, issue)) })] }), professional && profile?.deposit && _jsxs(Group, { title: "\u66F8\u520A\u8A3B\u518A\u8207\u6CD5\u5B9A\u9001\u5B58", children: [_jsxs("p", { className: "field-hint", children: [multi ? volumeName(project, v) + ' · ' : '', profile.deposit.agency] }), _jsx(Select, { name: "volumes.legalDeposit.status", label: "\u9001\u5B58\u72C0\u614B", value: deposit.status, choices: DEPOSIT_STATES, onChange: (value) => setDeposit('status', value) }), _jsxs("div", { className: "field-pair", children: [['due', 'submitted'].map((key) => _jsx(Field, { name: 'volumes.legalDeposit.' + key, label: key === 'due' ? '核定送存期限' : '送存日期', children: (id) => _jsx("input", { id: id, className: "input", type: "date", value: deposit[key], onChange: (e) => setDeposit(key, e.target.value) }) }, key)), _jsx(NumberInput, { name: "volumes.legalDeposit.copies", label: "\u5DF2\u9001\u5B58\u4EFD\u6578", value: deposit.copies, min: 0, max: 999, step: 1, unit: "\u4EFD", onChange: (value) => setDeposit('copies', Math.round(value)) }), _jsx(TextInput, { name: "volumes.legalDeposit.receipt", label: "\u8A3B\u518A\u78BA\u8A8D\u6216\u8C41\u514D\u4F9D\u64DA", value: deposit.receipt, onChange: (value) => setDeposit('receipt', value) })] }), depositIssues(deposit, profile.deposit.copies, today).map((issue) => _jsx("p", { className: "note is-warn", children: issue }, issue))] }), _jsx(ColophonLanguageGroup, { project: project }), _jsxs(Group, { title: "\u66F8\u76EE\u7DE8\u76EE", children: [_jsxs("label", { className: "toggle toggle-field", children: [_jsx("input", { type: "checkbox", name: "colophon.followBook", checked: col.followBook === true, onChange: (e) => edit('content.colophon.followBook', (p) => {
                                    p.content.colophon.followBook = e.target.checked;
                                    if (!e.target.checked)
                                        p.content.colophon.language = lang;
                                }) }), " ", _jsxs("span", { children: ["\u7248\u6B0A\u9801\u8A9E\u8A00\u8DDF\u96A8\u66F8\u7C4D\u8A9E\u8A00\uFF08", languageLabel(bookLanguageOf(project)), "\uFF09"] })] }), _jsxs("div", { className: "field-pair", children: [_jsx(Select, { name: "colophon.language", label: "\u7248\u6B0A\u9801\u8A9E\u8A00", value: lang, choices: PUBLICATION_LANGUAGES, onChange: (value) => set('language', value) }), _jsx(Select, { name: "colophon.catalog.mode", label: "\u7DE8\u76EE\u6A21\u5F0F", value: catalog.mode, choices: CATALOG_MODES, onChange: (value) => setCatalog('mode', value) }), _jsx(TextInput, { name: "colophon.place", label: "\u51FA\u7248\u5730", value: col.place, onChange: (value) => set('place', value) }), _jsx(TextInput, { name: "colophon.date", label: "\u51FA\u7248\u5E74\u6708", value: col.date, onChange: (value) => set('date', value), placeholder: "2027.1" })] }), catalog.mode === 'publisher' && _jsxs(_Fragment, { children: [_jsx(ListInput, { name: "colophon.subjects", label: "\u4E3B\u984C\u8A5E", items: col.subjects, single: true, addLabel: "\u65B0\u589E\u4E3B\u984C\u8A5E", onChange: (value) => set('subjects', value) }), _jsx(TextInput, { name: "colophon.clc", label: "\u4E2D\u5716\u5206\u985E\u865F", mono: true, value: col.clc, onChange: (value) => set('clc', value) })] }), catalog.mode === 'official' && _jsxs(_Fragment, { children: [!legacy && _jsxs("label", { className: "toggle toggle-field", children: [_jsx("input", { type: "checkbox", checked: catalog.confirmed === true, disabled: !catalog.confirmed && !officialCatalogReady(col), onChange: (e) => setCatalog('confirmed', e.target.checked) }), " ", _jsx("span", { children: "\u78BA\u8A8D\u6838\u767C\u4F86\u6E90\u8207\u7DE8\u76EE\u539F\u6587" })] }), !legacy && catalog.confirmed ? _jsx("pre", { className: "note", style: { whiteSpace: 'pre-wrap', overflowWrap: 'anywhere' }, children: catalog.text }) : _jsxs(_Fragment, { children: [_jsx(TextArea, { name: "colophon.catalog.text", label: "\u5B98\u65B9 CIP \u539F\u6587", rows: 5, value: catalog.text, onChange: (value) => setCatalog('text', value), hint: "\u8CBC\u4E0A\u6216\u532F\u5165\u6838\u767C\u6A5F\u69CB\u63D0\u4F9B\u7684\u7DE8\u76EE\u539F\u6587\u3002" }), _jsx(Field, { name: "colophon.catalog.file", label: "\u532F\u5165 CIP \u539F\u6587\uFF08UTF-8 \u6587\u5B57\u6A94\uFF09", error: importError ? '無法讀取檔案，請確認文字編碼。' : null, children: (id) => _jsx("input", { id: id, type: "file", className: "input", accept: ".txt,text/plain", "aria-describedby": id + '-hint', onChange: async (event) => {
                                                const input = event.currentTarget;
                                                const file = input.files?.[0];
                                                input.value = '';
                                                if (!file)
                                                    return;
                                                try {
                                                    const text = new TextDecoder('utf-8', { fatal: true }).decode(await file.arrayBuffer());
                                                    edit('content.colophon.catalog.text', (p) => {
                                                        if (p.id === project.id && !p.content.colophon.catalog.confirmed)
                                                            p.content.colophon.catalog.text = text;
                                                    });
                                                    setImportError(false);
                                                }
                                                catch {
                                                    setImportError(true);
                                                }
                                            } }) }), _jsxs("div", { className: "field-pair", children: [_jsx(TextInput, { name: "colophon.catalog.agency", label: "\u7DE8\u76EE\u6A5F\u69CB", value: catalog.agency, onChange: (value) => setCatalog('agency', value) }), _jsx(TextInput, { name: "colophon.cipNumber", label: "CIP \u6838\u5B57\u865F", value: col.cipNumber, onChange: (value) => set('cipNumber', value) })] }), _jsx(TextInput, { name: "colophon.catalog.source", label: "\u4F86\u6E90\u8CC7\u8A0A", value: catalog.source, onChange: (value) => setCatalog('source', value) })] })] }), catalog.mode === 'custom' && _jsxs(_Fragment, { children: [_jsx(TextInput, { name: "colophon.catalog.customTitle", label: "\u7DE8\u76EE\u6A19\u984C", value: catalog.customTitle, onChange: (value) => setCatalog('customTitle', value) }), _jsx(TextArea, { name: "colophon.catalog.customText", label: "\u81EA\u8A02\u7DE8\u76EE\u539F\u6587", rows: 5, value: catalog.customText, onChange: (value) => setCatalog('customText', value) })] })] }), _jsxs(Group, { title: "\u51FA\u7248\u88FD\u4F5C", children: [(!fromContributors.editor || !fromContributors.designer) && _jsxs("div", { className: "field-pair", children: [!fromContributors.editor && _jsx(TextInput, { name: "colophon.editor", label: "\u8CAC\u4EFB\u7DE8\u8F2F", value: col.editor, onChange: (value) => set('editor', value) }), !fromContributors.designer && _jsx(TextInput, { name: "colophon.designer", label: "\u5C01\u9762\u8A2D\u8A08", value: col.designer, onChange: (value) => set('designer', value) })] }), (fromContributors.editor || fromContributors.designer) && _jsxs("p", { className: "field-hint", children: [[fromContributors.editor ? '責任編輯' : '', fromContributors.designer ? '封面設計' : ''].filter(Boolean).join('、'), "\u53D6\u81EA", _jsx("a", { href: routeHref(projectRoute(project.id, 'info', 'book')), children: "\u8CA2\u737B\u8005" }), "\u8CC7\u6599\u3002"] }), _jsx(TextInput, { name: "colophon.printer", label: "\u5370\u5237\u5EE0", value: col.printer, onChange: (value) => set('printer', value) }), _jsx(NumberInput, { name: "colophon.sheetsPerSheet", label: "\u5168\u66F8\u9810\u8A2D\u958B\u6578", value: col.sheetsPerSheet, min: 1, max: 128, step: 1, unit: "\u958B", onChange: (value) => set('sheetsPerSheet', Math.round(value)) }), _jsxs("div", { className: "field-pair", children: [['format', 'pagesPerSheet'].map((key) => (_jsx(Field, { name: 'volumes.' + key, label: key === 'format' ? '本冊開數' : '本冊每印張頁數', hint: vol[key] ? '人工覆寫' : '自動帶入：' + print[key], children: (id) => _jsx("input", { type: "number", id: id, className: "input num", min: 1, max: key === 'format' ? 128 : 256, step: 1, value: vol[key] ?? '', placeholder: String(print[key]), "aria-describedby": id + '-hint', onChange: (e) => {
                                        if (!e.target.value)
                                            setVol(key, undefined);
                                        else if (e.target.validity.valid)
                                            setVol(key, e.target.valueAsNumber);
                                    } }) }, key))), _jsx(TextInput, { name: "volumes.wordCount", label: multi ? '本冊字數（' + volumeName(project, v) + '）' : '字數', value: multi ? vol.wordCount ?? '' : vol.wordCount ?? col.wordCount, onChange: (value) => { if (multi || vol.wordCount !== undefined)
                                    setVol('wordCount', value);
                                else
                                    set('wordCount', value); } }), multi && _jsx(TextInput, { name: "colophon.wordCount", label: "\u5168\u5957\u5B57\u6578", value: col.wordCount, onChange: (value) => set('wordCount', value) }), professional && _jsx(TextInput, { name: "volumes.epubIsbn", label: "\u672C\u518A EPUB ISBN", value: vol.epubIsbn ?? '', mono: true, hint: "\u586B\u5BEB\u5DF2\u7DE8\u914D\u7D66\u672C\u518A EPUB \u7684 ISBN-13\u3002", error: vol.epubIsbn?.trim() && validateIsbn(vol.epubIsbn).status !== 'valid' ? 'ISBN 格式或校驗碼有誤。' : null, onChange: (value) => setVol('epubIsbn', value || undefined) }), _jsx(CurrencyInput, { name: "volumes.currency", price: vol.price, value: vol.currency, onChange: (value) => setVol('currency', value) })] }, vol.id), _jsxs("p", { className: "field-hint", children: ["\u81EA\u52D5\u5E36\u5165\uFF1A", book.block.trimWidth, " \u00D7 ", book.block.trimHeight, " mm\uFF0C", book.block.pages || '—', " \u9801\uFF0C", print.sheets === null ? '—' : Math.round(print.sheets * 100) / 100, " \u5370\u5F35\u3002"] }), _jsxs("div", { className: "field-pair", children: [_jsx(TextInput, { name: "colophon.edition", label: "\u7248\u6B21", value: col.edition, onChange: (value) => set('edition', value) }), _jsx(TextInput, { name: "colophon.printing", label: "\u5370\u6B21", value: col.printing, onChange: (value) => set('printing', value) })] })] }), _jsx(IsbnAssignmentsGroup, { project: project }), _jsx(PublicationTypeGroup, { project: project }), _jsxs(Group, { title: "\u7248\u6B0A\u6388\u6B0A", children: [_jsx(TextInput, { name: "colophon.rights.publisher", label: "\u6CD5\u5B9A\u51FA\u7248\u8005\uFF08\u7248\u6B0A\u9801\uFF09", value: rights.publisher, placeholder: auto.publisher, hint: autoHint(rights.publisher, auto.publisher), onChange: (value) => setRights('publisher', value) }), _jsx(TextInput, { name: "colophon.imprint", label: "\u51FA\u7248\u54C1\u724C", value: col.imprint ?? '', placeholder: "Panorama Scholarly Books", onChange: (value) => set('imprint', value) }), rights.mode !== 'records' && _jsx(LegacyRightsPanel, { project: project }), rights.mode !== 'records' && !rights.legacyDisabled && _jsxs(_Fragment, { children: [_jsxs("div", { className: "cp-rights-record", children: [_jsx(TextInput, { name: "colophon.rights.workYear", label: "\u4F5C\u54C1\u8457\u4F5C\u6B0A\u5E74\u4EFD", value: rights.workYear, placeholder: auto.year, hint: rights.workYear.trim() ? '人工覆寫；清空即恢復自動同步。' : '自動同步：' + auto.year + '（出版年份優先）', onChange: (value) => setRights('workYear', value) }), _jsxs("div", { className: "cp-rights-holder", children: [_jsx(TextInput, { name: "colophon.rights.workHolder", label: "\u4F5C\u54C1\u8457\u4F5C\u6B0A\u4EBA", value: rights.workHolder, onChange: (value) => setRights('workHolder', value), hint: "\u586B\u5BEB\u6B0A\u5229\u4EBA\u5F8C\u5373\u986F\u793A\u4F5C\u54C1\u7248\u6B0A\u3002" }), authors && _jsx("button", { type: "button", className: "btn btn-quiet btn-sm cp-field-action", onClick: () => setRights('workHolder', authors), children: "\u4EE5\u4F5C\u8005\u540D\u55AE\u586B\u5165\u6B0A\u5229\u4EBA\u6B04\u4F4D" })] })] }), (legacy || profile?.edition) && _jsxs(_Fragment, { children: [_jsxs("div", { className: "cp-rights-record", children: [_jsx(TextInput, { name: "colophon.rights.editionYear", label: "\u7248\u672C\u9996\u6B21\u51FA\u7248\u5E74\u4EFD", value: rights.editionYear, placeholder: auto.year, hint: rights.editionYear.trim() ? '人工覆寫；清空即恢復自動同步。' : '自動同步：' + auto.year + '（出版年份優先）', onChange: (value) => setRights('editionYear', value) }), _jsxs("div", { className: "cp-rights-holder", children: [_jsx(TextInput, { name: "colophon.rights.editionHolder", label: editionTerm + '持有人', value: rights.editionHolder, placeholder: legacy && rights.editionUsesPublisher ? rights.publisher || auto.publisher : undefined, hint: autoHint(rights.editionHolder, legacy && rights.editionUsesPublisher ? rights.publisher || auto.publisher : ''), onChange: (value) => setRights('editionHolder', value) }), !legacy && (rights.publisher.trim() || auto.publisher) && _jsx("button", { type: "button", className: "btn btn-quiet btn-sm cp-field-action", onClick: () => setRights('editionHolder', rights.publisher.trim() || auto.publisher), children: "\u4EE5\u6CD5\u5B9A\u51FA\u7248\u8005\u586B\u5165\u7248\u672C\u6B0A\u5229\u4EBA\u6B04\u4F4D" })] })] }), legacy && _jsxs("label", { className: "toggle toggle-field", children: [_jsx("input", { type: "checkbox", checked: rights.editionUsesPublisher, onChange: (e) => setRights('editionUsesPublisher', e.target.checked) }), " ", _jsx("span", { children: "\u7531\u7248\u6B0A\u9801\u51FA\u7248\u793E\u6301\u6709\u6392\u5370\u7DE8\u6392\u7248\u6B0A" })] })] })] }), _jsx(Select, { name: "colophon.rights.mode", label: "\u7248\u6B0A\u8072\u660E\u65B9\u5F0F", value: rights.mode, choices: LICENSE_MODES, onChange: (value) => setRights('mode', value) }), rights.mode === 'records' && _jsx(RightsRecordsEditor, { project: project }), rights.mode === 'reserved' && _jsx(Field, { name: "colophon.rights.standard", label: "\u6A19\u6E96\u8072\u660E\u6B63\u6587", hint: legacy || copyrightRecordReady(rights.workHolder, effectiveCopyrightYear(col, rights.workYear))
                            ? '聲明隨版權頁語言更新。需要修改條款時，可選擇「自訂版權聲明」。'
                            : '標準條款已顯示；填妥權利人即可使用自動年份生成作品版權行。', children: (id) => _jsx("textarea", { id: id, className: "input", rows: 5, readOnly: true, value: standardCopyrightStatement(lang, legacy ? undefined : col.jurisdiction), lang: lang, "aria-describedby": id + '-hint' }) }), rights.mode === 'cc' && _jsx(Select, { name: "colophon.rights.cc", label: "Creative Commons \u6388\u6B0A", value: rights.cc, choices: CC_LICENSES.map((id) => ({ id, label: id === 'CC0' ? 'CC0 1.0' : 'CC ' + id + ' 4.0' })), onChange: (value) => setRights('cc', value) }), rights.mode === 'cc' && _jsx(Field, { name: "colophon.rights.ccStatement", label: "Creative Commons \u8072\u660E\u6B63\u6587", hint: legacy || rights.licenseConfirmed ? '正文隨所選授權及版權頁語言更新。' : '右側顯示授權草稿；確認授權適用後才可正式輸出。', children: (id) => _jsx("textarea", { id: id, className: "input", rows: 5, readOnly: true, value: creativeCommonsStatement(lang, rights.cc), lang: lang, "aria-describedby": id + '-hint' }) }), !legacy && rights.mode === 'cc' && _jsxs("label", { className: "toggle toggle-field", children: [_jsx("input", { type: "checkbox", checked: rights.licenseConfirmed === true, onChange: (e) => setRights('licenseConfirmed', e.target.checked) }), " ", _jsx("span", { children: "\u78BA\u8A8D\u4F5C\u54C1\u5167\u5BB9\u9069\u7528\u6B64 Creative Commons \u6388\u6B0A" })] }), rights.mode === 'custom' && _jsxs(_Fragment, { children: [_jsx(TextArea, { name: "colophon.notice", label: "\u81EA\u8A02\u7248\u6B0A\u8072\u660E", rows: 6, value: col.notice, hint: "\u6B64\u6B04\u66FF\u63DB\u5229\u7528\u8207\u6388\u6B0A\u689D\u6B3E\u3002\u5DF2\u586B\u59A5\u7684\u6B0A\u5229\u4EBA\u3001\u5E74\u4EFD\u53CA\u6388\u6B0A\u7DB2\u5740\u7531\u4E0A\u65B9\u6B0A\u5229\u6B04\u4F4D\u548C\u4E0B\u65B9\u7DB2\u5740\u6B04\u6392\u5370\u3002\u7A7A\u767D\u884C\u53EF\u5206\u6BB5\u3002", onChange: (value) => set('notice', value) }), !col.notice.trim() && _jsx("button", { type: "button", className: "btn btn-outline btn-sm", onClick: () => set('notice', standardCopyrightStatement(lang, legacy ? undefined : col.jurisdiction)), children: "\u5E36\u5165\u6A19\u6E96\u8072\u660E\u4F9B\u4FEE\u6539" })] }), _jsx(TextInput, { name: "colophon.rights.url", label: "\u7248\u6B0A\u8207\u6388\u6B0A\u7DB2\u5740", value: rights.url, placeholder: legacy && rights.mode !== 'custom' ? auto.url : undefined, onChange: (value) => setRights('url', value) }), col.jurisdiction === 'HK' && _jsx("button", { type: "button", className: "btn btn-outline btn-sm", onClick: () => setRights('url', PSG_PERMISSIONS), children: "\u4F7F\u7528 PSG \u7248\u6B0A\u8207\u6388\u6B0A\u653F\u7B56\u7DB2\u5740" })] }), _jsx(OriginalWorkGroup, { project: project }), professional && !legacy && _jsx(SupplementalRights, { project: project }), _jsxs(Group, { title: "\u7248\u5F0F\u8A2D\u5B9A", children: [_jsx(Select, { name: "colophon.layout.template", label: "\u7248\u6B0A\u9801\u6BCD\u7248", value: layout.template ?? 'hong-kong', choices: COLOPHON_TEMPLATES, onChange: (value) => setLayout('template', value) }), _jsx("div", { className: "field-pair", children: LAYOUT_FIELDS.map(({ id, label, step, unit }) => _jsx(NumberInput, { name: 'colophon.layout.' + id, label: label, value: layout[id], min: COLOPHON_LAYOUT_RANGE[id][0], max: COLOPHON_LAYOUT_RANGE[id][1], step: step, unit: unit, onChange: (value) => setLayout(id, value) }, id)) }), _jsxs("label", { className: "toggle toggle-field", children: [_jsx("input", { type: "checkbox", checked: layout.rules, onChange: (e) => setLayout('rules', e.target.checked) }), " ", _jsx("span", { children: "\u986F\u793A\u5206\u9694\u7DDA" })] }), _jsx(Select, { name: "colophon.mark", label: "\u5168\u666F\u5370\u52D9\u6A19\u8A8C", value: col.mark ? layout.markTone : 'none', choices: MARK_MODES, onChange: (value) => edit('content.colophon.mark', (p) => {
                            p.content.colophon.mark = value !== 'none';
                            if (value !== 'none')
                                p.content.colophon.layout.markTone = value;
                        }) })] })] }));
}
const GRANTS = [
    { id: 'unspecified', label: '未指定' }, { id: 'non-exclusive', label: '非專有' }, { id: 'exclusive', label: '專有' },
];
function SupplementalRights({ project }) {
    const edit = useEditor((state) => state.edit);
    const rights = project.content.colophon.rights.supplemental ?? [];
    const interior = interiorOf(project);
    const targets = [
        { id: 'colophon', label: '版權頁', target: undefined },
        ...interior.chapters.map((chapter) => ({
            id: 'chapter:' + chapter.id,
            label: '章節 · ' + [volumeName(project, chapter.volume), chapterTitle(chapter.md) || '未命名章節'].filter(Boolean).join(' · '),
            target: { kind: 'chapter', id: chapter.id },
        })),
        ...interior.images.map((image) => ({
            id: 'image:' + image.id, label: '圖說 · ' + image.name, target: { kind: 'image', id: image.id },
        })),
    ];
    const change = (right) => edit('content.colophon.rights.supplemental.' + right.id, (p) => {
        p.content.colophon.rights.supplemental = (p.content.colophon.rights.supplemental ?? []).map((item) => item.id === right.id ? right : item);
    });
    return _jsxs(Group, { title: "\u5206\u7AE0\u3001\u7B2C\u4E09\u65B9\u6750\u6599\u8207\u88DC\u5145\u6B0A\u5229", children: [_jsx("p", { className: "field-hint", children: "\u4F9D\u6750\u6599\u6216\u5408\u540C\u8A18\u9304\u6B0A\u5229\u3002\u53EF\u5C07\u5DF2\u78BA\u8A8D\u7684\u516C\u958B\u8072\u660E\u653E\u5728\u7248\u6B0A\u9801\u3001\u7AE0\u9996\u6216\u63D2\u5716\u5716\u8AAA\u3002" }), rights.map((right) => {
                const name = 'colophon.rights.supplemental.' + right.id;
                const targetId = right.target ? right.target.kind + ':' + right.target.id : 'colophon';
                const targetExists = targets.some(({ id }) => id === targetId);
                const choices = targetExists ? targets : [{ id: targetId, label: '原章節或圖片已移除' }, ...targets];
                const set = (key, value) => change({ ...right, [key]: value, confirmed: false });
                return _jsxs("fieldset", { children: [_jsx("legend", { children: right.subject || '補充權利紀錄' }), _jsxs("div", { className: "field-pair", children: [_jsx(Select, { name: name + '.type', label: "\u6B0A\u5229\u985E\u578B", value: right.type, choices: SUPPLEMENTAL_RIGHTS, onChange: (value) => set('type', value) }), _jsx(Select, { name: name + '.medium', label: "\u9069\u7528\u51FA\u7248\u5F62\u5F0F", value: right.medium, choices: RIGHTS_MEDIA, onChange: (value) => set('medium', value) }), _jsx(TextInput, { name: name + '.subject', label: "\u7AE0\u7BC0\u6216\u6750\u6599", value: right.subject, onChange: (value) => set('subject', value) }), _jsx(TextInput, { name: name + '.holder', label: "\u6B0A\u5229\u4EBA", value: right.holder, onChange: (value) => set('holder', value) }), _jsx(TextInput, { name: name + '.basis', label: "\u6388\u6B0A\u4F86\u6E90\u6216\u5408\u540C\u4F9D\u64DA", value: right.basis, onChange: (value) => set('basis', value) }), _jsx(TextInput, { name: name + '.territory', label: "\u6388\u6B0A\u5730\u5340", value: right.territory, onChange: (value) => set('territory', value) }), _jsx(TextInput, { name: name + '.language', label: "\u6388\u6B0A\u8A9E\u8A00", value: right.language, onChange: (value) => set('language', value) }), ['start', 'end'].map((key) => _jsx(Field, { name: name + '.' + key, label: key === 'start' ? '授權生效日期' : '授權屆滿日期', children: (id) => _jsx("input", { id: id, className: "input", type: "date", value: right[key], onChange: (e) => set(key, e.target.value) }) }, key)), _jsx(Select, { name: name + '.grant', label: "\u6388\u6B0A\u6027\u8CEA", value: right.grant, choices: GRANTS, onChange: (value) => set('grant', value) })] }), _jsxs("label", { className: "toggle toggle-field", children: [_jsx("input", { type: "checkbox", checked: right.sublicense, onChange: (e) => set('sublicense', e.target.checked) }), " ", _jsx("span", { children: "\u5141\u8A31\u8F49\u6388\u6B0A" })] }), _jsx(Select, { name: name + '.target', label: "\u8072\u660E\u4F4D\u7F6E", value: targetId, choices: choices, onChange: (id) => set('target', targets.find((choice) => choice.id === id)?.target) }), _jsx(TextArea, { name: name + '.publicText', label: "\u516C\u958B\u8072\u660E", value: right.publicText, onChange: (value) => set('publicText', value), hint: "\u53EF\u586B\u5BEB\u7248\u6B0A\u7F72\u540D\u3001\u6750\u6599\u4F86\u6E90\u6216\u958B\u653E\u8A31\u53EF\u6392\u9664\u7BC4\u570D\u3002\u9023\u7D50\u63D2\u5716\u5F8C\uFF0C\u540C\u4E00\u5716\u7247\u7684\u6BCF\u6B21\u5F15\u7528\u90FD\u6703\u9644\u4E0A\u8072\u660E\u3002" }), _jsxs("label", { className: "toggle toggle-field", children: [_jsx("input", { type: "checkbox", checked: right.confirmed, disabled: !right.confirmed && (!targetExists || !supplementalRightReady(right)), onChange: (e) => change({ ...right, confirmed: e.target.checked }) }), " ", _jsx("span", { children: "\u78BA\u8A8D\u6B0A\u5229\u7D00\u9304\u8207\u516C\u958B\u8072\u660E" })] }), _jsx("button", { type: "button", className: "btn btn-outline btn-sm", onClick: () => edit(name, (p) => {
                                p.content.colophon.rights.supplemental = (p.content.colophon.rights.supplemental ?? []).filter((item) => item.id !== right.id);
                            }), children: "\u79FB\u9664\u6B0A\u5229\u7D00\u9304" })] }, right.id);
            }), _jsx("button", { type: "button", className: "btn btn-outline btn-sm", onClick: () => edit('content.colophon.rights.supplemental', (p) => {
                    const next = p.content.colophon.rights.supplemental ?? [];
                    p.content.colophon.rights.supplemental = [...next, emptySupplementalRight(uid())];
                }), children: "\u65B0\u589E\u6B0A\u5229\u7D00\u9304" })] });
}
