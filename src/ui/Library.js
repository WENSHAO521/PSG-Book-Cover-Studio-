import { jsx as _jsx, jsxs as _jsxs, Fragment as _Fragment } from "react/jsx-runtime";
import { DialogHeader } from './DialogHeader';
import { useCallback, useDeferredValue, useEffect, useMemo, useRef, useState } from 'react';
import { authorNames, bookOf, createProject, createVolume, fullTitle, parseProject, ProjectFileError, uid } from '../core/project';
import { backupAgo, backupOverdue, formatBytes, lastBackupAt, markBackedUp, parseLibrary, projectBackups, serializeLibrary } from '../core/backup';
import { deleteProject, listProjects, listSeries, requestPersistence, saveProject, storageAvailable, storageUsage } from '../core/storage';
import { fromSeries } from '../core/series';
import { DEFAULT_TEMPLATE } from '../template/templates';
import { coverTemplateDef, coverTemplateLabel } from '../template/coverTemplates';
import { bibCsv, onix } from '../core/metadata';
import { download } from './download';
import { Icon, Wordmark } from './fields';
import { navigate, projectRoute, routeHref } from './route';
import { flushSave } from './saver';
import { FrontThumb, TemplateGallery } from './Thumbs';
import { OWN_BOOKS, applyOwnBook } from '../cover/masters/books';
import { useEditor } from './store';
import { THEME_LABEL, nextTheme, useTheme } from './theme';
const dateFmt = new Intl.DateTimeFormat('zh-Hant', { year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' });
function readLibraryPrefs() {
    try {
        const p = JSON.parse(localStorage.getItem('qjyw.library-ui') ?? '{}');
        return { view: p?.view === 'list' ? 'list' : 'grid', sort: p?.sort === 'title' || p?.sort === 'created' ? p.sort : 'recent' };
    }
    catch {
        return { view: 'grid', sort: 'recent' };
    }
}
export function Library() {
    const [theme, setTheme] = useTheme();
    const [load, setLoad] = useState({ state: 'loading' });
    const [notice, setNotice] = useState(null);
    const [query, setQuery] = useState('');
    const [view, setView] = useState(() => readLibraryPrefs().view);
    const [sort, setSort] = useState(() => readLibraryPrefs().sort);
    useEffect(() => {
        try {
            localStorage.setItem('qjyw.library-ui', JSON.stringify({ view, sort }));
        }
        catch { /* 偏好儲存非必要。 */ }
    }, [view, sort]);
    const [creating, setCreating] = useState(false);
    const file = useRef(null);
    const open = useEditor((s) => s.open);
    const [persist, setPersist] = useState(null);
    const [usage, setUsage] = useState(null);
    const [lastBackup, setLastBackup] = useState(lastBackupAt);
    useEffect(() => {
        void requestPersistence().then(setPersist);
    }, []);
    const refresh = useCallback(() => {
        if (!storageAvailable()) {
            setLoad({ state: 'error', message: '這個瀏覽器不能儲存書稿（可能是私密瀏覽模式）。請改用一般視窗開啟網站。' });
            return;
        }
        void storageUsage().then(setUsage);
        flushSave().then(listProjects).then((items) => setLoad({ state: 'ready', items }), () => setLoad({ state: 'error', message: '書庫讀取失敗。請重新整理頁面；若仍失敗，可能是瀏覽器清除了網站資料。' }));
    }, []);
    useEffect(refresh, [refresh]);
    useEffect(() => {
        if (!notice)
            return;
        const t = setTimeout(() => setNotice(null), 8000);
        return () => clearTimeout(t);
    }, [notice]);
    const start = async (p) => {
        try {
            await saveProject(p);
        }
        catch (e) {
            setNotice({ text: e instanceof Error ? `無法建立書稿：${e.message}` : '無法建立書稿，請稍後再試。' });
            return;
        }
        open(p);
        navigate(projectRoute(p.id, 'cover'));
    };
    const duplicate = async (p) => {
        const copy = { ...structuredClone(p), id: uid(), name: `${p.name}（副本）`, createdAt: Date.now(), updatedAt: Date.now() };
        try {
            await saveProject(copy);
        }
        catch {
            setNotice({ text: '複製失敗，請稍後再試。' });
        }
        refresh();
    };
    const remove = async (p) => {
        try {
            await deleteProject(p.id);
        }
        catch {
            setNotice({ text: '刪除失敗，請稍後再試。' });
            return;
        }
        refresh();
        setNotice({
            text: `已刪除「${p.name}」`,
            undo: async () => {
                await saveProject(p).catch(() => undefined);
                setNotice(null);
                refresh();
            },
        });
    };
    const exportAll = () => {
        if (load.state !== 'ready' || load.items.length === 0)
            return;
        const d = new Date();
        const stamp = `${d.getFullYear()}${String(d.getMonth() + 1).padStart(2, '0')}${String(d.getDate()).padStart(2, '0')}`;
        download(`全景印務書庫-${stamp}.qjyw-library.json`, serializeLibrary(load.items), 'application/json');
        markBackedUp();
        setLastBackup(lastBackupAt());
    };
    const importFile = async (f) => {
        try {
            const text = await f.text();
            const many = parseLibrary(text);
            if (many) {
                for (const p of many)
                    await saveProject(p);
                setNotice({ text: `已從書庫備份匯入 ${many.length} 本書稿` });
                refresh();
                return;
            }
            const p = parseProject(text, { keepId: false });
            await start(p);
        }
        catch (e) {
            setNotice({ text: e instanceof ProjectFileError ? e.message : '無法讀取這個檔案。' });
        }
    };
    const items = load.state === 'ready' ? load.items : [];
    const q = useDeferredValue(query).trim().toLowerCase();
    const shown = useMemo(() => {
        const list = load.state === 'ready' ? load.items : [];
        const filtered = q
            ? list.filter((p) => `${p.name} ${fullTitle(p.content)} ${authorNames(p.content).join(' ')} ${p.volumes.map((v) => `${v.isbn} ${v.label}`).join(' ')}`.toLowerCase().includes(q))
            : list;
        return [...filtered].sort((a, b) => sort === 'title' ? a.name.localeCompare(b.name, 'zh-Hant') : sort === 'created' ? b.createdAt - a.createdAt : b.updatedAt - a.updatedAt);
    }, [load, q, sort]);
    return (_jsxs("div", { className: "library", children: [_jsxs("header", { className: "topbar", children: [_jsx("a", { className: "wordmark", href: "#/", "aria-label": "\u5168\u666F\u5370\u52D9", children: _jsx(Wordmark, {}) }), _jsx("span", { className: "library-header-label", children: "\u51FA\u7248\u5DE5\u4F5C\u53F0" }), _jsx("button", { type: "button", className: "btn btn-quiet btn-sm library-theme", "aria-label": `介面主題：${THEME_LABEL[theme]}`, onClick: () => setTheme(nextTheme(theme)), children: THEME_LABEL[theme] })] }), _jsxs("main", { className: "library-main", children: [_jsxs("div", { className: "library-head", children: [_jsxs("div", { className: "library-heading", children: [_jsx("h1", { children: "\u66F8\u5EAB" }), load.state === 'ready' ? _jsxs("p", { className: "library-summary", "aria-label": "\u66F8\u5EAB\u6982\u6CC1", children: [_jsxs("span", { children: [_jsx("b", { className: "num", children: items.length }), " \u500B\u51FA\u7248\u5C08\u6848"] }), _jsxs("span", { children: [_jsx("b", { className: "num", children: items.reduce((n, p) => n + p.volumes.length, 0) }), " \u518A"] }), _jsxs("span", { children: [_jsx("b", { className: "num", children: items.reduce((n, p) => n + p.volumes.filter((v) => !!v.isbn.trim()).length, 0) }), " \u518A\u5DF2\u586B ISBN"] }), _jsxs("span", { title: lastBackup ? dateFmt.format(lastBackup) : undefined, children: ["\u4E0A\u6B21\u5099\u4EFD ", _jsx("b", { className: "library-summary-text", children: backupAgo(lastBackup, Date.now()) })] })] }) : _jsx("p", { className: "note", children: "\u96C6\u4E2D\u7BA1\u7406\u51FA\u7248\u5C08\u6848\u3001\u5206\u518A\u53CA\u66F8\u7A3F\u5099\u4EFD" })] }), _jsxs("div", { className: "library-actions", children: [_jsx("button", { type: "button", className: "btn btn-outline", onClick: () => file.current?.click(), children: "\u532F\u5165\u5C08\u6848\u6A94" }), _jsxs("button", { type: "button", className: "btn btn-primary", onClick: () => setCreating(true), children: [_jsx(Icon, { name: "plus" }), " \u65B0\u5EFA\u66F8\u7A3F"] }), _jsx("input", { ref: file, type: "file", accept: ".json,application/json", hidden: true, onChange: (e) => { const f = e.target.files?.[0]; if (f)
                                            importFile(f); e.target.value = ''; } })] })] }), load.state === 'error' && _jsx("p", { className: "banner banner-error", role: "alert", children: load.message }), load.state === 'ready' && backupOverdue(load.items, lastBackup, Date.now(), projectBackups()) && (_jsxs("p", { className: "banner banner-warn", role: "status", children: [_jsxs("span", { children: [lastBackup ? `距離上次備份已超過 7 天，期間有書稿修改過。` : '書庫還沒有備份過。', "\u66F8\u7A3F\u53EA\u5B58\u5728\u9019\u500B\u700F\u89BD\u5668\u88E1\uFF0C\u5EFA\u8B70\u4E0B\u8F09\u4E00\u4EFD\u5099\u4EFD\u3002"] }), _jsx("button", { type: "button", className: "btn btn-outline btn-sm", onClick: exportAll, children: "\u4E0B\u8F09\u5168\u90E8\u66F8\u7A3F" })] })), load.state === 'loading' && (_jsx("div", { className: "skeleton-table", "aria-busy": "true", "aria-label": "\u6B63\u5728\u8B80\u53D6\u66F8\u5EAB", children: [0, 1, 2].map((i) => _jsx("div", { className: "skeleton-row" }, i)) })), load.state === 'ready' && items.length === 0 && (_jsxs("div", { className: "empty", children: [_jsx("h2", { children: "\u66F8\u5EAB\u662F\u7A7A\u7684" }), _jsx("p", { children: "\u6311\u4E00\u7A2E\u5C01\u9762\u6A21\u677F\uFF0C\u5F9E\u7BC4\u4F8B\u6587\u5B57\u958B\u59CB\u6700\u5FEB\uFF1A\u5148\u770B\u5230\u5B8C\u6574\u6A23\u8C8C\uFF0C\u518D\u628A\u6587\u5B57\u63DB\u6210\u4F60\u7684\u66F8\u3002" }), _jsxs("button", { type: "button", className: "btn btn-primary", onClick: () => setCreating(true), children: [_jsx(Icon, { name: "plus" }), " \u65B0\u5EFA\u66F8\u7A3F"] })] })), items.length > 0 && (_jsxs(_Fragment, { children: [_jsxs("div", { className: "library-filter", children: [_jsx("label", { className: "visually-hidden", htmlFor: "book-search", children: "\u641C\u5C0B\u66F8\u540D\u3001\u4F5C\u8005\u6216 ISBN" }), _jsx("input", { id: "book-search", className: "input", type: "search", name: "q", placeholder: "\u641C\u5C0B\u66F8\u540D\u3001\u4F5C\u8005\u6216 ISBN", value: query, onChange: (e) => setQuery(e.target.value) }), _jsxs("span", { className: "muted num", role: "status", children: [shown.length, " / ", items.length, " \u672C"] }), _jsxs("div", { className: "library-view-tools", children: [_jsxs("select", { className: "input", "aria-label": "\u66F8\u5EAB\u6392\u5E8F", value: sort, onChange: (e) => setSort(e.target.value), children: [_jsx("option", { value: "recent", children: "\u6700\u8FD1\u7DE8\u8F2F" }), _jsx("option", { value: "title", children: "\u66F8\u540D\u6392\u5E8F" }), _jsx("option", { value: "created", children: "\u6700\u8FD1\u5EFA\u7ACB" })] }), _jsxs("div", { className: "library-view-switch", role: "group", "aria-label": "\u66F8\u5EAB\u8996\u5716", children: [_jsx("button", { type: "button", className: "btn btn-quiet btn-sm", "aria-pressed": view === 'grid', onClick: () => setView('grid'), children: "\u66F8\u67B6" }), _jsx("button", { type: "button", className: "btn btn-quiet btn-sm", "aria-pressed": view === 'list', onClick: () => setView('list'), children: "\u5217\u8868" })] })] })] }), view === 'list' ? _jsxs("table", { className: "book-table", children: [_jsx("thead", { children: _jsxs("tr", { children: [_jsx("th", { scope: "col", children: _jsx("span", { className: "visually-hidden", children: "\u5C01\u9762" }) }), _jsx("th", { scope: "col", children: "\u66F8\u540D" }), _jsx("th", { scope: "col", children: "\u4F5C\u8005" }), _jsx("th", { scope: "col", children: "\u6A21\u677F" }), _jsx("th", { scope: "col", children: "\u5206\u518A" }), _jsx("th", { scope: "col", children: "ISBN" }), _jsx("th", { scope: "col", children: "\u6700\u5F8C\u7DE8\u8F2F" }), _jsx("th", { scope: "col", children: _jsx("span", { className: "visually-hidden", children: "\u64CD\u4F5C" }) })] }) }), _jsx("tbody", { children: shown.map((p) => (_jsxs("tr", { children: [_jsx("td", { className: "thumb-cell", children: _jsx(FrontThumb, { book: bookOf(p, 0), height: 80 }) }), _jsxs("td", { children: [_jsx("a", { className: "book-link", href: routeHref(projectRoute(p.id, 'cover')), onClick: () => open(p), children: p.name || '未命名書稿' }), fullTitle(p.content) && fullTitle(p.content) !== p.name && _jsx("span", { className: "muted book-sub", children: fullTitle(p.content) })] }), _jsx("td", { children: authorNames(p.content).join('、') || _jsx("span", { className: "muted", children: "\u672A\u586B" }) }), _jsx("td", { className: "nowrap", children: coverTemplateLabel(p.style.template) }), _jsx("td", { className: "num nowrap", children: p.volumes.length > 1 ? `${p.volumes.length} 冊` : _jsx("span", { className: "muted", children: "\u55AE\u518A" }) }), _jsx("td", { className: "num nowrap", children: p.volumes[0]?.isbn || _jsx("span", { className: "muted", children: "\u672A\u586B" }) }), _jsx("td", { className: "num", children: dateFmt.format(p.updatedAt) }), _jsxs("td", { className: "row-tools", children: [_jsx("a", { className: "btn btn-quiet btn-sm", href: routeHref(projectRoute(p.id, 'manuscript')), onClick: () => open(p), children: "\u7A3F\u4EF6\u8207\u6B63\u6587" }), _jsx("button", { type: "button", className: "btn btn-quiet btn-sm", onClick: () => duplicate(p), children: "\u8907\u88FD" }), _jsx("button", { type: "button", className: "btn btn-quiet btn-sm btn-danger-text", onClick: () => remove(p), children: "\u522A\u9664" })] })] }, p.id))) })] }) : _jsx("ul", { className: "library-card-grid", "aria-label": "\u66F8\u7A3F\u5361\u7247", children: shown.map((p) => _jsxs("li", { className: "library-card", children: [_jsx("a", { className: "library-card-preview", href: routeHref(projectRoute(p.id, 'cover')), "aria-label": `開啟${p.name || '未命名書稿'}`, onClick: () => open(p), children: _jsx(FrontThumb, { book: bookOf(p, 0), height: 150 }) }), _jsxs("div", { className: "library-card-meta", children: [_jsx("a", { className: "book-link", href: routeHref(projectRoute(p.id, 'cover')), onClick: () => open(p), children: p.name || '未命名書稿' }), _jsx("span", { className: "muted book-sub", children: authorNames(p.content).join('、') || '作者未填' }), _jsxs("span", { className: "note", children: [coverTemplateLabel(p.style.template), " \u00B7 ", p.volumes.length, " \u518A"] }), _jsx("span", { className: "note num", children: dateFmt.format(p.updatedAt) }), _jsx("span", { className: "note num", children: p.volumes[0]?.isbn || 'ISBN 未填' })] }), _jsxs("div", { className: "library-card-actions", children: [_jsx("a", { className: "btn btn-quiet btn-sm", href: routeHref(projectRoute(p.id, 'manuscript')), onClick: () => open(p), children: "\u7A3F\u4EF6\u8207\u6B63\u6587" }), _jsx("button", { type: "button", className: "btn btn-quiet btn-sm", onClick: () => duplicate(p), children: "\u8907\u88FD" }), _jsx("button", { type: "button", className: "btn btn-quiet btn-sm btn-danger-text", onClick: () => remove(p), children: "\u522A\u9664" })] })] }, p.id)) }), shown.length === 0 && _jsxs("p", { className: "muted", children: ["\u6C92\u6709\u7B26\u5408\u300C", query, "\u300D\u7684\u66F8\u3002"] })] })), _jsxs("div", { className: "storage-bar library-foot", children: [_jsxs("p", { className: "note", children: ["\u66F8\u7A3F\u5B58\u5728\u4F60\u76EE\u524D\u9019\u500B\u700F\u89BD\u5668\u88E1", persist === 'persisted' ? '，已向瀏覽器申請保留，空間不足時不會被自動清除' : persist === 'best-effort' ? '，瀏覽器沒有同意長期保留，空間不足時可能被清除，請定期備份' : '', usage && usage.quota > 0 ? `。已用 ${formatBytes(usage.usage)}，可用約 ${formatBytes(usage.quota)}` : '', lastBackup ? `。上次備份：${dateFmt.format(lastBackup)}` : '', "\u3002\u63DB\u96FB\u8166\u6642\u4E0B\u8F09\u5099\u4EFD\uFF0C\u5230\u65B0\u74B0\u5883\u7528\u300C\u532F\u5165\u5C08\u6848\u6A94\u300D\u8B80\u56DE\u3002"] }), items.length > 0 && (_jsxs("div", { className: "btn-row", children: [_jsxs("button", { type: "button", className: "btn btn-quiet btn-sm", onClick: exportAll, children: ["\u4E0B\u8F09\u5168\u90E8\u66F8\u7A3F\uFF08", items.length, " \u672C\uFF09"] }), _jsx("button", { type: "button", className: "btn btn-quiet btn-sm", title: "\u6BCF\u518A\u4E00\u884C\uFF0CExcel \u53EF\u76F4\u63A5\u958B\u555F", onClick: () => download('全景印務書目.csv', bibCsv(items), 'text/csv'), children: "\u66F8\u76EE CSV" }), _jsx("button", { type: "button", className: "btn btn-quiet btn-sm", title: "ONIX 3.0\uFF0C\u7D66\u767C\u884C\u901A\u8DEF\u8207\u96FB\u5546\uFF1B\u53EA\u542B\u5DF2\u586B ISBN \u7684\u5206\u518A", onClick: () => download('全景印務書目.onix.xml', onix(items, items[0]?.content.publisherZh ?? ''), 'application/xml'), children: "\u66F8\u76EE ONIX" })] }))] })] }), creating && _jsx(NewBookDialog, { onClose: () => setCreating(false), onCreate: (p) => { setCreating(false); start(p); } }), notice && (_jsxs("div", { className: "toast", role: "status", children: [_jsx("span", { children: notice.text }), notice.undo && _jsx("button", { type: "button", className: "btn btn-quiet btn-sm toast-undo", onClick: notice.undo, children: "\u5FA9\u539F" })] }))] }));
}
const SCRIPT_KEY = 'psg.newBook.script';
/** 上一本新書選的用字；沒有紀錄時用簡體（與舊版範例相同）。 */
function lastScript() {
    try {
        return localStorage.getItem(SCRIPT_KEY) === 'tc' ? 'tc' : 'sc';
    }
    catch {
        return 'sc';
    }
}
function rememberScript(script) {
    try {
        localStorage.setItem(SCRIPT_KEY, script);
    }
    catch { /* 無痕視窗等不能存時下次用預設 */ }
}
/** 新建書稿：選模板、起點、用字與冊數。 */
function NewBookDialog({ onClose, onCreate }) {
    const ref = useRef(null);
    const [template, setTemplate] = useState(DEFAULT_TEMPLATE);
    const [kind, setKind] = useState('sample');
    const [script, setScript] = useState(lastScript);
    const [volumes, setVolumes] = useState(1);
    const [withText, setWithText] = useState(true);
    const [series, setSeries] = useState([]);
    const [seriesId, setSeriesId] = useState(null);
    useEffect(() => {
        const d = ref.current;
        if (d && !d.open)
            d.showModal();
        void listSeries().then(setSeries, () => undefined);
    }, []);
    const preset = series.find((x) => x.id === seriesId);
    const preview = createProject('sample', template, undefined, script);
    const create = () => {
        const p = preset ? fromSeries(preset.seed, `${preset.name}・新書`) : createProject(kind, template, undefined, script);
        if (!preset)
            rememberScript(script);
        for (let i = 1; i < volumes; i++)
            p.volumes.push(createVolume(p.volumes[0].spec));
        if (volumes > 1) {
            const tc = p.style.script === 'tc';
            const labels = volumes === 2 ? (tc ? ['上冊', '下冊'] : ['上册', '下册']) : volumes === 3 ? (tc ? ['上冊', '中冊', '下冊'] : ['上册', '中册', '下册']) : null;
            p.volumes.forEach((v, i) => { v.label = labels?.[i] ?? `第 ${i + 1} 卷`; if (i > 0)
                v.isbn = ''; });
        }
        const done = (q) => {
            if (!preset && kind === 'sample' && withText)
                void import('./sampleInterior').then(({ withSampleInterior }) => onCreate(withSampleInterior(q)));
            else
                onCreate(q);
        };
        // 範例文字用這款母版自己的範例書（樣張庫看到的書名、作者），不再一律是《中国发展战略》；簡體書稿轉成簡體
        const own = !preset && kind === 'sample' ? OWN_BOOKS[coverTemplateDef(template).id] : undefined;
        if (!own)
            return done(p);
        applyOwnBook(p.content, own, uid);
        p.name = [own.t1, own.conn, own.t2].filter(Boolean).join('');
        p.volumes.forEach((v) => { v.price = own.price; });
        if (p.style.script === 'tc')
            return done(p);
        void import('../interior/convertScript').then(async ({ loadConverter, convertProjectScript }) => {
            convertProjectScript(p, await loadConverter('cn'), 'cn', { quotes: true, meta: true });
            done(p);
        }, () => done(p));
    };
    return (_jsx("dialog", { ref: ref, className: "dialog dialog-wide", "aria-labelledby": "new-title", onClose: onClose, children: _jsxs("form", { method: "dialog", className: "dialog-body", onSubmit: (e) => { e.preventDefault(); create(); }, children: [_jsx(DialogHeader, { id: "new-title", title: "\u65B0\u5EFA\u66F8\u7A3F", closeLabel: "\u95DC\u9589\u65B0\u5EFA\u66F8\u7A3F", onClose: () => ref.current?.close() }), _jsxs("fieldset", { className: "group", children: [_jsx("legend", { className: "group-title", children: "\u5C01\u9762\u6A21\u677F" }), _jsx(TemplateGallery, { book: bookOf(preview, 0), value: template, onPick: setTemplate, height: 116, own: true }), _jsxs("p", { className: "note", children: [coverTemplateLabel(template), "\uFF1A", coverTemplateDef(template).note, "\u3002\u4E4B\u5F8C\u53EF\u5728\u300C\u6A23\u5F0F\u300D\u96A8\u6642\u66F4\u63DB\u3002"] })] }), _jsxs("div", { className: "new-options", children: [_jsxs("fieldset", { className: "group", children: [_jsx("legend", { className: "group-title", children: "\u5F9E\u54EA\u88E1\u958B\u59CB" }), _jsxs("div", { className: "segmented segmented-wrap", role: "radiogroup", "aria-label": "\u8D77\u9EDE", children: [_jsx("button", { type: "button", role: "radio", "aria-checked": !preset && kind === 'sample', className: "segment", onClick: () => { setSeriesId(null); setKind('sample'); }, children: "\u7BC4\u4F8B\u6587\u5B57" }), _jsx("button", { type: "button", role: "radio", "aria-checked": !preset && kind === 'blank', className: "segment", onClick: () => { setSeriesId(null); setKind('blank'); }, children: "\u7A7A\u767D" }), series.map((x) => (_jsxs("button", { type: "button", role: "radio", "aria-checked": seriesId === x.id, className: "segment", onClick: () => setSeriesId(x.id), children: ["\u66F8\u7CFB\uFF1A", x.name] }, x.id)))] }), !preset && kind === 'sample' && (_jsxs("label", { className: "toggle", children: [_jsx("input", { type: "checkbox", checked: withText, onChange: (e) => setWithText(e.target.checked) }), "\u540C\u6642\u653E\u5165\u7BC4\u4F8B\u6B63\u6587\uFF08\u524D\u8A00\u3001\u5169\u7AE0\u8207\u53C3\u8003\u6587\u737B\uFF0C\u542B\u5716\u8868\u8207\u6CE8\u91CB\uFF09"] })), preset && _jsx("p", { className: "note", children: "\u5957\u7528\u66F8\u7CFB\u7684\u6A21\u677F\u3001\u914D\u8272\u3001\u958B\u672C\u3001\u51FA\u7248\u793E\u8207\u5167\u6587\u7248\u5F0F\uFF0C\u4E0A\u9762\u9078\u7684\u5C01\u9762\u6A21\u677F\u4E0D\u6703\u7528\u5230\u3002" })] }), !preset && (_jsxs("fieldset", { className: "group", children: [_jsx("legend", { className: "group-title", children: "\u7528\u5B57" }), _jsxs("div", { className: "segmented", role: "radiogroup", "aria-label": "\u7528\u5B57", children: [_jsx("button", { type: "button", role: "radio", "aria-checked": script === 'tc', className: "segment", onClick: () => setScript('tc'), children: "\u7E41\u9AD4" }), _jsx("button", { type: "button", role: "radio", "aria-checked": script === 'sc', className: "segment", onClick: () => setScript('sc'), children: "\u7C21\u9AD4" })] }), _jsxs("p", { className: "note", children: ["\u6C7A\u5B9A", kind === 'sample' ? '範例文字、' : '', "\u5C01\u9762\u8207\u6B63\u6587\u7684\u7528\u5B57\u548C\u7248\u6B0A\u9801\u8A9E\u8A00\uFF0C\u4E4B\u5F8C\u53EF\u5728\u51FA\u7248\u8CC7\u8A0A\u66F4\u6539\u3002\u9810\u8A2D\u8DDF\u4E0A\u4E00\u672C\u65B0\u66F8\u76F8\u540C\u3002"] })] })), _jsxs("fieldset", { className: "group", children: [_jsx("legend", { className: "group-title", children: "\u518A\u6578" }), _jsxs("div", { className: "stepper", children: [_jsx("button", { type: "button", className: "icon-btn", "aria-label": "\u6E1B\u5C11\u4E00\u518A", disabled: volumes <= 1, onClick: () => setVolumes(volumes - 1), children: _jsx(Icon, { name: "minus" }) }), _jsx("output", { className: "num", "aria-live": "polite", children: volumes === 1 ? '單冊' : `${volumes} 冊` }), _jsx("button", { type: "button", className: "icon-btn", "aria-label": "\u589E\u52A0\u4E00\u518A", disabled: volumes >= 24, onClick: () => setVolumes(volumes + 1), children: _jsx(Icon, { name: "plus" }) })] })] })] }), _jsxs("div", { className: "dialog-actions", children: [_jsx("button", { type: "button", className: "btn btn-quiet", onClick: () => ref.current?.close(), children: "\u53D6\u6D88" }), _jsx("button", { type: "submit", className: "btn btn-primary", children: "\u5EFA\u7ACB\u4E26\u958B\u59CB\u7DE8\u8F2F" })] })] }) }));
}
