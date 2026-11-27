import { jsx as _jsx, jsxs as _jsxs, Fragment as _Fragment } from "react/jsx-runtime";
import { useEffect, useRef, useState } from 'react';
import { loadProject } from '../core/storage';
import { Icon, Wordmark } from './fields';
import { routeHref, WORKSPACE_PANELS, WORKSPACES } from './route';
import { SaveStatus } from './SaveStatus';
import { useEditor } from './store';
import { volumeName } from '../core/project';
import { flushSave, scheduleSave } from './saver';
import { VersionsDialog } from './Versions';
import { THEME_LABEL, nextTheme, useTheme } from './theme';
import { useLayoutPrefs } from './layoutPrefs';
export const WORKSPACE_LABEL = {
    info: '出版資訊',
    manuscript: '稿件管理',
    cover: '封面設計',
    layout: '正文排版',
    check: '品質檢查',
    deliver: '出版交付',
};
const WORKSPACE_HINT = {
    info: '書目、分冊、開本與裝幀、版權頁、全套書號與定價',
    manuscript: '各章稿件、插圖、查找與替換',
    cover: '封面、書脊、封底、勒口與樣式（點畫布區域即切到對應分頁）',
    layout: '版式模板、書前與頁碼、文獻、索引',
    check: '封面、正文與校對的檢查總覽',
    deliver: '印刷 PDF、EPUB、圖片、書目與專案檔',
};
/** 每個工作區最後停留的面板，切換工作區再回來時回到原處。 */
const lastPanel = new Map();
/**
 * 書稿工作區的共用外框：只載入一次書稿，自動儲存與快捷鍵只掛一次，
 * 左側是全局導航，右側是目前的工作區。切換工作區不會重新讀取書稿。
 */
export function ProjectFrame({ route, children }) {
    const project = useEditor((s) => s.project);
    const open = useEditor((s) => s.open);
    const id = route.id;
    const [state, setState] = useState(project?.id === id ? 'ready' : 'loading');
    useEffect(() => {
        lastPanel.set(`${route.id}/${route.ws}`, route.panel);
    }, [route.id, route.ws, route.panel]);
    useEffect(() => {
        if (useEditor.getState().project?.id === id) {
            setState('ready');
            return;
        }
        let alive = true;
        setState('loading');
        loadProject(id)
            .then((p) => {
            if (!alive)
                return;
            if (p) {
                open(p);
                setState('ready');
            }
            else
                setState('missing');
        })
            .catch(() => alive && setState('error'));
        return () => {
            alive = false;
        };
    }, [id, open]);
    if (state === 'loading' || !project || project.id !== id) {
        if (state === 'missing' || state === 'error') {
            return (_jsxs("div", { className: "empty-page", children: [_jsx("h1", { children: state === 'missing' ? '找不到這本書' : '書稿讀取失敗' }), _jsx("p", { children: state === 'missing' ? '它可能已被刪除，或存在另一個瀏覽器裡。' : '書稿讀取失敗，請重新整理後再試。' }), _jsx("a", { className: "btn btn-primary", href: "#/", children: "\u56DE\u5230\u66F8\u5EAB" })] }));
        }
        return _jsx("div", { className: "editor-skeleton", "aria-busy": "true", "aria-label": "\u6B63\u5728\u958B\u555F\u66F8\u7A3F" });
    }
    return (_jsxs(ShellFrame, { children: [_jsx(GlobalNav, { project: project, current: route.ws }), _jsxs("div", { className: "shell-main", children: [_jsx(Session, { project: project }), children(project)] })] }));
}
/** 外框套上面板寬度與專注模式。 */
function ShellFrame({ children }) {
    const panelW = useLayoutPrefs((s) => s.panelW);
    const focus = useLayoutPrefs((s) => s.focus);
    return (_jsx("div", { className: `shell${focus ? ' is-focus' : ''}`, style: panelW ? { '--panel-w': `${panelW}px` } : undefined, children: children }));
}
/** 自動儲存與快捷鍵：整個書稿只掛一次。 */
function Session({ project }) {
    useAutosave(project);
    useShortcuts();
    return null;
}
export function workspaceHref(projectId, ws) {
    const panel = lastPanel.get(`${projectId}/${ws}`) ?? WORKSPACE_PANELS[ws][0];
    return routeHref({ view: 'project', id: projectId, ws, panel });
}
const NAV_ICON = {
    library: 'M2.5 3h3v10h-3zM6.5 3h3v10h-3zM10.5 3.6l2.8-.8 2.2 9.6-2.8.8z',
    info: 'M3 2h10v12H3zM5.5 5h5M5.5 8h5M5.5 11h3',
    manuscript: 'M4 2h6l3 3v9H4zM10 2v3h3M6 8h5M6 11h5',
    cover: 'M2 3h12v10H2zM7 3v10M9 3v10',
    layout: 'M3 2h10v12H3zM5 5h6M5 7.5h6M5 10h4',
    check: 'M2.5 8.5l3 3 8-8',
    deliver: 'M8 2v8M4.5 6.5L8 10l3.5-3.5M2.5 12v1.5h11V12',
};
function NavIcon({ d }) {
    return (_jsx("svg", { className: "icon", width: "18", height: "18", viewBox: "0 0 16 16", fill: "none", stroke: "currentColor", strokeWidth: "1.4", strokeLinecap: "square", "aria-hidden": "true", children: _jsx("path", { d: d }) }));
}
/** 左側的全局導航：書庫與六個書稿工作區，底下是介面主題。 */
export function GlobalNav({ project, current }) {
    const [theme, setTheme] = useTheme();
    return (_jsxs("nav", { className: "gnav", "aria-label": "\u5DE5\u4F5C\u5340", children: [_jsxs("a", { className: "gnav-item gnav-home", href: "#/", title: "\u56DE\u5230\u66F8\u5EAB", children: [_jsx(NavIcon, { d: NAV_ICON.library }), _jsx("span", { children: "\u66F8\u5EAB" })] }), _jsx("ul", { className: "gnav-list", children: WORKSPACES.map((ws) => (_jsx("li", { children: _jsxs("a", { className: "gnav-item", href: workspaceHref(project.id, ws), "aria-current": ws === current ? 'page' : undefined, title: WORKSPACE_HINT[ws], children: [_jsx(NavIcon, { d: NAV_ICON[ws] }), _jsx("span", { children: WORKSPACE_LABEL[ws] })] }) }, ws))) }), _jsxs("button", { type: "button", className: "gnav-item gnav-theme", onClick: () => setTheme(nextTheme(theme)), title: `介面主題：${THEME_LABEL[theme]}（紙張預覽一律為白紙）`, children: [_jsx(NavIcon, { d: theme === 'dark' ? 'M10.5 2.5a5.5 5.5 0 103 9.8A6 6 0 0110.5 2.5z' : theme === 'light' ? 'M8 5a3 3 0 100 6 3 3 0 000-6zM8 1v2M8 13v2M1 8h2M13 8h2M3 3l1.4 1.4M11.6 11.6L13 13M3 13l1.4-1.4M11.6 4.4L13 3' : 'M2 3h12v8H2zM6 14h4M8 11v3' }), _jsx("span", { children: THEME_LABEL[theme] })] })] }));
}
/**
 * 各工作區共用的頂列：標誌、書稿名稱、儲存狀態、分冊切換、復原、重做與版本快照；
 * 工作區自己的主要操作（輸出、檢查狀態等）放在 children。
 */
export function ProjectHeader({ project, title, children }) {
    const edit = useEditor((s) => s.edit);
    const undo = useEditor((s) => s.undo);
    const redo = useEditor((s) => s.redo);
    const canUndo = useEditor((s) => s.past.length > 0);
    const canRedo = useEditor((s) => s.future.length > 0);
    const [versions, setVersions] = useState(false);
    const focus = useLayoutPrefs((s) => s.focus);
    const toggleFocus = useLayoutPrefs((s) => s.toggleFocus);
    return (_jsxs("header", { className: "topbar", children: [_jsx("a", { className: "wordmark", href: "#/", "aria-label": "\u56DE\u5230\u66F8\u5EAB", children: _jsx(Wordmark, {}) }), _jsxs("div", { className: "topbar-doc", children: [_jsx("input", { className: "doc-name", name: "projectName", "aria-label": "\u66F8\u7A3F\u540D\u7A31", value: project.name, onChange: (e) => edit('name', (p) => { p.name = e.target.value; }) }), _jsx("span", { className: "topbar-ws", "aria-hidden": "true", children: title }), _jsx(SaveStatus, { project: project })] }), project.volumes.length > 1 && _jsx(VolumeSwitcher, { project: project }), _jsxs("div", { className: "topbar-actions", children: [_jsx("button", { type: "button", className: "icon-btn", "aria-label": "\u5FA9\u539F", title: "\u5FA9\u539F\uFF08Ctrl+Z\uFF09", disabled: !canUndo, onClick: undo, children: _jsx(Icon, { name: "undo" }) }), _jsx("button", { type: "button", className: "icon-btn", "aria-label": "\u91CD\u505A", title: "\u91CD\u505A\uFF08Ctrl+Shift+Z\uFF09", disabled: !canRedo, onClick: redo, children: _jsx(Icon, { name: "redo" }) }), _jsx("button", { type: "button", className: "icon-btn", "aria-label": "\u7248\u672C\u5FEB\u7167", title: "\u7248\u672C\u5FEB\u7167", onClick: () => setVersions(true), children: _jsx(Icon, { name: "history" }) }), _jsx("button", { type: "button", className: "icon-btn", "aria-label": "\u5C08\u6CE8\u6A21\u5F0F", "aria-pressed": focus, title: focus ? '顯示面板' : '專注模式：收起面板，只看畫布或書頁', onClick: toggleFocus, children: _jsx(Icon, { name: "focus" }) }), children] }), versions && _jsx(VersionsDialog, { project: project, onClose: () => setVersions(false) })] }));
}
/** 工作區內的子面板分頁（例如出版資訊的「版權頁／全套書號與定價」）。 */
export function WorkspaceTabs({ label, items }) {
    return (_jsx("nav", { className: "tabs", "aria-label": label, children: items.map((it) => (_jsx("a", { className: "tab", href: it.href, "aria-current": it.current ? 'page' : undefined, onClick: it.onClick ? (e) => { e.preventDefault(); it.onClick(); } : undefined, children: it.label }, it.href))) }));
}
/** 頂列的分冊切換：畫布、封底書號與開本都跟著目前分冊。 */
export function VolumeSwitcher({ project }) {
    const volume = useEditor((s) => s.volume);
    const setVolume = useEditor((s) => s.setVolume);
    const count = project.volumes.length;
    return (_jsxs("div", { className: "vol-switch", role: "group", "aria-label": "\u5207\u63DB\u5206\u518A", children: [_jsx("button", { type: "button", className: "icon-btn", "aria-label": "\u4E0A\u4E00\u518A", disabled: volume === 0, onClick: () => setVolume(volume - 1), children: _jsx(Icon, { name: "back" }) }), _jsx("label", { className: "visually-hidden", htmlFor: "vol-select", children: "\u76EE\u524D\u5206\u518A" }), _jsx("select", { id: "vol-select", className: "vol-select", value: volume, onChange: (e) => setVolume(Number(e.target.value)), children: project.volumes.map((v, i) => (_jsx("option", { value: i, children: volumeName(project, i) }, v.id))) }), _jsxs("span", { className: "vol-of num", children: [volume + 1, "/", count] }), _jsx("button", { type: "button", className: "icon-btn", "aria-label": "\u4E0B\u4E00\u518A", disabled: volume === count - 1, onClick: () => setVolume(volume + 1), children: _jsx(Icon, { name: "chevron" }) })] }));
}
export function useAutosave(project) {
    const first = useRef(true);
    useEffect(() => {
        if (first.current) {
            first.current = false;
            return;
        }
        scheduleSave(project);
    }, [project]);
    // 離開編輯器時立刻寫入，不等排程
    useEffect(() => () => void flushSave(), []);
}
export function useShortcuts() {
    useEffect(() => {
        const on = (e) => {
            if (!(e.metaKey || e.ctrlKey))
                return;
            const k = e.key.toLowerCase();
            if (k === 'z') {
                e.preventDefault();
                if (e.shiftKey)
                    useEditor.getState().redo();
                else
                    useEditor.getState().undo();
            }
            else if (k === 'y') {
                e.preventDefault();
                useEditor.getState().redo();
            }
            else if (k === 's') {
                // 已經自動儲存；Ctrl+S 立即寫入，不跳出瀏覽器的「另存網頁」
                e.preventDefault();
                void flushSave();
            }
        };
        window.addEventListener('keydown', on);
        return () => window.removeEventListener('keydown', on);
    }, []);
}
/** 出版資訊工作區的子面板。 */
export const INFO_LABEL = { book: '書目', volumes: '分冊', spec: '開本與裝幀', colophon: '版權頁', set: '全套書號與定價' };
export function InfoTabs({ project, current }) {
    const multi = project.volumes.length > 1;
    return (_jsx(WorkspaceTabs, { label: "\u51FA\u7248\u8CC7\u8A0A\u5206\u9801", items: Object.keys(INFO_LABEL).map((panel) => ({
            href: routeHref({ view: 'project', id: project.id, ws: 'info', panel }),
            label: _jsxs(_Fragment, { children: [INFO_LABEL[panel], panel === 'volumes' && multi && _jsx("span", { className: "tab-count num", children: project.volumes.length })] }),
            current: current === panel,
        })) }));
}
