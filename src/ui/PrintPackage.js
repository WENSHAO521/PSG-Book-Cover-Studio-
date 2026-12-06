import { jsxs as _jsxs, jsx as _jsx } from "react/jsx-runtime";
import { useRef, useState } from 'react';
import { geometry } from '../core/geometry';
import { bibCsv, onix } from '../core/metadata';
import { authorNames, bookOf, fullTitle, volumeName } from '../core/project';
import { specSheet } from '../core/specsheet';
import { finishPdf } from './pdfFinish';
/** 正文校樣版四周的裁切線區（與正文輸出對話框相同）。 */
const INTERIOR_SLUG = 12;
const safe = (s) => s.replace(/[\\/:*?"<>|]/g, '_');
/** 這本書所有可能出現在交印 PDF 裡的成品尺寸：每冊的封面（含精裝書殼）與正文。 */
export function packageTargets(project) {
    const cover = [];
    const interior = [];
    project.volumes.forEach((_, i) => {
        const name = project.volumes.length > 1 ? volumeName(project, i) : '';
        for (const part of ['jacket', 'case']) {
            const b = bookOf(project, i, part);
            if (part === 'case' && !b.spec.hardcover?.enabled)
                continue;
            for (const mode of ['print', 'proof']) {
                const g = geometry(b.spec, mode);
                cover.push({ trimWidth: g.trim.width, trimHeight: g.trim.height, bleed: g.bleed, insets: [g.offset], label: `${name}${part === 'case' ? '書殼' : '封面'}` });
            }
        }
        const block = bookOf(project, i).block;
        interior.push({ trimWidth: block.trimWidth, trimHeight: block.trimHeight, bleed: 0, insets: [0, INTERIOR_SLUG], label: `${name}內文` });
        // 正文輸出可勾「四周加 3 mm 出血」
        interior.push({ trimWidth: block.trimWidth, trimHeight: block.trimHeight, bleed: 3, insets: [3], label: `${name}內文（含出血）` });
    });
    return { cover, interior };
}
/** 逐檔加框並打包；拆出來方便測試。onProgress 給畫面顯示進度。 */
export async function buildPrintPackage(project, inputs, onProgress) {
    const title = safe(fullTitle(project.content) || project.name || 'book');
    const { cover, interior } = packageTargets(project);
    const { default: JSZip } = await import('jszip');
    const zip = new JSZip();
    const files = [];
    const meta = { author: authorNames(project.content).join('、'), subject: project.content.subtitle, keywords: project.content.keywords };
    const used = new Set();
    for (const [n, input] of inputs.entries()) {
        onProgress?.(`處理第 ${n + 1} / ${inputs.length} 個檔案…`);
        // 先只用封面尺寸認一次：有任何一頁對上就當封面檔，否則當內文（含版權頁）
        const asCover = await finishPdf(input.data.slice(0), { ...meta, targets: cover, title: `${fullTitle(project.content) || project.name}（封面）` });
        const isCover = asCover.matched > 0;
        const r = isCover ? asCover : await finishPdf(input.data, { ...meta, targets: interior, title: fullTitle(project.content) || project.name });
        const base = safe(input.name.replace(/\.pdf$/i, '').replace(/_交印$/, ''));
        let name = `${base}_交印.pdf`;
        for (let k = 2; used.has(name); k++)
            name = `${base}_${k}_交印.pdf`;
        used.add(name);
        zip.file(name, r.bytes);
        files.push({ name, kind: isCover ? '封面' : r.matched ? '內文' : '未認出', total: r.total, matched: r.matched, sizes: r.sizes });
    }
    zip.file(`${title}_印製規格單.txt`, specSheet(project));
    zip.file(`${title}_書目.csv`, bibCsv([project]));
    if (project.volumes.some((v) => v.isbn.trim()))
        zip.file(`${title}.onix.xml`, onix([project], project.content.publisherZh));
    onProgress?.('打包中…');
    return { bytes: await zip.generateAsync({ type: 'uint8array', compression: 'DEFLATE' }), files, zipName: `${title}_交印包.zip` };
}
/**
 * 一鍵交印包：把從封面、正文、版權頁輸出存下的 PDF 一次拖進來，
 * 逐檔依頁面尺寸認出是封面還是內文，寫入裁切框與出血框，連同印製規格單、書目 CSV、ONIX 打包成一個 ZIP。
 * 全部在瀏覽器裡處理，檔案不上傳。
 */
export function PrintPackage({ project }) {
    const input = useRef(null);
    const [state, setState] = useState({ kind: 'idle' });
    const [over, setOver] = useState(false);
    const run = async (list) => {
        const pdfs = list.filter((f) => /\.pdf$/i.test(f.name) || f.type === 'application/pdf');
        if (!pdfs.length) {
            setState({ kind: 'error', text: '請選擇 PDF 檔，可以一次選多個。' });
            return;
        }
        try {
            const inputs = await Promise.all(pdfs.map(async (f) => ({ name: f.name, data: await f.arrayBuffer() })));
            const pkg = await buildPrintPackage(project, inputs, (text) => setState({ kind: 'busy', text }));
            const url = URL.createObjectURL(new Blob([pkg.bytes], { type: 'application/zip' }));
            const a = document.createElement('a');
            a.href = url;
            a.download = pkg.zipName;
            document.body.append(a);
            a.click();
            a.remove();
            setTimeout(() => URL.revokeObjectURL(url), 2000);
            setState({ kind: 'done', files: pkg.files, zip: pkg.zipName });
        }
        catch (e) {
            setState({ kind: 'error', text: e instanceof Error && /encrypt/i.test(e.message) ? '有 PDF 設了密碼保護，無法處理。' : '有 PDF 讀不了，請確認是從列印視窗「另存為 PDF」存下的檔案。' });
        }
    };
    const busy = state.kind === 'busy';
    return (_jsxs("div", { className: "print-package", children: [_jsxs("p", { className: "note", children: ["\u5148\u5728\u5C01\u9762\u3001\u6B63\u6587\u3001\u7248\u6B0A\u9801\u5404\u81EA\u6309\u300C\u5217\u5370\u70BA PDF\u300D\u5B58\u597D\u6A94\u6848\uFF0C\u518D\u628A\u9019\u4E9B PDF \u4E00\u6B21\u62D6\u9032\u4F86\u3002\u6703\u4F9D\u9801\u9762\u5C3A\u5BF8\u8A8D\u51FA\u5C01\u9762\u6216\u5167\u6587\uFF0C\u52A0\u4E0A\u88C1\u5207\u6846\uFF08TrimBox\uFF09\u8207\u51FA\u8840\u6846\uFF08BleedBox\uFF09\uFF0C\u9023\u540C\u5370\u88FD\u898F\u683C\u55AE\u3001\u66F8\u76EE CSV", project.volumes.some((v) => v.isbn.trim()) ? '、ONIX' : '', " \u6253\u5305\u6210\u4E00\u500B ZIP\u3002\u6A94\u6848\u53EA\u5728\u9019\u53F0\u96FB\u8166\u8655\u7406\uFF0C\u4E0D\u6703\u4E0A\u50B3\u3002"] }), _jsx("button", { type: "button", className: `drop-zone${over ? ' is-over' : ''}`, onClick: () => input.current?.click(), onDragOver: (e) => { e.preventDefault(); setOver(true); }, onDragLeave: () => setOver(false), onDrop: (e) => { e.preventDefault(); setOver(false); void run([...e.dataTransfer.files]); }, disabled: busy, children: busy ? state.text : '選擇或拖入封面、正文、版權頁 PDF（可多選）' }), _jsx("input", { ref: input, type: "file", accept: "application/pdf,.pdf", multiple: true, hidden: true, "aria-label": "\u9078\u64C7\u4EA4\u5370 PDF", onChange: (e) => { void run([...(e.target.files ?? [])]); e.target.value = ''; } }), state.kind === 'done' && (_jsxs("div", { role: "status", children: [_jsxs("p", { className: "note", children: ["\u5DF2\u4E0B\u8F09 ", state.zip, "\uFF1A"] }), _jsxs("ul", { className: "print-package-list", children: [state.files.map((f) => (_jsxs("li", { className: f.matched < f.total ? 'is-warn' : undefined, children: [_jsx("strong", { children: f.kind }), " ", f.name, "\uFF1A", f.matched === f.total ? `${f.total} 頁都加上裁切框與出血框（${f.sizes.join('、')}）` : `只有 ${f.matched} / ${f.total} 頁對得上書稿開本，其餘頁面保持原樣；請確認列印時縮放 100%，且是這本書目前的開本`] }, f.name))), _jsxs("li", { children: ["\u5370\u88FD\u898F\u683C\u55AE\u3001\u66F8\u76EE CSV", project.volumes.some((v) => v.isbn.trim()) ? '、ONIX 3.0' : ''] })] })] })), state.kind === 'error' && _jsx("p", { className: "note is-warn", role: "alert", children: state.text })] }));
}
