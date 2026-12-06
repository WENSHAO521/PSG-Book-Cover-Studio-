import { jsx as _jsx, jsxs as _jsxs } from "react/jsx-runtime";
import { useState } from 'react';
import { COVER_SLOTS, resolveType, TYPE_FIELDS } from '../cover/engine/coverType';
import { fitsLanguage, libIdOf, TITLE_FONTS, typeFontOfLib } from '../cover/engine/titleFonts';
import { FONT_USES, isCustomFontId } from '../core/fontLibrary';
import { customFontMeta } from '../core/customFonts';
import { missingCustomFonts } from '../core/fontChecks';
import { SlotFontField } from './FontLibrary';
import { BOOK_LANGUAGES, bookLanguage } from '../interior/language';
import { masterById } from '../cover/masters/registry';
import { useEditor } from './store';
const BASE = ['serif', 'sans', 'kai'];
const SPECIAL = TITLE_FONTS.filter((f) => !BASE.includes(f.key));
const langName = (l) => BOOK_LANGUAGES.find((x) => x.id === l)?.name ?? l;
/** 特色字體依語言分組；本書語言排最前 */
const LANG_GROUPS = [
    { title: '中文', langs: ['zh-Hant', 'zh-Hans'] },
    { title: '日文', langs: ['ja'] },
    { title: '韓文', langs: ['ko'] },
    { title: '西文（英、德、法）', langs: ['en', 'de', 'fr'] },
];
const GROUPS = [...new Set(TYPE_FIELDS.map((f) => f.group))];
/** 一個數值滑桿（拖動時即時預覽，放開才寫入一筆可復原的修改）。 */
function Slider({ id, label, value, min, max, step, unit, changed, onChange }) {
    const [draft, setDraft] = useState(null);
    const v = draft ?? value;
    const commit = () => {
        if (draft !== null && draft !== value)
            onChange(draft);
        setDraft(null);
    };
    const digits = step < 0.1 ? 2 : step < 1 ? 1 : 0;
    return (_jsxs("div", { className: "field", children: [_jsxs("label", { className: "field-label", htmlFor: id, children: [label, changed && _jsx("span", { className: "ty-dot", title: "\u5DF2\u8ABF\u6574", "aria-label": "\u5DF2\u8ABF\u6574", children: " \u25CF" })] }), _jsxs("div", { className: "range-row", children: [_jsx("input", { id: id, name: id, type: "range", className: "range", min: min, max: max, step: step, value: v, onChange: (e) => setDraft(e.target.valueAsNumber), onPointerUp: commit, onKeyUp: commit, onBlur: commit }), _jsxs("output", { className: "num", htmlFor: id, children: [v.toFixed(digits), unit && ' ' + unit] })] })] }));
}
/**
 * 字體與間距：封面樣式表的書稿覆寫（style.coverType）。整本書的封面、書脊、封底、勒口一起套用，換母版保留。
 * 只對統一骨架的母版生效。
 */
export function CoverTypePanel({ project }) {
    const edit = useEditor((s) => s.edit);
    const def = masterById(project.style.template === 'classic' ? 'pcm-wenheng' : project.style.template);
    if (!def?.unified)
        return null;
    const own = project.style.coverType ?? {};
    const ty = resolveType(def.type, own);
    const set = (k, v) => edit(`style.coverType.${k}`, (p) => {
        const cur = { ...(p.style.coverType ?? {}) };
        const base = resolveType(def.type)[k];
        if (v === base)
            delete cur[k];
        else
            cur[k] = v;
        if (Object.keys(cur).length)
            p.style.coverType = cur;
        else
            delete p.style.coverType;
    });
    const n = Object.keys(own).length;
    // 各元素字體：自訂字體同時記下名稱，換電腦開啟時才知道缺哪一款
    const setSlot = (slot, v) => edit(`style.coverType.fonts.${slot}`, (p) => {
        const cur = { ...(p.style.coverType ?? {}) };
        const fonts = { ...(cur.fonts ?? {}) };
        if (slot === 'title' && v && !v.weight && !v.axes && typeFontOfLib(v.font)) {
            // 書名選的是書名字體目錄裡有的字：照舊存 titleFont（母版的字重吸附、側欄字族規則都沿用）
            cur.titleFont = typeFontOfLib(v.font);
            delete fonts.title;
        }
        else if (v)
            fonts[slot] = v;
        else {
            delete fonts[slot];
            // 清除書名字體：連同書名字體鍵的覆寫一起拿掉，回到母版的書名字體
            if (slot === 'title')
                delete cur.titleFont;
        }
        if (Object.keys(fonts).length)
            cur.fonts = fonts;
        else
            delete cur.fonts;
        if (Object.keys(cur).length)
            p.style.coverType = cur;
        else
            delete p.style.coverType;
        if (v && isCustomFontId(v.font)) {
            const m = customFontMeta(v.font);
            if (m)
                p.style.fontRefs = { ...p.style.fontRefs, [v.font]: { name: m.name, family: m.family, ...(m.version ? { version: m.version } : {}) } };
        }
    });
    const titleSlot = ty.fonts?.title ?? (libIdOf(ty.titleFont) ? { font: libIdOf(ty.titleFont) } : undefined);
    const sample = (project.content.titleLine1 + project.content.titleLine2).trim() || '書名預覽';
    const missing = missingCustomFonts(project);
    const lang = project.interior ? bookLanguage(project.interior.layout) : 'zh-Hant';
    const groups = LANG_GROUPS.map((g) => ({ title: g.title, mine: g.langs.includes(lang), fonts: SPECIAL.filter((f) => g.langs.some((l) => fitsLanguage(f.key, l))) }))
        .sort((a, b) => Number(b.mine) - Number(a.mine));
    // 中文組只列本書文字（繁或簡）用得上的字體；本書不是中文時列全部中文字體
    const zh = groups.find((g) => g.title === '中文');
    if (lang === 'zh-Hant' || lang === 'zh-Hans')
        zh.fonts = zh.fonts.filter((f) => fitsLanguage(f.key, lang));
    return (_jsxs("fieldset", { className: "group cover-type", children: [_jsx("legend", { className: "group-title", children: "\u5B57\u9AD4\u8207\u9593\u8DDD" }), _jsx("p", { className: "note", children: "\u6539\u4E00\u6B21\uFF0C\u6574\u672C\u66F8\u7684\u5C01\u9762\u3001\u66F8\u810A\u3001\u5C01\u5E95\u8207\u52D2\u53E3\u4E00\u8D77\u5957\u7528\uFF1B\u63DB\u6BCD\u7248\u4E5F\u6703\u4FDD\u7559\u3002" }), _jsxs("div", { className: "field", children: [_jsx("span", { className: "field-label", children: "\u66F8\u540D\u5B57\u9AD4" }), _jsx("div", { className: "segmented", role: "radiogroup", "aria-label": "\u66F8\u540D\u5B57\u9AD4", children: BASE.map((f) => {
                            const d = TITLE_FONTS.find((x) => x.key === f);
                            return _jsx("button", { type: "button", role: "radio", "aria-checked": ty.titleFont === f, className: "segment", onClick: () => set('titleFont', f), children: d.label }, f);
                        }) }), _jsx("label", { className: "field-label", htmlFor: "ty.titleFontSpecial", children: "\u7279\u8272\u5B57\u9AD4" }), _jsxs("select", { id: "ty.titleFontSpecial", name: "ty.titleFontSpecial", className: "input", value: BASE.includes(ty.titleFont) ? '' : ty.titleFont, onChange: (e) => set('titleFont', (e.target.value || 'serif')), children: [_jsx("option", { value: "", children: "\uFF08\u4E0D\u7528\uFF0C\u8DDF\u8457\u4E0A\u9762\u7684\u5B8B\u3001\u9ED1\u3001\u6977\uFF09" }), groups.map((g) => (_jsx("optgroup", { label: g.mine ? `${g.title}・本書語言` : g.title, children: g.fonts.map((f) => _jsxs("option", { value: f.key, children: [f.label, f.native && f.native !== f.label ? `（${f.native}）` : '', "\uFF5C", f.note] }, f.key)) }, g.title)))] }), _jsxs("p", { className: "field-hint", children: ["\u5B8B\u3001\u9ED1\u3001\u6977\u8DDF\u8457\u6B63\u6587\u300C\u7248\u5F0F\u300D\u7684\u66F8\u7C4D\u8A9E\u8A00\uFF08\u76EE\u524D\uFF1A", langName(lang), "\uFF09\u81EA\u52D5\u63DB\u5B57\u65CF\u3002\u7279\u8272\u5B57\u9AD4\u90FD\u662F SIL OFL \u958B\u6E90\u5B57\u578B\uFF0C\u53EF\u5546\u7528\u3001\u53EF\u5167\u5D4C PDF\uFF1B\u9078\u4E86\u5225\u7684\u8A9E\u8A00\u7684\u5B57\u9AD4\uFF0C\u7F3A\u5B57\u6703\u9000\u56DE\u672C\u66F8\u8A9E\u8A00\u7684\u5B8B\u9AD4\u6216\u9ED1\u9AD4\u3002"] })] }), _jsxs("details", { className: "ty-group", open: !!ty.fonts || missing.length > 0, children: [_jsx("summary", { children: "\u5404\u5143\u7D20\u5B57\u9AD4\uFF08\u5B57\u9AD4\u5EAB\uFF09" }), _jsx("p", { className: "field-hint", children: "\u6BCF\u500B\u5143\u7D20\u53EF\u4EE5\u5404\u81EA\u9078\u5B57\u9AD4\u5EAB\u6216\u81EA\u8A02\u5B57\u9AD4\uFF0C\u4E26\u9078\u5BE6\u969B\u5B57\u91CD\uFF08\u4E0D\u5047\u52A0\u7C97\uFF09\uFF1B\u4E0D\u9078\u5C31\u7167\u6BCD\u7248\u3002\u63DB\u6BCD\u7248\u4E5F\u4FDD\u7559\u3002" }), missing.length > 0 && _jsxs("p", { className: "dialog-alert", role: "alert", children: ["\u7F3A\u5C11\u81EA\u8A02\u5B57\u9AD4\uFF1A", missing.map((m) => m.name).join('、'), "\u3002\u6210\u54C1\u6703\u6539\u7528\u5F8C\u5099\u5B57\u9AD4\uFF0C\u8ACB\u91CD\u65B0\u532F\u5165\u6216\u66FF\u63DB\u3002"] }), COVER_SLOTS.map((slot) => (_jsx(SlotFontField, { label: FONT_USES.find((u) => u.id === slot).name, use: slot, value: slot === 'title' ? titleSlot : ty.fonts?.[slot], sample: sample, missingName: project.style.fontRefs?.[(slot === 'title' ? titleSlot : ty.fonts?.[slot])?.font ?? '']?.name, onChange: (v) => setSlot(slot, v) }, slot)))] }), _jsxs("label", { className: "toggle toggle-field", children: [_jsx("input", { type: "checkbox", name: "ty.titleAccent2", checked: ty.titleAccent2, onChange: (e) => set('titleAccent2', e.target.checked) }), _jsx("span", { children: "\u66F8\u540D\u7B2C\u4E8C\u884C\u7528\u5F37\u8ABF\u8272" })] }), _jsxs("label", { className: "toggle toggle-field", children: [_jsx("input", { type: "checkbox", name: "ty.pinyinUpper", checked: ty.pinyinUpper, onChange: (e) => set('pinyinUpper', e.target.checked) }), _jsx("span", { children: "\u62FC\u97F3\u5168\u90E8\u5927\u5BEB" })] }), GROUPS.map((g) => (_jsxs("details", { className: "ty-group", open: g === '書名' || g === '封面間距', children: [_jsx("summary", { children: g }), TYPE_FIELDS.filter((f) => f.group === g).map((f) => (_jsx(Slider, { id: `ty.${f.key}`, label: f.label, value: ty[f.key], min: f.min, max: f.max, step: f.step, unit: f.unit, changed: own[f.key] !== undefined, onChange: (v) => set(f.key, v) }, f.key)))] }, g))), _jsx("button", { type: "button", className: "btn btn-outline", disabled: !n, onClick: () => edit('style.coverType.reset', (p) => { delete p.style.coverType; }), children: n ? `還原母版預設（已調整 ${n} 項）` : '目前為母版預設' })] }));
}
