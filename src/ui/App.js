import { jsx as _jsx, Fragment as _Fragment, jsxs as _jsxs } from "react/jsx-runtime";
import { lazy, Suspense } from 'react';
import { Global } from './Global';
import { Library } from './Library';
import { useRoute } from './route';
import { ProjectFrame } from './Shell';
// 各工作區按需載入：書庫先開，封面引擎、正文排版、引文庫等到進入對應工作區才下載
const ColophonStudio = lazy(() => import('./ColophonStudio').then((m) => ({ default: m.ColophonStudio })));
const CoverWorkbench = lazy(() => import('./Editor').then((m) => ({ default: m.CoverWorkbench })));
const DeliverWorkspace = lazy(() => import('./Deliver').then((m) => ({ default: m.DeliverWorkspace })));
const InfoWorkbench = lazy(() => import('./Info').then((m) => ({ default: m.InfoWorkbench })));
const InteriorWorkbench = lazy(() => import('./Interior').then((m) => ({ default: m.InteriorWorkbench })));
const QualityCenter = lazy(() => import('./Quality').then((m) => ({ default: m.QualityCenter })));
const CoverCheck = lazy(() => import('./Quality').then((m) => ({ default: m.CoverCheck })));
const SetWorkbench = lazy(() => import('./SetPage').then((m) => ({ default: m.SetWorkbench })));
function Loading() {
    return _jsx("div", { className: "workspace-loading", role: "status", "aria-live": "polite", children: _jsx("span", { className: "note", children: "\u8F09\u5165\u4E2D\u2026" }) });
}
export function App() {
    const route = useRoute();
    return (_jsxs(_Fragment, { children: [route.view === 'library' ? _jsx(Library, {}) : _jsx(ProjectFrame, { route: route, children: (p) => _jsx(Suspense, { fallback: _jsx(Loading, {}), children: _jsx(WorkspaceView, { project: p, route: route }) }) }), _jsx(Global, {})] }));
}
/**
 * 工作區對應到現有的編輯器。稿件管理、正文排版與品質檢查共用同一個內文工作台，
 * 切換時不重新排版，也保留選中的章節。
 */
function WorkspaceView({ project, route }) {
    switch (route.ws) {
        case 'cover':
            return _jsx(CoverWorkbench, { project: project, section: route.panel });
        case 'info':
            if (route.panel === 'set')
                return _jsx(SetWorkbench, { project: project });
            if (route.panel === 'colophon')
                return _jsx(ColophonStudio, { project: project });
            return _jsx(InfoWorkbench, { project: project, panel: route.panel });
        case 'deliver':
            return _jsx(DeliverWorkspace, { project: project });
        case 'check':
            if (route.panel === 'overview')
                return _jsx(QualityCenter, { project: project });
            if (route.panel === 'cover')
                return _jsx(CoverCheck, { project: project });
            return _jsx(InteriorWorkbench, { project: project, ws: "check", tab: "check" });
        default:
            return _jsx(InteriorWorkbench, { project: project, ws: route.ws, tab: route.panel });
    }
}
