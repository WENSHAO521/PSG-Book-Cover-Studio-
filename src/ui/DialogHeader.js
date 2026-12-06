import { jsx as _jsx, jsxs as _jsxs } from "react/jsx-runtime";
import { Icon } from './fields';
export function DialogHeader({ id, title, onClose, closeLabel = '關閉' }) {
    return _jsxs("div", { className: "dialog-head", children: [_jsx("h2", { id: id, children: title }), _jsx("button", { type: "button", className: "icon-btn", "aria-label": closeLabel, title: closeLabel, onClick: onClose, children: _jsx(Icon, { name: "remove" }) })] });
}
