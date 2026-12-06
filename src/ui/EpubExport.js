import { jsx as _jsx, jsxs as _jsxs } from "react/jsx-runtime";
import { formalOutputErrors } from '../core/compliance';
import { useState } from 'react';
import { linkedRightsErrors } from '../core/publishingRules';
import { epubIsbnError } from '../core/isbn';
import { interiorOf } from '../core/interior';
import { bookOf, fullTitle, volumeName } from '../core/project';
import { coverImageNode, coverSelect } from '../template/CoverBody';
import { renderToImage } from './snapshot';
/** 內文輸出對話框裡的 EPUB：本冊一個檔，封面取自封面設計的正面。 */
export function EpubExport({ project, volume }) {
    const [state, setState] = useState({ kind: 'idle' });
    const book = bookOf(project, volume);
    const interior = interiorOf(project);
    const colophon = project.content.colophon;
    const errors = [...formalOutputErrors(project, 'epub', book.volumeIndex), ...linkedRightsErrors(colophon, interior, 'epub', book.volumeIndex)];
    const isbnError = epubIsbnError(project, book.volumeIndex);
    if (isbnError)
        errors.push(isbnError);
    const run = async () => {
        try {
            setState({ kind: 'busy', text: '產生封面圖…' });
            let cover;
            try {
                const url = await renderToImage(coverImageNode(book, 'front'), { width: 1600, format: 'jpeg', background: book.style.palette.paper, select: coverSelect(book, 'front') });
                cover = new Uint8Array(await (await fetch(url)).arrayBuffer());
            }
            catch {
                cover = undefined;
            }
            setState({ kind: 'busy', text: '整理章節與圖片…' });
            const { buildEpub } = await import('../interior/epub');
            const r = await buildEpub({ project, interior, volume, cover });
            const name = `${(fullTitle(project.content) || project.name).replace(/[\\/:*?"<>|]/g, '_')}${project.volumes.length > 1 ? `_${volumeName(project, volume)}` : ''}.epub`;
            const href = URL.createObjectURL(new Blob([r.bytes], { type: 'application/epub+zip' }));
            const a = document.createElement('a');
            a.href = href;
            a.download = name;
            document.body.append(a);
            a.click();
            a.remove();
            setTimeout(() => URL.revokeObjectURL(href), 5000);
            setState({ kind: 'done', text: `已下載 ${name}（${r.chapters} 章、${r.images} 張圖、${r.notes} 條注釋${cover ? '，含封面' : '，封面圖產生失敗，未附封面'}）。` });
        }
        catch {
            setState({ kind: 'error', text: 'EPUB 產生失敗，請再試一次。' });
        }
    };
    return (_jsxs("section", { className: "cmyk-export", "aria-labelledby": "epub-title", children: [_jsx("h3", { id: "epub-title", className: "group-title", children: "EPUB \u96FB\u5B50\u66F8" }), _jsx("p", { className: "note", children: "EPUB 3 \u6D41\u5F0F\u7248\u9762\uFF1A\u6587\u5B57\u96A8\u95B1\u8B80\u5668\u91CD\u6392\uFF0C\u9801\u4E0B\u6CE8\u6539\u70BA\u7AE0\u672B\u6CE8\u4E26\u4E92\u76F8\u9023\u7D50\uFF0C\u9644\u76EE\u9304\u3001\u5C01\u9762\u8207\u66F8\u76EE\u8CC7\u6599\uFF1B\u76F4\u6392\u66F8\u8A2D\u70BA\u53F3\u7FFB\u76F4\u66F8\u3002\u66F8\u672B\u7D22\u5F15\u56E0\u70BA\u6C92\u6709\u9801\u78BC\u4E0D\u6536\u3002\u4E0A\u67B6\u524D\u5EFA\u8B70\u7528 EPUBCheck \u9A57\u8B49\uFF1B\u96FB\u5B50\u66F8\u61C9\u53E6\u7533\u8ACB\u66F8\u865F\u3002" }), _jsx("div", { className: "dialog-actions", children: _jsx("button", { type: "button", className: "btn btn-outline", disabled: state.kind === 'busy' || errors.length > 0, onClick: run, children: state.kind === 'busy' ? '產生中' : '下載 EPUB' }) }), errors.map((error) => _jsx("p", { className: "note is-warn", children: error }, error)), state.kind === 'busy' && _jsx("p", { className: "note", role: "status", children: state.text }), state.kind === 'done' && _jsx("p", { className: "note", role: "status", children: state.text }), state.kind === 'error' && _jsx("p", { className: "note is-warn", role: "alert", children: state.text })] }));
}
