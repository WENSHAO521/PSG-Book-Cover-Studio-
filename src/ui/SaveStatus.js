import { jsx as _jsx, jsxs as _jsxs } from "react/jsx-runtime";
import { markProjectBackedUp } from '../core/backup';
import { serializeProject } from '../core/project';
import { download } from './download';
import { useEditor } from './store';
/** 頂列的儲存狀態；存不進去時說明原因並直接給下載專案檔的按鈕。 */
export function SaveStatus({ project }) {
    const saveState = useEditor((s) => s.saveState);
    const saveError = useEditor((s) => s.saveError);
    if (saveState === 'error') {
        return (_jsxs("span", { className: "save-state is-error", role: "alert", title: saveError, children: [saveError || '無法儲存', _jsx("button", { type: "button", className: "btn btn-quiet btn-sm", onClick: () => downloadProject(project), children: "\u4E0B\u8F09\u5C08\u6848\u6A94" })] }));
    }
    return _jsx("span", { className: "save-state", role: "status", children: { idle: '', saving: '儲存中', saved: '已儲存' }[saveState] });
}
export function downloadProject(project) {
    download(`${project.name || 'book'}.qjyw.json`, serializeProject(project), 'application/json');
    markProjectBackedUp(project.id);
}
