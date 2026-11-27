import { jsx as _jsx, jsxs as _jsxs, Fragment as _Fragment } from "react/jsx-runtime";
import { memo } from 'react';
import { geometry, PX_PER_MM } from '../core/geometry';
import { Jacket } from '../template/Jacket';
import { TEMPLATES, VOLUME_MARKS, volumeNumber } from '../template/templates';
/** 只顯示封面這一面的縮圖。 */
export const FrontThumb = memo(function FrontThumb({ book, height }) {
    const g = geometry(book.spec, 'digital');
    const front = g.panels.find((p) => p.key === 'front');
    const scale = height / (g.trim.height * PX_PER_MM);
    return (_jsx("div", { className: "thumb", style: { width: front.width * PX_PER_MM * scale, height }, "aria-hidden": "true", children: _jsx("div", { style: { transform: `translateX(${-front.x * PX_PER_MM * scale}px) scale(${scale})`, transformOrigin: '0 0' }, children: _jsx(Jacket, { book: book }) }) }));
});
/** 只顯示封底這一面的縮圖。 */
export const BackThumb = memo(function BackThumb({ book, height }) {
    const g = geometry(book.spec, 'digital');
    const back = g.panels.find((p) => p.key === 'back');
    const scale = height / (g.trim.height * PX_PER_MM);
    return (_jsx("div", { className: "thumb", style: { width: back.width * PX_PER_MM * scale, height }, "aria-hidden": "true", children: _jsx("div", { style: { transform: `translateX(${-back.x * PX_PER_MM * scale}px) scale(${scale})`, transformOrigin: '0 0' }, children: _jsx(Jacket, { book: book }) }) }));
});
/** 20 種模板的封面縮圖，以目前書稿的文字預覽。 */
export function TemplateGallery({ book, value, onPick, height = 132 }) {
    return (_jsx("div", { className: "gallery", role: "radiogroup", "aria-label": "\u5C01\u9762\u6A21\u677F", children: TEMPLATES.map((t) => {
            const preview = { ...book, style: { ...book.style, template: t.id, palette: t.palette } };
            return (_jsxs("button", { type: "button", role: "radio", "aria-checked": value === t.id, className: "gallery-item", onClick: () => onPick(t.id), title: t.note, children: [_jsx(FrontThumb, { book: preview, height: height }), _jsx("span", { className: "gallery-name", children: t.name })] }, t.id));
        }) }));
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
    return (_jsx("div", { className: "thumb spine-thumb", style: { width: spine.width * PX_PER_MM * scale, height }, children: _jsx("div", { style: { transform: `translateX(${-spine.x * PX_PER_MM * scale}px) scale(${scale})`, transformOrigin: '0 0' }, children: _jsx(Jacket, { book: book }) }) }));
});
/** 書架預覽：全部分冊的書脊依序並排，看套書連圖是否拼得起來。 */
export function Bookshelf({ books, height = 220 }) {
    return (_jsx("div", { className: "bookshelf", "aria-label": "\u66F8\u67B6\u9810\u89BD", role: "img", children: books.map((b) => _jsx(SpineThumb, { book: b, height: height }, b.volumeIndex)) }));
}
