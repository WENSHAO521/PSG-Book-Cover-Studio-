import { jsx as _jsx, jsxs as _jsxs, Fragment as _Fragment } from "react/jsx-runtime";
import { useEffect, useState } from 'react';
import { autoSpineValue, flaps, geometry, PAPERS, SPINE_RANGE, suggestedSpine } from '../core/geometry';
import { remapChapterVolumes } from '../core/interior';
import { applySeries, seriesSeed } from '../core/series';
import { deleteSeries, listSeries, saveSeries } from '../core/storage';
import { validateIsbn } from '../core/isbn';
import { matchTrim, QUICK_TRIMS, TRIM_GROUPS, trimById } from '../core/trimSizes';
import { bookLang, bookOf, createVolume, creditLang, fullTitle, uid, volumeName, WATERMARKS, WM_POSITIONS, WM_SIZE, WM_STRENGTH } from '../core/project';
import { VOLUME_MARKS } from '../template/templates';
import { coverTemplateDef, coverTemplateLabel, isEngineTemplate } from '../template/coverTemplates';
import { CoverMasterPicker } from './CoverStyleCenter';
import { CoverProEditor } from './CoverProEditor';
import { CoverTypePanel } from './CoverTypePanel';
import { HardcoverGroup } from './HardcoverGroup';
import { FinishGroup } from './FinishGroup';
import { interiorPairings } from '../template/coverPairing';
import { ColophonSummary, CurrencyInput } from './ColophonStudio';
import { ContributorsPanel } from './ContributorsPanel';
import { creditLines } from '../core/contributors';
import { CoverArtGroups, QrGroup, SpineArtGroup } from './SectionsExtra';
import { VolumeMarkPicker } from './Thumbs';
import { ColorInput, Field, Icon, ListInput, move, NumberInput, RangeInput, RowActions, TextArea, TextInput } from './fields';
import { projectRoute, routeHref } from './route';
import { useEditor } from './store';
export const SECTION_LABEL = {
    cover: '封面',
    spine: '書脊',
    back: '封底',
    flaps: '勒口',
    volumes: '分冊',
    spec: '開本',
    style: '樣式',
    colophon: '版權頁',
    book: '書目',
};
/** 畫布上被點選的元素屬於哪一個編輯分頁。 */
export function sectionOf(field, hasBackFlap = false) {
    if (field.startsWith('panel:')) {
        const k = field.slice(6);
        return k === 'front' ? 'cover' : k === 'spine' ? 'spine' : k === 'back' ? 'back' : 'flaps';
    }
    if (['spineTitle'].includes(field))
        return 'spine';
    // 書名與作者只在「書目」編輯
    if (['titleLine1', 'titleConnector', 'titleLine2', 'pinyin', 'subtitle', 'authors', 'byline2', 'title'].includes(field))
        return 'book';
    if (['headings.abstract', 'abstract', 'keywords', 'meta', 'price', 'isbn'].includes(field))
        return 'back';
    if (field.startsWith('headings.') || ['publisherIntro', 'publisherUrl', 'publisher', 'intro', 'values', 'readers'].includes(field))
        return 'flaps';
    if (field === 'volumeLabel' || field.startsWith('volumes') || field.startsWith('spineArt') || field === 'bookshelf')
        return 'volumes';
    if (field.startsWith('colophon'))
        return 'colophon';
    // 有後勒口時 QR Code 印在出版機構下方，設定也放在「勒口」分頁
    if (field === 'qr' || field.startsWith('qr.'))
        return hasBackFlap ? 'flaps' : 'back';
    if (field.startsWith('art.') || field === 'style.finishes')
        return 'style';
    if (['trimWidth', 'trimHeight', 'spine', 'frontFlap', 'backFlap', 'bleed', 'binding', 'pages', 'paper', 'paperThickness', 'bindingAllowance', 'autoSpine'].includes(field))
        return 'spec';
    if (['palette', 'watermarkStyle', 'template', 'logoTone', 'script', 'qjywMark'].includes(field) || field.startsWith('wm.'))
        return 'style';
    return 'cover';
}
function useContent() {
    const edit = useEditor((s) => s.edit);
    return (key, value) => edit(`content.${key}`, (p) => { p.content[key] = value; });
}
/** 修改目前分冊的資料（書號、定價、開本、名稱）。 */
function useVolumeEdit(index) {
    const edit = useEditor((s) => s.edit);
    return (key, recipe) => edit(`volume.${index}.${key}`, (p) => { const v = p.volumes[index]; if (v)
        recipe(v, p); });
}
export function SectionPanel({ project, book, section }) {
    switch (section) {
        case 'cover': return _jsx(CoverSection, { c: project.content, book: book, projectId: project.id });
        case 'spine': return _jsx(SpineSection, { c: project.content });
        case 'back': return _jsx(BackSection, { project: project, book: book });
        case 'flaps': return _jsx(FlapsSection, { project: project, book: book });
        case 'volumes': return _jsx(VolumesSection, { project: project, book: book });
        case 'spec': return _jsx(SpecSection, { project: project, book: book });
        case 'style': return _jsx(StyleSection, { project: project, book: book });
        case 'colophon': return _jsx(ColophonSummary, { project: project, volume: book.volumeIndex });
        case 'book': return _jsx(BiblioSection, { project: project, book: book });
    }
}
export function Group({ title, children }) {
    return (_jsxs("fieldset", { className: "group", children: [_jsx("legend", { className: "group-title", children: title }), children] }));
}
function WatermarkToggle({ on }) {
    const edit = useEditor((s) => s.edit);
    return (_jsxs("label", { className: "toggle toggle-field", children: [_jsx("input", { type: "checkbox", name: "wm.show", checked: on, onChange: (e) => edit('style.wm.show', (p) => { p.style.wm.show = e.target.checked; }) }), _jsx("span", { children: "\u5728\u5C01\u9762\u986F\u793A\u66F8\u6CD5\u6C34\u5370" })] }));
}
function TitleGroups({ c, project }) {
    const set = useContent();
    return (_jsxs(_Fragment, { children: [_jsxs(Group, { title: "\u66F8\u540D", children: [_jsx(TextInput, { name: "titleLine1", label: "\u7B2C\u4E00\u884C", value: c.titleLine1, onChange: (v) => set('titleLine1', v) }), _jsxs("div", { className: "field-pair", children: [_jsx(TextInput, { name: "titleConnector", label: "\u5713\u5708\u5B57", value: c.titleConnector, onChange: (v) => set('titleConnector', v.slice(0, 2)), hint: "\u7559\u7A7A\u4E0D\u986F\u793A" }), _jsx(TextInput, { name: "titleLine2", label: "\u7B2C\u4E8C\u884C", value: c.titleLine2, onChange: (v) => set('titleLine2', v) })] }), _jsx(TextArea, { name: "pinyin", label: "\u62FC\u97F3", value: c.pinyin, rows: 2, onChange: (v) => set('pinyin', v), hint: "\u63DB\u884C\u5373\u5728\u5C01\u9762\u63DB\u884C" }), _jsx(TextArea, { name: "subtitle", label: "\u526F\u66F8\u540D", value: c.subtitle, rows: 2, onChange: (v) => set('subtitle', v) })] }), _jsx(Group, { title: "\u4F5C\u8005\u8207\u8CA2\u737B\u8005", children: _jsx(ContributorsPanel, { project: project }) })] }));
}
/** 書名、作者只在出版資訊的「書目」編輯（封面、書脊、扉頁、版權頁都讀那一份）；這裡只列出來，附上編輯入口。 */
function TitleSummary({ c, book, projectId }) {
    const title = [c.titleLine1, c.titleConnector, c.titleLine2].filter(Boolean).join(' ');
    const lines = creditLines(c.contributors, { placement: 'cover', lang: creditLang(c, bookLang(book), 'cover'), volumeId: book.volumeId, settings: c.credits });
    return (_jsxs(Group, { title: "\u66F8\u540D\u8207\u4F5C\u8005", children: [_jsxs("dl", { className: "readout title-summary", children: [_jsx("dt", { children: "\u66F8\u540D" }), _jsx("dd", { children: title || _jsx("span", { className: "muted", children: "\u672A\u586B" }) }), c.subtitle && _jsxs(_Fragment, { children: [_jsx("dt", { children: "\u526F\u66F8\u540D" }), _jsx("dd", { children: c.subtitle })] }), _jsx("dt", { children: "\u4F5C\u8005" }), _jsx("dd", { children: lines.length ? lines.map((l, i) => _jsx("div", { dir: l.dir, children: l.text }, i)) : _jsx("span", { className: "muted", children: "\u672A\u586B" }) })] }), _jsx("a", { className: "btn btn-outline btn-sm", href: routeHref(projectRoute(projectId, 'info', 'book')), children: "\u5728\u300C\u66F8\u76EE\u300D\u7DE8\u8F2F\u66F8\u540D\u3001\u62FC\u97F3\u8207\u4F5C\u8005" }), _jsx("p", { className: "field-hint", children: "\u9EDE\u5C01\u9762\u4E0A\u7684\u66F8\u540D\u6216\u4F5C\u8005\u4E5F\u6703\u76F4\u63A5\u8DF3\u5230\u300C\u66F8\u76EE\u300D\u3002" })] }));
}
function CoverSection({ c, book, projectId }) {
    const set = useContent();
    return (_jsxs(_Fragment, { children: [_jsx(TitleSummary, { c: c, book: book, projectId: projectId }), _jsxs(Group, { title: "\u6C34\u5370", children: [_jsx(WatermarkToggle, { on: book.style.wm.show }), book.style.wm.show && (_jsx(TextInput, { name: "watermark", label: "\u6C34\u5370\u6587\u5B57", value: c.watermark, onChange: (v) => set('watermark', v), hint: "\u5B57\u9AD4\u3001\u4F4D\u7F6E\u3001\u6FC3\u6DE1\u8207\u5927\u5C0F\u5728\u300C\u6A23\u5F0F\u300D\u5206\u9801\u8ABF\u6574" }))] })] }));
}
function SpineSection({ c }) {
    const set = useContent();
    return (_jsxs(Group, { title: "\u66F8\u810A\u6587\u5B57", children: [_jsx(TextInput, { name: "spineTitle", label: "\u66F8\u810A\u66F8\u540D", value: c.spineTitle, placeholder: fullTitle(c), onChange: (v) => set('spineTitle', v), hint: "\u7559\u7A7A\u5247\u4F7F\u7528\u5B8C\u6574\u66F8\u540D" }), _jsx("p", { className: "note", children: "\u66F8\u810A\u4F5C\u8005\u53D6\u81EA\u5C01\u9762\u4F5C\u8005\uFF0C\u6BCF\u4E09\u4F4D\u4E00\u884C\uFF1B\u51FA\u7248\u793E\u6A19\u8A8C\u8207\u793E\u540D\u56FA\u5B9A\u5728\u66F8\u810A\u4E0B\u65B9\u3002" })] }));
}
function BackSection({ project, book }) {
    const c = project.content;
    const set = useContent();
    return (_jsxs(_Fragment, { children: [_jsxs(Group, { title: "\u5167\u5BB9\u63D0\u8981", children: [_jsx(Heading, { k: "abstract", c: c }), _jsx(ListInput, { name: "abstract", label: "\u6BB5\u843D", items: c.abstract, rows: 5, addLabel: "\u65B0\u589E\u6BB5\u843D", onChange: (v) => set('abstract', v) }), _jsx(ListInput, { name: "keywords", label: "\u95DC\u9375\u8A5E", items: c.keywords, single: true, addLabel: "\u65B0\u589E\u95DC\u9375\u8A5E", onChange: (v) => set('keywords', v) })] }), _jsx(IsbnGroup, { project: project, book: book }), _jsx(Group, { title: "\u51FA\u7248\u8CC7\u8A0A", children: _jsx(ListInput, { name: "meta", label: "\u51FA\u7248\u8CC7\u8A0A", items: c.meta, single: true, addLabel: "\u65B0\u589E\u4E00\u884C", onChange: (v) => set('meta', v), hint: "\u51FA\u7248\u767C\u884C\u3001\u88DD\u5E40\u8A2D\u8A08\u3001\u4E0A\u67B6\u5EFA\u8B70\u7B49" }) }), flaps(book.spec).back > 0 ? (_jsxs("p", { className: "note", children: ["QR Code \u5370\u5728\u5F8C\u52D2\u53E3\u300C", c.headings.publisher, "\u300D\u4E0B\u65B9\uFF0C\u5728\u300C\u52D2\u53E3\u300D\u5206\u9801\u8A2D\u5B9A\u3002"] })) : (_jsx(QrGroup, { qr: c.qr, onFlap: false }))] }));
}
/** 本冊書號與定價：封底與出版資訊共用同一組欄位。 */
function IsbnGroup({ project, book }) {
    const editVol = useVolumeEdit(book.volumeIndex);
    const isbn = validateIsbn(book.isbn);
    const multi = project.volumes.length > 1;
    const vol = multi ? `（${volumeName(project, book.volumeIndex)}）` : '';
    const isbnError = isbn.status === 'format' ? 'ISBN-13 應為 978 或 979 開頭的 13 位數字' : isbn.status === 'checksum' ? `校驗位應為 ${isbn.expected}` : null;
    return (_jsxs(Group, { title: `書號與定價${vol}`, children: [_jsx(TextInput, { name: "isbn", label: "ISBN", mono: true, value: book.isbn, error: isbnError, onChange: (v) => editVol('isbn', (x) => { x.isbn = v; }), hint: isbn.status === 'valid' ? '校驗通過，可產生 EAN-13 條碼。正式編配請核對書號紀錄。' : multi ? '每一冊各有書號，切換分冊後分別填寫' : '可含連字號' }), _jsx(TextInput, { name: "price", label: "\u5B9A\u50F9", value: project.volumes[book.volumeIndex].price, onChange: (v) => editVol('price', (x) => { x.price = v; }), placeholder: "HKD 128.00" }), _jsx(CurrencyInput, { name: "currency", price: project.volumes[book.volumeIndex].price, value: project.volumes[book.volumeIndex].currency, onChange: (v) => editVol('currency', (x) => { x.currency = v; }) }), multi && (_jsxs("p", { className: "note", children: ["\u5168\u5957\u66F8\u865F\u8207\u5168\u5957\u5B9A\u50F9\u5728", _jsx("a", { href: `#/p/${encodeURIComponent(project.id)}/info/set`, children: "\u51FA\u7248\u8CC7\u8A0A\u7684\u300C\u5168\u5957\u66F8\u865F\u8207\u5B9A\u50F9\u300D" }), "\u586B\u5BEB\uFF0C\u4E5F\u53EF\u4EE5\u5728\u90A3\u88E1\u4E00\u6B21\u6539\u5B8C\u5404\u518A\u7684\u66F8\u865F\u8207\u5B9A\u50F9\u3002"] }))] }));
}
/**
 * 出版資訊的「書目」：書名、作者、本冊書號與定價、出版資訊。
 * 封面、書脊、封底、勒口、扉頁與版權頁都讀這一份資料；封面設計裡的同名欄位是同一份資料的快捷入口。
 */
function BiblioSection({ project, book }) {
    const c = project.content;
    const set = useContent();
    return (_jsxs(_Fragment, { children: [_jsx("p", { className: "note", children: "\u9019\u88E1\u662F\u6B63\u5F0F\u66F8\u76EE\u8CC7\u6599\u3002\u5C01\u9762\u3001\u66F8\u810A\u3001\u5C01\u5E95\u3001\u52D2\u53E3\u3001\u6249\u9801\u8207\u7248\u6B0A\u9801\u90FD\u5F9E\u9019\u88E1\u8B80\u53D6\uFF0C\u6539\u4E00\u6B21\u5168\u90E8\u540C\u6B65\u3002" }), _jsx(TitleGroups, { c: c, project: project }), _jsx(IsbnGroup, { project: project, book: book }), _jsxs(Group, { title: "\u53E2\u66F8", children: [_jsxs("div", { className: "field-pair", children: [_jsx(TextInput, { name: "seriesName", label: "\u53E2\u66F8\u540D", value: c.seriesName ?? '', onChange: (v) => set('seriesName', v), hint: "\u9078\u586B\uFF0C\u4F8B\u5982\uFF1A\u7576\u4EE3\u4E2D\u570B\u7814\u7A76\u53E2\u66F8" }), _jsx(TextInput, { name: "seriesNo", label: "\u672C\u518A\u7DE8\u865F", value: c.seriesNo ?? '', onChange: (v) => set('seriesNo', v), hint: "\u4F8B\u5982\uFF1A3" })] }), _jsx("p", { className: "note", children: "\u586B\u4E86\u6703\u5370\u5728 B \u7CFB\u5217\u5C01\u9762\u7684\u8272\u584A\u4E0A\uFF0C\u4E26\u81EA\u52D5\u7528\u65BC\u6B63\u6587\u53E2\u66F8\u6249\u9801\u8207\u7248\u6B0A\u9801\u7DE8\u76EE\uFF1B\u8272\u584A\u984F\u8272\u8DDF\u8457\u6BCD\u7248\u914D\u8272" })] }), _jsx(Group, { title: "\u51FA\u7248\u793E", children: _jsx(TextInput, { name: "publisher", label: "\u51FA\u7248\u793E", value: c.publisherZh, onChange: (v) => set('publisherZh', v) }) }), _jsx(Group, { title: "\u51FA\u7248\u8CC7\u8A0A", children: _jsx(ListInput, { name: "meta", label: "\u5C01\u5E95\u51FA\u7248\u8CC7\u8A0A", items: c.meta, single: true, addLabel: "\u65B0\u589E\u4E00\u884C", onChange: (v) => set('meta', v), hint: "\u51FA\u7248\u767C\u884C\u3001\u88DD\u5E40\u8A2D\u8A08\u3001\u4E0A\u67B6\u5EFA\u8B70\u7B49" }) })] }));
}
function Heading({ k, c }) {
    const edit = useEditor((s) => s.edit);
    return (_jsx(TextInput, { name: `headings.${k}`, label: "\u6B04\u76EE\u6A19\u984C", value: c.headings[k], onChange: (v) => edit(`content.headings.${k}`, (p) => { p.content.headings[k] = v; }) }));
}
function FlapsSection({ project, book }) {
    const c = project.content;
    const set = useContent();
    const edit = useEditor((s) => s.edit);
    const select = useEditor((s) => s.select);
    if (book.spec.binding === 'paperback') {
        return _jsx("p", { className: "note", children: "\u76EE\u524D\u70BA\u7121\u52D2\u53E3\u5E73\u88DD\u3002\u5230\u51FA\u7248\u8CC7\u8A0A\u7684\u300C\u958B\u672C\u8207\u88DD\u5E40\u300D\u628A\u88DD\u5E40\u6539\u70BA\u5E36\u52D2\u53E3\uFF0C\u5373\u53EF\u7DE8\u8F2F\u52D2\u53E3\u5167\u5BB9\u3002" });
    }
    const setValues = (values) => edit('content.values', (p) => { p.content.values = values; });
    return (_jsxs(_Fragment, { children: [_jsxs(Group, { title: "\u524D\u52D2\u53E3", children: [_jsx(Heading, { k: "intro", c: c }), _jsx(ListInput, { name: "intro", label: "\u8457\u4F5C\u7C21\u4ECB", items: c.intro, rows: 4, addLabel: "\u65B0\u589E\u6BB5\u843D", onChange: (v) => set('intro', v) }), _jsx(Heading, { k: "values", c: c }), _jsx(Field, { name: "values", label: "\u7814\u7A76\u50F9\u503C", hint: "\u5C0F\u6A19\u984C\u52A0\u7C97\uFF0C\u63A5\u7E8C\u8AAA\u660E\u6587\u5B57", children: (id) => (_jsxs("div", { className: "list", id: id, role: "group", "aria-label": "\u7814\u7A76\u50F9\u503C", children: [c.values.map((v, i) => (_jsxs("div", { className: "list-row list-row-stack", children: [_jsxs("div", { className: "stack", children: [_jsx("input", { className: "input", name: `value-title-${i}`, "aria-label": `價值 ${i + 1} 小標題`, placeholder: "\u5C0F\u6A19\u984C", value: v.title, onFocus: () => select('values'), onChange: (e) => setValues(c.values.map((x) => (x.id === v.id ? { ...x, title: e.target.value } : x))) }), _jsx("textarea", { className: "input", name: `value-text-${i}`, "aria-label": `價值 ${i + 1} 說明`, rows: 2, value: v.text, onFocus: () => select('values'), onChange: (e) => setValues(c.values.map((x) => (x.id === v.id ? { ...x, text: e.target.value } : x))) })] }), _jsx(RowActions, { index: i, count: c.values.length, label: `價值 ${i + 1}`, onMove: (to) => setValues(move(c.values, i, to)), onRemove: () => setValues(c.values.filter((x) => x.id !== v.id)) })] }, v.id))), _jsxs("button", { type: "button", className: "btn btn-quiet", onClick: () => setValues([...c.values, { id: uid(), title: '', text: '' }]), children: [_jsx(Icon, { name: "plus" }), " \u65B0\u589E\u4E00\u9805"] })] })) }), _jsx(Heading, { k: "readers", c: c }), _jsx(TextArea, { name: "readers", label: "\u8B80\u8005\u5C0D\u8C61", value: c.readers, onChange: (v) => set('readers', v) })] }), _jsxs(Group, { title: "\u5F8C\u52D2\u53E3", children: [_jsx(Heading, { k: "authors", c: c }), _jsx("p", { className: "note", children: "\u4F5C\u8005\u7C21\u4ECB\u5728\u300C\u5C01\u9762\u300D\u5206\u9801\u7684\u4F5C\u8005\u6B04\u7DE8\u8F2F\u3002" }), _jsx(Heading, { k: "publisher", c: c }), _jsx(TextArea, { name: "publisherIntro", label: "\u51FA\u7248\u6A5F\u69CB\u7C21\u4ECB", rows: 5, value: c.publisherIntro, onChange: (v) => set('publisherIntro', v) }), _jsx(TextInput, { name: "publisherUrl", label: "\u7DB2\u5740", value: c.publisherUrl, onChange: (v) => set('publisherUrl', v) })] }), flaps(book.spec).back > 0 && _jsx(QrGroup, { qr: c.qr, onFlap: true }), _jsxs(Group, { title: "\u51FA\u7248\u793E\u6A19\u8A8C", children: [_jsx(TextInput, { name: "publisher", label: "\u4E2D\u6587\u793E\u540D", value: c.publisherZh, onChange: (v) => set('publisherZh', v), hint: "\u5B57\u8DDD\u81EA\u52D5\u6490\u6EFF\u6A19\u8A8C\u5BEC\u5EA6" }), _jsx(TextInput, { name: "publisherEn", label: "\u82F1\u6587\u793E\u540D", value: c.publisherEn, onChange: (v) => set('publisherEn', v) })] })] }));
}
/** 常用開本：一鍵帶入寬高（勒口、出血不變），之後只需核對書脊。 */
function TrimPresets({ W, H, onPick }) {
    const cur = matchTrim(W, H);
    const pick = (id) => {
        const t = trimById(id);
        if (t)
            onPick(t.W, t.H);
    };
    return (_jsxs(_Fragment, { children: [_jsx(Field, { name: "trimPreset", label: "\u5E38\u7528\u958B\u672C", hint: cur ? `目前：${cur.label} ${cur.W}×${cur.H} mm${cur.note ? '（' + cur.note + '）' : ''}` : '目前為自訂尺寸', children: (id) => (_jsx("div", { className: "segmented segmented-wrap trim-quick", id: id, role: "radiogroup", "aria-label": "\u5E38\u7528\u958B\u672C", children: QUICK_TRIMS.map((q) => {
                        const t = trimById(q);
                        return (_jsx("button", { type: "button", role: "radio", "aria-checked": cur?.W === t.W && cur?.H === t.H, className: "segment", onClick: () => pick(q), title: `${t.W}×${t.H} mm`, children: t.label }, q));
                    }) })) }), _jsx(Field, { name: "trimAll", label: "\u5168\u7403\u5E38\u7528\u5C3A\u5BF8", children: (id) => (_jsxs("select", { id: id, name: "trimAll", className: "input", value: cur?.id ?? '', onChange: (e) => pick(e.target.value), children: [_jsx("option", { value: "", disabled: true, children: cur ? '' : '自訂尺寸' }), TRIM_GROUPS.map((g) => (_jsx("optgroup", { label: g.label, children: g.sizes.map((t) => _jsx("option", { value: t.id, children: `${t.label}\u3000${t.W}×${t.H} mm${t.note ? '\u3000' + t.note : ''}` }, t.id)) }, g.id)))] })) })] }));
}
function SpecSection({ project, book }) {
    // 編輯的是書芯開本；精裝時封面排版另用書殼尺寸
    const spec = book.block;
    const editVol = useVolumeEdit(book.volumeIndex);
    const edit = useEditor((s) => s.edit);
    // 自動書脊打開時，頁數、紙厚或預留一改就重算書脊
    const setSpec = (k, v) => editVol(`spec.${k}`, (x) => {
        x.spec[k] = v;
        if (x.spec.autoSpine && k !== 'spine') {
            const auto = autoSpineValue(x.spec);
            if (auto !== null)
                x.spec.spine = auto;
        }
    });
    const paper = PAPERS.find((pp) => pp.thickness === spec.paperThickness);
    const g = geometry(book.spec, 'print');
    const suggested = suggestedSpine(spec);
    const suggestedOk = suggested !== null && suggested >= SPINE_RANGE.min && suggested <= SPINE_RANGE.max;
    const multi = project.volumes.length > 1;
    const shared = (x) => JSON.stringify({ ...x, spine: 0, pages: 0 });
    const same = project.volumes.every((v) => shared(v.spec) === shared(spec));
    return (_jsxs(_Fragment, { children: [multi && (_jsxs("div", { className: "callout", children: [_jsxs("p", { children: ["\u6B63\u5728\u7DE8\u8F2F", _jsx("b", { children: volumeName(project, book.volumeIndex) }), "\u7684\u958B\u672C\u3002\u5404\u518A\u7684\u66F8\u810A\u539A\u5EA6\u901A\u5E38\u4E0D\u540C\uFF0C\u5176\u4ED6\u5C3A\u5BF8\u591A\u534A\u4E00\u81F4\u3002"] }), _jsx("button", { type: "button", className: "btn btn-outline btn-sm", disabled: same, onClick: () => edit('spec.all', (p) => { p.volumes.forEach((v) => { v.spec = { ...spec, spine: v.spec.spine, pages: v.spec.pages }; }); }), children: same ? '各冊尺寸一致（書脊可各自不同）' : '尺寸套用到全部分冊（保留各冊書脊與頁數）' })] })), _jsxs(Group, { title: "\u6210\u54C1\u5C3A\u5BF8", children: [_jsx(TrimPresets, { W: spec.trimWidth, H: spec.trimHeight, onPick: (W, H) => editVol('spec.trim', (x) => {
                            x.spec.trimWidth = W;
                            x.spec.trimHeight = H;
                        }) }), _jsxs("div", { className: "field-pair", children: [_jsx(NumberInput, { name: "trimWidth", label: "\u5BEC", value: spec.trimWidth, min: 80, max: 400, onChange: (v) => setSpec('trimWidth', v) }), _jsx(NumberInput, { name: "trimHeight", label: "\u9AD8", value: spec.trimHeight, min: 100, max: 500, onChange: (v) => setSpec('trimHeight', v) })] }), _jsx(Field, { name: "binding", label: "\u88DD\u5E40", children: (id) => (_jsx("div", { className: "segmented", id: id, role: "radiogroup", "aria-label": "\u88DD\u5E40", children: ['flapped', 'paperback'].map((b) => (_jsx("button", { type: "button", role: "radio", "aria-checked": spec.binding === b, className: "segment", onClick: () => setSpec('binding', b), children: b === 'flapped' ? '帶勒口' : '無勒口平裝' }, b))) })) }), spec.binding === 'flapped' && (_jsxs("div", { className: "field-pair", children: [_jsx(NumberInput, { name: "backFlap", label: "\u5F8C\u52D2\u53E3", value: spec.backFlap, min: 30, max: 200, onChange: (v) => setSpec('backFlap', v) }), _jsx(NumberInput, { name: "frontFlap", label: "\u524D\u52D2\u53E3", value: spec.frontFlap, min: 30, max: 200, onChange: (v) => setSpec('frontFlap', v) })] })), _jsxs("div", { className: "field-pair", children: [_jsx(NumberInput, { name: "spine", label: "\u66F8\u810A", value: spec.spine, min: SPINE_RANGE.min, max: SPINE_RANGE.max, hint: spec.autoSpine ? '依頁數自動計算；手動修改會關閉自動' : undefined, onChange: (v) => editVol('spec.spine', (x) => { x.spec.spine = v; x.spec.autoSpine = false; }) }), _jsx(NumberInput, { name: "bleed", label: "\u51FA\u8840", value: spec.bleed, min: 0, max: 15, onChange: (v) => setSpec('bleed', v), hint: "\u4E00\u822C 3 mm" })] }), _jsxs("dl", { className: "readout", children: [_jsx("dt", { children: "\u5C55\u958B\u6DE8\u5C3A\u5BF8" }), _jsxs("dd", { className: "num", children: [g.trim.width, " \u00D7 ", g.trim.height, " mm"] }), _jsx("dt", { children: "\u542B\u51FA\u8840" }), _jsxs("dd", { className: "num", children: [g.bleedBox.width, " \u00D7 ", g.bleedBox.height, " mm"] })] })] }), _jsx(HardcoverGroup, { spec: spec, onChange: (hc) => editVol('spec.hardcover', (x) => { x.spec.hardcover = hc; }) }), _jsxs(Group, { title: "\u66F8\u810A\u539A\u5EA6\u8A66\u7B97", children: [_jsxs("label", { className: "toggle toggle-field", children: [_jsx("input", { type: "checkbox", name: "autoSpine", checked: spec.autoSpine, onChange: (e) => setSpec('autoSpine', e.target.checked) }), _jsx("span", { children: "\u4F9D\u9801\u6578\u8207\u7D19\u5F35\u81EA\u52D5\u8A08\u7B97\u66F8\u810A" })] }), _jsxs("label", { className: "toggle toggle-field", children: [_jsx("input", { type: "checkbox", name: "pagesSync", checked: !spec.pagesManual, onChange: (e) => editVol('spec.pagesManual', (x) => { if (e.target.checked)
                                    delete x.spec.pagesManual;
                                else
                                    x.spec.pagesManual = true; }) }), _jsx("span", { children: "\u9801\u6578\u8DDF\u8457\u6B63\u6587\u6392\u7248\u81EA\u52D5\u66F4\u65B0" })] }), _jsxs("div", { className: "field-pair", children: [_jsx(NumberInput, { name: "pages", label: "\u9801\u6578", value: spec.pages, min: 0, max: 5000, step: 2, unit: "\u9801", onChange: (v) => editVol('spec.pages', (x) => { x.spec.pages = v; x.spec.pagesManual = true; if (x.spec.autoSpine) {
                                    const w = autoSpineValue(x.spec);
                                    if (w !== null)
                                        x.spec.spine = w;
                                } }), hint: spec.pagesManual ? '手動填寫，不跟正文排版同步' : '排版後自動寫入' }), _jsx(NumberInput, { name: "bindingAllowance", label: "\u88DD\u8A02\u9810\u7559", value: spec.bindingAllowance, min: 0, max: 20, step: 0.5, onChange: (v) => setSpec('bindingAllowance', v), hint: "\u81A0\u88DD\u4E00\u822C 1 mm" })] }), _jsx(Field, { name: "paper", label: "\u5167\u6587\u7D19\u5F35", children: (id) => (_jsxs("select", { id: id, name: "paper", className: "input", value: paper?.id ?? 'custom', onChange: (e) => { const pp = PAPERS.find((x) => x.id === e.target.value); if (pp)
                                setSpec('paperThickness', pp.thickness); }, children: [PAPERS.map((pp) => _jsxs("option", { value: pp.id, children: [pp.label, "\uFF08\u6BCF\u5F35\u7D04 ", pp.thickness, " mm\uFF09"] }, pp.id)), _jsx("option", { value: "custom", disabled: Boolean(paper), children: "\u81EA\u8A02\u7D19\u539A" })] })) }), _jsx(NumberInput, { name: "paperThickness", label: "\u6BCF\u5F35\u7D19\u539A\uFF08\u5169\u9801\uFF09", value: spec.paperThickness, min: 0, max: 2, step: 0.005, onChange: (v) => setSpec('paperThickness', v), hint: "\u7D19\u5EE0\u6216\u5370\u5EE0\u63D0\u4F9B\u7684\u6578\u64DA\u6700\u6E96" }), _jsxs("div", { className: "calc", children: [_jsx("p", { children: suggested === null ? '填入頁數與紙厚後試算書脊厚度。'
                                    : !suggestedOk ? _jsxs(_Fragment, { children: ["\u8A66\u7B97\u66F8\u810A ", _jsxs("b", { className: "num", children: [suggested, " mm"] }), "\uFF0C\u8D85\u51FA\u53EF\u8A2D\u5B9A\u7684 ", SPINE_RANGE.min, "\u2013", SPINE_RANGE.max, " mm\uFF0C\u8ACB\u6539\u4EE5\u5370\u5EE0\u6253\u6A23\u70BA\u6E96\u3002"] })
                                        : spec.autoSpine ? _jsxs(_Fragment, { children: ["\u66F8\u810A\u5DF2\u81EA\u52D5\u8A2D\u70BA ", _jsxs("b", { className: "num", children: [spec.spine, " mm"] }), "\uFF08", Math.ceil(spec.pages / 2), " \u5F35 \u00D7 ", spec.paperThickness, " mm + ", spec.bindingAllowance, " mm\uFF09\u3002"] })
                                            : _jsxs(_Fragment, { children: ["\u8A66\u7B97\u66F8\u810A ", _jsxs("b", { className: "num", children: [suggested, " mm"] }), "\uFF0C\u5BE6\u969B\u539A\u5EA6\u4EE5\u5370\u5EE0\u6253\u6A23\u70BA\u6E96\u3002"] }) }), !spec.autoSpine && (_jsx("button", { type: "button", className: "btn btn-outline", disabled: !suggestedOk || suggested === spec.spine, onClick: () => suggestedOk && suggested !== null && setSpec('spine', suggested), children: "\u5957\u7528\u5230\u66F8\u810A" }))] })] })] }));
}
const PALETTE_LABEL = {
    paper: '紙色',
    ink: '主色（書名、標題）',
    text: '正文',
    accent: '強調色（飾線、第二行書名）',
    band: '色塊與書脊色帶',
    price: '定價',
};
/** 新母版的四色名稱（其餘兩色不顯示）。 */
const ENGINE_PALETTE_LABEL = {
    paper: '紙色',
    ink: '主色（書名、正文）',
    accent: '強調色（飾線、第二色、定價）',
    band: '輔助色（色塊、細線）',
};
/** 新母版不套用的舊版設定，集中說明，避免使用者以為設定失效。 */
function EngineMasterNote() {
    return (_jsx(Group, { title: "\u6BCD\u7248\u81EA\u5E36\u7684\u5143\u7D20", children: _jsx("p", { className: "note", children: "\u9019\u6B3E\u6BCD\u7248\u7684\u63D2\u5716\u3001\u7248\u9762\u88DD\u98FE\u8207\u518A\u6B21\u6A19\u793A\u7531\u6BCD\u7248\u672C\u8EAB\u6C7A\u5B9A\uFF1B\u51FA\u7248\u793E\u6A19\u8A8C\u8DDF\u6BCD\u7248\u4E3B\u8272\u8D70\uFF0C\u4E0D\u5957\u7528\u6587\u8861\u7684\u300C\u6A19\u8A8C\u8207\u793E\u540D\u914D\u8272\u300D\u8207\u300C\u518A\u6B21\u6A23\u5F0F\u300D\u3002\u5C01\u9762\u5716\u7247\u3001\u5E95\u7D0B\u3001\u66F8\u810A\u9023\u5716\u3001\u66F8\u6CD5\u6C34\u5370\u3001\u54C1\u724C\u6A19\u8A8C\u8207 QR Code \u7167\u5E38\u5957\u7528\u3002" }) }));
}
/** 封面與正文母版的配對建議；只列出建議與前往正文版式的連結，不自動改正文。 */
function PairingGroup({ project }) {
    const list = interiorPairings(project.style.template);
    if (!list.length)
        return null;
    const cur = project.interior?.layout.template;
    return (_jsxs(Group, { title: "\u6B63\u6587\u914D\u5C0D\u5EFA\u8B70", children: [_jsx("ul", { className: "pairing-list", children: list.map((p) => (_jsxs("li", { children: [_jsx("strong", { children: p.name }), _jsxs("span", { className: "muted", children: ["\u30FB", p.sub, "\u30FB", p.why] }), cur === p.id && _jsx("span", { className: "pairing-on", children: "\u76EE\u524D\u6B63\u6587\u4F7F\u7528" })] }, p.id))) }), _jsxs("p", { className: "note", children: ["\u6B63\u6587\u6BCD\u7248\u5728", _jsx("a", { href: `#/p/${encodeURIComponent(project.id)}/layout/design`, children: "\u6B63\u6587\u6392\u7248\u7684\u300C\u7248\u5F0F\u6A21\u677F\u300D" }), "\u66F4\u63DB\uFF1B\u63DB\u6B63\u6587\u6BCD\u7248\u6703\u5957\u7528\u8A72\u6B3E\u7684\u7248\u5F0F\u9810\u8A2D\u503C\u3002"] })] }));
}
function StyleSection({ project, book }) {
    const edit = useEditor((s) => s.edit);
    const { style } = project;
    const tpl = coverTemplateDef(style.template);
    const engine = isEngineTemplate(style.template);
    const setWm = (k, v) => edit(`style.wm.${k}`, (p) => { p.style.wm[k] = v; });
    // 新母版只用四色（紙、主色、強調、輔助色），正文與定價跟主色、強調色走
    const keys = Object.keys(PALETTE_LABEL).filter((k) => !engine || ENGINE_PALETTE_LABEL[k]);
    const label = (k) => (engine ? ENGINE_PALETTE_LABEL[k] : undefined) ?? PALETTE_LABEL[k];
    const changed = keys.some((k) => style.palette[k].toLowerCase() !== tpl.palette[k].toLowerCase());
    return (_jsxs(_Fragment, { children: [_jsx(Group, { title: "\u5C01\u9762\u6A21\u677F", children: _jsx(CoverMasterPicker, { book: book, books: project.volumes.map((_, i) => bookOf(project, i)), value: style.template, onPick: (id) => edit('style.template', (p) => { const d = coverTemplateDef(id); p.style.template = d.id; p.style.palette = { ...d.palette }; }) }) }), _jsxs(Group, { title: "\u914D\u8272", children: [_jsx("div", { className: "palette-grid", children: keys.map((k) => (_jsx(ColorInput, { coverPreview: `palette.${k}`, label: label(k), value: style.palette[k], onChange: (v) => edit(`style.palette.${k}`, (p) => { p.style.palette[k] = v; }) }, k))) }), _jsxs("button", { type: "button", className: "btn btn-outline", disabled: !changed, onClick: () => edit('style.palette.reset', (p) => { p.style.palette = { ...tpl.palette }; }), children: ["\u6062\u5FA9\u300C", coverTemplateLabel(style.template), "\u300D\u9810\u8A2D\u914D\u8272"] })] }), engine && _jsx(CoverTypePanel, { project: project }), (engine || style.template === 'classic') && _jsx(CoverProEditor, { project: project }), engine && _jsx(EngineMasterNote, {}), _jsx(CoverArtGroups, { project: project }), _jsx(FinishGroup, { project: project }), _jsx(PairingGroup, { project: project }), _jsx(Group, { title: "\u4E2D\u6587\u5B57\u5F62", children: _jsx(Field, { name: "script", label: "\u5C01\u9762\u5B57\u5F62", hint: "\u540C\u4E00\u500B\u5B57\u5728\u7C21\u9AD4\u8207\u7E41\u9AD4\u5B57\u578B\u88E1\u5BEB\u6CD5\u4E0D\u540C\uFF08\u4F8B\u5982\u300C\u8AAA\u300D\u300C\u9AA8\u300D\uFF09\u3002\u7E41\u9AD4\u66F8\u8ACB\u9078\u7E41\u9AD4\uFF0C\u5C01\u9762\u6703\u6539\u7528\u601D\u6E90\u9ED1\u9AD4\u8207\u601D\u6E90\u5B8B\u9AD4\u7684\u7E41\u9AD4\u7248", children: (id) => (_jsx("div", { className: "segmented", id: id, role: "radiogroup", "aria-label": "\u5C01\u9762\u5B57\u5F62", children: [['sc', '簡體'], ['tc', '繁體']].map(([v, label]) => (_jsx("button", { type: "button", role: "radio", "aria-checked": style.script === v, className: "segment", onClick: () => edit('style.script', (p) => { p.style.script = v; }), children: label }, v))) })) }) }), !engine && (_jsx(Group, { title: "\u51FA\u7248\u793E\u6A19\u8A8C", children: _jsx(Field, { name: "logoTone", label: "\u6A19\u8A8C\u8207\u793E\u540D\u914D\u8272", hint: "\u81EA\u52D5\uFF1A\u6DF1\u8272\u5E95\u7528\u6DFA\u8272\u7248\uFF08\u767D\u8272\u8207 #cc0000 \u7D05\uFF09\uFF0C\u6DFA\u8272\u5E95\u7528\u6DF1\u8272\u7248", children: (id) => (_jsx("div", { className: "segmented", id: id, role: "radiogroup", "aria-label": "\u51FA\u7248\u793E\u6A19\u8A8C\u914D\u8272", children: [['auto', '自動'], ['dark', '深色版'], ['light', '淺色版']].map(([v, label]) => (_jsx("button", { type: "button", role: "radio", "aria-checked": style.logoTone === v, className: "segment", onClick: () => edit('style.logoTone', (p) => { p.style.logoTone = v; }), children: label }, v))) })) }) })), _jsxs(Group, { title: "Books \u54C1\u724C\u6A19\u8A8C", children: [_jsxs("label", { className: "toggle toggle-field", children: [_jsx("input", { type: "checkbox", name: "booksLogo", checked: style.booksLogo, onChange: (e) => edit('style.booksLogo', (p) => { p.style.booksLogo = e.target.checked; }) }), _jsx("span", { children: "\u5728\u5C01\u5E95\u5DE6\u4E0B\u89D2\u653E Panorama Scholarly Books \u6A19\u8A8C" })] }), _jsx("p", { className: "note", children: engine ? '配色依封底底色自動選深色版或淺色版。' : '配色跟上方「出版社標誌」的設定一起變。' })] }), _jsxs(Group, { title: "\u5168\u666F\u5370\u52D9\u6A19\u8A8C", children: [_jsxs("label", { className: "toggle toggle-field", children: [_jsx("input", { type: "checkbox", name: "qjywMark", checked: style.qjywMark, onChange: (e) => edit('style.qjywMark', (p) => { p.style.qjywMark = e.target.checked; }) }), _jsx("span", { children: "\u5C01\u5E95\u51FA\u7248\u8CC7\u8A0A\u88E1\u63D0\u5230\u5168\u666F\u5370\u52D9\u7684\u90A3\u4E00\u884C\uFF0C\u524D\u9762\u653E\u5C0F\u6A19\u8A8C" })] }), _jsx("p", { className: "note", children: "\u4F8B\u5982\u300C\u88C5\u5E27\u8BBE\u8BA1 \u5168\u666F\u5370\u52D9\u300D\u3002\u7248\u6B0A\u9801\u7684\u6A19\u8A8C\u5728\u300C\u7248\u6B0A\u9801\u300D\u5206\u9801\u53E6\u5916\u8A2D\u5B9A\u3002" })] }), _jsxs(Group, { title: "\u66F8\u6CD5\u6C34\u5370", children: [_jsx(WatermarkToggle, { on: style.wm.show }), style.wm.show ? (_jsxs(_Fragment, { children: [_jsx(Field, { name: "watermarkStyle", label: "\u5B57\u9AD4", children: (id) => (_jsx("div", { className: "choice-grid", id: id, role: "radiogroup", "aria-label": "\u6C34\u5370\u5B57\u9AD4", children: WATERMARKS.filter((w) => w.family).map((w) => (_jsxs("button", { type: "button", role: "radio", "aria-checked": style.watermark === w.id, className: "choice", onClick: () => edit('style.watermark', (p) => { p.style.watermark = w.id; }), children: [_jsx("span", { className: "choice-sample", style: { fontFamily: `"${w.family}", serif`, fontWeight: w.weight }, "aria-hidden": "true", children: [...project.content.watermark.trim()][0] ?? '書' }), _jsx("span", { className: "choice-label", lang: w.family?.endsWith('TC') ? 'zh-Hant' : 'zh-Hans', children: w.label })] }, w.id))) })) }), _jsx(Field, { name: "wm.position", label: "\u4F4D\u7F6E", children: (id) => (_jsx("div", { className: "segmented", id: id, role: "radiogroup", "aria-label": "\u6C34\u5370\u4F4D\u7F6E", children: WM_POSITIONS.map((pos) => (_jsx("button", { type: "button", role: "radio", "aria-checked": style.wm.position === pos.id, className: "segment", onClick: () => setWm('position', pos.id), children: pos.label }, pos.id))) })) }), _jsx(RangeInput, { name: "wm.strength", coverPreview: "wm.strength", label: "\u6FC3\u6DE1", value: style.wm.strength, min: WM_STRENGTH.min, max: WM_STRENGTH.max, step: 5, onChange: (v) => setWm('strength', v), hint: "100% \u70BA\u539F\u7248\u6FC3\u5EA6\uFF1B\u5370\u5237\u6642\u592A\u6DF1\u6703\u5E72\u64FE\u66F8\u540D" }), _jsx(RangeInput, { name: "wm.size", coverPreview: "wm.size", label: "\u5927\u5C0F", value: style.wm.size, min: WM_SIZE.min, max: WM_SIZE.max, step: 5, onChange: (v) => setWm('size', v) }), _jsx("button", { type: "button", className: "btn btn-quiet btn-sm", disabled: style.wm.position === 'auto' && style.wm.strength === 100 && style.wm.size === 100, onClick: () => edit('style.wm.reset', (p) => { p.style.wm = { ...p.style.wm, position: 'auto', strength: 100, size: 100 }; }), children: "\u6062\u5FA9\u9810\u8A2D\u4F4D\u7F6E\u3001\u6FC3\u6DE1\u8207\u5927\u5C0F" })] })) : (_jsx("p", { className: "note", children: "\u6C34\u5370\u6587\u5B57\u5728\u300C\u5C01\u9762\u300D\u5206\u9801\u586B\u5BEB\uFF0C\u6253\u958B\u5F8C\u53EF\u9078\u5B57\u9AD4\u3001\u4F4D\u7F6E\u3001\u6FC3\u6DE1\u8207\u5927\u5C0F\u3002" }))] }), _jsx(SeriesGroup, { project: project })] }));
}
/** 書系範本：把這本書的模板、配色、開本、出版社與內文版式存起來，新書直接套用。 */
function SeriesGroup({ project }) {
    const [items, setItems] = useState(null);
    const [name, setName] = useState('');
    const [msg, setMsg] = useState('');
    const edit = useEditor((s) => s.edit);
    const refresh = () => void listSeries().then(setItems, () => setItems([]));
    useEffect(refresh, []);
    const save = async () => {
        const n = name.trim() || `${project.content.publisherZh.trim() || '我的'}書系`;
        const existing = items?.find((x) => x.name === n);
        try {
            await saveSeries({ id: existing?.id ?? uid(), name: n, at: Date.now(), seed: seriesSeed(project) });
            setMsg(existing ? `已更新「${n}」。` : `已存成「${n}」，新建書稿時可以選它。`);
            setName('');
            refresh();
        }
        catch {
            setMsg('儲存失敗，瀏覽器空間可能不足。');
        }
    };
    const apply = (x) => {
        edit('series.apply', (p) => applySeries(p, x.seed));
        setMsg(`已套用「${x.name}」的封面模板與配色、開本、出版社、版權頁固定欄位與內文版式；書名、作者、書號、頁數與稿件不變。不滿意可以按復原。`);
    };
    return (_jsxs(Group, { title: "\u66F8\u7CFB\u7BC4\u672C", children: [_jsx("p", { className: "note", children: "\u628A\u5C01\u9762\u6A21\u677F\u8207\u914D\u8272\u3001\u958B\u672C\u8207\u7D19\u5F35\u3001\u51FA\u7248\u793E\u8CC7\u6599\u3001\u7248\u6B0A\u9801\u56FA\u5B9A\u6B04\u4F4D\u3001\u5167\u6587\u7248\u5F0F\u5B58\u6210\u66F8\u7CFB\uFF0C\u540C\u4E00\u5957\u66F8\u7CFB\u7684\u65B0\u66F8\u4E00\u5EFA\u7ACB\u5C31\u5957\u7528\uFF1B\u5DF2\u7D93\u5728\u505A\u7684\u66F8\u4E5F\u53EF\u4EE5\u6309\u300C\u5957\u7528\u5230\u9019\u672C\u300D\u7D71\u4E00\u63DB\u4E0A\u3002\u66F8\u540D\u3001\u4F5C\u8005\u3001\u66F8\u865F\u8207\u7A3F\u4EF6\u4E0D\u6703\u5B58\u9032\u53BB\uFF0C\u4E5F\u4E0D\u6703\u88AB\u8986\u84CB\u3002\u540D\u7A31\u76F8\u540C\u6703\u8986\u84CB\u3002" }), _jsxs("div", { className: "snapshot-new", children: [_jsx("label", { className: "visually-hidden", htmlFor: "series-name", children: "\u66F8\u7CFB\u540D\u7A31" }), _jsx("input", { id: "series-name", className: "input", name: "seriesName", placeholder: "\u66F8\u7CFB\u540D\u7A31\uFF0C\u4F8B\u5982\uFF1A\u7576\u4EE3\u4E2D\u570B\u7814\u7A76\u53E2\u66F8", value: name, onChange: (e) => setName(e.target.value) }), _jsx("button", { type: "button", className: "btn btn-outline btn-sm", onClick: () => void save(), children: "\u5B58\u6210\u66F8\u7CFB" })] }), msg && _jsx("p", { className: "note", role: "status", children: msg }), items && items.length > 0 && (_jsx("ul", { className: "series-list", children: items.map((x) => (_jsxs("li", { children: [_jsx("span", { children: x.name }), _jsx("button", { type: "button", className: "btn btn-outline btn-sm", onClick: () => apply(x), children: "\u5957\u7528\u5230\u9019\u672C" }), _jsx("button", { type: "button", className: "btn btn-quiet btn-sm", onClick: () => void deleteSeries(x.id).then(refresh), children: "\u522A\u9664" })] }, x.id))) }))] }));
}
const LABEL_SETS = [
    { name: '上册、下册', make: (n) => (n === 2 ? ['上册', '下册'] : n === 3 ? ['上册', '中册', '下册'] : []) },
    { name: '第一卷起', make: (n) => Array.from({ length: n }, (_, i) => `第${cn(i + 1)}卷`) },
    { name: '第一册起', make: (n) => Array.from({ length: n }, (_, i) => `第${cn(i + 1)}册`) },
    { name: 'Vol. 1 起', make: (n) => Array.from({ length: n }, (_, i) => `Vol. ${i + 1}`) },
];
function cn(n) {
    const d = '〇一二三四五六七八九';
    if (n < 10)
        return d[n];
    if (n < 20)
        return `十${n % 10 ? d[n % 10] : ''}`;
    return `${d[Math.floor(n / 10)]}十${n % 10 ? d[n % 10] : ''}`;
}
const MAX_VOLUMES = 24;
function VolumesSection({ project, book }) {
    const edit = useEditor((s) => s.edit);
    const setVolume = useEditor((s) => s.setVolume);
    const select = useEditor((s) => s.select);
    const editVol = useVolumeEdit(book.volumeIndex);
    const vols = project.volumes;
    const count = vols.length;
    const current = book.volumeIndex;
    const add = (copy) => {
        const src = vols[current];
        edit('volumes.add', (p) => {
            const v = createVolume(src.spec, '');
            if (copy) {
                v.price = src.price;
                v.currency = src.currency;
                v.format = src.format;
                v.pagesPerSheet = src.pagesPerSheet;
            }
            const before = p.volumes.map((x) => x.id);
            p.volumes.splice(current + 1, 0, v);
            remapChapterVolumes(p, before);
        });
        setVolume(current + 1);
    };
    const remove = (i) => {
        edit('volumes.remove', (p) => {
            const before = p.volumes.map((x) => x.id);
            p.volumes.splice(i, 1);
            remapChapterVolumes(p, before);
        });
        if (i <= current && current > 0)
            setVolume(current - 1);
    };
    const reorder = (i, to) => {
        edit('volumes.move', (p) => {
            const before = p.volumes.map((x) => x.id);
            p.volumes = move(p.volumes, i, to);
            remapChapterVolumes(p, before);
        });
        if (i === current)
            setVolume(to);
        else if (to === current)
            setVolume(i);
    };
    return (_jsxs(_Fragment, { children: [_jsxs(Group, { title: count > 1 ? `分冊（${count} 冊）` : '分冊', children: [_jsxs("p", { className: "note", children: ["\u591A\u5377\u672C\u5171\u7528\u540C\u4E00\u5957\u66F8\u540D\u3001\u4F5C\u8005\u3001\u7C21\u4ECB\u8207\u6A23\u5F0F\uFF1B\u6BCF\u4E00\u518A\u6709\u81EA\u5DF1\u7684\u518A\u6B21\u540D\u7A31\u3001ISBN\u3001\u5B9A\u50F9\u8207\u958B\u672C\u3002\u5C01\u9762\u8207\u66F8\u810A\u6703\u986F\u793A\u518A\u6B21\uFF0C\u8F38\u51FA\u6642\u53EF\u4EE5\u4E00\u6B21\u5370\u51FA\u5168\u90E8\u5206\u518A\u3002", count > 1 && _jsxs(_Fragment, { children: [" \u5168\u5957\u66F8\u865F\u8207\u5168\u5957\u5B9A\u50F9\u5728", _jsx("a", { href: routeHref(projectRoute(project.id, 'info', 'set')), children: "\u300C\u5168\u5957\u66F8\u865F\u8207\u5B9A\u50F9\u300D" }), "\u3002"] })] }), _jsx("div", { className: "vol-list", role: "list", children: vols.map((v, i) => (_jsxs("div", { role: "listitem", className: `vol-item${i === current ? ' is-current' : ''}`, children: [_jsxs("button", { type: "button", className: "vol-pick", "aria-current": i === current ? 'true' : undefined, onClick: () => setVolume(i), children: [_jsx("span", { className: "vol-pick-name", children: volumeName(project, i) }), _jsxs("span", { className: "vol-pick-meta num", children: [v.isbn.trim() || '未填 ISBN', "\uFF0C\u66F8\u810A ", v.spec.spine, " mm"] })] }), count > 1 && (_jsx(RowActions, { index: i, count: count, label: volumeName(project, i), onMove: (to) => reorder(i, to), onRemove: () => remove(i) }))] }, v.id))) }), _jsxs("div", { className: "btn-row", children: [_jsxs("button", { type: "button", className: "btn btn-outline", disabled: count >= MAX_VOLUMES, onClick: () => add(false), children: [_jsx(Icon, { name: "plus" }), " \u65B0\u589E\u4E00\u518A"] }), _jsxs("button", { type: "button", className: "btn btn-quiet", disabled: count >= MAX_VOLUMES, onClick: () => add(true), children: [_jsx(Icon, { name: "copy" }), " \u8907\u88FD\u672C\u518A\u7684\u958B\u672C\u8207\u5B9A\u50F9"] })] })] }), _jsxs(Group, { title: `${volumeName(project, current)}的冊次名稱`, children: [_jsx(TextInput, { name: "volumeLabel", label: "\u518A\u6B21\u540D\u7A31", value: vols[current]?.label ?? '', placeholder: count > 1 ? `例如：第${cn(current + 1)}卷` : '單冊出版可留空', onChange: (v) => editVol('label', (x) => { x.label = v; }), hint: "\u986F\u793A\u5728\u5C01\u9762\u526F\u66F8\u540D\u4E0A\u65B9\u8207\u66F8\u810A\u4E0A\uFF1B\u66F8\u865F\u8207\u5B9A\u50F9\u5728\u300C\u5C01\u5E95\u300D\u586B\u5BEB" }), count > 1 && (_jsx(Field, { name: "volumes-names", label: "\u4E00\u6B21\u547D\u540D\u5168\u90E8\u5206\u518A", children: (id) => (_jsx("div", { className: "chip-row", id: id, children: LABEL_SETS.map((set) => {
                                const labels = set.make(count);
                                return (_jsx("button", { type: "button", className: "chip", disabled: labels.length !== count, onClick: () => { select('volumeLabel'); edit('volumes.labels', (p) => { p.volumes.forEach((v, i) => { v.label = labels[i] ?? v.label; }); }); }, children: set.name }, set.name));
                            }) })) }))] }), _jsx(SpineArtGroup, { project: project }), isEngineTemplate(project.style.template) ? (_jsx(Group, { title: "\u518A\u6B21\u6A23\u5F0F", children: _jsx("p", { className: "note", children: "\u76EE\u524D\u7684\u5C01\u9762\u6BCD\u7248\u81EA\u5E36\u518A\u6B21\u6A19\u793A\uFF08\u5370\u5728\u66F8\u810A\u8207\u5C01\u9762\u4E0A\u7684\u518A\u6B21\u540D\u7A31\uFF09\uFF0C\u4E0D\u5957\u7528\u9019\u88E1\u7684\u6A23\u5F0F\u3002" }) })) : _jsxs(Group, { title: "\u518A\u6B21\u6A23\u5F0F", children: [_jsxs("p", { className: "note", children: ["\u5C01\u9762\u8207\u66F8\u810A\u4E0A\u7684\u518A\u6B21\u6A19\u793A\uFF0C\u5171 ", VOLUME_MARKS.length, " \u7A2E\uFF0C\u5168\u90E8\u5206\u518A\u4E00\u8D77\u5957\u7528\u3002"] }), _jsx(VolumeMarkPicker, { palette: project.style.palette, index: current, label: vols[current]?.label.trim() || (count > 1 ? `第${cn(current + 1)}册` : '上册'), value: project.style.volumeMark, onPick: (id) => edit('style.volumeMark', (p) => { p.style.volumeMark = id; }) }), count === 1 && !vols[0]?.label.trim() && _jsx("p", { className: "note", children: "\u76EE\u524D\u662F\u55AE\u518A\u4E14\u6C92\u6709\u518A\u6B21\u540D\u7A31\uFF0C\u5C01\u9762\u4E0D\u6703\u986F\u793A\u518A\u6B21\u3002" })] })] }));
}
