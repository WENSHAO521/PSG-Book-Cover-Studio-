import { jsx as _jsx, jsxs as _jsxs, Fragment as _Fragment } from "react/jsx-runtime";
import { useMemo, useRef, useState } from 'react';
import { applyCoverDraft, useCoverPreview } from './coverPreview';
import { PLACEMENTS, SPINE_SOURCES, TEXTURES } from '../core/extras';
import { bookOf } from '../core/project';
import { textureCss } from '../template/art';
import { Field, RangeInput, TextInput } from './fields';
import { ImageError, readImage } from './images';
import { Group } from './Sections';
import { useEditor } from './store';
import { Bookshelf } from './Thumbs';
/** 上傳、更換、移除一張圖片。 */
function ImagePicker({ name, label, image, onChange, hint }) {
    const input = useRef(null);
    const [busy, setBusy] = useState(false);
    const [error, setError] = useState(null);
    const pick = async (file) => {
        setBusy(true);
        setError(null);
        try {
            onChange(await readImage(file));
        }
        catch (e) {
            setError(e instanceof ImageError ? e.message : '圖片處理失敗，請換一張再試。');
        }
        finally {
            setBusy(false);
        }
    };
    return (_jsx(Field, { name: name, label: label, hint: hint, error: error, children: (id) => (_jsxs("div", { className: "image-picker", id: id, children: [image ? (_jsx("img", { className: "image-preview", src: image.src, alt: "", width: 96, height: Math.round((96 * image.height) / image.width) })) : (_jsx("div", { className: "image-empty", children: "\u5C1A\u672A\u9078\u64C7\u5716\u7247" })), _jsxs("div", { className: "image-actions", children: [_jsx("button", { type: "button", className: "btn btn-outline btn-sm", disabled: busy, onClick: () => input.current?.click(), children: busy ? '處理中' : image ? '更換圖片' : '選擇圖片' }), image && (_jsx("button", { type: "button", className: "btn btn-quiet btn-sm", onClick: () => onChange(null), children: "\u79FB\u9664" })), image && _jsxs("span", { className: "muted num image-size", children: [image.width, " \u00D7 ", image.height, " px"] })] }), _jsx("input", { ref: input, type: "file", accept: "image/png,image/jpeg,image/webp", hidden: true, onChange: (e) => { const f = e.target.files?.[0]; if (f)
                        void pick(f); e.target.value = ''; } })] })) }));
}
/** 「樣式」分頁：封面圖片與底紋。 */
export function CoverArtGroups({ project }) {
    const edit = useEditor((s) => s.edit);
    const art = project.style.art;
    const setArt = (k, v) => edit(`style.art.${k}`, (p) => { p.style.art[k] = v; });
    const pal = project.style.palette;
    return (_jsxs(_Fragment, { children: [_jsxs(Group, { title: "\u5C01\u9762\u5716\u7247", children: [_jsx(ImagePicker, { name: "art.image", label: "\u5716\u7247", image: art.image, onChange: (img) => setArt('image', img), hint: "JPG\u3001PNG \u6216 WebP\u3002\u5370\u5237\u5EFA\u8B70 300 ppi\uFF0C170 mm \u5BEC\u7684\u5C01\u9762\u7D04\u9700 2000 \u50CF\u7D20\u5BEC\u3002" }), art.image && (_jsxs(_Fragment, { children: [_jsx(Field, { name: "art.placement", label: "\u4F4D\u7F6E", children: (id) => (_jsx("div", { className: "segmented segmented-wrap", id: id, role: "radiogroup", "aria-label": "\u5716\u7247\u4F4D\u7F6E", children: PLACEMENTS.map((pl) => (_jsx("button", { type: "button", role: "radio", "aria-checked": art.placement === pl.id, className: "segment", onClick: () => setArt('placement', pl.id), children: pl.label }, pl.id))) })) }), _jsx(RangeInput, { name: "art.opacity", coverPreview: "art.opacity", label: "\u4E0D\u900F\u660E\u5EA6", value: art.opacity, min: 5, max: 100, onChange: (v) => setArt('opacity', v), hint: "\u8ABF\u4F4E\u53EF\u8B93\u5716\u7247\u9000\u5230\u6587\u5B57\u5F8C\u9762\u7576\u5E95\u5716" }), art.placement !== 'spread' && (_jsx(RangeInput, { name: "art.focusY", coverPreview: "art.focusY", label: "\u5782\u76F4\u4F4D\u7F6E", value: art.focusY, min: 0, max: 100, onChange: (v) => setArt('focusY', v), hint: "0% \u5C0D\u9F4A\u5716\u7247\u4E0A\u7DE3\uFF0C100% \u5C0D\u9F4A\u4E0B\u7DE3" }))] }))] }), _jsxs(Group, { title: "\u5E95\u7D0B", children: [_jsx(Field, { name: "art.texture", label: "\u7D0B\u6A23", hint: "\u92EA\u5728\u4E94\u500B\u7248\u9762\u7684\u7D19\u8272\u4E0A\uFF0C\u6587\u5B57\u8207\u689D\u78BC\u4E0D\u53D7\u5F71\u97FF", children: (id) => (_jsx("div", { className: "texture-grid", id: id, role: "radiogroup", "aria-label": "\u5E95\u7D0B", children: TEXTURES.map((t) => {
                                const css = textureCss(t.id, pal.ink);
                                return (_jsxs("button", { type: "button", role: "radio", "aria-checked": art.texture === t.id, className: "texture-item", onClick: () => setArt('texture', t.id), children: [_jsx("span", { className: "texture-swatch", style: { background: pal.paper }, "aria-hidden": "true", children: css && _jsx("span", { style: { backgroundImage: css.image, backgroundSize: css.size } }) }), _jsx("span", { className: "gallery-name", children: t.label })] }, t.id));
                            }) })) }), art.texture !== 'none' && (_jsx(RangeInput, { name: "art.textureStrength", coverPreview: "art.textureStrength", label: "\u6FC3\u6DE1", value: art.textureStrength, min: 5, max: 100, onChange: (v) => setArt('textureStrength', v) }))] })] }));
}
/** 「分冊」分頁：套書書脊連圖與書架預覽。 */
export function SpineArtGroup({ project }) {
    const edit = useEditor((s) => s.edit);
    const sa = project.style.spineArt;
    const setSa = (k, v) => edit(`style.spineArt.${k}`, (p) => { p.style.spineArt[k] = v; });
    const books = useMemo(() => project.volumes.map((_, i) => bookOf(project, i)), [project]);
    return (_jsxs(Group, { title: "\u5957\u66F8\u66F8\u810A\u9023\u5716", children: [_jsx("p", { className: "note", children: "\u4E00\u5F35\u6A6B\u5411\u9577\u5716\u4F9D\u5404\u518A\u66F8\u810A\u5BEC\u5EA6\u5207\u958B\uFF0C\u5957\u66F8\u5728\u66F8\u67B6\u4E0A\u4E26\u6392\u6642\u6703\u62FC\u6210\u5B8C\u6574\u756B\u9762\u3002\u66F8\u810A\u539A\u5EA6\u4E0D\u540C\u4E5F\u6703\u81EA\u52D5\u5C0D\u9F4A\u3002" }), _jsx(Field, { name: "spineArt", label: "\u756B\u9762", children: (id) => (_jsx("div", { className: "segmented segmented-wrap", id: id, role: "radiogroup", "aria-label": "\u66F8\u810A\u9023\u5716", children: SPINE_SOURCES.map((s) => (_jsx("button", { type: "button", role: "radio", "aria-checked": sa.source === s.id, className: "segment", onClick: () => setSa('source', s.id), children: s.label }, s.id))) })) }), sa.source === 'image' && (_jsx(ImagePicker, { name: "spineArt.image", label: "\u9577\u5716", image: sa.image, onChange: (img) => setSa('image', img), hint: "\u6A6B\u5411\u9577\u5716\uFF0C\u5BEC\u5EA6\u6DB5\u84CB\u5168\u90E8\u66F8\u810A\u3002\u4F8B\u5982 5 \u518A\u5404 30 mm\uFF0C\u5370\u5237\u7D04\u9700 1800 \u00D7 2900 \u50CF\u7D20\u3002" })), sa.source !== 'none' && (_jsx(RangeInput, { name: "spineArt.opacity", coverPreview: "spineArt.opacity", label: "\u4E0D\u900F\u660E\u5EA6", value: sa.opacity, min: 5, max: 100, onChange: (v) => setSa('opacity', v), hint: "\u66F8\u810A\u6587\u5B57\u5728\u5716\u4E0A\u65B9\uFF0C\u592A\u6DF1\u6642\u8ABF\u4F4E\u4EE5\u4FDD\u6301\u53EF\u8B80" })), _jsx(Field, { name: "bookshelf", label: `書架預覽（${books.length} 冊）`, children: () => _jsx(SpineShelfPreview, { projectId: project.id, books: books }) })] }));
}
/** 書架只訂閱書脊透明度的暫態預覽，不重新建立整份 Project。 */
function SpineShelfPreview({ projectId, books }) {
    const draft = useCoverPreview(s => s.draft?.key === 'spineArt.opacity' && s.draft.projectId === projectId ? s.draft : null);
    const preview = useMemo(() => draft ? books.map(book => ({ ...book, style: applyCoverDraft(book.style, draft) })) : books, [books, draft]);
    return _jsx(Bookshelf, { books: preview, height: 200 });
}
/** QR Code：有後勒口時放在「勒口」分頁（印在出版機構下方），平裝則在「封底」分頁（印在條碼旁）。 */
export function QrGroup({ qr, onFlap }) {
    const edit = useEditor((s) => s.edit);
    const setQr = (k, v) => edit(`content.qr.${k}`, (p) => { p.content.qr[k] = v; });
    return (_jsxs(Group, { title: "QR Code", children: [_jsxs("label", { className: "toggle toggle-field", children: [_jsx("input", { type: "checkbox", name: "qr.show", checked: qr.show, onChange: (e) => setQr('show', e.target.checked) }), _jsx("span", { children: onFlap ? '在後勒口出版機構下方放 QR Code' : '在封底條碼旁放 QR Code' })] }), qr.show && (_jsxs(_Fragment, { children: [_jsx(TextInput, { name: "qr", label: "\u9023\u7D50\u7DB2\u5740", mono: true, value: qr.url, onChange: (v) => setQr('url', v), placeholder: "https://", error: qr.url.trim() && !/^https?:\/\/\S+$/i.test(qr.url.trim()) ? '請填完整網址，以 http:// 或 https:// 開頭' : null, hint: "\u66F8\u7C4D\u9801\u3001\u51FA\u7248\u793E\u7DB2\u7AD9\u6216\u8A66\u8B80\u9023\u7D50\uFF0C\u5370\u5237\u524D\u8ACB\u7528\u624B\u6A5F\u5BE6\u969B\u6383\u4E00\u6B21" }), _jsx(TextInput, { name: "qr.caption", label: "\u8AAA\u660E\u6587\u5B57", value: qr.caption, onChange: (v) => setQr('caption', v), hint: "\u7559\u7A7A\u4E0D\u986F\u793A" })] }))] }));
}
