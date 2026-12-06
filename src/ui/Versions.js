import { jsx as _jsx, jsxs as _jsxs } from "react/jsx-runtime";
import { DialogHeader } from './DialogHeader';
import { useCallback, useEffect, useRef, useState } from 'react';
import { deleteSnapshot, listSnapshots, saveSnapshot } from '../core/storage';
import { diffProjects } from '../core/diff';
import { useEditor } from './store';
const fmt = new Intl.DateTimeFormat('zh-Hant', { month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' });
/** 書稿快照：手動存版本，還原時先自動備份目前狀態，還原本身也能用「復原」撤回。 */
export function VersionsDialog({ project, onClose }) {
    const ref = useRef(null);
    const edit = useEditor((s) => s.edit);
    const [items, setItems] = useState(null);
    const [label, setLabel] = useState('');
    const [message, setMessage] = useState(null);
    const [comparing, setComparing] = useState(null);
    const refresh = useCallback(() => {
        listSnapshots(project.id).then(setItems, () => setItems([]));
    }, [project.id]);
    useEffect(() => {
        const d = ref.current;
        if (d && !d.open)
            d.showModal();
        refresh();
    }, [refresh]);
    const create = async () => {
        try {
            await saveSnapshot(project, label.trim() || '手動快照');
            setLabel('');
            setMessage('已存成快照。');
            refresh();
        }
        catch {
            setMessage('快照儲存失敗，瀏覽器空間可能不足。');
        }
    };
    const restore = async (s) => {
        try {
            await saveSnapshot(project, `還原「${s.label}」前的自動備份`);
        }
        catch {
            setMessage('無法先備份目前狀態，已取消還原。');
            return;
        }
        edit('snapshot.restore', (p) => {
            p.name = s.project.name;
            p.content = structuredClone(s.project.content);
            p.style = structuredClone(s.project.style);
            p.volumes = structuredClone(s.project.volumes);
            // 內文（稿件、圖片、版式）也一起還原；舊版本沒有內文就清空，目前狀態已先自動備份
            if (s.project.interior)
                p.interior = structuredClone(s.project.interior);
            else
                delete p.interior;
        });
        setMessage(`已還原「${s.label}」。目前狀態已自動備份，也可以按「復原」撤回。`);
        refresh();
    };
    const remove = async (s) => {
        await deleteSnapshot(s.key).catch(() => undefined);
        refresh();
    };
    return (_jsx("dialog", { ref: ref, className: "dialog", "aria-labelledby": "versions-title", onClose: onClose, children: _jsxs("form", { method: "dialog", className: "dialog-body", onSubmit: (e) => { e.preventDefault(); void create(); }, children: [_jsx(DialogHeader, { id: "versions-title", title: "\u66F8\u7A3F\u5FEB\u7167", closeLabel: "\u95DC\u9589\u66F8\u7A3F\u5FEB\u7167", onClose: () => ref.current?.close() }), _jsx("p", { className: "note", children: "\u5728\u5927\u6539\u4E4B\u524D\u5B58\u4E00\u4EFD\uFF0C\u4E4B\u5F8C\u53EF\u4EE5\u96A8\u6642\u9084\u539F\u3002\u5FEB\u7167\u5B58\u5728\u9019\u500B\u700F\u89BD\u5668\u88E1\uFF0C\u6BCF\u672C\u66F8\u6700\u591A\u4FDD\u7559 30 \u4EFD\u3002" }), _jsxs("div", { className: "snapshot-new", children: [_jsx("label", { className: "visually-hidden", htmlFor: "snap-label", children: "\u5FEB\u7167\u540D\u7A31" }), _jsx("input", { id: "snap-label", className: "input", name: "snapLabel", placeholder: "\u5FEB\u7167\u540D\u7A31\uFF0C\u4F8B\u5982\uFF1A\u9001\u5BE9\u7248", value: label, onChange: (e) => setLabel(e.target.value) }), _jsx("button", { type: "submit", className: "btn btn-primary", children: "\u5B58\u6210\u5FEB\u7167" })] }), message && _jsx("p", { className: "note", role: "status", children: message }), items === null ? (_jsx("p", { className: "muted", children: "\u8B80\u53D6\u4E2D" })) : items.length === 0 ? (_jsx("p", { className: "muted", children: "\u9084\u6C92\u6709\u5FEB\u7167\u3002" })) : (_jsx("ul", { className: "snapshot-list", children: items.map((s) => (_jsxs("li", { children: [_jsxs("div", { children: [_jsx("span", { className: "snapshot-label", children: s.label || '未命名' }), _jsxs("span", { className: "muted num snapshot-time", children: [fmt.format(s.at), "\uFF0C", s.project.volumes.length, " \u518A"] })] }), _jsxs("div", { className: "snapshot-tools", children: [_jsx("button", { type: "button", className: "btn btn-quiet btn-sm", "aria-expanded": comparing === s.key, onClick: () => setComparing(comparing === s.key ? null : s.key), children: "\u6BD4\u8F03" }), _jsx("button", { type: "button", className: "btn btn-outline btn-sm", onClick: () => void restore(s), children: "\u9084\u539F" }), _jsx("button", { type: "button", className: "btn btn-quiet btn-sm", onClick: () => void remove(s), children: "\u522A\u9664" })] }), comparing === s.key && _jsx(SnapshotDiff, { before: s.project, after: project })] }, s.key))) })), _jsx("div", { className: "dialog-actions", children: _jsx("button", { type: "button", className: "btn btn-quiet", onClick: () => ref.current?.close(), children: "\u95DC\u9589" }) })] }) }));
}
function SnapshotDiff({ before, after }) {
    const changes = diffProjects(before, after);
    if (!changes.length)
        return _jsx("p", { className: "note snapshot-diff", children: "\u548C\u76EE\u524D\u7684\u66F8\u7A3F\u5B8C\u5168\u76F8\u540C\u3002" });
    return (_jsxs("div", { className: "snapshot-diff", children: [_jsxs("p", { className: "note", children: ["\u5F9E\u9019\u4EFD\u5FEB\u7167\u5230\u76EE\u524D\uFF0C\u6539\u4E86 ", changes.length, " \u8655\uFF1A"] }), _jsx("ul", { children: changes.slice(0, 60).map((c, i) => _jsxs("li", { children: [_jsx("span", { className: "muted", children: c.area }), '\u3000', c.text] }, i)) }), changes.length > 60 && _jsx("p", { className: "note", children: "\u53EA\u5217\u51FA\u524D 60 \u8655\u3002" })] }));
}
