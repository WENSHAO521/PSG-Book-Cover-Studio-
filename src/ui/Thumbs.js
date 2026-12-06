import { jsx as _jsx, jsxs as _jsxs, Fragment as _Fragment } from "react/jsx-runtime";
import { memo, useDeferredValue, useRef } from 'react';
import { shallow } from 'zustand/shallow';
import { useLazyMount } from './useLazyMount';
import { geometry, PX_PER_MM } from '../core/geometry';
import { bookOf } from '../core/project';
import { OWN_BOOKS } from '../cover/masters/books';
import { sampleProject } from '../cover/masters/content';
import { CoverBody } from '../template/CoverBody';
import { coverTemplateDef, PICKABLE_BY_SERIES, pickableOf } from '../template/coverTemplates';
import { masterCode } from '../template/masters/registry';
import { VOLUME_MARKS, volumeNumber } from '../template/templates';
/** Book 是每次 bookOf 新建的包裝；只比較實際影響縮圖的資料。
 * Immer 保證未變動的子物件引用不變。精裝 spec、全套 set 則可能是新包裝。 */
export function sameThumbBook(a, b) {
    if (a === b)
        return true;
    const { style: as, spec: ap, set: at, ...ar } = a;
    const { style: bs, spec: bp, set: bt, ...br } = b;
    return shallow(ar, br) && shallow(as, bs) && shallow(ap, bp) && shallow(at, bt);
}
/** 只顯示封面這一面的縮圖。 */
export const FrontThumb = memo(function FrontThumb({ book, height }) {
    const g = geometry(book.spec, 'digital');
    const front = g.panels.find((p) => p.key === 'front');
    const scale = height / (g.trim.height * PX_PER_MM);
    return (_jsx("div", { className: "thumb", "data-face": "front", style: { width: front.width * PX_PER_MM * scale, height }, "aria-hidden": "true", children: _jsx("div", { style: { transform: `translateX(${-front.x * PX_PER_MM * scale}px) scale(${scale})`, transformOrigin: '0 0' }, children: _jsx(CoverBody, { book: book, thumb: true }) }) }));
}, (a, b) => a.height === b.height && sameThumbBook(a.book, b.book));
/** 只顯示封底這一面的縮圖。 */
export const BackThumb = memo(function BackThumb({ book, height }) {
    const g = geometry(book.spec, 'digital');
    const back = g.panels.find((p) => p.key === 'back');
    const scale = height / (g.trim.height * PX_PER_MM);
    return (_jsx("div", { className: "thumb", "data-face": "back", style: { width: back.width * PX_PER_MM * scale, height }, "aria-hidden": "true", children: _jsx("div", { style: { transform: `translateX(${-back.x * PX_PER_MM * scale}px) scale(${scale})`, transformOrigin: '0 0' }, children: _jsx(CoverBody, { book: book, thumb: true }) }) }));
}, (a, b) => a.height === b.height && sameThumbBook(a.book, b.book));
/** 進入視窗附近才渲染縮圖：每款母版都是一整張展開面，一次全畫會拖慢面板。 */
function LazyThumb({ book, height }) {
    const ref = useRef(null);
    const seen = useLazyMount(ref, '200px');
    const g = geometry(book.spec, 'digital');
    const front = g.panels.find((p) => p.key === 'front');
    if (seen)
        return _jsx(FrontThumb, { book: book, height: height });
    return _jsx("div", { ref: ref, className: "thumb", style: { width: (front.width / g.trim.height) * height, height, background: book.style.palette.paper }, "aria-hidden": "true" });
}
/**
 * 封面母版選擇器：01–50 依書系分組，縮圖保留各母版預設配色；書稿操作優先，縮圖可稍後更新。
 * 退役舊模板不列，但書稿若仍在用，頂端另列一格標明，保持選取狀態。
 */
/** 各款母版自己的範例書（只在還沒有書稿時用，例如新建書稿；編輯器裡仍顯示目前書稿套上去的樣子）。 */
const ownSampleCache = new Map();
function ownSample(id) {
    if (!OWN_BOOKS[id])
        return null;
    let b = ownSampleCache.get(id);
    if (!b) {
        b = bookOf(sampleProject('std', id, true), 0);
        ownSampleCache.set(id, b);
    }
    return b;
}
export function TemplateGallery({ book, value, onPick, height = 132, own = false }) {
    const previewBook = useDeferredValue(book);
    const item = (id, name, title, no) => {
        const def = coverTemplateDef(id);
        const base = (own && ownSample(def.id)) || previewBook;
        const preview = { ...base, style: { ...base.style, template: def.id, palette: def.palette } };
        return (_jsxs("button", { type: "button", role: "radio", "aria-checked": value === id, className: "gallery-item", "data-template": id, onClick: () => onPick(id), title: title, children: [_jsx(LazyThumb, { book: preview, height: height }), _jsxs("span", { className: "gallery-name", children: [no ? _jsx("span", { className: "gallery-no num", children: masterCode(no) }) : null, name] })] }, id));
    };
    const legacy = pickableOf(value) ? null : coverTemplateDef(value);
    return (_jsxs("div", { className: "gallery-groups", role: "radiogroup", "aria-label": "\u5C01\u9762\u6A21\u677F", children: [legacy && (_jsxs("section", { className: "gallery-group", "aria-label": "\u76EE\u524D\u4F7F\u7528\u7684\u820A\u7248\u6A21\u677F", children: [_jsx("h4", { className: "gallery-series", children: "\u76EE\u524D\u4F7F\u7528\u7684\u820A\u7248\u6A21\u677F" }), _jsx("div", { className: "gallery", children: item(legacy.id, legacy.name, `${legacy.note}（已退出選單，換成其他母版後無法再選回）`) })] })), PICKABLE_BY_SERIES.map(({ series, items }) => (_jsxs("section", { className: "gallery-group", "aria-label": series.zh, children: [_jsxs("h4", { className: "gallery-series", children: [series.zh, _jsx("span", { className: "gallery-series-en", children: series.en })] }), _jsx("div", { className: "gallery", children: items.map(({ master, templateId }) => item(templateId, master.name.zh, `${masterCode(master.no)} ${master.name.zh} ${master.name.en}`, master.no)) })] }, series.id)))] }));
}
/** 冊次樣式選擇：每個選項畫出一小塊封面，套用目前的配色與冊次名稱。 */
export function VolumeMarkPicker({ palette, label, index, value, onPick }) {
    const vars = {
        '--psg-paper': palette.paper, '--psg-body': palette.text, '--psg-ink': palette.ink,
        '--psg-accent': palette.accent, '--psg-band': palette.band, '--psg-price': palette.price, '--psg-h': '84px',
    };
    return (_jsx("div", { className: "mark-grid", role: "radiogroup", "aria-label": "\u518A\u6B21\u6A23\u5F0F", children: VOLUME_MARKS.map((m) => {
            const num = volumeNumber(m, index);
            const inner = (_jsxs(_Fragment, { children: [num && _jsx("span", { className: "vol-num", children: num }), _jsx("span", { className: "vol-text", children: label })] }));
            return (_jsxs("button", { type: "button", role: "radio", "aria-checked": value === m.id, className: "mark-item", onClick: () => onPick(m.id), title: m.note, children: [_jsx("span", { className: "psg-jacket tpl-classic mark-preview", "data-vol": m.id, style: vars, "aria-hidden": "true", children: _jsx("span", { className: "face", children: m.placement === 'edge' ? _jsx("span", { className: "vol-edge", children: inner }) : _jsx("span", { className: "vol", children: inner }) }) }), _jsx("span", { className: "gallery-name", children: m.name })] }, m.id));
        }) }));
}
/** 只顯示書脊這一面。 */
export const SpineThumb = memo(function SpineThumb({ book, height }) {
    const g = geometry(book.spec, 'digital');
    const spine = g.panels.find((p) => p.key === 'spine');
    const scale = height / (g.trim.height * PX_PER_MM);
    return (_jsx("div", { className: "thumb spine-thumb", style: { width: spine.width * PX_PER_MM * scale, height }, children: _jsx("div", { style: { transform: `translateX(${-spine.x * PX_PER_MM * scale}px) scale(${scale})`, transformOrigin: '0 0' }, children: _jsx(CoverBody, { book: book, thumb: true }) }) }));
}, (a, b) => a.height === b.height && sameThumbBook(a.book, b.book));
/** 書架預覽：全部分冊的書脊依序並排，看套書連圖是否拼得起來。 */
export function Bookshelf({ books, height = 220 }) {
    return (_jsx("div", { className: "bookshelf", "aria-label": "\u66F8\u67B6\u9810\u89BD", role: "img", children: books.map((b) => _jsx(SpineThumb, { book: b, height: height }, b.volumeIndex)) }));
}
