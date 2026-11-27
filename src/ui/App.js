import { jsx as _jsx, Fragment as _Fragment, jsxs as _jsxs } from "react/jsx-runtime";
import { ColophonStudio } from './ColophonStudio';
import { CoverWorkbench } from './Editor';
import { DeliverWorkspace } from './Deliver';
import { Global } from './Global';
import { InfoWorkbench } from './Info';
import { InteriorWorkbench } from './Interior';
import { Library } from './Library';
import { useRoute } from './route';
import { CoverCheck, QualityCenter } from './Quality';
import { SetWorkbench } from './SetPage';
import { ProjectFrame } from './Shell';
export function App() {
    const route = useRoute();
    return (_jsxs(_Fragment, { children: [route.view === 'library' ? _jsx(Library, {}) : _jsx(ProjectFrame, { route: route, children: (p) => _jsx(WorkspaceView, { project: p, route: route }) }), _jsx(Global, {})] }));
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
