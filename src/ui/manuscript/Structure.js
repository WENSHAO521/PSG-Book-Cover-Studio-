import { jsxs as _jsxs, jsx as _jsx, Fragment as _Fragment } from "react/jsx-runtime";
import { useMemo } from 'react';
import { chapterTitle, ensureInterior, findImage, wordCount } from '../../core/interior';
import { chapterRole, detectRole, firstTitle, roleStatus } from '../../core/structure';
import { volumeName } from '../../core/project';
import { figureRefs } from '../../interior/check';
import { useEditor } from '../store';
const KIND_LABEL = { front: '書前', body: '正文', back: '書後' };
/** 稿件裡的二級標題（節），給結構樹用；略過程式碼區塊。 */
export function sectionHeadings(md) {
    const out = [];
    let fence = false;
    for (const line of md.split('\n')) {
        if (/^\s*(```|~~~)/.test(line))
            fence = !fence;
        else if (!fence) {
            const m = /^##\s+(.+?)\s*#*\s*$/.exec(line);
            if (m)
                out.push(m[1].replace(/\s*\{#[^}]*\}\s*$/, ''));
        }
    }
    return out;
}
/**
 * 全書結構：冊 → 書前／正文／書後 → 章 → 節。
 * 點章節打開稿件；其他冊的章節先切到那一冊。
 * 正文的一級標題可能是編或章：自動判定只採用有明確編號的編，說不準的標「待確認」，可手動指定（不改原稿標題）。
 */
export function StructureTree({ project, interior, volume, onOpen }) {
    const setVolume = useEditor((s) => s.setVolume);
    const edit = useEditor((s) => s.edit);
    const setRole = (c, role) => edit(`interior.role.${c.id}`, (p) => {
        const ch = ensureInterior(p).chapters.find((x) => x.id === c.id);
        if (!ch)
            return;
        if (role)
            ch.role = role;
        else
            delete ch.role;
    });
    const pending = interior.chapters.filter((c) => roleStatus(c) === 'pending').length;
    const volumes = useMemo(() => project.volumes.map((v, i) => {
        const chapters = interior.chapters.filter((c) => c.volume === i);
        return { id: v.id, i, chapters, words: chapters.reduce((n, c) => n + wordCount(c.md), 0) };
    }), [project.volumes, interior.chapters]);
    const multi = project.volumes.length > 1;
    const total = volumes.reduce((n, v) => n + v.words, 0);
    return (_jsxs("details", { className: "group ms-tree", open: !multi || undefined, children: [_jsxs("summary", { className: "group-title", children: ["\u66F8\u7C4D\u7D50\u69CB ", _jsxs("span", { className: "muted num", children: [interior.chapters.length, " \u7AE0 \u00B7 ", total.toLocaleString('zh-Hant'), " \u5B57"] }), pending > 0 && _jsxs("span", { className: "ms-pending", children: [pending, " \u8655\u5F85\u78BA\u8A8D"] })] }), _jsx("ol", { className: "ms-vols", children: volumes.map((v) => (_jsxs("li", { className: v.i === volume ? 'is-current' : undefined, children: [multi && (_jsxs("button", { type: "button", className: "link-btn ms-vol", "aria-current": v.i === volume ? 'true' : undefined, onClick: () => setVolume(v.i), children: [volumeName(project, v.i), " ", _jsxs("span", { className: "muted num", children: [v.chapters.length, " \u7AE0 \u00B7 ", v.words.toLocaleString('zh-Hant'), " \u5B57"] })] })), (v.i === volume || !multi) && (_jsx("ol", { className: "ms-chapters", children: v.chapters.map((c, k) => {
                                const heads = sectionHeadings(c.md);
                                const kindStart = v.chapters[k - 1]?.kind !== c.kind;
                                const role = chapterRole(c);
                                const status = roleStatus(c);
                                const inPart = c.kind === 'body' && role === 'chapter' && v.chapters.slice(0, k).some((x) => x.kind === 'body' && chapterRole(x) === 'part');
                                const title = chapterTitle(c.md) || '（沒有章名）';
                                return (_jsxs("li", { className: `${role === 'part' ? 'ms-part' : ''}${inPart ? ' ms-in-part' : ''}`, children: [kindStart && _jsx("p", { className: "ms-kind", children: KIND_LABEL[c.kind] }), _jsxs("div", { className: "ms-row", children: [_jsx("button", { type: "button", className: "link-btn ms-ch", onClick: () => onOpen(c.id), children: title }), c.kind === 'body' && (_jsxs(_Fragment, { children: [status === 'pending' && _jsx("span", { className: "ms-pending", title: detectRole(firstTitle(c.md)).reason, children: "\u5F85\u78BA\u8A8D" }), _jsxs("select", { className: "ms-role", "aria-label": `${title}的結構`, value: c.role ?? '', onChange: (e) => setRole(c, e.target.value), children: [_jsxs("option", { value: "", children: ["\u81EA\u52D5\uFF08", role === 'part' ? '編' : '章', "\uFF09"] }), _jsx("option", { value: "part", children: "\u7DE8" }), _jsx("option", { value: "chapter", children: "\u7AE0" })] })] }))] }), heads.length > 0 && (_jsx("ul", { className: "ms-heads", children: heads.map((h, j) => _jsx("li", { children: h }, j)) }))] }, c.id));
                            }) }))] }, v.id))) })] }));
}
/** 稿件引用了、但圖片庫裡沒有的圖片。 */
export function missingImages(interior) {
    const out = [];
    for (const c of interior.chapters) {
        for (const ref of figureRefs(c.md)) {
            if (!findImage(interior.images, ref.src))
                out.push({ chapter: c.id, title: chapterTitle(c.md) || '未命名章節', src: ref.src });
        }
    }
    return out;
}
export function MissingImages({ interior, onOpen }) {
    const list = missingImages(interior);
    if (!list.length)
        return null;
    return (_jsxs("section", { className: "group ms-missing", "aria-labelledby": "ms-missing-title", children: [_jsxs("h2", { id: "ms-missing-title", className: "group-title", children: ["\u7F3A\u5716 ", _jsx("span", { className: "num", children: list.length })] }), _jsx("p", { className: "note", children: "\u7A3F\u4EF6\u5F15\u7528\u4E86\u9019\u4E9B\u6A94\u540D\uFF0C\u4F46\u5716\u7247\u5EAB\u88E1\u6C92\u6709\u3002\u4E0A\u50B3\u540C\u540D\u5716\u7247\uFF0C\u6216\u9EDE\u7AE0\u540D\u56DE\u5230\u7A3F\u4EF6\u6539\u6B63\u6A94\u540D\u3002" }), _jsx("ul", { className: "ms-missing-list", children: list.map((m) => (_jsxs("li", { children: [_jsx("code", { children: m.src }), _jsx("button", { type: "button", className: "link-btn", onClick: () => onOpen(m.chapter), children: m.title })] }, `${m.chapter}-${m.src}`))) })] }));
}
