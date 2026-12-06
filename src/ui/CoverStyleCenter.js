import { Fragment as _Fragment, jsx as _jsx, jsxs as _jsxs } from "react/jsx-runtime";
import { memo, useDeferredValue, useEffect, useMemo, useRef, useState } from 'react';
import { geometry, PX_PER_MM } from '../core/geometry';
import { CoverBody } from '../template/CoverBody';
import { ART_LABEL, artOf, filterCovers, TONE_LABEL, toneOf } from '../template/coverSearch';
import { coverTemplateDef, PICKABLE, pickableOf } from '../template/coverTemplates';
import { COVER_SERIES, MASTER_SPECS, masterCode } from '../template/masters';
import { DialogHeader } from './DialogHeader';
import { Icon } from './fields';
import { COMMON_COVERS, useCoverPrefs } from './coverPrefs';
import { Bookshelf, FrontThumb, SpineThumb } from './Thumbs';
import { useLazyMount } from './useLazyMount';
const VIEWS = [['front', '封面'], ['spread', '展開'], ['spine', '書脊'], ['set', '套書']];
const COMPARE_MAX = 3;
/** 預覽用的書稿：換上母版與它的預設配色，文字與開本照目前書稿。 */
export function previewOf(book, templateId) {
    const def = coverTemplateDef(templateId);
    return { ...book, style: { ...book.style, template: def.id, palette: def.palette } };
}
/** 套書預覽的各冊：書稿本身有多冊就用各冊，否則模擬上中下三冊。 */
export function setBooks(books) {
    if (books.length > 1)
        return books;
    const b = books[0];
    const labels = b.style.script === 'tc' ? ['上冊', '中冊', '下冊'] : ['上册', '中册', '下册'];
    return labels.map((volumeLabel, i) => ({ ...b, volumeLabel, volumeIndex: i, volumeCount: 3, spineOffset: i * b.spec.spine, spineTotal: 3 * b.spec.spine }));
}
/** 進入視窗附近才渲染（每格都是完整展開面）。 */
function Lazy({ width, height, bg, children }) {
    const ref = useRef(null);
    const seen = useLazyMount(ref, '300px');
    return seen ? _jsx(_Fragment, { children: children }) : _jsx("div", { ref: ref, className: "thumb", style: { width, height, background: bg }, "aria-hidden": "true" });
}
/** 整張展開面縮圖（淨尺寸，不含出血）。 */
const SpreadThumb = memo(function SpreadThumb({ book, height }) {
    const g = geometry(book.spec, 'digital');
    const scale = height / (g.trim.height * PX_PER_MM);
    return (_jsx("div", { className: "thumb", style: { width: g.trim.width * PX_PER_MM * scale, height }, "aria-hidden": "true", children: _jsx("div", { style: { transform: `scale(${scale})`, transformOrigin: '0 0' }, children: _jsx(CoverBody, { book: book, thumb: true }) }) }));
});
/** 依預覽方式畫一款母版。 */
export function CoverPreview({ books, view, height }) {
    const book = books[0];
    const g = geometry(book.spec, 'digital');
    const ratio = (mm) => (mm / g.trim.height) * height;
    const front = g.panels.find((p) => p.key === 'front').width;
    const width = view === 'spread' ? ratio(g.trim.width) : view === 'spine' ? ratio(book.spec.spine) : view === 'set' ? ratio(book.spec.spine) * books.length + 16 : ratio(front);
    return (_jsxs(Lazy, { width: width, height: height, bg: book.style.palette.paper, children: [view === 'front' && _jsx(FrontThumb, { book: book, height: height }), view === 'spread' && _jsx(SpreadThumb, { book: book, height: height }), view === 'spine' && _jsx(SpineThumb, { book: book, height: height }), view === 'set' && _jsx(Bookshelf, { books: books, height: height })] }));
}
function FavButton({ id, name }) {
    const on = useCoverPrefs((s) => s.favorites.includes(id));
    const toggle = useCoverPrefs((s) => s.toggleFavorite);
    return (_jsx("button", { type: "button", className: `icon-btn tpl-fav${on ? ' is-on' : ''}`, "aria-pressed": on, "aria-label": on ? `取消收藏${name}` : `收藏${name}`, title: on ? '取消收藏' : '收藏', onClick: () => toggle(id), children: _jsx(Icon, { name: "star" }) }));
}
const seriesName = (p) => COVER_SERIES.find((s) => s.id === p.master.series)?.zh ?? '';
const label = (p) => `${masterCode(p.master.no)} ${p.master.name.zh}`;
function Card({ p, books, current, onPick, height, view = 'front', browser = false }) {
    const preview = useMemo(() => books.map((b) => previewOf(b, p.templateId)), [books, p.templateId]);
    const thumb = _jsx(CoverPreview, { books: preview, view: view, height: height });
    return (_jsxs("button", { type: "button", role: "radio", "aria-checked": current, className: "gallery-item", "data-template": p.templateId, onClick: onPick, title: `${label(p)} ${p.master.name.en}`, children: [browser ? _jsx("span", { className: "cover-stage", "aria-hidden": "true", children: thumb }) : thumb, _jsxs("span", { className: "gallery-name", children: [_jsxs("span", { children: [_jsx("span", { className: "gallery-no num", children: masterCode(p.master.no) }), p.master.name.zh] }), browser && current && _jsx("span", { className: "cover-card-current", children: "\u4F7F\u7528\u4E2D" })] })] }));
}
/** 瀏覽視窗每種預覽方式的卡片最小寬度與縮圖最大高度（px）；縮圖依開本比例縮到放得進卡片。 */
const CARD = {
    front: { min: 152, max: 176 },
    spread: { min: 340, max: 150 },
    spine: { min: 92, max: 210 },
    set: { min: 188, max: 190 },
};
const STAGE_PAD = 16;
/** 讓所有卡片的縮圖等高、且寬度不超過卡片：取該預覽方式的最大高度與「卡片內寬 ÷ 縮圖長寬比」較小者。 */
export function fitThumbHeight(books, view) {
    const book = books[0];
    const g = geometry(book.spec, 'digital');
    const front = g.panels.find((p) => p.key === 'front').width;
    const widthMm = view === 'spread' ? g.trim.width : view === 'spine' ? book.spec.spine : view === 'set' ? book.spec.spine * books.length : front;
    const { min, max } = CARD[view];
    const inner = min - 2 * STAGE_PAD - (view === 'set' ? 16 : 0);
    return Math.floor(Math.min(max, (inner * g.trim.height) / Math.max(widthMm, 0.1)));
}
/**
 * 樣式面板上的封面母版區：目前母版、最近使用或常用、收藏，以及瀏覽全部的入口。
 * 書稿仍在用退役模板時，目前母版顯示舊版模板名稱並說明。
 */
export function CoverMasterPicker({ book, books, value, onPick }) {
    const [browsing, setBrowsing] = useState(false);
    const { favorites, recent, used } = useCoverPrefs();
    const deferred = useDeferredValue(book);
    const one = useMemo(() => [deferred], [deferred]);
    const cur = pickableOf(value);
    const legacy = cur ? null : coverTemplateDef(value);
    const pick = (id) => {
        used(id);
        onPick(id);
    };
    const recentIds = recent.filter((id) => id !== value && pickableOf(id)).slice(0, 6);
    const quick = (recentIds.length ? recentIds : COMMON_COVERS.filter((id) => id !== value && pickableOf(id))).slice(0, 6);
    const favIds = favorites.filter((id) => id !== value && pickableOf(id));
    const row = (title, ids) => ids.length > 0 && (_jsxs("div", { className: "ip-gallery-group", children: [_jsx("p", { className: "ip-gallery-label", children: title }), _jsx("div", { className: "gallery", role: "radiogroup", "aria-label": `${title}的封面母版`, children: ids.map((id) => _jsx(Card, { p: pickableOf(id), books: one, current: false, onPick: () => pick(id), height: 104 }, id)) })] }));
    return (_jsxs(_Fragment, { children: [_jsxs("div", { className: "tpl-current cover-current", children: [_jsx("button", { type: "button", className: "gallery-item", "aria-label": "\u700F\u89BD\u5168\u90E8\u5C01\u9762\u6BCD\u7248", onClick: () => setBrowsing(true), children: _jsx(CoverPreview, { books: one, view: "front", height: 140 }) }), _jsxs("div", { className: "tpl-current-info", children: [_jsxs("p", { className: "tpl-current-name", children: [_jsx("span", { children: cur ? label(cur) : `${legacy.name}（舊版模板）` }), cur && _jsx(FavButton, { id: cur.templateId, name: cur.master.name.zh })] }), _jsx("p", { className: "muted tpl-meta", children: cur ? `${seriesName(cur)}・${cur.master.name.en}・${ART_LABEL[artOf(cur.master)]}` : '已退出選單，可繼續使用；換成其他母版後無法再選回' }), cur && _jsx("p", { className: "note", children: MASTER_SPECS[cur.master.id]?.layout }), _jsx("div", { className: "tpl-current-actions", children: _jsxs("button", { type: "button", className: "btn btn-outline btn-sm", onClick: () => setBrowsing(true), children: ["\u700F\u89BD\u5168\u90E8 ", PICKABLE.length, " \u6B3E\u6BCD\u7248"] }) })] })] }), row(recentIds.length ? '最近使用' : '常用', quick), row('收藏', favIds), _jsx("p", { className: "note", children: "\u63DB\u6BCD\u7248\u6703\u4E00\u4F75\u63DB\u4E0A\u5B83\u7684\u9810\u8A2D\u914D\u8272\uFF0C\u6587\u5B57\u8207\u958B\u672C\u4E0D\u8B8A\uFF0C\u53EF\u4EE5\u5FA9\u539F\u3002" }), browsing && _jsx(CoverBrowser, { books: books, value: value, onPick: (id) => { pick(id); setBrowsing(false); }, onClose: () => setBrowsing(false) })] }));
}
const COMPARE_ROWS = [
    ['書系', (p) => `${seriesName(p)}・${masterCode(p.master.no)}`],
    ['骨架', (p) => MASTER_SPECS[p.master.id]?.layout],
    ['書名', (p) => MASTER_SPECS[p.master.id]?.title],
    ['圖像', (p) => MASTER_SPECS[p.master.id]?.image],
    ['色調', (p) => TONE_LABEL[toneOf(p.master)]],
    ['預設配色', (p) => (_jsx("span", { className: "cover-swatches", children: Object.entries(p.master.swatch).map(([k, c]) => _jsx("i", { style: { background: c }, title: `${k} ${c}` }, k)) }))],
    ['參考案例', (p) => (p.master.refs.length ? p.master.refs.join('、') : '既有正式出版物')],
    ['版本', (p) => p.master.version],
];
export function CoverBrowser({ books, value, onPick, onClose }) {
    const ref = useRef(null);
    useEffect(() => {
        const d = ref.current;
        if (d && !d.open)
            d.showModal();
    }, []);
    const { favorites, recent } = useCoverPrefs();
    const [q, setQ] = useState('');
    const [category, setCategory] = useState('all');
    const [tone, setTone] = useState('');
    const [art, setArt] = useState('');
    const [view, setView] = useState('front');
    const [bw, setBw] = useState(false);
    const [compare, setCompare] = useState([]);
    const deferredQ = useDeferredValue(q);
    const shelf = useMemo(() => (view === 'set' ? setBooks(books) : books.slice(0, 1)), [books, view]);
    const list = useMemo(() => filterCovers(PICKABLE, { q: deferredQ, category, tone: tone || undefined, art: art || undefined }, favorites, recent), [deferredQ, category, tone, art, favorites, recent]);
    const count = (c) => filterCovers(PICKABLE, { category: c }, favorites, recent).length;
    const cats = [['all', '全部'], ['favorites', '收藏'], ['recent', '最近使用'], ...COVER_SERIES.filter((s) => s.id !== 'legacy').map((s) => [s.id, s.zh])];
    const toggleCompare = (id) => setCompare((c) => (c.includes(id) ? c.filter((x) => x !== id) : c.length >= COMPARE_MAX ? c : [...c, id]));
    const compared = compare.map((id) => pickableOf(id)).filter((p) => !!p);
    const reset = () => { setQ(''); setCategory('all'); setTone(''); setArt(''); };
    const height = useMemo(() => fitThumbHeight(shelf, view), [shelf, view]);
    return (_jsx("dialog", { ref: ref, className: "dialog dialog-wide tpl-browser cover-browser", "aria-labelledby": "cover-browser-title", onClose: onClose, children: _jsxs("div", { className: "dialog-body", children: [_jsx(DialogHeader, { id: "cover-browser-title", title: "\u5C01\u9762\u6BCD\u7248", closeLabel: "\u95DC\u9589", onClose: () => ref.current?.close() }), _jsxs("div", { className: "tpl-filters cover-filters", children: [_jsx("input", { className: "input", type: "search", placeholder: "\u641C\u5C0B\u540D\u7A31\u3001\u82F1\u6587\u540D\u3001\u66F8\u7CFB\u6216\u69CB\u5716\uFF0C\u4F8B\u5982\uFF1A\u5C71\u6C34\u3001\u661F\u5716\u3001\u71D9\u91D1\u3001Atlas", "aria-label": "\u641C\u5C0B\u5C01\u9762\u6BCD\u7248", value: q, onChange: (e) => setQ(e.target.value) }), _jsxs("select", { className: "input", "aria-label": "\u8272\u8ABF", value: tone, onChange: (e) => setTone(e.target.value), children: [_jsx("option", { value: "", children: "\u5168\u90E8\u8272\u8ABF" }), Object.keys(TONE_LABEL).map((t) => _jsx("option", { value: t, children: TONE_LABEL[t] }, t))] }), _jsxs("select", { className: "input", "aria-label": "\u5716\u50CF", value: art, onChange: (e) => setArt(e.target.value), children: [_jsx("option", { value: "", children: "\u5168\u90E8\u5716\u50CF" }), Object.keys(ART_LABEL).map((a) => _jsx("option", { value: a, children: ART_LABEL[a] }, a))] })] }), _jsx("div", { className: "tpl-cats chip-row", role: "group", "aria-label": "\u5C01\u9762\u6BCD\u7248\u5206\u985E", children: cats.map(([id, name]) => (_jsxs("button", { type: "button", "aria-pressed": category === id, className: "chip", onClick: () => setCategory(id), children: [name, _jsxs("span", { className: "num muted", children: [" ", count(id)] })] }, id))) }), _jsxs("div", { className: "tpl-results-bar", children: [_jsxs("p", { className: "muted tpl-count", "aria-live": "polite", children: [list.length, " \u6B3E", compare.length > 0 ? `・已選 ${compare.length} 款比較（最多 ${COMPARE_MAX} 款）` : '・勾選「比較」可並排看兩三款'] }), compare.length > 0 && _jsx("button", { type: "button", className: "btn btn-quiet btn-sm", onClick: () => setCompare([]), children: "\u6E05\u9664\u6BD4\u8F03" }), _jsx("div", { className: "tpl-view-switch", role: "group", "aria-label": "\u9810\u89BD\u65B9\u5F0F", children: VIEWS.map(([v, name]) => (_jsx("button", { type: "button", className: "chip", "aria-pressed": view === v, onClick: () => setView(v), children: name }, v))) }), _jsxs("label", { className: "toggle", children: [_jsx("input", { type: "checkbox", checked: bw, onChange: (e) => setBw(e.target.checked) }), _jsx("span", { children: "\u9ED1\u767D\u9810\u89BD" })] })] }), list.length === 0 ? (_jsxs("div", { className: "tpl-empty", children: [_jsx("p", { children: "\u6C92\u6709\u7B26\u5408\u689D\u4EF6\u7684\u6BCD\u7248\u3002" }), _jsx("button", { type: "button", className: "btn btn-quiet btn-sm", onClick: reset, children: "\u6E05\u9664\u7BE9\u9078" })] })) : (_jsx("div", { className: `tpl-grid cover-grid view-${view}${bw ? ' is-bw' : ''}`, role: "radiogroup", "aria-label": "\u5C01\u9762\u6BCD\u7248", style: { '--card-min': `${CARD[view].min}px`, '--stage-h': `${height + 2 * STAGE_PAD}px` }, children: list.map((p) => (_jsxs("div", { className: "tpl-cell", children: [_jsx(Card, { p: p, books: shelf, current: p.templateId === value, onPick: () => onPick(p.templateId), height: height, view: view, browser: true }), _jsx("p", { className: "tpl-cell-meta muted", title: `${seriesName(p)}・${p.master.name.en}`, children: p.master.name.en }), _jsxs("div", { className: "tpl-cell-actions", children: [_jsx(FavButton, { id: p.templateId, name: p.master.name.zh }), _jsxs("label", { className: "tpl-compare", children: [_jsx("input", { type: "checkbox", "aria-label": `比較${p.master.name.zh}`, checked: compare.includes(p.templateId), disabled: !compare.includes(p.templateId) && compare.length >= COMPARE_MAX, onChange: () => toggleCompare(p.templateId) }), "\u6BD4\u8F03"] })] })] }, p.templateId))) })), compared.length >= 2 && (_jsxs("section", { className: "tpl-compare-view", "aria-labelledby": "cover-compare-title", children: [_jsx("h3", { id: "cover-compare-title", children: "\u4E26\u6392\u6BD4\u8F03" }), _jsx("div", { className: "table-scroll", children: _jsxs("table", { className: `tpl-compare-table${bw ? ' is-bw' : ''}`, children: [_jsx("thead", { children: _jsxs("tr", { children: [_jsx("th", { scope: "col", children: _jsx("span", { className: "visually-hidden", children: "\u9805\u76EE" }) }), compared.map((p) => (_jsxs("th", { scope: "col", children: [_jsx(CoverPreview, { books: books.slice(0, 1).map((b) => previewOf(b, p.templateId)), view: view === 'set' ? 'front' : view, height: 200 }), _jsx("span", { className: "tpl-compare-name", children: label(p) })] }, p.templateId)))] }) }), _jsxs("tbody", { children: [COMPARE_ROWS.map(([k, f]) => (_jsxs("tr", { children: [_jsx("th", { scope: "row", children: k }), compared.map((p) => _jsx("td", { children: f(p) }, p.templateId))] }, k))), _jsxs("tr", { children: [_jsx("th", { scope: "row", children: _jsx("span", { className: "visually-hidden", children: "\u5957\u7528" }) }), compared.map((p) => (_jsx("td", { children: _jsxs("button", { type: "button", className: "btn btn-outline btn-sm", onClick: () => onPick(p.templateId), children: ["\u5957\u7528", p.master.name.zh] }) }, p.templateId)))] })] })] }) })] }))] }) }));
}
