import { jsx as _jsx, jsxs as _jsxs } from "react/jsx-runtime";
import { FINISH_PROCESSES, finishesOf, finishTargets } from '../template/finishes';
import { isEngineTemplate } from '../template/coverTemplates';
import { useEditor } from './store';
/** 「樣式」裡的特殊工藝：每個封面元素可勾選一種或多種工藝（例如燙金加擊凸）。 */
export function FinishGroup({ project }) {
    const edit = useEditor((s) => s.edit);
    const f = finishesOf(project.style);
    const toggle = (t, p) => edit(`style.finishes.${t}`, (d) => {
        const cur = { ...(d.style.finishes ?? {}) };
        const list = cur[t] ?? [];
        const next = list.includes(p) ? list.filter((x) => x !== p) : [...list, p];
        if (next.length)
            cur[t] = next;
        else
            delete cur[t];
        d.style.finishes = cur;
    });
    const targets = finishTargets(project.style.template);
    const any = targets.some((t) => f[t.id]?.length);
    const engine = isEngineTemplate(project.style.template);
    return (_jsxs("fieldset", { className: "group", children: [_jsx("legend", { className: "group-title", children: "\u7279\u6B8A\u5DE5\u85DD" }), _jsx("p", { className: "field-hint", children: "\u52FE\u9078\u8981\u71D9\u91D1\u3001\u71D9\u9280\u3001\u4E0A\u5C40\u90E8 UV\u3001\u64CA\u51F8\u6216\u58D3\u51F9\u7684\u5143\u7D20\u3002\u8F38\u51FA\u6642\u6BCF\u7A2E\u5DE5\u85DD\u53E6\u51FA\u4E00\u5F35\u540C\u5C3A\u5BF8\u7684\u7248\uFF08\u52A0\u5DE5\u8655 100% \u9ED1\uFF09\uFF0C\u518D\u52A0\u4E00\u5F35\u5200\u6A21\u7248\uFF1B\u958B\u555F\u756B\u5E03\u7684\u300C\u8F14\u52A9\u7DDA\u300D\u53EF\u770B\u5230\u52A0\u5DE5\u7BC4\u570D\u7684\u865B\u7DDA\u6846\u3002" }), engine && _jsx("p", { className: "field-hint", children: "\u6846\u7DDA\u3001\u8272\u584A\u8207\u5716\u50CF\u5C64\u6574\u5C64\u4E0A\u7248\uFF08\u6574\u500B\u5C55\u958B\u9762\uFF09\uFF1B\u8981\u53EA\u52A0\u5DE5\u5176\u4E2D\u4E00\u90E8\u5206\uFF0C\u8ACB\u5728\u5206\u7248\u6A94\u6216\u8207\u5370\u5EE0\u53E6\u884C\u8655\u7406\u3002\u5C08\u696D\u7DE8\u8F2F\u96B1\u85CF\u7684\u6587\u5B57\u4E0D\u4E0A\u7248\u3002" }), _jsxs("table", { className: "finish-table", children: [_jsx("thead", { children: _jsxs("tr", { children: [_jsx("th", { scope: "col", children: "\u5143\u7D20" }), FINISH_PROCESSES.map((p) => _jsxs("th", { scope: "col", children: [_jsx("span", { className: "finish-dot", style: { background: p.color } }), p.label] }, p.id))] }) }), _jsx("tbody", { children: targets.map((t) => (_jsxs("tr", { children: [_jsx("th", { scope: "row", children: t.label }), FINISH_PROCESSES.map((p) => (_jsx("td", { children: _jsx("input", { type: "checkbox", "aria-label": `${t.label}${p.label}`, checked: !!f[t.id]?.includes(p.id), onChange: () => toggle(t.id, p.id), disabled: (p.id === 'emboss' && !!f[t.id]?.includes('deboss')) || (p.id === 'deboss' && !!f[t.id]?.includes('emboss')) }) }, p.id)))] }, t.id))) })] }), any && (_jsx("button", { type: "button", className: "btn btn-quiet btn-sm", onClick: () => edit('style.finishes', (d) => { d.style.finishes = {}; }), children: "\u6E05\u9664\u5168\u90E8\u5DE5\u85DD" })), _jsx("p", { className: "field-hint", children: "\u71D9\u91D1\u8207\u71D9\u9280\u7684\u5C0F\u5B57\u5EFA\u8B70\u4E0D\u5C0F\u65BC 6 pt\u3001\u7DDA\u689D\u4E0D\u7D30\u65BC 0.2 mm\uFF1B\u64CA\u51F8\u3001\u58D3\u51F9\u907F\u958B\u66F8\u810A\u8207\u6298\u7DDA\u3002\u5C08\u8272\u8207\u758A\u5370\u8A2D\u5B9A\u8ACB\u4F9D\u5370\u5EE0\u8981\u6C42\u5728\u5206\u7248\u6A94\u8655\u7406\u3002" })] }));
}
