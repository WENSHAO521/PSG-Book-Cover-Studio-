import { jsx as _jsx, jsxs as _jsxs, Fragment as _Fragment } from "react/jsx-runtime";
import { useEffect, useState } from 'react';
import { EDIT_LIMITS, elemLabel, isArtKey, isShapeKey } from '../cover/engine/edits';
import { ARTWORKS, img as artImg, thumbUrl } from '../cover/masters/artworks';
import { coverTemplateDef } from '../template/coverTemplates';
import { masterForTemplate } from '../template/masters';
import { useCustomMasters } from './customMasters';
import { HexInput, NumberInput } from './fields';
import { useEditor } from './store';
import { isCustomFontId, isFontId } from '../core/fontLibrary';
import { customFontMeta } from '../core/customFonts';
import { fontLabel } from '../core/fontChecks';
import { FontLibraryDialog } from './FontLibrary';
/**
 * 專業編輯（Cover-08）：新母版的圖層、逐元素調整與自訂母版。
 * 母版排版不變，調整疊在上面；全部經過編輯器的 edit()，可以復原、重做並自動儲存。
 */
const PANEL_ORDER = ['front', 'spine', 'back', 'frontFlap', 'backFlap'];
const FONTS = [['', '母版預設'], ['serif', '宋體'], ['sans', '黑體'], ['kai', '楷體']];
const PANEL_SORT = [...PANEL_ORDER, 'art'];
/** 畫布上目前這款母版的所有元素（文字與圖像，依面板排序）。 */
function useCanvasElements(dep) {
    const [list, setList] = useState([]);
    useEffect(() => {
        const id = requestAnimationFrame(() => {
            const m = new Map();
            for (const e of document.querySelectorAll('#canvas-jacket [data-el]')) {
                const key = e.dataset.el;
                if (!m.has(key))
                    m.set(key, { key, defHidden: e.hasAttribute('data-default-hidden'), field: e.dataset.field, layer: e.hasAttribute('data-layer') });
            }
            const next = [...m.values()].sort((a, b) => PANEL_SORT.indexOf(a.key.split('.')[0]) - PANEL_SORT.indexOf(b.key.split('.')[0]));
            setList((prev) => (prev.map((x) => x.key + x.defHidden).join('|') === next.map((x) => x.key + x.defHidden).join('|') ? prev : next));
        });
        return () => cancelAnimationFrame(id);
    }, [dep]);
    return list;
}
const WEIGHTS = [['', '母版預設'], ['300', '細'], ['400', '標準'], ['500', '中'], ['600', '半粗'], ['700', '粗'], ['900', '特粗']];
const ALIGNS = [['', '母版預設'], ['left', '靠左'], ['center', '置中'], ['right', '靠右'], ['justify', '左右對齊']];
/** 讀取使用者選的圖片（data URL 與像素尺寸）。 */
function readImage(file) {
    return new Promise((resolve, reject) => {
        const fr = new FileReader();
        fr.onerror = () => reject(fr.error);
        fr.onload = () => {
            const url = String(fr.result);
            const im = new Image();
            im.onload = () => resolve({ url, w: im.naturalWidth, h: im.naturalHeight, name: file.name });
            im.onerror = () => reject(new Error('無法讀取圖片'));
            im.src = url;
        };
        fr.readAsDataURL(file);
    });
}
export function CoverProEditor({ project }) {
    const edit = useEditor((s) => s.edit);
    const pro = useEditor((s) => s.pro);
    const setPro = useEditor((s) => s.setPro);
    const element = useEditor((s) => s.element);
    const setElement = useEditor((s) => s.setElement);
    // 調整依母版 ID 保存（文衡的書稿存 classic，調整存在 pcm-wenheng 下）
    const id = masterForTemplate(project.style.template)?.id ?? project.style.template;
    const edits = project.style.coverEdits?.[id] ?? {};
    const elems = useCanvasElements(project);
    const count = Object.keys(edits).length;
    const [imgErr, setImgErr] = useState('');
    const [libOpen, setLibOpen] = useState(false);
    const setEdit = (key, patch, tag = 'value') => edit(`coverEdits.${id}.${key}.${tag}`, (p) => {
        const all = (p.style.coverEdits ??= {});
        const mine = (all[id] ??= {});
        const next = patch === null ? {} : { ...mine[key], ...patch };
        for (const k of Object.keys(next))
            if (next[k] === undefined || next[k] === '')
                delete next[k];
        for (const k of ['size', 'opacity', 'scale', 'zoom'])
            if (next[k] === 100)
                delete next[k];
        for (const k of ['fx', 'fy'])
            if (next[k] === 50)
                delete next[k];
        if (!next.dx)
            delete next.dx;
        if (!next.dy)
            delete next.dy;
        if (Object.keys(next).length)
            mine[key] = next;
        else
            delete mine[key];
        if (!Object.keys(mine).length)
            delete all[id];
        if (!Object.keys(all).length)
            delete p.style.coverEdits;
    });
    /** 顯示／隱藏：與母版預設相同時清掉設定，母版預設隱藏的元素以 hidden: false 打開。 */
    const toggle = (el) => {
        const shown = !(edits[el.key]?.hidden ?? el.defHidden);
        const want = !shown ? false : true; // 目前顯示 → 要隱藏
        setEdit(el.key, { hidden: want === el.defHidden ? undefined : want }, 'hidden');
    };
    const cur = element ? edits[element] ?? {} : null;
    const curEl = elems.find((x) => x.key === element);
    const art = !!element && isArtKey(element);
    const shape = !!element && isShapeKey(element);
    // 替換、裁切、縮放與上下層只對單張圖像（Pic、Plate）有效，整層圖層沒有這些操作
    const pic = art && !curEl?.layer;
    return (_jsxs("fieldset", { className: "group pro-editor", children: [_jsx("legend", { className: "group-title", children: "\u5C08\u696D\u7DE8\u8F2F" }), _jsxs("label", { className: "toggle toggle-field", children: [_jsx("input", { type: "checkbox", name: "coverPro", checked: pro, onChange: (e) => setPro(e.target.checked) }), _jsx("span", { children: "\u5728\u756B\u5E03\u4E0A\u9EDE\u9078\u3001\u62D6\u66F3\u500B\u5225\u6587\u5B57\u8207\u5716\u50CF\uFF08\u65B9\u5411\u9375\u5FAE\u8ABF 0.5 mm\uFF0C\u52A0 Shift \u70BA 5 mm\uFF09" })] }), _jsxs("label", { className: "toggle toggle-field", children: [_jsx("input", { type: "checkbox", name: "coverNoArt", checked: !project.style.coverNoArt, onChange: (e) => edit('style.coverNoArt', (p) => { if (e.target.checked)
                            delete p.style.coverNoArt;
                        else
                            p.style.coverNoArt = true; }) }), _jsx("span", { children: "\u986F\u793A\u6BCD\u7248\u7684\u5716\u50CF\u8207\u88DD\u98FE\u5C64\uFF08\u95DC\u9589\u5F8C\u53EA\u7559\u7248\u9762\u7D50\u69CB\u8207\u6587\u5B57\uFF09" })] }), _jsxs("div", { className: "pro-layers", role: "list", "aria-label": "\u5716\u5C64", children: [elems.length === 0 && _jsx("p", { className: "note", children: "\u756B\u5E03\u8F09\u5165\u5F8C\u5217\u51FA\u53EF\u8ABF\u6574\u7684\u5143\u7D20\u3002" }), elems.map((el) => {
                        const k = el.key;
                        const e = edits[k];
                        const hidden = e?.hidden ?? el.defHidden;
                        const tweaked = !!e && Object.keys(e).some((x) => x !== 'hidden');
                        return (_jsxs("div", { role: "listitem", "data-key": k, className: `pro-layer${element === k ? ' is-on' : ''}${hidden ? ' is-hidden' : ''}`, children: [_jsxs("button", { type: "button", className: "pro-layer-name", "aria-pressed": element === k, onClick: () => { setElement(element === k ? null : k); if (!pro)
                                        setPro(true); }, children: [elemLabel(k), el.defHidden ? _jsx("span", { className: "muted", children: "\uFF08\u6BCD\u7248\u9810\u8A2D\u96B1\u85CF\uFF09" }) : null, tweaked ? _jsx("span", { className: "pro-dot", title: "\u5DF2\u8ABF\u6574", "aria-label": "\u5DF2\u8ABF\u6574" }) : null] }), _jsx("button", { type: "button", className: "btn btn-quiet btn-sm", "aria-label": `${hidden ? '顯示' : '隱藏'}${elemLabel(k)}`, onClick: () => toggle(el), children: hidden ? '顯示' : '隱藏' })] }, k));
                    })] }), element && cur && (_jsxs("div", { className: "pro-inspector", "aria-label": `調整${elemLabel(element)}`, children: [_jsx("p", { className: "pro-inspector-title", children: elemLabel(element) }), _jsxs("div", { className: "pro-grid", children: [_jsx(NumberInput, { name: "coverEdit.dx", label: "\u6C34\u5E73\u4F4D\u79FB", value: cur.dx ?? 0, min: -EDIT_LIMITS.d, max: EDIT_LIMITS.d, step: 0.5, onChange: (v) => setEdit(element, { dx: v }, 'dx') }), _jsx(NumberInput, { name: "coverEdit.dy", label: "\u5782\u76F4\u4F4D\u79FB", value: cur.dy ?? 0, min: -EDIT_LIMITS.d, max: EDIT_LIMITS.d, step: 0.5, onChange: (v) => setEdit(element, { dy: v }, 'dy') }), _jsx(NumberInput, { name: "coverEdit.opacity", label: "\u4E0D\u900F\u660E\u5EA6", unit: "%", value: cur.opacity ?? 100, min: EDIT_LIMITS.opacity.min, max: EDIT_LIMITS.opacity.max, step: 5, onChange: (v) => setEdit(element, { opacity: v }, 'opacity') }), shape && (_jsxs(_Fragment, { children: [_jsx(NumberInput, { name: "coverEdit.size", label: "\u5716\u5F62\u5927\u5C0F", unit: "%", value: cur.size ?? 100, min: EDIT_LIMITS.size.min, max: EDIT_LIMITS.size.max, step: 5, onChange: (v) => setEdit(element, { size: v }, 'size') }), _jsxs("label", { className: "field", children: [_jsx("span", { className: "field-label", children: "\u984F\u8272" }), _jsxs("span", { className: "pro-color", children: [_jsx("input", { type: "color", "aria-label": "\u5716\u5F62\u984F\u8272", value: cur.color ?? project.style.palette.accent, onChange: (e) => setEdit(element, { color: e.target.value }, 'color') }), _jsx(HexInput, { label: "\u5716\u5F62\u984F\u8272", value: cur.color ?? project.style.palette.accent, onChange: (v) => setEdit(element, { color: v }, 'color') }), cur.color && _jsx("button", { type: "button", className: "btn btn-quiet btn-sm", onClick: () => setEdit(element, { color: undefined }, 'color'), children: "\u7528\u6BCD\u7248\u984F\u8272" })] })] })] })), !art && !shape && (_jsxs(_Fragment, { children: [_jsx(NumberInput, { name: "coverEdit.size", label: "\u5B57\u7D1A", unit: "%", value: cur.size ?? 100, min: EDIT_LIMITS.size.min, max: EDIT_LIMITS.size.max, step: 5, onChange: (v) => setEdit(element, { size: v }, 'size') }), _jsxs("label", { className: "field", children: [_jsx("span", { className: "field-label", children: "\u5B57\u9AD4" }), _jsxs("span", { className: "fl-slot-row", children: [_jsxs("select", { className: "input", name: "coverEdit.font", value: cur.font ?? '', onChange: (e) => setEdit(element, { font: (e.target.value || undefined) }, 'font'), children: [FONTS.map(([v, n]) => _jsx("option", { value: v, children: n }, v)), cur.font && isFontId(cur.font) && _jsx("option", { value: cur.font, children: fontLabel(cur.font, project.style.fontRefs) })] }), _jsx("button", { type: "button", className: "btn btn-outline btn-sm", onClick: () => setLibOpen(true), children: "\u5B57\u9AD4\u5EAB\u2026" })] })] }), libOpen && (_jsx(FontLibraryDialog, { title: "\u9078\u64C7\u5B57\u9AD4\uFF1A\u9019\u500B\u5143\u7D20", use: "title", value: cur.font && isFontId(cur.font) ? cur.font : undefined, sample: (project.content.titleLine1 + project.content.titleLine2).trim() || '書名預覽', onPick: (id) => {
                                            setEdit(element, { font: id }, 'font');
                                            const m = id && isCustomFontId(id) ? customFontMeta(id) : undefined;
                                            if (m && id)
                                                edit('style.fontRefs', (p) => { p.style.fontRefs = { ...p.style.fontRefs, [id]: { name: m.name, family: m.family } }; });
                                        }, onClose: () => setLibOpen(false) })), _jsxs("label", { className: "field", children: [_jsx("span", { className: "field-label", children: "\u5B57\u91CD" }), _jsx("select", { className: "input", name: "coverEdit.weight", value: cur.weight ? String(cur.weight) : '', onChange: (e) => setEdit(element, { weight: e.target.value ? Number(e.target.value) : undefined }, 'weight'), children: WEIGHTS.map(([v, n]) => _jsx("option", { value: v, children: n }, v)) })] }), _jsxs("label", { className: "field", children: [_jsx("span", { className: "field-label", children: "\u5C0D\u9F4A" }), _jsx("select", { className: "input", name: "coverEdit.align", value: cur.align ?? '', onChange: (e) => setEdit(element, { align: (e.target.value || undefined) }, 'align'), children: ALIGNS.map(([v, n]) => _jsx("option", { value: v, children: n }, v)) })] }), _jsxs("label", { className: "field", children: [_jsx("span", { className: "field-label", children: "\u984F\u8272" }), _jsxs("span", { className: "pro-color", children: [_jsx("input", { type: "color", "aria-label": "\u6587\u5B57\u984F\u8272", value: cur.color ?? project.style.palette.ink, onChange: (e) => setEdit(element, { color: e.target.value }, 'color') }), _jsx(HexInput, { label: "\u6587\u5B57\u984F\u8272", value: cur.color ?? project.style.palette.ink, onChange: (v) => setEdit(element, { color: v }, 'color') }), cur.color && _jsx("button", { type: "button", className: "btn btn-quiet btn-sm", onClick: () => setEdit(element, { color: undefined }, 'color'), children: "\u7528\u6BCD\u7248\u984F\u8272" })] })] })] })), pic && (_jsxs(_Fragment, { children: [_jsx(NumberInput, { name: "coverEdit.scale", label: "\u5716\u6846\u5927\u5C0F", unit: "%", value: cur.scale ?? 100, min: EDIT_LIMITS.scale.min, max: EDIT_LIMITS.scale.max, step: 5, onChange: (v) => setEdit(element, { scale: v }, 'scale') }), _jsx(NumberInput, { name: "coverEdit.zoom", label: "\u88C1\u5207\u653E\u5927", unit: "%", value: cur.zoom ?? 100, min: EDIT_LIMITS.zoom.min, max: EDIT_LIMITS.zoom.max, step: 5, onChange: (v) => setEdit(element, { zoom: v }, 'zoom') }), _jsx(NumberInput, { name: "coverEdit.fx", label: "\u88C1\u5207\u6C34\u5E73\u7126\u9EDE", unit: "%", value: cur.fx ?? 50, min: 0, max: 100, step: 5, onChange: (v) => setEdit(element, { fx: v }, 'fx') }), _jsx(NumberInput, { name: "coverEdit.fy", label: "\u88C1\u5207\u5782\u76F4\u7126\u9EDE", unit: "%", value: cur.fy ?? 50, min: 0, max: 100, step: 5, onChange: (v) => setEdit(element, { fy: v }, 'fy') }), _jsxs("label", { className: "field", children: [_jsx("span", { className: "field-label", children: "\u5716\u5C64" }), _jsxs("select", { className: "input", name: "coverEdit.z", value: cur.z ?? '', onChange: (e) => setEdit(element, { z: (e.target.value || undefined) }, 'z'), children: [_jsx("option", { value: "", children: "\u6BCD\u7248\u9806\u5E8F" }), _jsx("option", { value: "top", children: "\u79FB\u5230\u6700\u4E0A\u5C64" }), _jsx("option", { value: "bottom", children: "\u79FB\u5230\u6700\u5E95\u5C64" })] })] }), _jsxs("label", { className: "field", children: [_jsx("span", { className: "field-label", children: "\u66FF\u63DB\u5716\u7247" }), _jsxs("span", { className: "pro-color", children: [_jsx("input", { type: "file", name: "coverEdit.src", accept: "image/png,image/jpeg,image/webp,image/gif", "aria-label": "\u9078\u64C7\u66FF\u63DB\u5716\u7247", onChange: async (e) => {
                                                            const f = e.target.files?.[0];
                                                            e.target.value = '';
                                                            if (!f)
                                                                return;
                                                            try {
                                                                setImgErr('');
                                                                setEdit(element, { src: await readImage(f), met: undefined }, 'src');
                                                            }
                                                            catch {
                                                                setImgErr('這個檔案無法讀取成圖片。');
                                                            }
                                                        } }), (cur.src || cur.met) && _jsx("button", { type: "button", className: "btn btn-quiet btn-sm", onClick: () => setEdit(element, { src: undefined, met: undefined }, 'src'), children: "\u7528\u6BCD\u7248\u5716\u7247" })] })] })] }))] }), pic && (_jsxs("div", { className: "pro-library", children: [_jsx("p", { className: "field-label", id: "pro-library-label", children: "\u5F9E\u9928\u85CF\u5716\u5EAB\u63DB\u756B\uFF08\u516C\u6709\u9818\u57DF\uFF0C\u53EF\u76F4\u63A5\u5370\u5237\u4F7F\u7528\uFF09" }), _jsx("div", { className: "pro-library-grid", role: "group", "aria-labelledby": "pro-library-label", children: ARTWORKS.map((a) => (_jsx("button", { type: "button", className: "pro-library-item", "aria-pressed": cur.met === a.objectId, title: `${a.title}${a.artist ? '／' + a.artist : ''}（${a.date}）`, onClick: () => setEdit(element, { met: a.objectId, src: undefined }, 'src'), children: _jsx("img", { src: thumbUrl(artImg(a.objectId).url), alt: a.title, loading: "lazy" }) }, a.objectId))) })] })), imgErr && _jsx("p", { className: "note", role: "alert", children: imgErr }), pic && cur.met && !cur.src && (() => {
                        const a = ARTWORKS.find((x) => x.objectId === cur.met);
                        return a ? _jsxs("p", { className: "note", children: ["\u63DB\u6210\u9928\u85CF\u4F5C\u54C1\u300C", a.title, "\u300D", a.artist ? `（${a.artist}）` : '', "\uFF0C\u5927\u90FD\u6703\u535A\u7269\u9928 CC0\u3002"] }) : null;
                    })(), pic && cur.src && _jsxs("p", { className: "note", children: ["\u66FF\u63DB\u70BA\u300C", cur.src.name ?? '自選圖片', "\u300D\uFF08", cur.src.w, "\u00D7", cur.src.h, " px\uFF09\u3002\u8ACB\u78BA\u8A8D\u5716\u7247\u6388\u6B0A\uFF0C\u4E26\u5728\u5370\u524D\u6AA2\u67E5\u770B\u89E3\u6790\u5EA6\u3002"] }), _jsxs("div", { className: "pro-actions", children: [!art && !shape && curEl?.field && (_jsx("button", { type: "button", className: "btn btn-quiet btn-sm", onClick: () => dispatchEvent(new CustomEvent('cover:pick-field', { detail: curEl.field })), children: "\u7DE8\u8F2F\u6587\u5B57\u5167\u5BB9" })), _jsx("button", { type: "button", className: "btn btn-quiet btn-sm", disabled: !edits[element], onClick: () => setEdit(element, null, 'reset'), children: "\u9084\u539F\u9019\u500B\u5143\u7D20" }), _jsx("button", { type: "button", className: "btn btn-quiet btn-sm", onClick: () => setElement(null), children: "\u53D6\u6D88\u9078\u53D6" })] })] })), count > 0 && (_jsxs("button", { type: "button", className: "btn btn-outline btn-sm", onClick: () => edit(`coverEdits.${id}.resetAll`, (p) => { if (p.style.coverEdits)
                    delete p.style.coverEdits[id]; if (p.style.coverEdits && !Object.keys(p.style.coverEdits).length)
                    delete p.style.coverEdits; }), children: ["\u9084\u539F\u5168\u90E8 ", count, " \u9805\u8ABF\u6574"] })), _jsx("p", { className: "note", children: "\u8ABF\u6574\u4F9D\u6BCD\u7248\u5206\u958B\u4FDD\u5B58\uFF0C\u63DB\u5230\u5225\u7684\u6BCD\u7248\u518D\u63DB\u56DE\u4F86\u4ECD\u5728\u3002\u8ABF\u6574\u5F8C\u8ACB\u770B\u5370\u524D\u6AA2\u67E5\u7684\u5B89\u5168\u5340\u7D50\u679C\u3002" }), project.style.template !== 'classic' && _jsx(CustomMasters, { project: project })] }));
}
/** 另存自訂母版、套用與刪除。 */
function CustomMasters({ project }) {
    const edit = useEditor((s) => s.edit);
    const { list, add, remove } = useCustomMasters();
    const [name, setName] = useState('');
    const [msg, setMsg] = useState('');
    const id = project.style.template;
    const base = coverTemplateDef(id);
    const saveAs = () => {
        const n = name.trim() || `${base.name}（自訂）`;
        const c = add({ name: n, base: id, palette: { ...project.style.palette }, edits: project.style.coverEdits?.[id] ?? {}, noArt: !!project.style.coverNoArt });
        setMsg(c ? `已存成「${c.name}」。` : '這款母版不能另存。');
        setName('');
    };
    return (_jsxs("div", { className: "pro-custom", children: [_jsx("p", { className: "pro-inspector-title", children: "\u81EA\u8A02\u6BCD\u7248" }), _jsx("p", { className: "note", children: "\u628A\u76EE\u524D\u6BCD\u7248\u9023\u540C\u914D\u8272\u3001\u9010\u5143\u7D20\u8ABF\u6574\u8207\u5716\u50CF\u5C64\u958B\u95DC\u5B58\u6210\u81EA\u5DF1\u7684\u7248\u672C\uFF0C\u5176\u4ED6\u66F8\u4E00\u9375\u5957\u7528\u3002\u5B58\u5728\u9019\u53F0\u96FB\u8166\u7684\u700F\u89BD\u5668\uFF0C\u540D\u7A31\u76F8\u540C\u6703\u8986\u84CB\u3002" }), _jsxs("div", { className: "snapshot-new", children: [_jsx("label", { className: "visually-hidden", htmlFor: "custom-master-name", children: "\u81EA\u8A02\u6BCD\u7248\u540D\u7A31" }), _jsx("input", { id: "custom-master-name", className: "input", placeholder: `${base.name}（自訂）`, value: name, onChange: (e) => setName(e.target.value) }), _jsx("button", { type: "button", className: "btn btn-outline btn-sm", onClick: saveAs, children: "\u53E6\u5B58\u81EA\u8A02\u6BCD\u7248" })] }), msg && _jsx("p", { className: "note", role: "status", children: msg }), list.length > 0 && (_jsx("ul", { className: "series-list", children: list.map((c) => (_jsxs("li", { children: [_jsxs("span", { children: [c.name, _jsxs("span", { className: "muted", children: ["\u30FB", coverTemplateDef(c.base).name, Object.keys(c.edits).length ? `・${Object.keys(c.edits).length} 項調整` : ''] })] }), _jsxs("span", { children: [_jsx("button", { type: "button", className: "btn btn-quiet btn-sm", onClick: () => edit('style.customMaster', (p) => {
                                        p.style.template = c.base;
                                        p.style.palette = { ...c.palette };
                                        const all = (p.style.coverEdits ??= {});
                                        if (Object.keys(c.edits).length)
                                            all[c.base] = structuredClone(c.edits);
                                        else
                                            delete all[c.base];
                                        if (!Object.keys(all).length)
                                            delete p.style.coverEdits;
                                        if (c.noArt)
                                            p.style.coverNoArt = true;
                                        else
                                            delete p.style.coverNoArt;
                                    }), children: "\u5957\u7528" }), _jsx("button", { type: "button", className: "btn btn-quiet btn-sm", "aria-label": `刪除${c.name}`, onClick: () => remove(c.id), children: "\u522A\u9664" })] })] }, c.id))) }))] }));
}
