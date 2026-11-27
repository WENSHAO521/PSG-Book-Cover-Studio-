import { jsx as _jsx, jsxs as _jsxs } from "react/jsx-runtime";
import { flaps } from '../core/geometry';
import { bookOf } from '../core/project';
import { Canvas } from './Canvas';
import { fieldRoute, navigate } from './route';
import { SectionPanel, sectionOf } from './Sections';
import { InfoTabs, ProjectHeader } from './Shell';
import { PanelResizer } from './PanelResizer';
import { useEditor } from './store';
/**
 * 出版資訊的書目、分冊、開本與裝幀：左邊是欄位，右邊是即時的封面展開圖，
 * 書名、書號、開本、書脊試算改了立刻看到封面、書脊、封底與勒口跟著變。
 */
export function InfoWorkbench({ project, panel }) {
    const volume = useEditor((s) => s.volume);
    const select = useEditor((s) => s.select);
    const book = bookOf(project, volume);
    const pick = (field) => {
        select(field);
        const target = field.startsWith('set.') ? 'set' : sectionOf(field, flaps(book.spec).back > 0);
        // 點到書名、作者、書號這類書目欄位就留在「書目」；其餘到它所屬的面板
        if (['cover', 'back'].includes(target) && panel === 'book')
            return;
        if (target !== panel)
            navigate(fieldRoute(project.id, target));
    };
    return (_jsxs("div", { className: "workbench info-bench", children: [_jsx(ProjectHeader, { project: project, title: "\u51FA\u7248\u8CC7\u8A0A" }), _jsxs("aside", { className: "panel panel-edit", "aria-label": "\u51FA\u7248\u8CC7\u8A0A", children: [_jsx(PanelResizer, {}), _jsx(InfoTabs, { project: project, current: panel }), _jsx("div", { className: "panel-scroll", children: _jsx(SectionPanel, { project: project, book: book, section: panel }) })] }), _jsx(Canvas, { book: book, onPick: pick })] }));
}
