import { jsx as _jsx, jsxs as _jsxs, Fragment as _Fragment } from "react/jsx-runtime";
import { memo, useMemo, useRef, useState } from 'react';
import { chapterTitle, specialChapterRole } from '../core/interior';
import { chapterRole } from '../core/structure';
import { bookClass, bookLang, bookVars, chapterNumberLabel, PX_PER_MM } from '../interior/engine';
import { HEADING_FORMAT_LABEL, HEADING_FORMATS, KIND_LABEL, MASTER, NUMBER_FORMAT_LABEL, NUMBER_FORMATS, numberingOf, presetsOf, RESET_LABEL, RESET_SCOPES, applyStyle, deleteCustomStyle, exportCustomStyles, importCustomStyles, markRecent, presetById, renameCustomStyle, renderLayout, resolveSlot, saveAsCustomStyle, setStyleProp, styleReferences, toggleFavorite, } from '../interior/styles';
import { download } from './download';
import { layoutWithPreset, styleSampleHTML } from '../interior/styles/thumb';
import { Field, TextInput } from './fields';
import { Fold } from './Fold';
import { useLazyMount } from './useLazyMount';
/** 這幾類加在書本根節點上，只有全書一層。 */
const BOOK_ONLY = new Set(['running', 'paragraph', 'character', 'object']);
const SOURCE_LABEL = { system: '系統預設', master: '母版', book: '全書', volume: '本冊', pageType: '頁面類型', chapter: '本章', local: '局部' };
/** 樣式縮圖：真的排一頁示範內容（同一套引擎與 CSS），縮小顯示。捲到附近才排。 */
const StyleThumb = memo(function StyleThumb({ interior, kind, preset, size, width }) {
    const ref = useRef(null);
    const shown = useLazyMount(ref, '200px');
    const pageW = size.width * PX_PER_MM;
    const pageH = size.height * PX_PER_MM;
    const scale = width / pageW;
    const view = useMemo(() => {
        if (!shown)
            return null;
        const layout = layoutWithPreset(interior, kind, preset);
        return { layout, html: styleSampleHTML(layout, kind, interior.images) };
    }, [shown, interior, kind, preset]);
    return (_jsx("span", { ref: ref, className: "ip-tpl-thumb es-thumb", style: { width, height: pageH * scale }, children: view && (_jsx("span", { className: bookClass(view.layout), lang: bookLang(view.layout), style: { ...bookVars(view.layout, size), transform: `scale(${scale})` }, dangerouslySetInnerHTML: { __html: view.html } })) }));
});
/** 範圍選擇：全書、本冊、指定章節。 */
function ScopePicker({ project, interior, kind, scope, onScope }) {
    const toc = kind === 'toc';
    const chapters = toc ? [] : kind === 'matter'
        ? interior.chapters.filter((c) => c.kind !== 'body' || !!specialChapterRole(chapterTitle(c.md)))
        : interior.chapters.filter((c) => c.kind === 'body' && (kind === 'part' ? chapterRole(c) === 'part' : kind === 'chapter' ? chapterRole(c) !== 'part' : true));
    const value = scope.level === 'book' ? 'book' : scope.level === 'volume' ? `v:${scope.id}` : scope.level === 'pageType' ? `t:${scope.id}` : `c:${scope.id}`;
    return (_jsx(Field, { name: `styles.${kind}.scope`, label: "\u5957\u7528\u7BC4\u570D", hint: scope.level === 'book' ? '全書沒有另外設定的章節都用這款。' : '只改這個範圍，其他章節照全書設定。', children: (id) => (_jsxs("select", { id: id, className: "input", value: value, onChange: (e) => {
                const v = e.target.value;
                onScope(v === 'book' ? { level: 'book' } : v.startsWith('v:') ? { level: 'volume', id: v.slice(2) } : v.startsWith('t:') ? { level: 'pageType', id: v.slice(2) } : { level: 'chapter', id: v.slice(2) });
            }, children: [_jsx("option", { value: "book", children: toc ? '全部目錄' : '全書' }), toc && _jsx("option", { value: "t:volumeToc", children: "\u53EA\u6539\u5206\u518A\u76EE\u9304" }), toc && project.volumes.length > 1 && _jsx("option", { value: "t:setToc", children: "\u53EA\u6539\u7E3D\u76EE\u9304" }), project.volumes.length > 1 && project.volumes.map((v, i) => _jsx("option", { value: `v:${v.id}`, children: `第 ${i + 1} 冊` }, v.id)), chapters.length > 0 && (_jsx("optgroup", { label: "\u55AE\u4E00\u7AE0\u7BC0", children: chapters.map((c) => _jsx("option", { value: `c:${c.id}`, children: chapterTitle(c.md) || '未命名章節' }, c.id)) }))] })) }));
}
const ctxOf = (scope) => (scope.level === 'volume' ? { volumeId: scope.id } : scope.level === 'chapter' ? { chapterId: scope.id } : scope.level === 'pageType' ? { pageType: scope.id } : {});
const storedAt = (interior, scope, kind) => {
    const st = interior.styles;
    const map = scope.level === 'book' ? st?.book : scope.level === 'volume' ? st?.volumes?.[scope.id] : scope.level === 'pageType' ? st?.pageTypes?.[scope.id] : st?.chapters?.[scope.id];
    return map?.[kind];
};
/**
 * 樣式挑選器：一類子樣式（編首、章首、節標題、次級標題）的全部樣式，縮圖是真的排版結果。
 * 選範圍再點樣式；非全書範圍可以「改回繼承」。
 */
export function EditorialStylePicker({ project, interior, kind, size, edit, title, hint }) {
    const [scope, setScope] = useState({ level: 'book' });
    const source = useMemo(() => ({ layout: renderLayout(interior), styles: interior.styles, images: interior.images }), [interior]);
    // 縮圖用全書設定為底（本冊、本章的差異只在被選中的那款上）
    const resolved = resolveSlot(interior, kind, ctxOf(scope));
    const own = storedAt(interior, scope, kind);
    const vertical = interior.layout.direction === 'vertical';
    const favs = new Set(interior.styles?.favorites ?? []);
    const all = [...presetsOf(kind).map((p) => p.id).sort(), ...(interior.styles?.custom ?? []).filter((c) => c.kind === kind).map((c) => c.id)];
    // 收藏的排在母版設計之後、其他樣式之前
    const options = [MASTER, ...all.filter((id) => favs.has(id)), ...all.filter((id) => !favs.has(id))];
    const nameOf = (id) => (id === MASTER ? '母版設計' : presetsOf(kind).find((p) => p.id === id)?.name['zh-Hant'] ?? interior.styles?.custom?.find((c) => c.id === id)?.name ?? id);
    const pick = (id) => edit(`styles.${kind}`, (it) => { applyStyle(it, scope, kind, id); markRecent(it, id); });
    const recent = (interior.styles?.recent ?? []).filter((id) => id !== resolved.preset && id !== MASTER && all.includes(id)).slice(0, 5);
    const [naming, setNaming] = useState(null);
    const isCustom = resolved.preset.startsWith('custom-');
    const thumbW = 96;
    return (_jsxs(Fold, { id: `styles.${kind}`, title: title ?? `${KIND_LABEL[kind]}樣式`, children: [hint && _jsx("p", { className: "field-hint", children: hint }), !BOOK_ONLY.has(kind) && _jsx(ScopePicker, { project: project, interior: interior, kind: kind, scope: scope, onScope: setScope }), _jsxs("p", { className: "field-hint es-current", children: ["\u76EE\u524D\uFF1A", nameOf(resolved.preset), "\uFF08", SOURCE_LABEL[resolved.presetSource] ?? resolved.presetSource, "\uFF09", scope.level !== 'book' && own?.preset !== undefined && (_jsxs(_Fragment, { children: [" \u00B7 ", _jsx("button", { type: "button", className: "link-btn", onClick: () => edit(`styles.${kind}`, (it) => applyStyle(it, scope, kind, undefined)), children: "\u6539\u56DE\u6CBF\u7528\u5168\u66F8" })] }))] }), resolved.warnings.map((w) => _jsx("p", { className: "field-hint", role: "status", children: w }, w)), vertical && kind !== 'part' && _jsx("p", { className: "field-hint", children: "\u76F4\u6392\u66F8\u7684\u7AE0\u9996\u8207\u6A19\u984C\u6CBF\u7528\u6BCD\u7248\u76F4\u6392\u8A2D\u8A08\uFF1B\u9019\u88E1\u7684\u6A23\u5F0F\u5728\u6A6B\u6392\u6642\u751F\u6548\u3002" }), _jsx("div", { className: "gallery es-gallery", role: "radiogroup", "aria-label": `${KIND_LABEL[kind]}樣式`, children: options.map((id) => {
                    const def = presetsOf(kind).find((p) => p.id === id);
                    return (_jsxs("button", { type: "button", role: "radio", "aria-checked": resolved.preset === id, className: "gallery-item ip-tpl es-item", onClick: () => pick(id), title: def ? `${def.id} ${def.name['zh-Hant']}：${def.design}${def.suits.length ? `\n適用：${def.suits.join('、')}` : ''}` : id === MASTER ? '沿用正文母版自己的設計' : undefined, children: [_jsx(StyleThumb, { interior: source, kind: kind, preset: id, size: size, width: thumbW }), _jsxs("span", { className: "gallery-name", children: [favs.has(id) && _jsx("span", { className: "es-fav", "aria-label": "\u5DF2\u6536\u85CF", children: "\u2605" }), nameOf(id), def ? _jsx("span", { className: "es-id", children: def.id }) : id !== MASTER && _jsx("span", { className: "es-id", children: "\u81EA\u8A02" })] })] }, id));
                }) }), recent.length > 0 && (_jsxs("p", { className: "field-hint es-recent", children: ["\u6700\u8FD1\u4F7F\u7528\uFF1A", recent.map((id, i) => _jsxs("span", { children: [i > 0 && '、', _jsx("button", { type: "button", className: "link-btn", onClick: () => pick(id), children: nameOf(id) })] }, id))] })), resolved.preset !== MASTER && (_jsxs("div", { className: "es-actions", children: [_jsx("button", { type: "button", className: "btn btn-quiet btn-sm", "aria-pressed": favs.has(resolved.preset), onClick: () => edit('styles.favorites', (it) => toggleFavorite(it, resolved.preset)), children: favs.has(resolved.preset) ? '★ 取消收藏' : '☆ 收藏這款' }), naming === null
                        ? _jsx("button", { type: "button", className: "btn btn-quiet btn-sm", onClick: () => setNaming(`${nameOf(resolved.preset)}・自訂`), children: "\u53E6\u5B58\u70BA\u81EA\u8A02\u6A23\u5F0F" })
                        : (_jsxs("form", { className: "es-saveas", onSubmit: (e) => {
                                e.preventDefault();
                                const name = naming.trim();
                                if (name)
                                    edit(`styles.${kind}`, (it) => { const c = saveAsCustomStyle(it, scope, kind, name); if (c)
                                        markRecent(it, c.id); });
                                setNaming(null);
                            }, children: [_jsx("input", { className: "input", "aria-label": "\u81EA\u8A02\u6A23\u5F0F\u540D\u7A31", value: naming, maxLength: 60, autoFocus: true, onChange: (e) => setNaming(e.target.value) }), _jsx("button", { type: "submit", className: "btn btn-sm", children: "\u5132\u5B58" }), _jsx("button", { type: "button", className: "btn btn-quiet btn-sm", onClick: () => setNaming(null), children: "\u53D6\u6D88" })] }))] })), isCustom && _jsx("p", { className: "field-hint", children: "\u81EA\u8A02\u6A23\u5F0F\u53EF\u5728\u300C\u6A23\u5F0F\u5EAB\u300D\u6539\u540D\u3001\u522A\u9664\u3001\u532F\u51FA\u3002" }), kind === 'toc' && _jsx(TocOptions, { interior: interior, scope: scope, edit: edit })] }));
}
const LEADER_LABEL = { dots: '引導點', line: '細實線', none: '不拉線' };
const FOLIO_LABEL = { right: '靠右', after: '接在標題後', left: '頁碼在前' };
/** 目錄細項：引導線、頁碼位置、欄數、雙語。改的是目前選定的範圍。 */
function TocOptions({ interior, scope, edit }) {
    const p = resolveSlot(interior, 'toc', ctxOf(scope)).props;
    const set = (key, v) => edit(`styles.toc.${key}`, (it) => setStyleProp(it, scope, 'toc', key, { m: 'set', v }));
    const select = (key, label, labels) => (_jsx(Field, { name: `styles.toc.${key}`, label: label, children: (id) => (_jsx("select", { id: id, className: "input", value: String(p[key]?.value ?? ''), onChange: (e) => set(key, e.target.value), children: Object.entries(labels).map(([v, t]) => _jsx("option", { value: v, children: t }, v)) })) }));
    const lang2 = interior.layout.language2;
    return (_jsxs(_Fragment, { children: [_jsxs("div", { className: "field-pair", children: [select('leader', '引導線', LEADER_LABEL), select('folio', '頁碼位置', FOLIO_LABEL)] }), select('columns', '欄數', { '1': '單欄', '2': '雙欄（長目錄省頁）' }), _jsxs("div", { className: "toggle-field", children: [_jsxs("label", { className: "toggle", children: [_jsx("input", { type: "checkbox", checked: p.bilingual?.value === true, onChange: (e) => set('bilingual', e.target.checked) }), "\u96D9\u8A9E\u76EE\u9304"] }), _jsxs("p", { className: "field-hint", children: ["\u5728\u6A19\u984C\u5F8C\u5BEB ", '{= 副語言標題}', "\uFF0C\u4F8B\u5982\u300C# \u8F49\u5316\u93C8\u5206\u6790 ", '{= The Delivery Chain}', "\u300D\uFF0C\u76EE\u9304\u5C31\u5728\u4E0B\u65B9\u52A0\u4E00\u884C\u3002\u4E0D\u6703\u81EA\u52D5\u7FFB\u8B6F\u3002", lang2 ? '' : '在「版式」分頁設定副語言後，目錄標題也會加上副語言字樣。'] })] })] }));
}
/** 統一編號系統：章號格式、自訂格式、前後綴、起始號、重新起算、節標題編號。 */
export function NumberingFold({ project, interior, edit }) {
    const [scope, setScope] = useState({ level: 'book' });
    const layout = renderLayout(interior);
    const spec = numberingOf(layout, ctxOf(scope));
    const set = (key, v) => edit(`styles.numbering.${key}`, (it) => {
        if (scope.level === 'book' && key === 'format' && typeof v === 'string' && ['cn', 'arabic', 'none'].includes(v)) {
            // 與舊的章號設定同步，讓舊程式路徑（目錄、書眉）一致
            it.layout.chapterNumbering = v;
        }
        setStyleProp(it, scope, 'numbering', key, v === undefined ? undefined : { m: 'set', v });
    });
    const sample = [1, 2, 12].map((n) => chapterNumberLabel(layout, n, ctxOf(scope))).filter(Boolean).join('、') || '（不印章號）';
    return (_jsxs(Fold, { id: "styles.numbering", title: "\u7DE8\u865F\u7CFB\u7D71", children: [_jsx("p", { className: "field-hint", children: "\u7AE0\u865F\u683C\u5F0F\u3001\u8D77\u59CB\u865F\u8207\u91CD\u65B0\u8D77\u7B97\u65B9\u5F0F\u3002\u300C\u6CBF\u7528\u7AE0\u865F\u8A2D\u5B9A\u300D\u6642\u7167\u4E0A\u9762\u7684\u7AE0\u865F\u9078\u9805\u3002" }), _jsx(ScopePicker, { project: project, interior: interior, kind: "numbering", scope: scope, onScope: setScope }), _jsx(Field, { name: "styles.numbering.format", label: "\u7AE0\u865F\u683C\u5F0F", hint: `示例：${sample}`, children: (id) => (_jsx("select", { id: id, className: "input", value: spec.format, onChange: (e) => set('format', e.target.value), children: NUMBER_FORMATS.map((f) => _jsx("option", { value: f, children: NUMBER_FORMAT_LABEL[f] }, f)) })) }), spec.format === 'custom' && (_jsx(TextInput, { name: "styles.numbering.pattern", label: "\u81EA\u8A02\u683C\u5F0F", value: spec.pattern, onChange: (v) => set('pattern', v), hint: "{n} \u6578\u5B57\u3001{nn} \u5169\u4F4D\u6578\u3001{cn} \u4E2D\u6587\u3001{CN} \u5927\u5BEB\u3001{roman} \u7F85\u99AC\u6578\u5B57\uFF1B\u4F8B\u5982\u300C\u7B2C{cn}\u8B1B\u300D\u300CLecture {n}\u300D" })), _jsxs("div", { className: "field-pair", children: [_jsx(TextInput, { name: "styles.numbering.prefix", label: "\u524D\u7DB4", value: spec.prefix, onChange: (v) => set('prefix', v || undefined) }), _jsx(TextInput, { name: "styles.numbering.suffix", label: "\u5F8C\u7DB4", value: spec.suffix, onChange: (v) => set('suffix', v || undefined) })] }), _jsxs("div", { className: "field-pair", children: [_jsx(Field, { name: "styles.numbering.start", label: "\u8D77\u59CB\u865F", children: (id) => _jsx("input", { id: id, className: "input num", type: "number", min: 0, max: 999, value: spec.start, onChange: (e) => set('start', Math.max(0, Math.min(999, Math.round(Number(e.target.value) || 0)))) }) }), _jsx(Field, { name: "styles.numbering.reset", label: "\u91CD\u65B0\u8D77\u7B97", children: (id) => (_jsx("select", { id: id, className: "input", value: spec.reset, onChange: (e) => set('reset', e.target.value), children: RESET_SCOPES.map((r) => _jsx("option", { value: r, children: RESET_LABEL[r] }, r)) })) })] }), _jsx(Field, { name: "styles.numbering.heading", label: "\u7BC0\u6A19\u984C\u7DE8\u865F", hint: "\u9700\u958B\u555F\u300C\u5C0F\u6A19\u81EA\u52D5\u7DE8\u865F\u300D", children: (id) => (_jsx("select", { id: id, className: "input", value: spec.heading, onChange: (e) => set('heading', e.target.value), children: HEADING_FORMATS.map((f) => _jsx("option", { value: f, children: HEADING_FORMAT_LABEL[f] }, f)) })) })] }));
}
/**
 * 樣式庫：這本書的自訂樣式。改名、收藏、刪除（仍被使用時拒絕並列出引用處），
 * 匯出成 JSON 給其他書用，或匯入別本書的樣式檔。
 */
export function StyleLibraryFold({ interior, edit }) {
    const list = interior.styles?.custom ?? [];
    const favs = new Set(interior.styles?.favorites ?? []);
    const [note, setNote] = useState(null);
    const fileRef = useRef(null);
    const baseName = (id) => (id === MASTER ? '母版設計' : presetById(id) ? `${presetById(id).id} ${presetById(id).name['zh-Hant']}` : id);
    const remove = (id) => {
        // 先在目前資料上檢查，避免 edit 內的結果拿不回來
        const refs = styleReferences(interior.styles, id);
        if (refs.length) {
            setNote({ id, text: '這款樣式仍在使用中，請先改用其他樣式。', refs });
            return;
        }
        edit('styles.custom', (it) => { deleteCustomStyle(it, id); if (it.styles?.favorites?.includes(id))
            toggleFavorite(it, id); if (it.styles?.recent)
            it.styles.recent = it.styles.recent.filter((x) => x !== id); });
        setNote(null);
    };
    const onFile = async (f) => {
        if (!f)
            return;
        const text = await f.text();
        // 先在副本上試一次，取得結果訊息；再用同樣的內容寫入書稿
        const probe = importCustomStyles(structuredClone({ layout: interior.layout, chapters: [], styles: interior.styles }), text);
        if (probe.added.length)
            edit('styles.custom', (it) => { importCustomStyles(it, text); });
        setNote({ text: probe.added.length ? `已匯入 ${probe.added.length} 款樣式。${probe.errors.join('')}` : probe.errors.join('') || '檔案裡沒有樣式。' });
        if (fileRef.current)
            fileRef.current.value = '';
    };
    return (_jsxs(Fold, { id: "styles.library", title: "\u6A23\u5F0F\u5EAB", children: [_jsx("p", { className: "field-hint", children: "\u5728\u4E0A\u9762\u4EFB\u4E00\u985E\u6A23\u5F0F\u6309\u300C\u53E6\u5B58\u70BA\u81EA\u8A02\u6A23\u5F0F\u300D\u5C31\u6703\u5B58\u5230\u9019\u88E1\u3002\u6A23\u5F0F\u6A94\u53EF\u4EE5\u5E36\u5230\u5176\u4ED6\u66F8\u4F7F\u7528\u3002" }), list.length === 0 && _jsx("p", { className: "field-hint", children: "\u9084\u6C92\u6709\u81EA\u8A02\u6A23\u5F0F\u3002" }), list.length > 0 && (_jsx("ul", { className: "es-library", children: list.map((c) => (_jsxs("li", { className: "es-lib-row", children: [_jsx(RenameInput, { label: `${KIND_LABEL[c.kind]}自訂樣式名稱`, value: c.name, onCommit: (v) => edit('styles.custom.name', (it) => { renameCustomStyle(it, c.id, v); }) }), _jsxs("span", { className: "es-lib-meta", children: [KIND_LABEL[c.kind], "\u30FB\u4EE5 ", baseName(c.base), " \u70BA\u5E95"] }), _jsx("button", { type: "button", className: "btn btn-quiet btn-sm", "aria-pressed": favs.has(c.id), "aria-label": favs.has(c.id) ? `取消收藏 ${c.name}` : `收藏 ${c.name}`, onClick: () => edit('styles.favorites', (it) => toggleFavorite(it, c.id)), children: favs.has(c.id) ? '★' : '☆' }), _jsx("button", { type: "button", className: "btn btn-quiet btn-sm", onClick: () => remove(c.id), children: "\u522A\u9664" }), note?.id === c.id && (_jsxs("p", { className: "field-hint es-lib-note", role: "alert", children: [note.text, note.refs?.length ? `（${note.refs.join('；')}）` : ''] }))] }, c.id))) })), _jsxs("div", { className: "es-actions", children: [_jsx("button", { type: "button", className: "btn btn-outline btn-sm", disabled: !list.length, onClick: () => download('正文樣式.psg-styles.json', exportCustomStyles(list), 'application/json'), children: "\u532F\u51FA\u6A23\u5F0F\u6A94" }), _jsx("button", { type: "button", className: "btn btn-outline btn-sm", onClick: () => fileRef.current?.click(), children: "\u532F\u5165\u6A23\u5F0F\u6A94" }), _jsx("input", { ref: fileRef, type: "file", accept: ".json,application/json", hidden: true, "aria-label": "\u9078\u64C7\u6A23\u5F0F\u6A94", onChange: (e) => void onFile(e.target.files?.[0]) })] }), note && !note.id && _jsx("p", { className: "field-hint", role: "status", children: note.text })] }));
}
/** 改名：打字時只改本地，離開欄位或按 Enter 才寫入；清空則恢復原名。 */
function RenameInput({ label, value, onCommit }) {
    const [draft, setDraft] = useState(null);
    const commit = () => { if (draft !== null && draft.trim() && draft.trim() !== value)
        onCommit(draft.trim()); setDraft(null); };
    return (_jsx("input", { className: "input", "aria-label": label, value: draft ?? value, maxLength: 60, onChange: (e) => setDraft(e.target.value), onBlur: commit, onKeyDown: (e) => { if (e.key === 'Enter') {
            e.preventDefault();
            commit();
        }
        else if (e.key === 'Escape')
            setDraft(null); } }));
}
