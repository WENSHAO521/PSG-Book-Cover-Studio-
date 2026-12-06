import { jsx as _jsx, jsxs as _jsxs } from "react/jsx-runtime";
import { useEffect, useMemo, useRef, useState } from 'react';
import { PX_PER_MM as COVER_PX_PER_MM } from '../core/geometry';
import { bookOf, volumeName } from '../core/project';
import { pageHTML } from '../interior/compose';
import { bookClass, bookLang, bookVars, isVertical, PX_PER_MM } from '../interior/engine';
import { interiorOf } from '../core/interior';
import { renderLayout } from '../interior/styles';
import { useTypeset } from '../interior/useTypeset';
import { CoverFace } from '../template/CoverBody';
import { DialogHeader } from './DialogHeader';
/**
 * 整書預覽：封面 → 扉頁、版權頁、目錄 → 正文 → 封底，依實際對頁一頁頁翻，
 * 交付前確認封面母版與正文模板搭不搭。用的是正文排版與封面設計的同一份結果，不另外排。
 */
export function BookPreview({ project, volume, onClose }) {
    const ref = useRef(null);
    const stage = useRef(null);
    const ts = useTypeset(project, volume);
    const layout = renderLayout(interiorOf(project));
    const book = bookOf(project, volume);
    const pages = useMemo(() => ts.result?.pages ?? [], [ts.result]);
    const rtl = isVertical(layout);
    // 封面單獨一頁（右頁），正文第 1 頁是右頁，最後補封底（左頁）
    const spreads = useMemo(() => {
        const out = [[null, { kind: 'cover', face: 'front' }]];
        const leaves = [null, ...pages.map((_, index) => ({ kind: 'page', index }))];
        if (leaves.length % 2 === 1)
            leaves.push(null);
        for (let i = 0; i < leaves.length; i += 2)
            if (leaves[i] || leaves[i + 1])
                out.push([leaves[i], leaves[i + 1]]);
        out.push([{ kind: 'cover', face: 'back' }, null]);
        return out;
    }, [pages]);
    const [at, setAt] = useState(0);
    const cur = Math.min(at, spreads.length - 1);
    const pw = ts.size.width * PX_PER_MM;
    const ph = ts.size.height * PX_PER_MM;
    const [fit, setFit] = useState(1);
    useEffect(() => {
        const d = ref.current;
        if (d && !d.open)
            d.showModal();
    }, []);
    useEffect(() => {
        const el = stage.current;
        if (!el)
            return;
        const measure = () => setFit(Math.min(1.2, (el.clientWidth - 32) / (pw * 2), (el.clientHeight - 16) / ph));
        measure();
        const ro = new ResizeObserver(measure);
        ro.observe(el);
        return () => ro.disconnect();
    }, [pw, ph]);
    const go = (d) => setAt((a) => Math.max(0, Math.min(spreads.length - 1, Math.min(a, spreads.length - 1) + d)));
    const onKey = (e) => {
        if (e.key === 'ArrowRight')
            go(rtl ? -1 : 1);
        else if (e.key === 'ArrowLeft')
            go(rtl ? 1 : -1);
    };
    const coverScale = ph / (book.spec.trimHeight * COVER_PX_PER_MM);
    const leaf = (l, k) => {
        if (!l)
            return _jsx("div", { className: "bp-leaf is-void", style: { width: pw, height: ph } }, k);
        if (l.kind === 'cover') {
            return (_jsx("div", { className: "bp-leaf bp-cover", style: { width: pw, height: ph }, "aria-label": l.face === 'front' ? '封面' : '封底', children: _jsx("div", { style: { transform: `scale(${coverScale})`, transformOrigin: '0 0' }, children: _jsx(CoverFace, { book: book, face: l.face }) }) }, k));
        }
        const p = pages[l.index];
        return _jsx("div", { className: "bp-leaf", "data-folio": p.folio, dangerouslySetInnerHTML: { __html: pageHTML(p, l.index) } }, k);
    };
    const label = (s) => s.map((l) => (!l ? '' : l.kind === 'cover' ? (l.face === 'front' ? '封面' : '封底') : pages[l.index].kind === 'blank' ? '空白頁' : `第 ${pages[l.index].folio} 頁`)).filter(Boolean).join('、');
    const spread = spreads[cur];
    return (_jsx("dialog", { ref: ref, className: "dialog dialog-book", "aria-labelledby": "bp-title", onClose: onClose, children: _jsxs("div", { className: "dialog-body bp-body", onKeyDown: onKey, children: [_jsx(DialogHeader, { id: "bp-title", title: `整書預覽${project.volumes.length > 1 ? `・${volumeName(project, volume)}` : ''}`, closeLabel: "\u95DC\u9589\u6574\u66F8\u9810\u89BD", onClose: () => ref.current?.close() }), _jsx("div", { className: "bp-stage", ref: stage, tabIndex: 0, "aria-label": "\u66F8\u9801", children: !ts.result ? _jsx("p", { className: "note", children: "\u6B63\u6587\u6392\u7248\u4E2D\u2026" }) : (_jsx("div", { className: bookClass(layout), lang: bookLang(layout), style: { ...bookVars(layout, ts.size), zoom: fit }, children: _jsx("div", { className: `bp-spread${rtl ? ' is-rtl' : ''}`, children: spread.map(leaf) }) })) }), _jsxs("div", { className: "bp-nav", children: [_jsx("button", { type: "button", className: "btn btn-outline btn-sm", disabled: cur === 0, onClick: () => go(-1), children: "\u4E0A\u4E00\u5C0D\u9801" }), _jsxs("span", { className: "note num", role: "status", children: [label(spread), "\uFF08", cur + 1, " / ", spreads.length, "\uFF09"] }), _jsx("button", { type: "button", className: "btn btn-outline btn-sm", disabled: cur === spreads.length - 1, onClick: () => go(1), children: "\u4E0B\u4E00\u5C0D\u9801" }), _jsx("input", { type: "range", className: "bp-scrub", "aria-label": "\u7FFB\u5230", min: 0, max: spreads.length - 1, value: cur, onChange: (e) => setAt(Number(e.target.value)) })] })] }) }));
}
