import type { InteriorLayout } from '../core/types';
import { pageHTML, type ComposedVolume } from './compose';
import { bookClass, bookVars, type PageSize, PX_PER_MM } from './engine';
import { esc } from './render';

/** Experimental fixed-layout packing boundary. Caller must supply an EPUB-specific
 * composition (including its own copyright page), offline stylesheet and licensed
 * resources. This module is intentionally not wired to formal export yet. */
export interface FixedEpubPage {
  html: string;
  folio: string;
}
export interface FixedEpubNav {
  page: number;
  label: string;
}
export interface FixedEpubAsset {
  /** Package-relative path, also used by page and stylesheet references. */
  path: string;
  mediaType: 'image/png' | 'image/jpeg' | 'image/gif' | 'image/svg+xml' | 'image/webp' | 'font/woff2' | 'font/otf' | 'font/ttf';
  bytes: Uint8Array;
}
export interface FixedEpubOptions {
  title: string;
  identifier: string;
  language: string;
  direction: 'ltr' | 'rtl';
  width: number;
  height: number;
  pages: readonly FixedEpubPage[];
  toc: readonly FixedEpubNav[];
  css: string;
  assets?: readonly FixedEpubAsset[];
  now?: Date;
}
const XHTML = 'http://www.w3.org/1999/xhtml';
const pageName = (i: number) => 'p' + String(i + 1).padStart(5, '0') + '.xhtml';
const xml = (s: string) => '<?xml version="1.0" encoding="UTF-8"?>\n' + s;
const attr = (s: string) => esc(s).replace(/"/g, '&quot;');

/** Reuse the same leaf markup, resolved variables and exact millimetre geometry
 * as BookPreview. No canvas snapshots; chapter text remains DOM text.
 * This adapter alone is not proof of print/EPUB visual parity. */
export function fixedComposition(volume: Pick<ComposedVolume, 'pages' | 'contents'>, layout: InteriorLayout, size: PageSize) {
  if (volume.pages.some(page => page.overflow)) throw new Error('固定版式 EPUB 不允許溢出版面');
  const vars = Object.entries(bookVars(layout, size)).map(([key, value]) => key + ':' + value).join(';');
  return {
    width: Math.round(size.width * PX_PER_MM),
    height: Math.round(size.height * PX_PER_MM),
    pages: volume.pages.map((page, i) => ({
      folio: page.folio,
      html: '<div class="' + attr(bookClass(layout)) + '" style="' + attr(vars) + '">' + pageHTML(page, i) + '</div>',
    })),
    toc: volume.contents.map(entry => ({ page: entry.page, label: [entry.num, entry.text].filter(Boolean).join(' ') })),
  };
}

function safeAssetPath(path: string) {
  return /^(images|fonts)\/[a-zA-Z0-9][a-zA-Z0-9._-]*$/.test(path);
}

export async function buildFixedEpub(opt: FixedEpubOptions): Promise<Uint8Array> {
  if (!Number.isSafeInteger(opt.width) || !Number.isSafeInteger(opt.height) || opt.width <= 0 || opt.height <= 0) throw new Error('固定版式 EPUB 頁面尺寸無效');
  if (!opt.pages.length || !opt.title.trim() || !opt.identifier.trim() || !opt.language.trim()) throw new Error('固定版式 EPUB 缺少必要資料');
  if (opt.toc.some(entry => !Number.isSafeInteger(entry.page) || entry.page < 0 || entry.page >= opt.pages.length || !entry.label.trim())) throw new Error('固定版式 EPUB 目錄頁碼無效');
  const assets = opt.assets ?? [];
  const names = new Set<string>();
  for (const asset of assets) {
    if (!safeAssetPath(asset.path) || names.has(asset.path) || !asset.bytes.length) throw new Error('固定版式 EPUB 資源路徑或內容無效：' + asset.path);
    names.add(asset.path);
  }
  // At this experimental boundary, only package-relative CSS URLs are allowed.
  // Production export must additionally resolve all fonts/images and their rights.
  if (/@import\b/i.test(opt.css)) throw new Error('固定版式 EPUB 不允許外部 CSS 匯入');
  for (const match of opt.css.matchAll(/url\(\s*["']?([^"')]+)["']?\s*\)/gi)) {
    if (!names.has(match[1]!.trim())) throw new Error('固定版式 EPUB 樣式資源未打包：' + match[1]);
  }
  const docs = opt.pages.map((page, i) => {
    // The shared print renderer emits HTML, not necessarily well-formed XML.
    // Parse HTML then serialize DOM nodes as XHTML, preserving text and SVG/MathML namespaces.
    const source = new DOMParser().parseFromString(page.html, 'text/html');
    if (source.querySelector('script,iframe,object,embed,form,base,link,style,meta')) throw new Error('固定版式 EPUB 含不支援的頁面元素');
    for (const el of Array.from(source.body.querySelectorAll('*'))) {
      for (const a of Array.from(el.attributes)) {
        if (/^on/i.test(a.localName) || (a.localName === 'style' && /url\s*\(/i.test(a.value))) throw new Error('固定版式 EPUB 含未處理的頁面資源或事件');
      }
      const src = el.getAttribute('src');
      if (src !== null && (!src.startsWith('../') || !names.has(src.slice(3)))) throw new Error('固定版式 EPUB 頁面資源未打包：' + src);
      const href = el.getAttribute('href') ?? el.getAttributeNS('http://www.w3.org/1999/xlink', 'href');
      if (href && !href.startsWith('#') && (!href.startsWith('../') || !names.has(href.slice(3)))) throw new Error('固定版式 EPUB 頁面連結尚未轉換：' + href);
    }
    const doc = document.implementation.createDocument(XHTML, 'html', null);
    const root = doc.documentElement;
    root.setAttribute('lang', opt.language);
    root.setAttributeNS('http://www.w3.org/XML/1998/namespace', 'xml:lang', opt.language);
    root.setAttribute('dir', opt.direction);
    const head = doc.createElementNS(XHTML, 'head');
    const title = doc.createElementNS(XHTML, 'title');
    title.textContent = page.folio || String(i + 1);
    head.append(title);
    const viewport = doc.createElementNS(XHTML, 'meta');
    viewport.setAttribute('name', 'viewport');
    viewport.setAttribute('content', 'width=' + opt.width + ',height=' + opt.height);
    head.append(viewport);
    const css = doc.createElementNS(XHTML, 'link');
    css.setAttribute('rel', 'stylesheet');
    css.setAttribute('href', '../fixed.css');
    head.append(css);
    root.append(head, doc.importNode(source.body, true));
    return {
      name: pageName(i),
      text: xml(new XMLSerializer().serializeToString(doc)),
      properties: [source.querySelector('svg') ? 'svg' : '', source.querySelector('math') ? 'mathml' : ''].filter(Boolean).join(' '),
    };
  });
  const toc = opt.toc.length ? opt.toc : [{ page: 0, label: opt.title }];
  const links = (entries: readonly FixedEpubNav[]) => entries.map(entry => '<li><a href="text/' + pageName(entry.page) + '">' + esc(entry.label) + '</a></li>').join('');
  const pageList = opt.pages.flatMap((page, i) => page.folio.trim() ? [{page:i,label:page.folio}] : []);
  const nav = xml('<html xmlns="' + XHTML + '" xmlns:epub="http://www.idpf.org/2007/ops" lang="' + attr(opt.language) + '" xml:lang="' + attr(opt.language) + '"><head><title>' + esc(opt.title) + '</title></head><body><nav epub:type="toc" id="toc"><h1>' + esc(opt.title) + '</h1><ol>' + links(toc) + '</ol></nav>' + (pageList.length ? '<nav epub:type="page-list" id="pages"><ol>' + links(pageList) + '</ol></nav>' : '') + '</body></html>');
  const modified = (opt.now ?? new Date()).toISOString().replace(/\.\d+Z$/, 'Z');
  const manifest = [
    '<item id="nav" href="nav.xhtml" media-type="application/xhtml+xml" properties="nav"/>',
    '<item id="css" href="fixed.css" media-type="text/css"/>',
    ...docs.map((d, i) => '<item id="p' + i + '" href="text/' + d.name + '" media-type="application/xhtml+xml"' + (d.properties ? ' properties="' + d.properties + '"' : '') + '/>'),
    ...assets.map((asset, i) => '<item id="a' + i + '" href="' + attr(asset.path) + '" media-type="' + asset.mediaType + '"/>'),
  ].join('\n');
  const spine = docs.map((_, i) => '<itemref idref="p' + i + '"/>').join('\n');
  const opf = xml('<package xmlns="http://www.idpf.org/2007/opf" version="3.0" unique-identifier="uid"><metadata xmlns:dc="http://purl.org/dc/elements/1.1/"><dc:identifier id="uid">' + esc(opt.identifier) + '</dc:identifier><dc:title>' + esc(opt.title) + '</dc:title><dc:language>' + esc(opt.language) + '</dc:language><meta property="dcterms:modified">' + modified + '</meta><meta property="rendition:layout">pre-paginated</meta><meta property="rendition:spread">none</meta></metadata><manifest>' + manifest + '</manifest><spine page-progression-direction="' + opt.direction + '">' + spine + '</spine></package>');
  const { default: JSZip } = await import('jszip');
  const zip = new JSZip();
  zip.file('mimetype', 'application/epub+zip', { compression:'STORE' });
  zip.file('META-INF/container.xml', xml('<container version="1.0" xmlns="urn:oasis:names:tc:opendocument:xmlns:container"><rootfiles><rootfile full-path="OEBPS/content.opf" media-type="application/oebps-package+xml"/></rootfiles></container>'));
  zip.file('OEBPS/content.opf', opf);
  zip.file('OEBPS/nav.xhtml', nav);
  zip.file('OEBPS/fixed.css', 'html,body{margin:0;padding:0;width:' + opt.width + 'px;height:' + opt.height + 'px;}\n' + opt.css);
  for (const d of docs) zip.file('OEBPS/text/' + d.name, d.text);
  for (const asset of assets) zip.file('OEBPS/' + asset.path, asset.bytes);
  return zip.generateAsync({ type:'uint8array', compression:'DEFLATE', mimeType:'application/epub+zip' });
}
