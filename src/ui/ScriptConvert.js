import { jsx as _jsx, jsxs as _jsxs } from "react/jsx-runtime";
import { useState } from 'react';
import { convertProjectScript, loadConverter } from '../interior/convertScript';
import { useEditor } from './store';
const TARGETS = [
    { id: 'twp', label: '轉繁體（臺灣用詞）', hint: '字形與常用詞一起轉，例如软件→軟體、内存→記憶體' },
    { id: 'tw', label: '轉繁體（只轉字）', hint: '只換字形，不換用詞，例如软件→軟件' },
    { id: 'hk', label: '轉繁體（香港字形）', hint: '依香港常用字形，例如里面→裏面、启→啓（臺灣作裡面、啟）' },
    { id: 'cn', label: '轉簡體', hint: '繁體（含臺灣用詞）轉成大陸簡體，例如軟體→软件' },
];
/** 稿件管理：整本稿件繁簡一鍵轉換（用 OpenCC 字典，在本機轉換；可以按復原）。 */
export function ScriptConvert({ project }) {
    const edit = useEditor((s) => s.edit);
    const [target, setTarget] = useState(project.style.script === 'tc' ? 'cn' : 'twp');
    const [quotes, setQuotes] = useState(true);
    const [meta, setMeta] = useState(true);
    const [state, setState] = useState({ kind: 'idle' });
    const toTc = target !== 'cn';
    const run = async () => {
        setState({ kind: 'busy' });
        try {
            const conv = await loadConverter(target);
            let chapters = 0;
            edit('script.convert', (p) => { chapters = convertProjectScript(p, conv, target, { quotes, meta }).chapters; });
            setState({ kind: 'done', text: `已轉成${toTc ? '繁體' : '簡體'}：${chapters} 章有改動${meta ? '，書名、作者與版權頁等出版資訊一起轉了' : ''}，用字設定也改成${toTc ? '繁體' : '簡體'}。不滿意可以按復原；專有名詞與一對多的字（如「後／后」「髮／發」）請再校對一次。` });
        }
        catch {
            setState({ kind: 'error' });
        }
    };
    return (_jsxs("section", { className: "group", "aria-labelledby": "script-convert-title", children: [_jsx("h2", { id: "script-convert-title", className: "group-title", children: "\u7E41\u7C21\u8F49\u63DB" }), _jsx("p", { className: "note", children: "\u6574\u672C\u7A3F\u4EF6\uFF08\u6240\u6709\u5206\u518A\uFF09\u4E00\u6B21\u8F49\u63DB\u3002\u5716\u7247\u6A94\u540D\u3001\u7DB2\u5740\u8207\u7A0B\u5F0F\u78BC\u4E0D\u6703\u88AB\u8F49\u3002" }), _jsxs("label", { className: "field", children: [_jsx("span", { className: "field-label", children: "\u8F49\u6210" }), _jsx("select", { className: "input", name: "scriptTarget", value: target, onChange: (e) => setTarget(e.target.value), children: TARGETS.map((t) => _jsx("option", { value: t.id, children: t.label }, t.id)) }), _jsx("span", { className: "field-hint", children: TARGETS.find((t) => t.id === target).hint })] }), _jsxs("label", { className: "toggle", children: [_jsx("input", { type: "checkbox", name: "scriptQuotes", checked: quotes, onChange: (e) => setQuotes(e.target.checked) }), _jsx("span", { children: toTc ? '中文引號 “ ” 換成「 」' : '直角引號「 」換成 “ ”' })] }), _jsxs("label", { className: "toggle", children: [_jsx("input", { type: "checkbox", name: "scriptMeta", checked: meta, onChange: (e) => setMeta(e.target.checked) }), _jsx("span", { children: "\u66F8\u540D\u3001\u4F5C\u8005\u3001\u7C21\u4ECB\u8207\u7248\u6B0A\u9801\u4E5F\u4E00\u8D77\u8F49" })] }), _jsx("div", { className: "btn-row", children: _jsx("button", { type: "button", className: "btn btn-outline btn-sm", disabled: state.kind === 'busy', onClick: () => void run(), children: state.kind === 'busy' ? '轉換中…' : '開始轉換' }) }), state.kind === 'done' && _jsx("p", { className: "note", role: "status", children: state.text }), state.kind === 'error' && _jsx("p", { className: "note is-warn", role: "alert", children: "\u5B57\u5178\u4E0B\u8F09\u5931\u6557\uFF0C\u8ACB\u78BA\u8A8D\u7DB2\u8DEF\u5F8C\u518D\u8A66\u4E00\u6B21\u3002" })] }));
}
