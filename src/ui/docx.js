import { readInteriorImage } from './interiorFiles';
const MIME_EXT = { 'image/png': 'png', 'image/jpeg': 'jpg', 'image/gif': 'gif', 'image/bmp': 'bmp', 'image/webp': 'webp', 'image/svg+xml': 'svg', 'image/x-emf': 'emf', 'image/x-wmf': 'wmf' };
export async function docxToMarkdown(file) {
    const mammoth = await import('mammoth');
    const base = file.name.replace(/\.[^.]+$/, '').replace(/[^\w\u3400-\u9fff-]+/g, '-').slice(0, 40) || 'word';
    const pending = [];
    const warnings = [];
    let n = 0;
    const result = await mammoth.convertToHtml({ arrayBuffer: await file.arrayBuffer() }, {
        styleMap: ["p[style-name='Title'] => h1:fresh", "p[style-name='Subtitle'] => h2:fresh", "p[style-name='Quote'] => blockquote > p:fresh", "p[style-name='Intense Quote'] => blockquote > p:fresh"],
        convertImage: mammoth.images.imgElement(async (image) => {
            const ext = MIME_EXT[image.contentType] ?? 'png';
            const name = `${base}-${String(++n).padStart(2, '0')}.${ext}`;
            if (ext === 'emf' || ext === 'wmf') {
                warnings.push(`${name} 是 Windows 向量圖（${ext.toUpperCase()}），瀏覽器無法讀取，請在 Word 裡另存成 PNG 再上傳`);
                return { src: name };
            }
            const b64 = await image.read('base64');
            const bytes = Uint8Array.from(atob(b64), (c) => c.charCodeAt(0));
            const f = new File([bytes], name, { type: image.contentType });
            pending.push(readInteriorImage(f, name).catch(() => {
                warnings.push(`圖片 ${name} 讀取失敗`);
                return null;
            }));
            return { src: name };
        }),
    });
    const images = (await Promise.all(pending)).filter((x) => !!x);
    return { md: htmlToMarkdown(result.value), images, warnings };
}
// ---------- HTML → Markdown ----------
const escapeText = (s) => s.replace(/\\/g, '\\\\').replace(/\*/g, '\\*').replace(/`/g, '\\`');
/** 把 mammoth 輸出的 HTML 轉成 Markdown；注釋 [1] 轉成 [^1]，注釋內容放在文末。 */
export function htmlToMarkdown(html) {
    const doc = new DOMParser().parseFromString(`<body>${html}</body>`, 'text/html');
    const notes = [];
    // 注釋清單：<ol><li id="footnote-1"><p>…<a href="#footnote-ref-1">↑</a></p></li></ol>
    for (const li of [...doc.querySelectorAll('li[id^="footnote-"], li[id^="endnote-"]')]) {
        const id = noteId(li.id);
        li.querySelectorAll('a[href^="#footnote-ref-"], a[href^="#endnote-ref-"]').forEach((a) => a.remove());
        const text = [...li.childNodes].map((c) => inline(c)).join(' ').replace(/\s+/g, ' ').trim();
        notes.push(`[^${id}]: ${text}`);
        const ol = li.parentElement;
        li.remove();
        if (ol && !ol.children.length)
            ol.remove();
    }
    const out = [];
    blocks(doc.body, out, 0);
    let md = out.join('\n\n').replace(/\n{3,}/g, '\n\n').trim();
    // 圖片後面緊接「圖 1 …」的段落當圖說
    md = md.replace(/!\[\]\(([^)]+)\)\n\n((?:图|圖|Figure|Fig\.)\s*[\d一二三四五六七八九十]+(?:[-－.．]\d+)?\s*[:：.．]?\s*)([^\n]{1,80})(?=\n|$)/g, '![$3]($1)');
    if (notes.length)
        md += `\n\n${notes.join('\n')}\n`;
    return md;
}
const noteId = (raw) => {
    const m = /(foot|end)note-(?:ref-)?(\d+)/.exec(raw);
    return m ? (m[1] === 'end' ? `e${m[2]}` : m[2]) : raw;
};
function inline(node) {
    if (node.nodeType === Node.TEXT_NODE)
        return escapeText((node.textContent ?? '').replace(/\s*\n\s*/g, ' '));
    if (!(node instanceof HTMLElement))
        return '';
    const tag = node.tagName.toLowerCase();
    const inner = () => [...node.childNodes].map(inline).join('');
    switch (tag) {
        case 'strong':
        case 'b': {
            const t = inner();
            return t.trim() ? `**${t}**` : t;
        }
        case 'em':
        case 'i': {
            const t = inner();
            return t.trim() ? `*${t}*` : t;
        }
        case 'sup': {
            const a = node.querySelector('a[href^="#footnote-"], a[href^="#endnote-"]');
            if (a)
                return `[^${noteId(a.getAttribute('href').slice(1))}]`;
            const t = inner();
            return /\s/.test(t) ? `<sup>${t}</sup>` : `^${t}^`;
        }
        case 'sub': {
            const t = inner();
            return /\s/.test(t) ? `<sub>${t}</sub>` : `~${t}~`;
        }
        case 'a': {
            const href = node.getAttribute('href') ?? '';
            if (/^#(foot|end)note-\d/.test(href))
                return `[^${noteId(href.slice(1))}]`;
            return inner();
        }
        case 'br':
            return '<br>';
        case 'img':
            return '';
        default:
            return inner();
    }
}
function blocks(el, out, depth) {
    for (const child of [...el.children]) {
        const tag = child.tagName.toLowerCase();
        if (/^h[1-6]$/.test(tag)) {
            const text = inline(child).trim();
            if (text)
                out.push(`${'#'.repeat(Number(tag[1]))} ${text.replace(/\*\*/g, '')}`);
        }
        else if (tag === 'p') {
            const imgs = [...child.querySelectorAll('img')];
            const text = inline(child).trim();
            for (const img of imgs)
                out.push(`![](${img.getAttribute('src')})`);
            if (text)
                out.push(text);
        }
        else if (tag === 'blockquote') {
            const inner = [];
            blocks(child, inner, depth);
            out.push(inner.map((b) => b.split('\n').map((l) => `> ${l}`).join('\n')).join('\n>\n'));
        }
        else if (tag === 'ul' || tag === 'ol') {
            out.push(list(child, depth));
        }
        else if (tag === 'table') {
            out.push(table(child));
        }
        else {
            blocks(child, out, depth);
        }
    }
}
function list(el, depth) {
    const ordered = el.tagName.toLowerCase() === 'ol';
    const lines = [];
    [...el.children].forEach((li, i) => {
        if (li.tagName.toLowerCase() !== 'li')
            return;
        const nested = [...li.children].filter((c) => /^(ul|ol)$/i.test(c.tagName));
        nested.forEach((c) => c.remove());
        const text = [...li.childNodes].map(inline).join('').replace(/\s+/g, ' ').trim();
        lines.push(`${'  '.repeat(depth)}${ordered ? `${i + 1}.` : '-'} ${text}`);
        for (const c of nested)
            lines.push(list(c, depth + 1));
    });
    return lines.join('\n');
}
function table(t) {
    const rows = [...t.rows].map((r) => [...r.cells].map((c) => [...c.childNodes].map(inline).join(' ').replace(/\s+/g, ' ').replace(/\|/g, '\\|').trim()));
    if (!rows.length)
        return '';
    const width = Math.max(...rows.map((r) => r.length));
    const pad = (r) => [...r, ...Array(width - r.length).fill('')];
    const [head, ...body] = rows.map(pad);
    return [`| ${head.join(' | ')} |`, `| ${Array(width).fill('---').join(' | ')} |`, ...body.map((r) => `| ${r.join(' | ')} |`)].join('\n');
}
