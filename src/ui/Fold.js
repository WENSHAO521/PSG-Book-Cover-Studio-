import { jsx as _jsx, jsxs as _jsxs } from "react/jsx-runtime";
import { useState } from 'react';
const KEY = 'qjyw.folds';
function load() {
    try {
        return JSON.parse(localStorage.getItem(KEY) ?? '{}');
    }
    catch {
        return {};
    }
}
const state = load();
/**
 * 可收合的設定群組：常用設定直接展開，專業設定預設收起。
 * 展開與否記在這台瀏覽器（各書稿共用），換工作區或重新整理後保持原樣。
 */
export function Fold({ id, title, defaultOpen = false, children }) {
    const [open, setOpen] = useState(state[id] ?? defaultOpen);
    return (_jsxs("details", { className: "group fold", open: open, onToggle: (e) => {
            const v = e.currentTarget.open;
            if (v === open)
                return;
            setOpen(v);
            state[id] = v;
            try {
                localStorage.setItem(KEY, JSON.stringify(state));
            }
            catch {
                // 存不了只影響下次開啟
            }
        }, children: [_jsx("summary", { className: "group-title fold-title", children: title }), _jsx("div", { className: "fold-body", children: children })] }));
}
