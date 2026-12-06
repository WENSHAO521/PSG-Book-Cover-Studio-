import { jsx as _jsx, jsxs as _jsxs } from "react/jsx-runtime";
import { useMemo, useState } from 'react';
import { renderLayout } from '../interior/styles';
import { flaps } from '../core/geometry';
import { chapterTitle } from '../core/interior';
import { checkContent, SEVERITY_ORDER, summarizeFindings } from '../core/preflight';
import { bookOf, volumeName } from '../core/project';
import { checkInterior, glyphFindings, withGlyphs } from '../interior/check';
import { proofread } from '../interior/proof';
import { volumeChapters } from '../interior/useTypeset';
import { typesetSignature } from '../interior/signature';
import { fieldRoute, navigate, projectRoute, routeHref } from './route';
import { sectionOf } from './Sections';
import { ProjectHeader, WorkspaceTabs } from './Shell';
import { useEditor } from './store';
import { useTypesetChecks, useTypesetPages } from './usePreflight';
import { fontFaces, useFontCssLoaded } from './fontCss';
import { useCoverLayout } from './CoverLayoutProbe';
export const LEVEL_LABEL = { error: '需修正', warning: '提醒', suggestion: '建議', 'not-run': '未執行', pass: '通過' };
export function levelOf(errors, warnings, suggestions = 0) {
    return errors ? 'error' : warnings ? 'warning' : suggestions ? 'suggestion' : 'pass';
}
const countText = (a) => [a.errors && `${a.errors} 項需修正`, a.warnings && `${a.warnings} 項提醒`, a.suggestions && `${a.suggestions} 處建議`].filter(Boolean).join('，') || '沒有待處理的項目';
/** 彙整每冊的封面、正文與校對檢查結果。 */
export function qualityAreas(project, typeset, checks = {}, fonts = [], layout = {}) {
    const interior = project.interior ?? null;
    const out = [];
    project.volumes.forEach((_, i) => {
        const cover = summarizeFindings(checkContent(project, 'print', i, typeset));
        out.push({ id: `cover-${i}`, name: '封面資料', volume: i, level: levelOf(cover.errors, cover.warnings), errors: cover.errors, warnings: cover.warnings, suggestions: 0, summary: countText({ ...cover, suggestions: 0 }), route: projectRoute(project.id, 'check', 'cover') });
        const lf = layout[i];
        if (lf) {
            const ls = summarizeFindings(lf);
            out.push({ id: `cover-layout-${i}`, name: '封面版面', volume: i, level: levelOf(ls.errors, ls.warnings), errors: ls.errors, warnings: ls.warnings, suggestions: 0, summary: `文字溢出、安全區與缺字：${countText({ ...ls, suggestions: 0 })}`, route: projectRoute(project.id, 'check', 'cover') });
        }
        else
            out.push({ id: `cover-layout-${i}`, name: '封面版面', volume: i, level: 'not-run', errors: 0, warnings: 0, suggestions: 0, summary: '正在量測文字是否排得下、有沒有超出出血…', route: projectRoute(project.id, 'check', 'cover') });
        if (!interior || interior.chapters.length === 0) {
            out.push({ id: `interior-${i}`, name: '正文', volume: i, level: 'not-run', errors: 0, warnings: 0, suggestions: 0, summary: '還沒有稿件', route: projectRoute(project.id, 'manuscript', 'text') });
            return;
        }
        const chapters = volumeChapters(interior, i);
        const spec = bookOf(project, i).block;
        const f = withGlyphs(checkInterior({ chapters, allChapters: interior.chapters, images: interior.images, layout: renderLayout(interior), size: { width: spec.trimWidth, height: spec.trimHeight }, result: null, overlays: interior.overlays }), glyphFindings(chapters, interior.layout, fonts));
        const ie = f.filter((x) => x.severity === 'error').length;
        const iw = f.filter((x) => x.severity === 'warning').length;
        out.push({ id: `interior-${i}`, name: '正文稿件與圖片', volume: i, level: levelOf(ie, iw), errors: ie, warnings: iw, suggestions: 0, summary: countText({ errors: ie, warnings: iw, suggestions: 0 }), route: projectRoute(project.id, 'check', 'interior') });
        const pages = typeset[project.volumes[i].id];
        const pc = checks[project.volumes[i].id];
        if (pc) {
            const when = new Date(pc.at).toLocaleString('zh-Hant', { month: 'numeric', day: 'numeric', hour: '2-digit', minute: '2-digit' });
            // 稿件或版式在排版後改過：結果照舊列出，但標明已過期並導去重新排版
            const stale = !!pc.sig && pc.sig !== typesetSignature(project, i);
            out.push({ id: `interior-pages-${i}`, name: '正文分頁', volume: i, level: levelOf(pc.errors, pc.warnings), errors: pc.errors, warnings: pc.warnings, suggestions: 0, stale, summary: `${when} 排版 ${pc.pages} 頁：${countText({ errors: pc.errors, warnings: pc.warnings, suggestions: 0 })}${stale ? '。稿件或版式在排版後改過，結果可能已過期，請重新排版' : ''}`, route: projectRoute(project.id, stale ? 'layout' : 'check', stale ? 'design' : 'interior') });
        }
        else
            out.push({ id: `interior-pages-${i}`, name: '正文分頁', volume: i, level: 'not-run', errors: 0, warnings: 0, suggestions: 0, summary: pages ? `上次排版 ${pages} 頁；溢出頁與連續空白頁在正文檢查分頁排版後列出` : '排版後才能檢查溢出頁與連續空白頁', route: projectRoute(project.id, 'check', 'interior') });
        const hits = proofread(chapters.map((c) => ({ id: c.id, md: c.md, title: chapterTitle(c.md) })), interior.layout.script).length;
        out.push({ id: `proof-${i}`, name: '校對', volume: i, level: levelOf(0, 0, hits), errors: 0, warnings: 0, suggestions: hits, summary: hits ? `${hits} 處可疑（簡繁、異體、成對標點、誤疊字），不擋輸出` : '沒有發現可疑之處', route: projectRoute(project.id, 'check', 'interior') });
    });
    return out;
}
export function useQuality(project) {
    const typeset = useTypesetPages(project.id);
    const checks = useTypesetChecks(project.id);
    const fontsReady = useFontCssLoaded();
    const { results, probe } = useCoverLayout(project);
    const quality = useMemo(() => {
        // 書稿改過、還沒重新量測的分冊沿用上次結果，避免數字一直跳；第一次量完前顯示「量測中」
        const layout = Object.fromEntries(Object.entries(results).map(([i, r]) => [i, r.findings]));
        const areas = qualityAreas(project, typeset, checks, fontFaces(fontsReady), layout);
        const sum = (k) => areas.reduce((n, a) => n + a[k], 0);
        return { areas, errors: sum('errors'), warnings: sum('warnings'), suggestions: sum('suggestions'), notRun: areas.filter((a) => a.level === 'not-run').length };
    }, [project, typeset, checks, fontsReady, results]);
    return { ...quality, probe, layout: results };
}
const CHECK_LABEL = { overview: '總覽', interior: '正文', cover: '封面' };
export function CheckTabs({ project, current }) {
    return (_jsx(WorkspaceTabs, { label: "\u54C1\u8CEA\u6AA2\u67E5\u5206\u9801", items: Object.keys(CHECK_LABEL).map((panel) => ({
            href: routeHref(projectRoute(project.id, 'check', panel)),
            label: CHECK_LABEL[panel],
            current: current === panel,
        })) }));
}
function LevelBadge({ level }) {
    return _jsx("span", { className: `check-badge q-${level}`, children: LEVEL_LABEL[level] });
}
export function QualityCenter({ project }) {
    const q = useQuality(project);
    const multi = project.volumes.length > 1;
    const [filter, setFilter] = useState('all');
    const [volumeFilter, setVolumeFilter] = useState('all');
    const shown = q.areas.filter((a) => (filter === 'all' || a.level === filter) && (volumeFilter === 'all' || a.volume === Number(volumeFilter)));
    return (_jsxs("div", { className: "setpage", children: [_jsx(ProjectHeader, { project: project, title: "\u54C1\u8CEA\u6AA2\u67E5" }), _jsxs("main", { className: "set-main quality", children: [_jsxs("header", { className: "set-head", children: [_jsx("h1", { children: "\u54C1\u8CEA\u6AA2\u67E5" }), _jsx("p", { className: "note", children: "\u5C01\u9762\u3001\u6B63\u6587\u8207\u6821\u5C0D\u7684\u6AA2\u67E5\u7D50\u679C\u96C6\u4E2D\u5728\u9019\u88E1\u3002\u300C\u9700\u4FEE\u6B63\u300D\u6703\u64CB\u4F4F\u8F38\u51FA\uFF1B\u300C\u63D0\u9192\u300D\u5EFA\u8B70\u8655\u7406\uFF1B\u300C\u5EFA\u8B70\u300D\u662F\u6821\u5C0D\u627E\u5230\u7684\u53EF\u7591\u8655\uFF0C\u4E0D\u64CB\u8F38\u51FA\uFF1B\u300C\u672A\u57F7\u884C\u300D\u8868\u793A\u6B63\u6587\u9084\u6C92\u6392\u7248\uFF0C\u6216\u5C01\u9762\u7248\u9762\u9084\u5728\u91CF\u6E2C\u3002" })] }), _jsx(CheckTabs, { project: project, current: "overview" }), _jsxs("ul", { className: "q-totals", "aria-label": "\u6AA2\u67E5\u7D50\u679C\u7D71\u8A08", children: [_jsxs("li", { className: "q-total q-error", children: [_jsx("span", { className: "num", children: q.errors }), "\u9700\u4FEE\u6B63"] }), _jsxs("li", { className: "q-total q-warning", children: [_jsx("span", { className: "num", children: q.warnings }), "\u63D0\u9192"] }), _jsxs("li", { className: "q-total q-suggestion", children: [_jsx("span", { className: "num", children: q.suggestions }), "\u5EFA\u8B70"] }), _jsxs("li", { className: "q-total q-not-run", children: [_jsx("span", { className: "num", children: q.notRun }), "\u672A\u57F7\u884C"] })] }), _jsxs("section", { className: "deliver-group", "aria-labelledby": "q-areas", children: [_jsx("h2", { id: "q-areas", className: "group-title", children: "\u6AA2\u67E5\u9805\u76EE" }), _jsxs("div", { className: "quality-filters", children: [_jsxs("label", { children: ["\u6AA2\u67E5\u7B49\u7D1A ", _jsxs("select", { className: "input", value: filter, onChange: (e) => setFilter(e.target.value), children: [_jsx("option", { value: "all", children: "\u5168\u90E8" }), Object.keys(LEVEL_LABEL).map((level) => _jsx("option", { value: level, children: LEVEL_LABEL[level] }, level))] })] }), multi && _jsxs("label", { children: ["\u5206\u518A ", _jsxs("select", { className: "input", value: volumeFilter, onChange: (e) => setVolumeFilter(e.target.value), children: [_jsx("option", { value: "all", children: "\u5168\u90E8\u5206\u518A" }), project.volumes.map((v, i) => _jsx("option", { value: i, children: volumeName(project, i) }, v.id))] })] }), _jsxs("span", { className: "note num", role: "status", children: [shown.length, " / ", q.areas.length, " \u9805"] })] }), shown.length === 0 && _jsx("p", { className: "note", children: "\u76EE\u524D\u6C92\u6709\u7B26\u5408\u7BE9\u9078\u689D\u4EF6\u7684\u6AA2\u67E5\u9805\u76EE\u3002" }), _jsx("ul", { className: "deliver-list", children: shown.map((a) => (_jsxs("li", { className: "deliver-row q-row", children: [_jsx(LevelBadge, { level: a.level }), _jsxs("div", { children: [_jsxs("h3", { children: [multi ? `${volumeName(project, a.volume)}・` : '', a.name, a.stale && _jsx("span", { className: "q-stale", children: "\u5DF2\u904E\u671F" })] }), _jsx("p", { className: "note", children: a.summary })] }), _jsx("a", { className: "btn btn-outline btn-sm", href: routeHref(a.route), onClick: () => useEditor.getState().setVolume(a.volume), children: a.level === 'not-run' ? '去執行' : a.stale ? '重新排版' : '查看' })] }, a.id))) })] }), _jsx("p", { className: "note", children: "\u4E00\u822C PDF \u7531\u700F\u89BD\u5668\u4EE5 RGB \u8F38\u51FA\uFF1B\u5C01\u9762\u53E6\u6709 ICC CMYK \u9EDE\u9663 PDF/X-1a \u7D50\u69CB\u8F38\u51FA\u3002\u6B64\u8655\u7684\u6AA2\u67E5\u4E0D\u7B49\u540C PDF/X \u5408\u898F\u9810\u6AA2\uFF0C\u8ACB\u4F9D\u5370\u5EE0\u8981\u6C42\u4F7F\u7528\u5C08\u696D\u5DE5\u5177\u9A57\u8B49\u3002" }), q.probe] })] }));
}
const SEVERITY_LABEL = { error: '需修正', warning: '提醒', pass: '通過' };
/** 封面的資料檢查（不需要畫布）；版面量測仍在封面設計右側。 */
export function CoverCheck({ project }) {
    const select = useEditor((s) => s.select);
    const outputMode = useEditor((s) => s.outputMode);
    const typeset = useTypesetPages(project.id);
    const { results: layout, probe } = useCoverLayout(project);
    const volumes = useMemo(() => project.volumes.map((_, i) => [...checkContent(project, outputMode, i, typeset), ...(layout[i]?.findings ?? [])].sort((a, b) => SEVERITY_ORDER[a.severity] - SEVERITY_ORDER[b.severity])), [project, outputMode, typeset, layout]);
    const multi = project.volumes.length > 1;
    const pick = (volume, f) => {
        if (!f.field)
            return;
        useEditor.getState().setVolume(volume);
        select(f.field);
        const book = bookOf(project, volume);
        const target = f.field.startsWith('set.') ? 'set' : sectionOf(f.field, flaps(book.spec).back > 0);
        navigate(fieldRoute(project.id, target));
    };
    return (_jsxs("div", { className: "setpage", children: [_jsx(ProjectHeader, { project: project, title: "\u54C1\u8CEA\u6AA2\u67E5" }), _jsxs("main", { className: "set-main quality", children: [_jsxs("header", { className: "set-head", children: [_jsx("h1", { children: "\u5C01\u9762\u6AA2\u67E5" }), _jsxs("p", { className: "note", children: ["\u66F8\u540D\u3001ISBN\u3001\u689D\u78BC\u3001\u5B9A\u50F9\u3001\u66F8\u810A\u5BEC\u5EA6\u8207\u5716\u7247\u89E3\u6790\u5EA6\u7B49\u8CC7\u6599\u6AA2\u67E5\uFF0C\u4EE5\u53CA\u6587\u5B57\u662F\u5426\u6392\u5F97\u4E0B\u3001\u6709\u6C92\u6709\u8D85\u51FA\u5B89\u5168\u5340\u3001\u6709\u6C92\u6709\u7F3A\u5B57\u7684\u7248\u9762\u91CF\u6E2C\uFF08\u8207", _jsx("a", { href: routeHref(projectRoute(project.id, 'cover', 'cover')), children: "\u5C01\u9762\u8A2D\u8A08" }), "\u53F3\u5074\u7684\u5370\u524D\u6AA2\u67E5\u76F8\u540C\uFF09\u3002\u9EDE\u9805\u76EE\u540D\u7A31\u53EF\u8DF3\u5230\u5C0D\u61C9\u6B04\u4F4D\u3002"] })] }), _jsx(CheckTabs, { project: project, current: "cover" }), volumes.map((findings, i) => {
                        const open = findings.filter((f) => f.severity !== 'pass');
                        const passed = findings.filter((f) => f.severity === 'pass');
                        return (_jsxs("section", { className: "deliver-group", "aria-labelledby": `qc-${i}`, children: [_jsxs("h2", { id: `qc-${i}`, className: "group-title", children: [multi ? volumeName(project, i) : '本書', _jsxs("span", { className: "muted num", children: ['　', open.length ? `${open.length} 項待處理` : '沒有待處理的項目', layout[i] ? '' : '（版面量測中）'] })] }), _jsx("ul", { className: "check-list", children: open.map((f) => _jsx(CoverItem, { f: f, onPick: () => pick(i, f) }, f.id)) }), passed.length > 0 && (_jsxs("details", { className: "check-passed", children: [_jsxs("summary", { children: ["\u5DF2\u901A\u904E ", _jsx("span", { className: "num", children: passed.length }), " \u9805"] }), _jsx("ul", { className: "check-list", children: passed.map((f) => _jsx(CoverItem, { f: f, onPick: () => pick(i, f) }, f.id)) })] }))] }, project.volumes[i].id));
                    }), probe] })] }));
}
function CoverItem({ f, onPick }) {
    return (_jsxs("li", { className: `check check-${f.severity}`, children: [_jsx("span", { className: "check-badge", children: SEVERITY_LABEL[f.severity] }), _jsxs("div", { className: "check-body", children: ['field' in f && f.field ? _jsx("button", { type: "button", className: "check-title link-btn", onClick: onPick, children: f.title }) : _jsx("p", { className: "check-title", children: f.title }), _jsx("p", { className: "check-detail", children: f.detail })] })] }));
}
