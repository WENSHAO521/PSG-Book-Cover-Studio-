import { jsx as _jsx, jsxs as _jsxs } from "react/jsx-runtime";
import { useState } from 'react';
import { bookOf, fullTitle, volumeName } from '../core/project';
import { Jacket } from '../template/Jacket';
import { downloadDataUrl, renderToImage } from './snapshot';
import { Bookshelf } from './Thumbs';
const TARGETS = [
    { id: 'front', label: '封面', detail: '網站書目、電商主圖、社群貼文' },
    { id: 'spread', label: '展開圖', detail: '給作者、編輯確認整體' },
    { id: 'shelf', label: '書架圖', detail: '全部分冊的書脊並排' },
];
const WIDTHS = { front: [800, 1600, 2400], spread: [2400, 4000], shelf: [1200, 2400] };
/** 輸出 PNG／JPG 預覽圖。以成品尺寸（不含出血）渲染，不含任何校樣標記。 */
export function ImageExport({ project, volume }) {
    const [format, setFormat] = useState('jpeg');
    const [busy, setBusy] = useState(null);
    const [error, setError] = useState(null);
    const book = bookOf(project, volume);
    const title = (fullTitle(project.content) || project.name).replace(/[\\/:*?"<>|]/g, '_');
    const vol = project.volumes.length > 1 ? `_${volumeName(project, volume)}` : '';
    const run = async (target, width) => {
        setBusy(`${target}-${width}`);
        setError(null);
        try {
            const background = project.style.palette.paper;
            let url;
            if (target === 'shelf') {
                const books = project.volumes.map((_, i) => bookOf(project, i));
                url = await renderToImage(_jsx(Bookshelf, { books: books, height: 600 }), { width, format, background: '#ffffff', select: (h) => h.querySelector('.bookshelf') });
            }
            else {
                url = await renderToImage(_jsx(Jacket, { book: book }), {
                    width, format, background,
                    select: (h) => (target === 'front' ? h.querySelector('[data-panel="front"]') : h.querySelector('.psg-jacket')),
                });
            }
            const name = target === 'shelf' ? `${title}_書架圖` : `${title}${vol}_${target === 'front' ? '封面' : '展開圖'}`;
            await downloadDataUrl(`${name}_${width}px.${format === 'png' ? 'png' : 'jpg'}`, url);
        }
        catch {
            setError('圖片輸出失敗。請確認網路能載入字型後再試一次。');
        }
        finally {
            setBusy(null);
        }
    };
    return (_jsxs("section", { className: "image-export", "aria-labelledby": "image-export-title", children: [_jsx("h3", { id: "image-export-title", children: "\u9810\u89BD\u5716\u7247" }), _jsx("div", { className: "segmented", role: "radiogroup", "aria-label": "\u5716\u7247\u683C\u5F0F", children: ['jpeg', 'png'].map((f) => (_jsx("button", { type: "button", role: "radio", "aria-checked": format === f, className: "segment", onClick: () => setFormat(f), children: f === 'jpeg' ? 'JPG（檔案小）' : 'PNG（無損）' }, f))) }), _jsx("ul", { className: "image-targets", children: TARGETS.filter((t) => t.id !== 'shelf' || project.volumes.length > 1).map((t) => (_jsxs("li", { children: [_jsxs("div", { children: [_jsx("span", { className: "image-target-name", children: t.label }), _jsx("span", { className: "image-target-detail", children: t.detail })] }), _jsx("div", { className: "image-target-sizes", children: WIDTHS[t.id].map((w) => (_jsx("button", { type: "button", className: "btn btn-outline btn-sm", disabled: busy !== null, onClick: () => run(t.id, w), children: busy === `${t.id}-${w}` ? '產生中' : _jsxs("span", { className: "num", children: [w, " px"] }) }, w))) })] }, t.id))) }), error && _jsx("p", { className: "dialog-alert", role: "alert", children: error }), _jsx("p", { className: "note", children: "\u9810\u89BD\u5716\u662F RGB \u87A2\u5E55\u7528\u5716\uFF0C\u5BEC\u5EA6\u4EE5\u50CF\u7D20\u8A08\uFF0C\u4E0D\u80FD\u53D6\u4EE3\u5370\u5237 PDF\u3002" })] }));
}
