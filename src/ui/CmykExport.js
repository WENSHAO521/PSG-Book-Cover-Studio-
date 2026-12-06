import { jsx as _jsx, jsxs as _jsxs } from "react/jsx-runtime";
import { useEffect, useRef, useState } from 'react';
import { geometry } from '../core/geometry';
import { buildRasterPdf, deflate, inkCoverage, neutralToK, outputCondition } from '../core/pdfx';
import { authorNames, bookOf, fullTitle } from '../core/project';
import { Sheet } from '../template/Sheet';
import { fileTitle } from '../template/output';
import { importProfiles, listProfiles, loadProfile, removeProfile, rgbaToCmyk } from './icc';
import { renderToCanvas } from './snapshot';
/** 這個瀏覽器記住的 CMYK 輸出選項（ICC 本身也存在瀏覽器，不在書稿裡）。 */
const PREF = 'qjyw-cmyk-pref';
const DEFAULT_PREF = { icc: 'eci-PSOcoated_v3', intent: 'relative', dpi: 400, neutralK: true, tac: 300 };
const readPref = () => {
    try {
        return { ...DEFAULT_PREF, ...JSON.parse(localStorage.getItem(PREF) ?? '{}') };
    }
    catch {
        return DEFAULT_PREF;
    }
};
const DPIS = [300, 400, 600];
/**
 * CMYK 交印 PDF：把印刷版印張在本機點陣化，以印廠的 ICC 設定檔（Little CMS）轉成 CMYK，
 * 寫成 PDF/X-1a 結構（OutputIntent、TrimBox、BleedBox）。全部在瀏覽器裡完成，不經過伺服器。
 */
export function CmykExport({ project, volumes, part, plate, blocked }) {
    const [profiles, setProfiles] = useState([]);
    const [pref, setPref] = useState(readPref);
    const [state, setState] = useState({ kind: 'idle' });
    const input = useRef(null);
    useEffect(() => {
        void listProfiles().then(setProfiles);
    }, []);
    const update = (p) => {
        const next = { ...pref, ...p };
        setPref(next);
        try {
            localStorage.setItem(PREF, JSON.stringify(next));
        }
        catch {
            /* 無痕模式下存不了，只影響下次的預設值 */
        }
    };
    const chosen = profiles.find((p) => p.id === pref.icc) ?? profiles[0] ?? null;
    const onImport = async (files) => {
        if (!files?.length)
            return;
        try {
            let last = null;
            const names = [];
            const skipped = [];
            for (const f of [...files]) {
                const r = await importProfiles(f);
                names.push(...r.added.map((x) => x.name));
                skipped.push(...r.skipped);
                last = r.added[0] ?? last;
            }
            setProfiles(await listProfiles());
            if (last)
                update({ icc: last.id });
            setState({ kind: 'done', warn: false, text: `已匯入 ${names.join('、')}${skipped.length ? `；略過非 CMYK 的 ${skipped.join('、')}` : ''}。` });
        }
        catch (e) {
            setState({ kind: 'error', text: e instanceof Error ? e.message : '匯入失敗。' });
        }
    };
    const run = async () => {
        if (!chosen)
            return;
        try {
            setState({ kind: 'busy', text: `載入 ${chosen.name}…` });
            const profile = await loadProfile(chosen.id);
            if (!profile)
                return setState({ kind: 'error', text: '找不到這個設定檔，請重新匯入。' });
            const pages = [];
            let maxInk = 0, over = 0;
            for (const [n, i] of volumes.entries()) {
                const book = bookOf(project, i, part);
                const g = geometry(book.spec, 'print');
                const label = volumes.length > 1 ? `第 ${n + 1}／${volumes.length} 冊：` : '';
                setState({ kind: 'busy', text: `${label}點陣化（${pref.dpi} dpi）…` });
                const canvas = await renderToCanvas(_jsx(Sheet, { book: book, mode: "print", plate: plate ?? undefined }), {
                    pixelRatio: pref.dpi / 96,
                    background: plate ? '#ffffff' : book.style.palette.paper,
                    select: (h) => h.querySelector('.psg-sheet'),
                });
                const ctx = canvas.getContext('2d', { willReadFrequently: true });
                if (!ctx)
                    throw new Error('canvas');
                const { width, height } = canvas;
                const rgba = ctx.getImageData(0, 0, width, height).data;
                canvas.width = canvas.height = 0;
                const { cmyk, rgb } = await rgbaToCmyk(rgba, profile.bytes, pref.intent, (d) => setState({ kind: 'busy', text: `${label}轉換 CMYK ${Math.round(d * 100)}%` }));
                // 工藝版一律只用黑版
                if (pref.neutralK || plate)
                    neutralToK(rgb, cmyk);
                const ink = inkCoverage(cmyk, pref.tac);
                maxInk = Math.max(maxInk, ink.max);
                over = Math.max(over, ink.over);
                setState({ kind: 'busy', text: `${label}壓縮影像…` });
                const deflated = await deflate(cmyk);
                const b = g.bleed;
                pages.push({
                    widthMm: g.page.width,
                    heightMm: g.page.height,
                    trim: { x: b, y: b, width: g.trim.width, height: g.trim.height },
                    bleed: { x: 0, y: 0, width: g.page.width, height: g.page.height },
                    image: { width, height, components: 4, deflated },
                });
            }
            setState({ kind: 'busy', text: '寫入 PDF…' });
            const bytes = await buildRasterPdf({
                pages,
                profile: { bytes: profile.bytes, name: profile.name },
                title: `${fullTitle(project.content) || project.name}（${part === 'case' ? '書殼' : '封面'}）`,
                author: authorNames(project.content).join('、'),
                subject: project.content.subtitle,
                keywords: project.content.keywords,
            });
            const url = URL.createObjectURL(new Blob([bytes], { type: 'application/pdf' }));
            const a = document.createElement('a');
            a.href = url;
            a.download = `${fileTitle(project, 'print', volumes, part, plate)}_CMYK.pdf`;
            document.body.append(a);
            a.click();
            a.remove();
            setTimeout(() => URL.revokeObjectURL(url), 5000);
            const cond = outputCondition(profile.name);
            const warn = maxInk > pref.tac;
            setState({
                kind: 'done',
                warn,
                text: `已下載（${(bytes.byteLength / 1048576).toFixed(1)} MB，${profile.name}，輸出條件 ${cond.id}）。最大總墨量 ${maxInk}%${warn ? `，超過 ${pref.tac}% 的面積約 ${(over * 100).toFixed(1)}%，請和印廠確認或改用感知式意圖` : ''}。`,
            });
        }
        catch (e) {
            const mem = e instanceof RangeError || (e instanceof Error && /memory|allocation/i.test(e.message));
            setState({ kind: 'error', text: mem ? '記憶體不夠，請改用較低的解析度，或一次只輸出一冊。' : '輸出失敗。請確認字型都已載入後再試一次。' });
        }
    };
    const busy = state.kind === 'busy';
    return (_jsxs("section", { className: "cmyk-export", "aria-labelledby": "cmyk-title", children: [_jsx("h3", { id: "cmyk-title", className: "group-title", children: "\u9EDE\u9663 CMYK \u4EA4\u5370 PDF\uFF08PDF/X-1a \u7D50\u69CB\uFF0C\u672A\u7D93\u7368\u7ACB\u9810\u6AA2\uFF09" }), _jsx("p", { className: "note", children: "\u5728\u672C\u6A5F\u628A\u5370\u5237\u7248\u9EDE\u9663\u5316\u5F8C\uFF0C\u4EE5 ICC \u8A2D\u5B9A\u6A94\u8F49\u6210 CMYK\uFF0C\u5BEB\u5165\u8F38\u51FA\u610F\u5716\u3001\u88C1\u5207\u6846\u8207\u51FA\u8840\u6846\u3002\u5DF2\u5167\u5EFA ECI \u6A19\u6E96\u8A2D\u5B9A\u6A94\uFF1B\u5370\u5EE0\u53E6\u7D66\u7684\u8A2D\u5B9A\u6A94\u53EF\u4EE5\u532F\u5165\u3002\u6587\u5B57\u4E5F\u6703\u9EDE\u9663\u5316\uFF0C\u5EFA\u8B70 400 dpi \u4EE5\u4E0A\u3002\u6A94\u6848\u6309 PDF/X-1a:2001 \u7684\u7D50\u69CB\u5BEB\u5165\uFF0C\u4F46\u672C\u5DE5\u5177\u6C92\u6709\u505A\u7368\u7ACB\u7684 PDF/X \u5408\u898F\u9A57\u8B49\uFF0C\u4EA4\u5370\u524D\u8ACB\u7528 Acrobat \u9810\u6AA2\u6216\u5370\u5EE0\u7684\u9810\u6AA2\u6D41\u7A0B\u78BA\u8A8D\u3002" }), profiles.length ? (_jsxs("div", { className: "cmyk-grid", children: [_jsxs("label", { className: "field", children: [_jsx("span", { className: "field-label", children: "\u8272\u5F69\u8A2D\u5B9A\u6A94" }), _jsx("select", { className: "input", value: chosen?.id ?? '', onChange: (e) => update({ icc: e.target.value }), disabled: busy, children: profiles.map((p) => (_jsx("option", { value: p.id, children: p.builtin ? `${p.name}｜${p.hint}` : `${p.name}（自行匯入：${p.fileName}）` }, p.id))) })] }), _jsxs("label", { className: "field", children: [_jsx("span", { className: "field-label", children: "\u8F49\u63DB\u610F\u5716" }), _jsxs("select", { className: "input", value: pref.intent, onChange: (e) => update({ intent: e.target.value }), disabled: busy, children: [_jsx("option", { value: "relative", children: "\u76F8\u5C0D\u8272\u5EA6\uFF08\u52A0\u9ED1\u9EDE\u88DC\u511F\uFF09" }), _jsx("option", { value: "perceptual", children: "\u611F\u77E5\u5F0F\uFF08\u7167\u7247\u591A\u6642\uFF09" })] })] }), _jsxs("label", { className: "field", children: [_jsx("span", { className: "field-label", children: "\u89E3\u6790\u5EA6" }), _jsx("select", { className: "input", value: pref.dpi, onChange: (e) => update({ dpi: Number(e.target.value) }), disabled: busy, children: DPIS.map((d) => _jsxs("option", { value: d, children: [d, " dpi", d === 600 ? '（較吃記憶體）' : ''] }, d)) })] }), _jsxs("label", { className: "field", children: [_jsx("span", { className: "field-label", children: "\u7E3D\u58A8\u91CF\u4E0A\u9650" }), _jsx("select", { className: "input", value: pref.tac, onChange: (e) => update({ tac: Number(e.target.value) }), disabled: busy, children: [260, 280, 300, 320, 340].map((t) => _jsxs("option", { value: t, children: [t, "%"] }, t)) })] }), _jsxs("label", { className: "toggle", children: [_jsx("input", { type: "checkbox", checked: pref.neutralK, onChange: (e) => update({ neutralK: e.target.checked }), disabled: busy }), "\u9ED1\u8272\u8207\u4E2D\u6027\u7070\u53EA\u7528\u9ED1\u7248\uFF08K100\uFF09\uFF0C\u5C0F\u5B57\u8207\u689D\u78BC\u4E0D\u56DB\u8272\u5957\u5370"] })] })) : (_jsx("p", { className: "note is-warn", children: "\u9084\u6C92\u6709\u8272\u5F69\u8A2D\u5B9A\u6A94\u3002\u8ACB\u532F\u5165\u5370\u5EE0\u63D0\u4F9B\u7684 CMYK \u8A2D\u5B9A\u6A94\uFF08.icc\uFF0F.icm \u6216 eci.org \u4E0B\u8F09\u7684 .zip\uFF09\u3002" })), _jsxs("div", { className: "dialog-actions", children: [_jsx("button", { type: "button", className: "btn btn-quiet", disabled: busy, onClick: () => input.current?.click(), children: "\u532F\u5165\u5370\u5EE0\u8A2D\u5B9A\u6A94" }), chosen && !chosen.builtin && (_jsx("button", { type: "button", className: "btn btn-quiet", disabled: busy, onClick: async () => { await removeProfile(chosen.id); setProfiles(await listProfiles()); }, children: "\u79FB\u9664\u9019\u500B\u8A2D\u5B9A\u6A94" })), _jsx("button", { type: "button", className: "btn btn-outline", disabled: !chosen || busy || blocked, onClick: run, children: busy ? '產生中' : '產生 CMYK PDF' })] }), _jsx("input", { ref: input, type: "file", accept: ".icc,.icm,.zip,application/vnd.iccprofile,application/zip", multiple: true, hidden: true, onChange: (e) => { void onImport(e.target.files); e.target.value = ''; } }), state.kind === 'busy' && _jsx("p", { className: "note", role: "status", children: state.text }), state.kind === 'done' && _jsx("p", { className: `note${state.warn ? ' is-warn' : ''}`, role: "status", children: state.text }), state.kind === 'error' && _jsx("p", { className: "note is-warn", role: "alert", children: state.text }), _jsx("p", { className: "note", children: "\u8272\u5F69\u8F49\u63DB\u4F7F\u7528 Little CMS\uFF08MIT \u6388\u6B0A\uFF09\u3002\u662F\u5426\u7B26\u5408 PDF/X \u8207\u5370\u5EE0\u898F\u7BC4\uFF0C\u4ECD\u8ACB\u4EE5 Acrobat \u9810\u6AA2\u6216\u5370\u5EE0\u56DE\u8986\u70BA\u6E96\uFF1BICC \u8A2D\u5B9A\u6A94\u53EA\u5B58\u5728\u9019\u500B\u700F\u89BD\u5668\u3002" })] }));
}
