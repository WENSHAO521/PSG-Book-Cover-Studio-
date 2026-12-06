import { jsx as _jsx, jsxs as _jsxs, Fragment as _Fragment } from "react/jsx-runtime";
import { useEffect, useMemo, useRef, useState } from 'react';
import { FONT_CATEGORIES, FONT_SCRIPTS, FONT_USES, familyOf, isCustomFontId, libraryFont, searchLibrary, } from '../core/fontLibrary';
import { ensureFont, isFontRequested } from '../core/fontLoader';
import { covers, embedding, customFontMeta } from '../core/customFonts';
import { checkTextFonts } from '../core/fonts';
import { slotStack } from '../cover/masters/kit';
import { DialogHeader } from './DialogHeader';
import { importFontFile, loadCustomFonts, removeFont, updateFontMeta, useCustomFonts } from './customFontStore';
import { useFontCssLoaded } from './fontCss';
/**
 * 字體庫瀏覽器：經典學術、現代學術、人文典藏、楷書手寫、書法藝術、國際多語言、自訂字體七類，
 * 可搜尋、依文字與用途篩選、收藏，卡片以書稿的書名即時預覽；自訂字體在這裡匯入與管理。
 * 預覽卡片捲進畫面才載入該字體（lazy 字體的樣式表也在那時才插入），開啟對話框不會一次下載整個字體庫。
 */
const FAV_KEY = 'psg-font-favorites';
function loadFavs() {
    try {
        return new Set(JSON.parse(localStorage.getItem(FAV_KEY) ?? '[]'));
    }
    catch {
        return new Set();
    }
}
function saveFavs(s) {
    try {
        localStorage.setItem(FAV_KEY, JSON.stringify([...s]));
    }
    catch { /* 無痕模式 */ }
}
const SCRIPT_SAMPLE = {
    ja: '日本語の書物　永遠', ko: '한국의 책과 출판', latin: 'The Art of the Book', arabic: 'فنّ الكتاب', hebrew: 'אמנות הספר', indic: 'पुस्तक कला', sea: 'ศิลปะหนังสือ',
};
/** 自訂字體涵蓋的文字（由覆蓋率摘要推得） */
export function customScripts(m) {
    const c = m.coverage;
    const ok = (k, r = 0.6) => !!c[k] && c[k][0] / c[k][1] >= r;
    const out = [];
    if (ok('中文常用'))
        out.push('hant', 'hans');
    if (ok('日文假名'))
        out.push('ja');
    if (ok('韓文'))
        out.push('ko');
    if (ok('西文'))
        out.push('latin');
    if (ok('阿拉伯文'))
        out.push('arabic');
    if (ok('希伯來文'))
        out.push('hebrew');
    return out.length ? out : ['other'];
}
const fromLib = (f) => ({ id: f.id, label: f.label, native: f.native, category: f.category, scripts: f.scripts, weights: f.weights, variable: !!f.axes?.length, license: f.license.id === 'IPA-1.0' ? 'IPA 1.0' : 'OFL 1.1', note: f.note, rtl: f.dir === 'rtl', lib: f });
const fromCustom = (m) => ({ id: m.id, label: m.name, native: m.version ? `版本 ${m.version}` : undefined, category: 'custom', scripts: customScripts(m), weights: m.weights, variable: !!m.axes?.length, license: m.licenseConfirmed ? '已確認授權' : '自訂', note: m.source, custom: m });
const weightText = (e) => (e.variable ? `可變 ${e.weights[0]}–${e.weights[e.weights.length - 1]}` : e.weights.join('／'));
/** 一張預覽卡（捲進畫面才載入字體）。 */
function FontCard({ e, text, selected, fav, onFav, onPick }) {
    const ref = useRef(null);
    const [seen, setSeen] = useState(() => !e.lib || e.lib.load === 'eager' || isFontRequested(e.id));
    const [ready, setReady] = useState(false);
    useEffect(() => {
        const el = ref.current;
        if (!el || seen)
            return;
        const io = new IntersectionObserver((xs) => { if (xs.some((x) => x.isIntersecting)) {
            setSeen(true);
            io.disconnect();
        } }, { rootMargin: '200px' });
        io.observe(el);
        return () => io.disconnect();
    }, [seen]);
    useEffect(() => {
        if (!seen)
            return;
        let live = true;
        const fam = familyOf(e.id);
        void ensureFont(e.id).then(() => (fam && document.fonts?.load ? document.fonts.load(`400 24px "${fam}"`, text).catch(() => []) : [])).then(() => { if (live)
            setReady(true); });
        return () => { live = false; };
    }, [seen, e.id, text]);
    // 缺字：自訂字體用 cmap；字體庫字體載入後用 @font-face 的 unicode-range 判斷
    const missing = useMemo(() => {
        if (!ready)
            return [];
        if (e.custom)
            return [...new Set(text.replace(/\s+/g, ''))].filter((ch) => !covers(e.custom.ranges, ch.codePointAt(0)));
        const fam = familyOf(e.id);
        if (!fam || typeof document === 'undefined' || !document.fonts)
            return [];
        const r = { notLoaded: new Set(), uncovered: new Set() };
        checkTextFonts(document.fonts, [fam], 400, 'normal', text, r);
        return [...r.uncovered];
    }, [ready, e, text]);
    return (_jsxs("div", { ref: ref, className: 'fl-card' + (selected ? ' is-on' : ''), children: [_jsxs("button", { type: "button", className: "fl-pick", "aria-pressed": selected, onClick: onPick, children: [_jsx("span", { className: "fl-preview", dir: e.rtl && !/[一-鿿]/.test(text) ? 'rtl' : undefined, style: { fontFamily: seen ? slotStack(e.id) : undefined, fontSynthesis: 'none' }, children: text }), _jsxs("span", { className: "fl-name", children: [e.label, e.native && e.native !== e.label && _jsxs("small", { children: ['\u3000', e.native] })] }), _jsxs("span", { className: "fl-meta", children: [_jsx("span", { children: FONT_CATEGORIES.find((c) => c.id === e.category)?.name }), _jsx("span", { children: weightText(e) }), _jsx("span", { className: 'fl-lic' + (e.custom && !e.custom.licenseConfirmed ? ' is-warn' : ''), children: e.license }), e.lib?.load === 'lazy' && _jsx("span", { title: "\u7528\u5230\u624D\u4E0B\u8F09\uFF0C\u4E0D\u5F71\u97FF\u9996\u9801\u901F\u5EA6", children: "\u6309\u9700\u8F09\u5165" }), missing.length > 0 && _jsxs("span", { className: "fl-miss", title: missing.join(' '), children: ["\u7F3A ", missing.length, " \u5B57"] })] }), e.note && _jsx("span", { className: "fl-note", children: e.note })] }), _jsx("button", { type: "button", className: 'fl-fav' + (fav ? ' is-on' : ''), "aria-pressed": fav, "aria-label": fav ? `取消收藏 ${e.label}` : `收藏 ${e.label}`, title: fav ? '取消收藏' : '收藏', onClick: onFav, children: fav ? '★' : '☆' })] }));
}
/** 自訂字體：匯入與管理。 */
function CustomFonts({ onPick, value }) {
    const list = useCustomFonts();
    const [busy, setBusy] = useState(false);
    const [msg, setMsg] = useState('');
    const [open, setOpen] = useState(null);
    const onFiles = async (files) => {
        if (!files?.length)
            return;
        setBusy(true);
        const notes = [];
        for (const f of [...files]) {
            try {
                const { meta, duplicate } = await importFontFile(f);
                notes.push(duplicate ? `「${meta.name}」已經匯入過，沒有重複儲存` : `已匯入「${meta.name}」`);
                if (!duplicate)
                    setOpen(meta.id);
            }
            catch (err) {
                notes.push(err.message);
            }
        }
        setMsg(notes.join('；'));
        setBusy(false);
    };
    return (_jsxs("div", { className: "fl-custom", children: [_jsxs("label", { className: "btn btn-outline fl-import", children: [_jsx("input", { type: "file", accept: ".ttf,.otf,.woff,.woff2,font/ttf,font/otf,font/woff,font/woff2", multiple: true, hidden: true, disabled: busy, onChange: (ev) => { void onFiles(ev.target.files); ev.target.value = ''; } }), busy ? '匯入中…' : '匯入字體（TTF、OTF、WOFF、WOFF2）'] }), _jsx("p", { className: "field-hint", children: "\u5B57\u6A94\u53EA\u5B58\u5728\u9019\u53F0\u96FB\u8166\u7684\u700F\u89BD\u5668\uFF08IndexedDB\uFF09\uFF0C\u4E0D\u6703\u4E0A\u50B3\uFF0C\u4E5F\u4E0D\u6703\u96A8\u66F8\u7A3F\u6A94\u5206\u4EAB\u3002\u8ACB\u78BA\u8A8D\u64C1\u6709\u5546\u696D\u51FA\u7248\u8207 PDF \u5167\u5D4C\u6388\u6B0A\uFF1B\u5546\u696D\u5B57\u9AD4\u4E0D\u53EF\u5206\u767C\u7D66\u6C92\u6709\u6388\u6B0A\u7684\u4EBA\u3002" }), msg && _jsx("p", { className: "note", role: "status", children: msg }), list.map((m) => {
                const em = embedding(m.fsType);
                return (_jsxs("details", { className: "fl-cf", open: open === m.id, onToggle: (ev) => setOpen(ev.target.open ? m.id : open === m.id ? null : open), children: [_jsxs("summary", { children: [_jsx("span", { style: { fontFamily: slotStack(m.id) }, children: m.name }), value === m.id && _jsx("span", { className: "fl-lic", children: "\u4F7F\u7528\u4E2D" }), em.restricted && _jsx("span", { className: "fl-miss", children: "\u4E0D\u53EF\u5167\u5D4C" })] }), _jsxs("dl", { className: "fl-dl", children: [_jsx("dt", { children: "\u5B57\u65CF" }), _jsxs("dd", { children: [m.family, m.subfamily ? `（${m.subfamily}）` : ''] }), _jsx("dt", { children: "\u7248\u672C" }), _jsx("dd", { children: m.version ?? '—' }), _jsx("dt", { children: "\u683C\u5F0F" }), _jsxs("dd", { children: [m.format.toUpperCase(), "\uFF0C", (m.bytes / 1024 / 1024).toFixed(1), " MB\uFF0C", m.glyphs.toLocaleString(), " \u5B57\u5F62"] }), _jsx("dt", { children: "\u5B57\u91CD" }), _jsxs("dd", { children: [m.axes?.length ? `可變字體：${m.axes.map((a) => `${a.name} ${a.min}–${a.max}`).join('；')}` : m.weights.join('、'), m.italic ? '，斜體' : ''] }), _jsx("dt", { children: "\u5B57\u7B26\u8986\u84CB" }), _jsx("dd", { children: Object.entries(m.coverage).map(([k, [a, b]]) => `${k} ${a}/${b}`).join('；') || '—' }), _jsx("dt", { children: "\u5167\u5D4C\u6B0A\u9650" }), _jsx("dd", { className: em.restricted ? 'fl-miss' : undefined, children: em.label }), m.copyright && _jsxs(_Fragment, { children: [_jsx("dt", { children: "\u8457\u4F5C\u6B0A" }), _jsx("dd", { children: m.copyright })] })] }), _jsxs("div", { className: "field", children: [_jsx("label", { className: "field-label", htmlFor: `cf-name-${m.id}`, children: "\u986F\u793A\u540D\u7A31" }), _jsx("input", { id: `cf-name-${m.id}`, className: "input", defaultValue: m.name, onBlur: (ev) => ev.target.value.trim() && ev.target.value !== m.name && void updateFontMeta(m.id, { name: ev.target.value.trim() }) })] }), _jsxs("div", { className: "field", children: [_jsx("label", { className: "field-label", htmlFor: `cf-src-${m.id}`, children: "\u4F86\u6E90\uFF08\u5EE0\u5546\u3001\u7DB2\u5740\u3001\u8CFC\u8CB7\u7D00\u9304\uFF09" }), _jsx("input", { id: `cf-src-${m.id}`, className: "input", defaultValue: m.source ?? '', onBlur: (ev) => ev.target.value !== (m.source ?? '') && void updateFontMeta(m.id, { source: ev.target.value.trim() }) })] }), _jsxs("div", { className: "field", children: [_jsx("label", { className: "field-label", htmlFor: `cf-lic-${m.id}`, children: "\u6388\u6B0A" }), _jsx("textarea", { id: `cf-lic-${m.id}`, className: "input", rows: 2, defaultValue: m.license ?? '', onBlur: (ev) => ev.target.value !== (m.license ?? '') && void updateFontMeta(m.id, { license: ev.target.value.trim() }) })] }), _jsxs("label", { className: "toggle toggle-field", children: [_jsx("input", { type: "checkbox", checked: !!m.licenseConfirmed, onChange: (ev) => void updateFontMeta(m.id, { licenseConfirmed: ev.target.checked }) }), _jsx("span", { children: "\u6211\u78BA\u8A8D\u64C1\u6709\u5546\u696D\u51FA\u7248\u3001\u7DB2\u9801\u4F7F\u7528\u8207 PDF \u5167\u5D4C\u6388\u6B0A" })] }), _jsxs("div", { className: "dialog-actions", children: [_jsx("button", { type: "button", className: "btn btn-outline", onClick: () => { if (confirm(`從這台電腦刪除「${m.name}」？用到它的書稿會提示缺少字體。`))
                                        void removeFont(m.id); }, children: "\u522A\u9664" }), _jsx("button", { type: "button", className: "btn", disabled: em.restricted, onClick: () => onPick(m.id), children: "\u9078\u7528" })] })] }, m.id));
            })] }));
}
export function FontLibraryDialog({ title, use, value, sample, onPick, onClose }) {
    const ref = useRef(null);
    useEffect(() => {
        const d = ref.current;
        if (d && !d.open)
            d.showModal();
        void loadCustomFonts();
    }, []);
    useFontCssLoaded();
    const [q, setQ] = useState('');
    const [cat, setCat] = useState(() => (isCustomFontId(value) ? 'custom' : 'all'));
    const [script, setScript] = useState('all');
    const [useF, setUseF] = useState(use);
    const [text, setText] = useState('');
    const [favs, setFavs] = useState(loadFavs);
    const customs = useCustomFonts();
    const entries = useMemo(() => {
        const libs = cat === 'custom' ? [] : searchLibrary({ text: q, category: cat, script, use: useF, favorites: favs }).map(fromLib);
        const t = q.trim().toLowerCase();
        const cs = cat === 'all' || cat === 'custom' || cat === 'favorites'
            ? customs.map(fromCustom).filter((e) => (cat !== 'favorites' || favs.has(e.id)) && (script === 'all' || e.scripts.includes(script)) && (!t || e.label.toLowerCase().includes(t)))
            : [];
        return [...cs, ...libs];
    }, [q, cat, script, useF, favs, customs]);
    const toggleFav = (id) => setFavs((s) => {
        const n = new Set(s);
        if (n.has(id))
            n.delete(id);
        else
            n.add(id);
        saveFavs(n);
        return n;
    });
    const pick = (id) => { onPick(id); ref.current?.close(); };
    const previewFor = (e) => {
        if (text.trim())
            return text;
        if (e.scripts.includes('hant') || e.scripts.includes('hans'))
            return sample;
        const s = e.scripts.find((x) => SCRIPT_SAMPLE[x]);
        return s ? SCRIPT_SAMPLE[s] : sample;
    };
    return (_jsx("dialog", { ref: ref, className: "dialog dialog-wide dialog-fonts", "aria-labelledby": "fl-title", onClose: onClose, children: _jsxs("div", { className: "dialog-body", children: [_jsx(DialogHeader, { id: "fl-title", title: title, closeLabel: "\u95DC\u9589\u5B57\u9AD4\u5EAB", onClose: () => ref.current?.close() }), _jsx("div", { className: "fl-tabs", role: "tablist", "aria-label": "\u5B57\u9AD4\u5206\u985E", children: [['all', '全部'], ['favorites', '收藏'], ...FONT_CATEGORIES.map((c) => [c.id, c.name])].map(([id, name]) => (_jsx("button", { type: "button", role: "tab", "aria-selected": cat === id, className: "segment", onClick: () => setCat(id), children: name }, id))) }), cat !== 'custom' && (_jsxs("div", { className: "fl-filters", children: [_jsx("input", { className: "input", type: "search", placeholder: "\u641C\u5C0B\u5B57\u9AD4\u540D\u7A31", "aria-label": "\u641C\u5C0B\u5B57\u9AD4\u540D\u7A31", value: q, onChange: (e) => setQ(e.target.value) }), _jsxs("select", { className: "input", "aria-label": "\u6587\u5B57", value: script, onChange: (e) => setScript(e.target.value), children: [_jsx("option", { value: "all", children: "\u6240\u6709\u6587\u5B57" }), FONT_SCRIPTS.map((s) => _jsx("option", { value: s.id, children: s.name }, s.id))] }), _jsxs("select", { className: "input", "aria-label": "\u7528\u9014", value: useF, onChange: (e) => setUseF(e.target.value), children: [_jsx("option", { value: "all", children: "\u6240\u6709\u7528\u9014" }), FONT_USES.map((u) => _jsxs("option", { value: u.id, children: ["\u9069\u5408", u.name] }, u.id))] }), _jsx("input", { className: "input", placeholder: `預覽文字（預設：${sample}）`, "aria-label": "\u9810\u89BD\u6587\u5B57", value: text, onChange: (e) => setText(e.target.value) })] })), cat === 'custom' && _jsx(CustomFonts, { value: value, onPick: pick }), cat !== 'custom' && (_jsxs("div", { className: "fl-grid", children: [entries.map((e) => (_jsx(FontCard, { e: e, text: previewFor(e), selected: value === e.id, fav: favs.has(e.id), onFav: () => toggleFav(e.id), onPick: () => pick(e.id) }, e.id))), !entries.length && _jsxs("p", { className: "note", children: ["\u6C92\u6709\u7B26\u5408\u689D\u4EF6\u7684\u5B57\u9AD4\u3002", cat === 'favorites' && '在字體卡片右上角按 ☆ 收藏。'] })] })), _jsx("div", { className: "dialog-actions", children: _jsx("button", { type: "button", className: "btn btn-outline", onClick: () => pick(undefined), children: "\u4E0D\u6307\u5B9A\uFF08\u7167\u6BCD\u7248\uFF09" }) })] }) }));
}
/** 一個元素的字體欄：目前字體（以該字體顯示名稱）、選擇、清除，以及實際字重與可變軸。 */
export function SlotFontField({ label, use, value, sample, missingName, plain, onChange }) {
    const [open, setOpen] = useState(false);
    useCustomFonts();
    const id = value?.font;
    const lib = libraryFont(id);
    const meta = id && !lib ? customFontMeta(id) : undefined;
    const missing = !!id && !lib && !meta;
    const weights = lib?.weights ?? meta?.weights ?? [];
    const axes = (lib?.axes ?? meta?.axes ?? []).filter((a) => a.tag !== 'wght' && a.tag !== 'ital');
    const name = lib?.label ?? meta?.name ?? (missing ? `${missingName ?? '自訂字體'}（缺少）` : '照母版');
    const fid = `slot-${use}`;
    return (_jsxs("div", { className: 'field fl-slot' + (missing ? ' is-missing' : ''), children: [_jsx("span", { className: "field-label", id: fid, children: label }), _jsxs("div", { className: "fl-slot-row", children: [_jsx("button", { type: "button", className: "input fl-slot-btn", "aria-labelledby": fid, onClick: () => setOpen(true), style: id && !missing ? { fontFamily: slotStack(id), fontSynthesis: 'none' } : undefined, children: name }), id && _jsx("button", { type: "button", className: "icon-btn", "aria-label": `清除${label}字體`, title: "\u6E05\u9664\uFF08\u7167\u6BCD\u7248\uFF09", onClick: () => onChange(undefined), children: "\u00D7" })] }), missing && _jsx("p", { className: "field-hint fl-miss", role: "alert", children: "\u9019\u53F0\u96FB\u8166\u6C92\u6709\u9019\u6B3E\u81EA\u8A02\u5B57\u9AD4\uFF0C\u756B\u9762\u66AB\u4EE5\u5F8C\u5099\u5B57\u9AD4\u986F\u793A\u3002\u8ACB\u5230\u300C\u81EA\u8A02\u5B57\u9AD4\u300D\u91CD\u65B0\u532F\u5165\u540C\u4E00\u500B\u5B57\u6A94\uFF0C\u6216\u6539\u9078\u5176\u4ED6\u5B57\u9AD4\u3002" }), id && !missing && !plain && weights.length > 1 && (_jsxs("select", { className: "input", "aria-label": `${label}字重`, value: value?.weight ?? '', onChange: (e) => onChange({ ...value, weight: e.target.value ? Number(e.target.value) : undefined }), children: [_jsx("option", { value: "", children: "\u5B57\u91CD\uFF1A\u7167\u6BCD\u7248\uFF08\u5438\u9644\u5230\u5BE6\u6709\u5B57\u91CD\uFF09" }), weights.map((w) => _jsxs("option", { value: w, children: ["\u5B57\u91CD ", w] }, w))] })), id && !missing && !plain && axes.map((a) => (_jsxs("label", { className: "range-row", children: [_jsxs("span", { className: "field-hint", children: [a.name, "\uFF08", a.tag, "\uFF09"] }), _jsx("input", { type: "range", className: "range", min: a.min, max: a.max, step: (a.max - a.min) / 100, value: value?.axes?.[a.tag] ?? a.default, onChange: (e) => onChange({ ...value, axes: { ...value?.axes, [a.tag]: e.target.valueAsNumber } }) }), _jsx("output", { className: "num", children: Math.round((value?.axes?.[a.tag] ?? a.default) * 10) / 10 })] }, a.tag))), open && _jsx(FontLibraryDialog, { title: `選擇字體：${label}`, use: use, value: id, sample: sample, onPick: (v) => onChange(v ? { font: v } : undefined), onClose: () => setOpen(false) })] }));
}
