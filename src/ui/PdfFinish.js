import { jsx as _jsx, jsxs as _jsxs } from "react/jsx-runtime";
import { useRef, useState } from 'react';
import { finishPdf } from './pdfFinish';
/** 輸出對話框的第二步：把剛存好的 PDF 拖回來，寫入裁切框、出血框、文件資訊與書籤。 */
export function PdfFinish({ options, filename }) {
    const input = useRef(null);
    const [state, setState] = useState({ kind: 'idle' });
    const [over, setOver] = useState(false);
    const run = async (file) => {
        if (!/\.pdf$/i.test(file.name) && file.type !== 'application/pdf') {
            setState({ kind: 'error', text: '請選擇 PDF 檔。' });
            return;
        }
        setState({ kind: 'busy' });
        try {
            const r = await finishPdf(await file.arrayBuffer(), options);
            const url = URL.createObjectURL(new Blob([r.bytes], { type: 'application/pdf' }));
            const a = document.createElement('a');
            a.href = url;
            a.download = filename.replace(/[\\/:*?"<>|]/g, '_');
            document.body.append(a);
            a.click();
            a.remove();
            setTimeout(() => URL.revokeObjectURL(url), 2000);
            setState({ kind: 'done', r });
        }
        catch (e) {
            setState({ kind: 'error', text: e instanceof Error && /encrypt/i.test(e.message) ? '這個 PDF 有密碼保護，無法處理。' : '讀不了這個 PDF，請確認是剛從列印視窗存下的檔案。' });
        }
    };
    return (_jsxs("section", { className: "pdf-finish", "aria-labelledby": "pdf-finish-title", children: [_jsx("h3", { id: "pdf-finish-title", className: "group-title", children: "\u7B2C\u4E8C\u6B65\uFF1A\u6574\u7406\u6210\u4EA4\u5370 PDF" }), _jsxs("p", { className: "note", children: ["\u700F\u89BD\u5668\u5B58\u51FA\u7684 PDF \u6C92\u6709\u6A19\u51FA\u6210\u54C1\u5C3A\u5BF8\u3002\u628A\u5B83\u62D6\u5230\u4E0B\u9762\u6216\u9EDE\u9078\uFF0C\u6703\u5728\u672C\u6A5F\u52A0\u4E0A\u88C1\u5207\u6846\uFF08TrimBox\uFF09\u3001\u51FA\u8840\u6846\uFF08BleedBox\uFF09\u3001\u66F8\u540D\u4F5C\u8005", options.outline?.length ? '、章節書籤' : '', "\uFF0C\u76EE\u9304\u689D\u76EE\u6539\u6210\u53EF\u9EDE\u64CA\u8DF3\u9801\uFF0C\u53E6\u5B58\u4E00\u4EFD\u7D66\u5370\u5EE0\u3002"] }), _jsx("button", { type: "button", className: `drop-zone${over ? ' is-over' : ''}`, onClick: () => input.current?.click(), onDragOver: (e) => { e.preventDefault(); setOver(true); }, onDragLeave: () => setOver(false), onDrop: (e) => { e.preventDefault(); setOver(false); const f = e.dataTransfer.files[0]; if (f)
                    void run(f); }, disabled: state.kind === 'busy', children: state.kind === 'busy' ? '處理中…' : '選擇或拖入剛存好的 PDF' }), _jsx("input", { ref: input, type: "file", accept: "application/pdf,.pdf", hidden: true, onChange: (e) => { const f = e.target.files?.[0]; if (f)
                    void run(f); e.target.value = ''; } }), state.kind === 'done' && (_jsx("p", { className: `note${state.r.matched < state.r.total ? ' is-warn' : ''}`, role: "status", children: state.r.matched === state.r.total
                    ? `已下載。${state.r.total} 頁都寫入了裁切框與出血框（${state.r.sizes.join('、')}）${state.r.links ? `，目錄 ${state.r.links} 個條目可點擊跳頁` : ''}。`
                    : `已下載，但只有 ${state.r.matched} / ${state.r.total} 頁對得上書稿開本，其餘頁面保持原樣。請確認列印時縮放為 100%，且輸出的是這本書目前的開本。` })), state.kind === 'error' && _jsx("p", { className: "note is-warn", role: "alert", children: state.text })] }));
}
