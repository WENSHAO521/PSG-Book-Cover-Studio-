import { jsx as _jsx, jsxs as _jsxs, Fragment as _Fragment } from "react/jsx-runtime";
import { useEffect, useRef, useState } from 'react';
const SHORTCUTS = [
    ['Ctrl + Z', '復原'],
    ['Ctrl + Shift + Z 或 Ctrl + Y', '重做'],
    ['Ctrl + S', '立即儲存（平時會自動儲存）'],
    ['Esc', '關閉對話框'],
    ['?', '顯示這份快捷鍵清單'],
];
const typing = (t) => t instanceof HTMLElement && (t.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(t.tagName));
/** 全站共用：按 ? 顯示快捷鍵，網站更新後提示重新整理。 */
export function Global() {
    const [help, setHelp] = useState(false);
    const outdated = useUpdateCheck();
    useEffect(() => {
        const on = (e) => {
            if (e.key === '?' && !e.metaKey && !e.ctrlKey && !typing(e.target)) {
                e.preventDefault();
                setHelp((v) => !v);
            }
        };
        window.addEventListener('keydown', on);
        return () => window.removeEventListener('keydown', on);
    }, []);
    return (_jsxs(_Fragment, { children: [help && _jsx(ShortcutDialog, { onClose: () => setHelp(false) }), outdated && (_jsxs("div", { className: "toast toast-update", role: "status", children: [_jsx("span", { children: "\u7DB2\u7AD9\u5DF2\u66F4\u65B0\u3002\u5B58\u597D\u76EE\u524D\u7684\u4FEE\u6539\u5F8C\u91CD\u65B0\u6574\u7406\uFF0C\u5C31\u80FD\u7528\u65B0\u7248\u3002" }), _jsx("button", { type: "button", className: "btn btn-quiet btn-sm toast-undo", onClick: () => location.reload(), children: "\u91CD\u65B0\u6574\u7406" })] }))] }));
}
function ShortcutDialog({ onClose }) {
    const ref = useRef(null);
    useEffect(() => {
        const d = ref.current;
        if (d && !d.open)
            d.showModal();
    }, []);
    return (_jsx("dialog", { ref: ref, className: "dialog", "aria-labelledby": "keys-title", onClose: onClose, children: _jsxs("div", { className: "dialog-body", children: [_jsx("h2", { id: "keys-title", children: "\u5FEB\u6377\u9375" }), _jsx("dl", { className: "readout", children: SHORTCUTS.map(([k, v]) => (_jsxs("div", { style: { display: 'contents' }, children: [_jsx("dt", { children: _jsx("kbd", { children: k }) }), _jsx("dd", { children: v })] }, k))) }), _jsx("p", { className: "note", children: "Mac \u4E0A Ctrl \u63DB\u6210 \u2318\u3002\u9EDE\u756B\u5E03\u4E0A\u7684\u6587\u5B57\u6703\u8DF3\u5230\u5C0D\u61C9\u6B04\u4F4D\uFF1B\u5167\u6587\u9810\u89BD\u53EF\u7528\u6ED1\u9F20\u6EFE\u8F2A\u6216 PageUp\u3001PageDown \u7FFB\u9801\u3002" }), _jsx("div", { className: "dialog-actions", children: _jsx("button", { type: "button", className: "btn btn-primary", onClick: () => ref.current?.close(), children: "\u77E5\u9053\u4E86" }) })] }) }));
}
/** 目前頁面載入的程式檔名（Vite 建置時帶雜湊）。開發模式沒有雜湊，不檢查。 */
const currentBundle = () => document.querySelector('script[type="module"][src*="/assets/"]')?.getAttribute('src') ?? null;
export const bundleIn = (html) => /<script[^>]+type="module"[^>]+src="([^"]*\/assets\/[^"]+)"/.exec(html)?.[1] ?? /<script[^>]+src="([^"]*\/assets\/[^"]+)"[^>]+type="module"/.exec(html)?.[1] ?? null;
const CHECK_EVERY = 15 * 60 * 1000;
function useUpdateCheck() {
    const [outdated, setOutdated] = useState(false);
    useEffect(() => {
        const mine = currentBundle();
        if (!mine)
            return;
        let last = 0;
        const check = async () => {
            if (Date.now() - last < 60_000)
                return;
            last = Date.now();
            try {
                const html = await (await fetch('/', { cache: 'no-store' })).text();
                const live = bundleIn(html);
                if (live && live !== mine)
                    setOutdated(true);
            }
            catch {
                /* 離線時略過 */
            }
        };
        const timer = window.setInterval(() => void check(), CHECK_EVERY);
        const onVisible = () => { if (document.visibilityState === 'visible')
            void check(); };
        document.addEventListener('visibilitychange', onVisible);
        return () => {
            window.clearInterval(timer);
            document.removeEventListener('visibilitychange', onVisible);
        };
    }, []);
    return outdated;
}
