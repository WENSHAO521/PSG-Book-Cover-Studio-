/**
 * Word（.docx）轉 Markdown：用 mammoth 讀出語意化 HTML（標題、粗斜體、清單、表格、圖片、注釋），
 * 再轉成內文排版用的 Markdown。mammoth 只在匯入 Word 時才載入。
 */
import type { InteriorImage } from '../core/types';
import { readInteriorImage } from './interiorFiles';

const MIME_EXT: Record<string, string> = { 'image/png': 'png', 'image/jpeg': 'jpg', 'image/gif': 'gif', 'image/bmp': 'bmp', 'image/webp': 'webp', 'image/svg+xml': 'svg', 'image/x-emf': 'emf', 'image/x-wmf': 'wmf' };

export interface DocxResult {
  md: string;
  images: InteriorImage[];
  warnings: string[];
}

/**
 * Word 存 SVG 圖時，a:blip 指向一張低解析度的 PNG 備用圖，SVG 原檔放在它的 asvg:svgBlip 擴充裡。
 * mammoth 只讀 a:blip，所以這裡先從 docx 找出「PNG 備用圖 → SVG 原檔」，匯入時改用 SVG，印出來才是向量。
 * 以 PNG 的內容（base64）對應，不靠圖片順序。
 */
export async function docxSvgOriginals(data: ArrayBuffer | Uint8Array): Promise<Map<string, string>> {
  const out = new Map<string, string>();
  const { default: JSZip } = await import('jszip');
  const zip = await JSZip.loadAsync(data);
  const parts = Object.keys(zip.files).filter((n) => /^word\/[^/]+\.xml$/i.test(n));
  for (const part of parts) {
    const xml = await zip.file(part)?.async('string');
    if (!xml || !/svgBlip/i.test(xml)) continue;
    const relsXml = await zip.file(part.replace(/^word\/([^/]+)$/, 'word/_rels/$1.rels'))?.async('string');
    if (!relsXml) continue;
    const rels = new Map<string, string>();
    for (const m of relsXml.matchAll(/<Relationship\b[^>]*>/gi)) {
      const id = /\bId="([^"]+)"/.exec(m[0])?.[1];
      const target = /\bTarget="([^"]+)"/.exec(m[0])?.[1];
      if (!id || !target || /\bTargetMode="External"/i.test(m[0])) continue;
      rels.set(id, target.startsWith('/') ? target.slice(1) : `word/${target}`.replace(/\/[^/]+\/\.\.\//g, '/'));
    }
    for (const m of xml.matchAll(/<a:blip\b([^>]*?)(?:\/>|>([\s\S]*?)<\/a:blip>)/g)) {
      const png = rels.get(/\br:embed="([^"]+)"/.exec(m[1] ?? '')?.[1] ?? '');
      const svg = rels.get(/svgBlip\b[^>]*?\br:embed="([^"]+)"/.exec(m[2] ?? '')?.[1] ?? '');
      if (!png || !svg || !/\.svg$/i.test(svg)) continue;
      const [pngB64, svgText] = await Promise.all([zip.file(png)?.async('base64'), zip.file(svg)?.async('string')]);
      if (pngB64 && svgText) out.set(pngB64, svgText);
    }
  }
  return out;
}

export async function docxToMarkdown(file: File): Promise<DocxResult> {
  const mammoth = await import('mammoth');
  const data = await file.arrayBuffer();
  const svgOriginals = await docxSvgOriginals(data).catch(() => new Map<string, string>());
  const base = file.name.replace(/\.[^.]+$/, '').replace(/[^\w\u3400-\u9fff-]+/g, '-').slice(0, 40) || 'word';
  const pending: Promise<InteriorImage | null>[] = [];
  const warnings: string[] = [];
  let n = 0;
  const result = await mammoth.convertToHtml(
    { arrayBuffer: data },
    {
      styleMap: ["p[style-name='Title'] => h1:fresh", "p[style-name='Subtitle'] => h2:fresh", "p[style-name='Quote'] => blockquote > p:fresh", "p[style-name='Intense Quote'] => blockquote > p:fresh"],
      convertImage: mammoth.images.imgElement(async (image) => {
        const b64 = await image.read('base64');
        const svgText = svgOriginals.get(b64);
        const ext = svgText ? 'svg' : MIME_EXT[image.contentType] ?? 'png';
        const name = `${base}-${String(++n).padStart(2, '0')}.${ext}`;
        if (svgText) {
          // Word 裡有 SVG 原檔：用它，不用低解析度的 PNG 備用圖
          const f = new File([svgText], name, { type: 'image/svg+xml' });
          pending.push(readInteriorImage(f, name).catch(() => {
            warnings.push(`圖片 ${name} 的 SVG 原檔讀取失敗`);
            return null;
          }));
          return { src: name };
        }
        if (ext === 'emf' || ext === 'wmf') {
          warnings.push(`${name} 是 Windows 向量圖（${ext.toUpperCase()}），瀏覽器無法讀取，請在 Word 裡另存成 PNG 再上傳`);
          return { src: name };
        }
        const bytes = Uint8Array.from(atob(b64), (c) => c.charCodeAt(0));
        const f = new File([bytes], name, { type: image.contentType });
        pending.push(readInteriorImage(f, name).catch(() => {
          warnings.push(`圖片 ${name} 讀取失敗`);
          return null;
        }));
        return { src: name };
      }),
    },
  );
  const images = (await Promise.all(pending)).filter((x): x is InteriorImage => !!x);
  return { md: htmlToMarkdown(result.value), images, warnings };
}

// ---------- HTML → Markdown ----------

const escapeText = (s: string) => s.replace(/\\/g, '\\\\').replace(/\*/g, '\\*').replace(/`/g, '\\`');

/** 把 mammoth 輸出的 HTML 轉成 Markdown；注釋 [1] 轉成 [^1]，注釋內容放在文末。 */
export function htmlToMarkdown(html: string): string {
  const doc = new DOMParser().parseFromString(`<body>${html}</body>`, 'text/html');
  const notes: string[] = [];
  // 注釋清單：<ol><li id="footnote-1"><p>…<a href="#footnote-ref-1">↑</a></p></li></ol>
  for (const li of [...doc.querySelectorAll<HTMLLIElement>('li[id^="footnote-"], li[id^="endnote-"]')]) {
    const id = noteId(li.id);
    li.querySelectorAll('a[href^="#footnote-ref-"], a[href^="#endnote-ref-"]').forEach((a) => a.remove());
    const text = [...li.childNodes].map((c) => inline(c)).join(' ').replace(/\s+/g, ' ').trim();
    notes.push(`[^${id}]: ${text}`);
    const ol = li.parentElement;
    li.remove();
    if (ol && !ol.children.length) ol.remove();
  }
  const out: string[] = [];
  blocks(doc.body, out, 0);
  let md = out.join('\n\n').replace(/\n{3,}/g, '\n\n').trim();
  // 圖片後面緊接「圖 1 …」的段落當圖說
  md = md.replace(/!\[\]\(([^)]+)\)\n\n((?:图|圖|Figure|Fig\.)\s*[\d一二三四五六七八九十]+(?:[-－.．]\d+)?\s*[:：.．]?\s*)([^\n]{1,80})(?=\n|$)/g, '![$3]($1)');
  if (notes.length) md += `\n\n${notes.join('\n')}\n`;
  return md;
}

const noteId = (raw: string) => {
  const m = /(foot|end)note-(?:ref-)?(\d+)/.exec(raw);
  return m ? (m[1] === 'end' ? `e${m[2]}` : m[2]!) : raw;
};

function inline(node: Node): string {
  if (node.nodeType === Node.TEXT_NODE) return escapeText((node.textContent ?? '').replace(/\s*\n\s*/g, ' '));
  if (!(node instanceof HTMLElement)) return '';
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
      if (a) return `[^${noteId(a.getAttribute('href')!.slice(1))}]`;
      const t = inner();
      return /\s/.test(t) ? `<sup>${t}</sup>` : `^${t}^`;
    }
    case 'sub': {
      const t = inner();
      return /\s/.test(t) ? `<sub>${t}</sub>` : `~${t}~`;
    }
    case 'a': {
      const href = node.getAttribute('href') ?? '';
      if (/^#(foot|end)note-\d/.test(href)) return `[^${noteId(href.slice(1))}]`;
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

function blocks(el: Element, out: string[], depth: number) {
  for (const child of [...el.children]) {
    const tag = child.tagName.toLowerCase();
    if (/^h[1-6]$/.test(tag)) {
      const text = inline(child).trim();
      if (text) out.push(`${'#'.repeat(Number(tag[1]))} ${text.replace(/\*\*/g, '')}`);
    } else if (tag === 'p') {
      const imgs = [...child.querySelectorAll('img')];
      const text = inline(child).trim();
      for (const img of imgs) out.push(`![](${img.getAttribute('src')})`);
      if (text) out.push(text);
    } else if (tag === 'blockquote') {
      const inner: string[] = [];
      blocks(child, inner, depth);
      out.push(inner.map((b) => b.split('\n').map((l) => `> ${l}`).join('\n')).join('\n>\n'));
    } else if (tag === 'ul' || tag === 'ol') {
      out.push(list(child, depth));
    } else if (tag === 'table') {
      out.push(table(child as HTMLTableElement));
    } else {
      blocks(child, out, depth);
    }
  }
}

function list(el: Element, depth: number): string {
  const ordered = el.tagName.toLowerCase() === 'ol';
  const lines: string[] = [];
  [...el.children].forEach((li, i) => {
    if (li.tagName.toLowerCase() !== 'li') return;
    const nested = [...li.children].filter((c) => /^(ul|ol)$/i.test(c.tagName));
    nested.forEach((c) => c.remove());
    const text = [...li.childNodes].map(inline).join('').replace(/\s+/g, ' ').trim();
    lines.push(`${'  '.repeat(depth)}${ordered ? `${i + 1}.` : '-'} ${text}`);
    for (const c of nested) lines.push(list(c, depth + 1));
  });
  return lines.join('\n');
}

function table(t: HTMLTableElement): string {
  const rows = [...t.rows].map((r) => [...r.cells].map((c) => [...c.childNodes].map(inline).join(' ').replace(/\s+/g, ' ').replace(/\|/g, '\\|').trim()));
  if (!rows.length) return '';
  const width = Math.max(...rows.map((r) => r.length));
  const pad = (r: string[]) => [...r, ...Array(width - r.length).fill('')];
  const [head, ...body] = rows.map(pad);
  return [`| ${head!.join(' | ')} |`, `| ${Array(width).fill('---').join(' | ')} |`, ...body.map((r) => `| ${r.join(' | ')} |`)].join('\n');
}
