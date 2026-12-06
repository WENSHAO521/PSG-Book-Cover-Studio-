import { jsx as _jsx, jsxs as _jsxs, Fragment as _Fragment } from "react/jsx-runtime";
import { createContext, useContext, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { checkSafety, SPINES, TRIMS } from '../src/cover/engine';
import { ARTWORKS } from '../src/cover/masters/artworks';
import { PRESETS, sampleBook } from '../src/cover/masters/content';
import { MasterCover } from '../src/cover/engine/MasterCover';
import { geo, Guides } from '../src/cover/masters/Flat';
import { masterCode } from '../src/template/masters/registry';
import { MASTERS, masterById, SERIES } from '../src/cover/masters/registry';
import { useFontsVersion } from '../src/cover/masters/kit';
const VIEWS = [
    { id: 'front', label: '封面' },
    { id: 'back', label: '封底' },
    { id: 'spine', label: '書脊' },
    { id: 'flaps', label: '勒口' },
    { id: 'spread', label: '展開（勒口平裝）' },
    { id: 'paperback', label: '平裝（無勒口）' },
    { id: 'case', label: '精裝書殼' },
    { id: 'jacket', label: '精裝護封' },
    { id: 'set2', label: '兩冊套書' },
    { id: 'setN', label: '五冊書脊' },
    { id: 'all', label: '全部視圖' },
];
const GALLERY_VIEWS = VIEWS.filter((v) => ['front', 'spread', 'paperback', 'case', 'jacket'].includes(v.id));
const DEFAULT = { page: 'gallery', id: 'pcm-wenheng', ids: [], view: 'front', series: 'all', zoom: 0.6, preset: 'std', bw: false, noArt: false, guides: false, trim: '16k', spine: 'std', safe: false };
function parse() {
    const h = location.hash.replace(/^#\/?/, '');
    const [path = '', query = ''] = h.split('?');
    const q = new URLSearchParams(query);
    const s = { ...DEFAULT };
    const [kind, arg] = path.split('/');
    if (kind === 'm' && arg && masterById(arg))
        Object.assign(s, { page: 'detail', id: arg });
    if (kind === 'c' && arg)
        Object.assign(s, { page: 'compare', ids: arg.split(',').filter((x) => masterById(x)).slice(0, 3) });
    const v = q.get('v');
    if (v && VIEWS.some((x) => x.id === v))
        s.view = v;
    const p = q.get('p');
    if (p && PRESETS.some((x) => x.id === p))
        s.preset = p;
    const sr = q.get('s');
    if (sr && SERIES.some((x) => x.id === sr))
        s.series = sr;
    s.bw = q.has('bw');
    s.noArt = q.has('na');
    s.guides = q.has('g');
    s.safe = q.has('safe');
    s.showAll = q.has('all');
    const t = q.get('t');
    if (t && TRIMS.some((x) => x.id === t))
        s.trim = t;
    const sp = q.get('sp');
    if (sp && SPINES.some((x) => x.id === sp))
        s.spine = sp;
    const z = Number(q.get('z'));
    if (z >= 0.2 && z <= 2)
        s.zoom = z;
    return s;
}
function toHash(s) {
    const q = new URLSearchParams();
    if (s.view !== 'front')
        q.set('v', s.view);
    if (s.preset !== 'std')
        q.set('p', s.preset);
    if (s.series !== 'all')
        q.set('s', s.series);
    if (s.bw)
        q.set('bw', '');
    if (s.noArt)
        q.set('na', '');
    if (s.guides)
        q.set('g', '');
    if (s.safe)
        q.set('safe', '');
    if (s.trim !== DEFAULT.trim)
        q.set('t', s.trim);
    if (s.spine !== DEFAULT.spine)
        q.set('sp', s.spine);
    if (s.zoom !== DEFAULT.zoom)
        q.set('z', String(s.zoom));
    const path = s.page === 'detail' ? `m/${s.id}` : s.page === 'compare' ? `c/${s.ids.join(',')}` : '';
    const qs = q.toString().replace(/=(&|$)/g, '$1');
    return `#/${path}${qs ? '?' + qs : ''}`;
}
/* ---------------- 渲染元件 ---------------- */
const dims = (o) => {
    const t = TRIMS.find((x) => x.id === o.trim);
    return { W: t.W, H: t.H, S: SPINES.find((x) => x.id === o.spine).S };
};
/** 安全區檢查：渲染並量測後，把結果寫在 data-safety 上（e2e 讀取），開啟時顯示標籤。 */
function useSafety(ref, deps) {
    const [issues, setIssues] = useState(null);
    const fonts = useFontsVersion();
    useLayoutEffect(() => {
        let alive = true;
        const run = () => {
            const flat = ref.current?.querySelector('.cm-flat');
            if (!flat || !alive)
                return;
            // 文衡由 Jacket 渲染，沒有母版面板，不做此檢查
            if (flat.dataset.renderer === 'jacket')
                return setIssues([]);
            setIssues(checkSafety(flat));
        };
        const id = requestAnimationFrame(() => requestAnimationFrame(run));
        return () => {
            alive = false;
            cancelAnimationFrame(id);
        };
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [fonts, ...deps]);
    return issues;
}
/** 一份展開面（文衡經 MasterCover 走正式 Jacket，其他走母版定義）。 */
function AnyFlat({ def, g, o, vol = 0, vols = 1 }) {
    const ref = useRef(null);
    const book = useMemo(() => sampleBook({ masterId: def.id, templateId: def.id === 'pcm-wenheng' ? 'classic' : def.id, preset: o.preset, part: g.part, trim: dims(o), vols, vol, noArt: o.noArt, own: true }), [def.id, o.preset, g.part, o, vols, vol]);
    const issues = useSafety(ref, [def.id, g.W, g.H, g.S, g.part, o.preset, o.noArt, vol, vols]);
    const crop = useContext(CropCtx);
    return (_jsxs("div", { ref: ref, style: { position: 'relative' }, "data-safety": issues === null ? 'pending' : issues.length ? JSON.stringify(issues) : 'ok', children: [_jsx(MasterCover, { book: book, masterId: def.id, noArt: o.noArt, showAll: o.showAll }), o.guides && _jsx(Guides, { g: g }), o.safe && issues && (_jsx("div", { className: 'safe-tag' + (issues.length ? ' bad' : ''), style: tagAt(crop, g), title: issues.map((i) => `${i.panel}：${i.kind === 'overflow' ? '放不下' : `超出 ${i.by} mm`} ${i.what}`).join('\n'), children: issues.length ? `安全區 ${issues.length} 處` : '安全區 ✓' }))] }));
}
/** 裁切視窗（展開面座標，含出血，毫米）；安全區標籤要貼在看得到的範圍裡。 */
const CropCtx = createContext(null);
/** 標籤放在裁切視窗右上角，並抵銷縮放，維持固定字級。 */
function tagAt(crop, g) {
    if (!crop)
        return undefined;
    return { top: `calc(${crop.y}mm + 4px)`, right: `calc(${g.total + 2 * g.b - crop.x - crop.w}mm + 4px)`, transform: `scale(${1 / crop.scale})`, transformOrigin: '100% 0' };
}
/** 從展開面裁出一塊（座標以裁切線為原點，毫米）。 */
function Crop({ g, x, y, w, h, scale, children, label }) {
    return (_jsxs("figure", { className: "crop", children: [_jsx("div", { className: "crop-win", style: { width: w * scale + 'mm', height: h * scale + 'mm' }, children: _jsx("div", { style: { position: 'absolute', left: -(x + g.b) * scale + 'mm', top: -(y + g.b) * scale + 'mm', transform: `scale(${scale})`, transformOrigin: '0 0' }, children: _jsx(CropCtx.Provider, { value: { x: x + g.b, y: y + g.b, w, scale }, children: children }) }) }), label && _jsx("figcaption", { children: label })] }));
}
function ViewSheet({ def, view, o, scale }) {
    const part = view === 'paperback' ? 'paperback' : view === 'case' ? 'case' : view === 'jacket' ? 'jacket' : 'flapped';
    const { W, H, S } = dims(o);
    const g = geo(part, W, H, S);
    const flat = (vol = 0, vols = 1) => _jsx(AnyFlat, { def: def, g: g, o: o, vol: vol, vols: vols });
    const trim = (key, label, vol = 0, vols = 1, sc = scale) => {
        const x = { front: g.x.front, back: g.x.back, spine: g.x.spine, ff: g.x.ff, bf: 0 }[key];
        const w = { front: g.W, back: g.W, spine: g.S, ff: g.Ff, bf: g.F }[key];
        return _jsx(Crop, { g: g, x: x, y: 0, w: w, h: g.H, scale: sc, label: label, children: flat(vol, vols) }, key + vol);
    };
    switch (view) {
        case 'front':
            return trim('front');
        case 'back':
            return trim('back');
        case 'spine':
            return trim('spine');
        case 'flaps':
            return (_jsxs("div", { className: "row", children: [trim('bf', '後勒口'), trim('ff', '前勒口')] }));
        case 'spread':
        case 'paperback':
        case 'jacket':
        case 'case': {
            const pad = part === 'case' ? g.b : Math.min(g.b, 3);
            const size = `${g.W}×${g.H} mm、書脊 ${g.S} mm`;
            const note = part === 'case' ? `書殼展開（板面 ${size}），灰色為 ${g.b} mm 包邊，細虛線為書槽` : part === 'jacket' ? `精裝護封：板面 ${size}、勒口 ${g.F} mm` : part === 'paperback' ? `平裝無勒口 ${size}，含 ${g.b} mm 出血` : `勒口平裝展開 ${size}，含 ${g.b} mm 出血`;
            return (_jsx(Crop, { g: g, x: -pad, y: -pad, w: g.total + 2 * pad, h: g.H + 2 * pad, scale: scale * 0.5, label: note, children: _jsx(AnyFlat, { def: def, g: g, o: { ...o, guides: o.guides || part === 'case' } }) }));
        }
        case 'set2':
            return (_jsx("div", { className: "row set", children: [0, 1].map((v) => (_jsxs("div", { className: "book", children: [trim('spine', undefined, v, 2, scale * 0.7), trim('front', `第 ${v + 1} 冊`, v, 2, scale * 0.7)] }, v))) }));
        case 'setN':
            return (_jsxs("div", { children: [_jsx("div", { className: "row shelf", children: [0, 1, 2, 3, 4].map((v) => trim('spine', undefined, v, 5, scale * 0.7)) }), _jsx("div", { className: "row", children: [0, 1, 2, 3, 4].map((v) => trim('front', `第 ${v + 1} 冊`, v, 5, scale * 0.28)) })] }));
    }
}
/* ---------------- 頁面 ---------------- */
const num = (d) => masterCode(d.no);
function Toolbar({ s, set, children }) {
    return (_jsxs("div", { className: "bar", children: [children, _jsxs("span", { className: "grp", children: ["\u5167\u5BB9", PRESETS.map((p) => (_jsx("button", { className: s.preset === p.id ? 'on' : '', onClick: () => set({ preset: p.id }), children: p.label }, p.id)))] }), _jsxs("label", { children: [_jsx("input", { type: "checkbox", checked: s.bw, onChange: (e) => set({ bw: e.target.checked }) }), "\u7070\u968E"] }), _jsxs("label", { children: [_jsx("input", { type: "checkbox", checked: s.noArt, onChange: (e) => set({ noArt: e.target.checked }) }), "\u7121\u88DD\u98FE"] }), _jsxs("label", { children: [_jsx("input", { type: "checkbox", checked: s.guides, onChange: (e) => set({ guides: e.target.checked }) }), "\u647A\u7DDA"] }), _jsxs("label", { children: [_jsx("input", { type: "checkbox", checked: s.safe, onChange: (e) => set({ safe: e.target.checked }) }), "\u5B89\u5168\u5340\u6AA2\u67E5"] }), _jsx("select", { "aria-label": "\u958B\u672C", value: s.trim, onChange: (e) => set({ trim: e.target.value }), children: TRIMS.map((t) => _jsx("option", { value: t.id, children: t.label }, t.id)) }), _jsx("select", { "aria-label": "\u66F8\u810A", value: s.spine, onChange: (e) => set({ spine: e.target.value }), children: SPINES.map((t) => _jsxs("option", { value: t.id, children: ["\u66F8\u810A ", t.label] }, t.id)) })] }));
}
function Gallery({ s, set }) {
    const list = s.series === 'all' ? MASTERS : MASTERS.filter((m) => m.series === s.series);
    const toggle = (id) => set({ ids: s.ids.includes(id) ? s.ids.filter((x) => x !== id) : [...s.ids, id].slice(-3) });
    return (_jsxs(_Fragment, { children: [_jsxs(Toolbar, { s: s, set: set, children: [_jsxs("span", { className: "grp", children: [_jsxs("button", { className: s.series === 'all' ? 'on' : '', onClick: () => set({ series: 'all' }), children: ["\u5168\u90E8 ", MASTERS.length] }), SERIES.filter((x) => x.id !== 'brand').map((x) => (_jsx("button", { className: s.series === x.id ? 'on' : '', onClick: () => set({ series: x.id }), children: x.zh }, x.id)))] }), _jsx("span", { className: "grp", children: GALLERY_VIEWS.map((v) => (_jsx("button", { className: s.view === v.id ? 'on' : '', onClick: () => set({ view: v.id }), children: v.label }, v.id))) })] }), s.ids.length > 0 && (_jsxs("div", { className: "cmpbar", children: ["\u5DF2\u9078 ", s.ids.map((id) => masterById(id).zh).join('、'), _jsx("button", { onClick: () => set({ page: 'compare' }), disabled: s.ids.length < 2, children: "\u4E26\u6392\u6BD4\u8F03" }), _jsx("button", { onClick: () => set({ ids: [] }), children: "\u6E05\u9664" })] })), _jsx("main", { className: 'grid' + (s.bw ? ' bw' : ''), children: list.map((m) => (_jsxs("article", { className: "card", children: [_jsx("a", { href: toHash({ ...s, page: 'detail', id: m.id }), className: "thumb", children: _jsx(ViewSheet, { def: m, view: GALLERY_VIEWS.some((v) => v.id === s.view) ? s.view : 'front', o: s, scale: s.view === 'front' || s.view === 'all' ? 0.3 : 0.24 }) }), _jsxs("div", { className: "meta", children: [_jsxs("b", { children: [num(m), " ", m.zh] }), " ", _jsx("span", { children: m.en }), _jsxs("label", { title: "\u52A0\u5165\u4E26\u6392\u6BD4\u8F03\uFF08\u6700\u591A 3 \u6B3E\uFF09", children: [_jsx("input", { type: "checkbox", checked: s.ids.includes(m.id), onChange: () => toggle(m.id) }), "\u6BD4\u8F03"] })] })] }, m.id))) })] }));
}
function Credits({ def }) {
    const recs = ARTWORKS.filter((a) => def.art?.includes(a.id));
    if (!recs.length)
        return null;
    return (_jsxs("section", { className: "credits", children: [_jsx("h3", { children: "\u9928\u85CF\u5716\u50CF\uFF08\u5927\u90FD\u6703\u85DD\u8853\u535A\u7269\u9928\u958B\u653E\u8CC7\u6599\uFF0CCC0\uFF09" }), _jsx("ul", { children: recs.map((a) => (_jsxs("li", { children: [_jsx("a", { href: a.sourcePage, target: "_blank", rel: "noreferrer", children: a.title }), a.artist ? `，${a.artist}` : '', "\uFF0C", a.date, "\uFF08", a.accessionNumber, "\uFF09", _jsxs("span", { children: ["\u539F\u5716 ", a.preview.width, "\u00D7", a.preview.height, " px"] }), _jsx("span", { className: "warn", children: "\u5F85\u4EBA\u5DE5\u8996\u89BA\u5BE9\u95B1" })] }, a.id))) })] }));
}
function Detail({ s, set }) {
    const def = masterById(s.id);
    const ring = MASTERS;
    const i = ring.indexOf(def);
    const prev = ring[(i + ring.length - 1) % ring.length];
    const next = ring[(i + 1) % ring.length];
    const views = s.view === 'all' ? VIEWS.filter((v) => v.id !== 'all') : VIEWS.filter((v) => v.id === s.view);
    return (_jsxs(_Fragment, { children: [_jsxs(Toolbar, { s: s, set: set, children: [_jsx("a", { className: "back", href: toHash({ ...s, page: 'gallery' }), children: "\u2190 \u5716\u5EAB" }), _jsxs("a", { href: toHash({ ...s, id: prev.id }), children: ["\u2039 ", num(prev), " ", prev.zh] }), _jsxs("a", { href: toHash({ ...s, id: next.id }), children: [num(next), " ", next.zh, " \u203A"] })] }), _jsxs("header", { className: "dh", children: [_jsxs("h2", { children: [num(def), " ", def.zh, " ", _jsx("em", { children: def.en })] }), _jsxs("p", { children: [_jsx("code", { children: def.id }), def.id === 'pcm-wenheng' && '（相容舊 ID classic；由母版引擎渲染，版面沿用原有結構與 jacket.css，外觀不變）', " \u00B7 ", SERIES.find((x) => x.id === def.series).zh, "\u7CFB\u5217", def.refs.length > 0 && _jsxs(_Fragment, { children: [" \u00B7 \u53C3\u8003\u6848\u4F8B ", def.refs.join('、')] })] })] }), _jsxs("div", { className: "bar views", children: [VIEWS.map((v) => (_jsx("button", { className: s.view === v.id ? 'on' : '', onClick: () => set({ view: v.id }), children: v.label }, v.id))), _jsxs("label", { className: "zoom", children: ["\u7E2E\u653E ", _jsx("input", { type: "range", min: 0.2, max: 1.5, step: 0.05, value: s.zoom, onChange: (e) => set({ zoom: Number(e.target.value) }) }), " ", Math.round(s.zoom * 100), "%"] })] }), _jsx("main", { className: 'stage' + (s.bw ? ' bw' : ''), children: views.map((v) => (_jsxs("section", { className: "vs", children: [s.view === 'all' && _jsx("h4", { children: v.label }), _jsx(ViewSheet, { def: def, view: v.id, o: s, scale: s.zoom })] }, v.id))) }), _jsx(Credits, { def: def })] }));
}
function Compare({ s, set }) {
    const defs = s.ids.map((id) => masterById(id)).filter(Boolean);
    return (_jsxs(_Fragment, { children: [_jsx(Toolbar, { s: s, set: set, children: _jsx("a", { className: "back", href: toHash({ ...s, page: 'gallery' }), children: "\u2190 \u5716\u5EAB" }) }), _jsxs("div", { className: "bar views", children: [VIEWS.filter((v) => v.id !== 'all').map((v) => (_jsx("button", { className: s.view === v.id ? 'on' : '', onClick: () => set({ view: v.id }), children: v.label }, v.id))), _jsxs("label", { className: "zoom", children: ["\u7E2E\u653E ", _jsx("input", { type: "range", min: 0.2, max: 1.5, step: 0.05, value: s.zoom, onChange: (e) => set({ zoom: Number(e.target.value) }) }), " ", Math.round(s.zoom * 100), "%"] })] }), _jsx("main", { className: 'compare' + (s.bw ? ' bw' : ''), children: defs.map((d) => (_jsxs("section", { children: [_jsxs("h4", { children: [_jsxs("a", { href: toHash({ ...s, page: 'detail', id: d.id }), children: [num(d), " ", d.zh] }), " ", _jsx("em", { children: d.en })] }), _jsx(ViewSheet, { def: d, view: (s.view === 'all' ? 'front' : s.view), o: s, scale: s.zoom })] }, d.id))) })] }));
}
export function App() {
    const [s, setS] = useState(parse);
    useEffect(() => {
        const f = () => setS((old) => ({ ...parse(), ids: parse().page === 'compare' ? parse().ids : old.ids }));
        addEventListener('hashchange', f);
        return () => removeEventListener('hashchange', f);
    }, []);
    const set = (p) => {
        const n = { ...s, ...p };
        setS(n);
        history.replaceState(null, '', toHash(n));
    };
    useEffect(() => {
        document.title = s.page === 'detail' ? `${masterById(s.id).zh} · PSG Cover Masters` : 'PSG Cover Masters 樣張庫';
    }, [s.page, s.id]);
    return (_jsxs(_Fragment, { children: [_jsxs("header", { className: "lib-head", children: [_jsx("h1", { children: _jsx("a", { href: "#/", children: "PSG Cover Masters \u00B7 \u5C01\u9762\u6BCD\u7248\u6A23\u5F35\u5EAB" }) }), _jsx("p", { children: "\u5C01\u9762\u6BCD\u7248\u4EE5 HTML \u8207 SVG \u6309 1:1 \u6BEB\u7C73\u5C3A\u5BF8\u6392\u7248\uFF0C\u6587\u5B57\u70BA\u53EF\u9078\u53D6\u7684\u771F\u5BE6\u6587\u5B57\uFF0C\u66F8\u540D\u6B04\u6703\u81EA\u52D5\u7E2E\u5B57\uFF0C\u653E\u4E0D\u4E0B\u6642\u6A19\u793A\u300C\u66F8\u540D\u904E\u9577\u300D\u3002 \u9810\u8A2D\u958B\u672C 170\u00D7240 mm\u3001\u66F8\u810A 28 mm\u3001\u52D2\u53E3 80 mm\uFF0C\u53EF\u5207\u63DB\u5176\u4ED6\u958B\u672C\u8207\u66F8\u810A\u539A\u5EA6\uFF1B\u7CBE\u88DD\u4F9D\u4E00\u822C\u7CBE\u88DD\u9810\u8A2D\u3002\u52FE\u9078\u300C\u5B89\u5168\u5340\u6AA2\u67E5\u300D\u53EF\u770B\u6587\u5B57\u3001\u689D\u78BC\u3001\u6A19\u8A8C\u662F\u5426\u96E2\u88C1\u5207\u7DDA\u3001\u6298\u7DDA\u8207\u66F8\u69FD\u592A\u8FD1\u3002\u9928\u85CF\u5716\u50CF\u5747\u70BA\u5927\u90FD\u6703\u85DD\u8853\u535A\u7269\u9928 CC0 \u4F5C\u54C1\uFF0C\u5C1A\u5F85\u4EBA\u5DE5\u5BE9\u95B1\u3002\u7F8E\u8853\u8A66\u4F5C\u5C1A\u5F85\u9A57\u6536\u3002" })] }), s.page === 'gallery' && _jsx(Gallery, { s: s, set: set }), s.page === 'detail' && _jsx(Detail, { s: s, set: set }), s.page === 'compare' && _jsx(Compare, { s: s, set: set })] }));
}
