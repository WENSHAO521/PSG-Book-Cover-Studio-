import type { InteriorLayout } from '../core/types';
import { pageHTML, type ComposedVolume } from './compose';
import { bookClass, bookVars, type PageSize, PX_PER_MM } from './engine';
import { esc } from './render';
import { jpegSize } from './epubAssets';
import { isSafeSvgDataUrl, svgText } from '../core/imageAssets';
import type { EpubFontBundle } from './epubFonts';

/** Fixed-layout packing boundary. Caller must supply an EPUB-specific
 * composition (including its own copyright page), offline stylesheet and licensed
 * resources (see epubFixedPreview for the audited browser integration). */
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
  /** Text direction is independent of right-to-left page progression (e.g. vertical CJK). */
  textDirection?: 'ltr' | 'rtl';
  width: number;
  height: number;
  pages: readonly FixedEpubPage[];
  toc: readonly FixedEpubNav[];
  css: string;
  assets?: readonly FixedEpubAsset[];
  fontLicenses?: readonly { name: string; text: string }[];
  /** Bibliographic Dublin Core / refines lines shared with the reflowable package. */
  metadata?: readonly string[];
  /** Formal cover JPEG; packaged as the first fixed page, not a rasterized body. */
  cover?: Uint8Array;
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

/** Translate images emitted by the print renderer into offline assets.
 * Never fetch unknown URLs or silently discard an unsupported image. SVG data
 * images are packaged only after the same active-content validation used on import. */
export function collectFixedImages(pages: readonly FixedEpubPage[]) {
  const assets: FixedEpubAsset[] = [];
  const sources = new Map<string, string>();
  const converted = pages.map(page => {
    const doc = new DOMParser().parseFromString(page.html, 'text/html');
    for (const img of Array.from(doc.querySelectorAll('img'))) {
      const src = img.getAttribute('src') ?? '';
      let path = sources.get(src);
      if (!path && src.startsWith('data:image/svg+xml')) {
        // 向量圖照原樣打包，跟可重排 EPUB 一樣保持向量；只收匯入時已過濾的安全 SVG
        if (!isSafeSvgDataUrl(src)) throw new Error('固定版式 EPUB 含未通過安全檢查的 SVG 圖片');
        path = 'images/leaf-' + String(assets.length+1).padStart(4,'0') + '.svg';
        assets.push({path,mediaType:'image/svg+xml',bytes:Uint8Array.from(new TextEncoder().encode(svgText(src)!))});
        sources.set(src,path);
      }
      if (!path) {
        const match = /^data:image\/(png|jpeg|jpg|gif|webp);base64,([A-Za-z0-9+/=\s]+)$/i.exec(src);
        if (!match) throw new Error('固定版式 EPUB 含未處理或不支援的圖片');
        const format = match[1]!.toLowerCase().replace('jpg','jpeg') as 'png'|'jpeg'|'gif'|'webp';
        const bytes = Uint8Array.from(atob(match[2]!), c => c.charCodeAt(0));
        const ascii = (start: number, end: number) => String.fromCharCode(...bytes.slice(start,end));
        const valid = format === 'jpeg' ? !!jpegSize(bytes)
          : format === 'png' ? bytes.length >= 24 && bytes.slice(0,8).every((v,i) => v === [137,80,78,71,13,10,26,10][i])
          : format === 'gif' ? /^GIF8[79]a$/.test(ascii(0,6)) && bytes.length >= 13
          : ascii(0,4) === 'RIFF' && ascii(8,12) === 'WEBP' && bytes.length >= 12;
        if (!valid) throw new Error('固定版式 EPUB 圖片格式不符或已損壞');
        path = 'images/leaf-' + String(assets.length+1).padStart(4,'0') + '.' + (format === 'jpeg' ? 'jpg' : format);
        assets.push({path,mediaType:`image/${format}` as const,bytes});
        sources.set(src,path);
      }
      img.setAttribute('src','../'+path);
    }
    return { ...page, html: doc.body.innerHTML };
  });
  return {pages:converted,assets};
}

/** Use the existing licensed EPUB font collector's output. Its warnings are
 * retained: fixed layout cannot guarantee geometry when fonts fall back. */
export function fixedFontResources(bundle: EpubFontBundle) {
  return {
    assets: bundle.assets.map(asset => ({path:asset.name,mediaType:'font/woff2' as const,bytes:asset.bytes})),
    css: bundle.assets.map(asset => asset.css).join('\n'),
    fontLicenses: bundle.licenses,
    warnings: bundle.warnings,
  };
}

/** Link note bodies using original source IDs scoped by chapter. Printed labels
 * are not identities: page numbering resets, and two chapters may both use [^1].
 * Only the first fragment of a continued note is a target. */
function fixedNoteLinks(docs:readonly Document[]):void {
  type Target={page:number;id:string;body:Element;label:Element;firstRef?:{page:number;id:string}};
  const targets=new Map<string,Target[]>();
  const reserved=docs.map(doc=>new Set(Array.from(doc.body.querySelectorAll('[id]'),e=>e.getAttribute('id')!)));
  const allocate=(page:number,base:string)=>{
    const used=reserved[page]!;
    let id=base,n=1;
    while(used.has(id)) id=base+'-'+n++;
    used.add(id);
    return id;
  };
  const key=(el:Element)=>{
    const chapter=el.closest('[data-chapter]')?.getAttribute('data-chapter');
    const source=el.getAttribute('data-note-source');
    return chapter&&source?JSON.stringify([chapter,source]):null;
  };
  const href=(from:number,to:number,id:string)=>(from===to?'':pageName(to))+'#'+encodeURIComponent(id);
  docs.forEach((doc,page)=>{
    Array.from(doc.body.querySelectorAll('.ip-note[data-note-source],.ip-endnote[data-note-source]')).forEach((body,i)=>{
      if(body.closest('.ip-note-continuation'))return;
      const k=key(body),label=body.querySelector('.ip-nl,.ip-mk');
      if(!k||!label)return;
      const id=allocate(page,'psg-note-'+(i+1));
      if(body.hasAttribute('id'))throw new Error('固定版式 EPUB 注釋錨點衝突');
      body.setAttribute('id',id);
      body.setAttribute('role','doc-footnote');
      const list=targets.get(k)??[];
      list.push({page,id,body,label});
      targets.set(k,list);
    });
  });
  docs.forEach((doc,page)=>{
    Array.from(doc.body.querySelectorAll('sup.ip-fnref[data-note-source]')).forEach((ref,i)=>{
      const k=key(ref);
      const list=k?targets.get(k):undefined;
      if(!list?.length)throw new Error('固定版式 EPUB 注釋缺少對應正文：'+(ref.getAttribute('data-note-source')??''));
      const local=list.filter(t=>t.page===page);
      if(local.length>1)throw new Error('固定版式 EPUB 同頁注釋身分不唯一');
      const target=local[0]??(list.length===1?list[0]:undefined);
      // More than one remote copy is ambiguous. Do not guess from a label.
      if(!target)throw new Error('固定版式 EPUB 跨頁注釋身分不唯一');
      const id=allocate(page,'psg-noteref-'+(i+1));
      const link=doc.createElement('a');
      link.setAttribute('id',id);
      link.setAttribute('role','doc-noteref');
      link.setAttribute('href',href(page,target.page,target.id));
      while(ref.firstChild)link.append(ref.firstChild);
      ref.append(link);
      target.firstRef??={page,id};
    });
  });
  for(const list of targets.values())for(const target of list){
    if(!target.firstRef)continue;
    const link=target.body.ownerDocument.createElement('a');
    link.setAttribute('role','doc-backlink');
    link.setAttribute('href',href(target.page,target.firstRef.page,target.firstRef.id));
    while(target.label.firstChild)link.append(target.label.firstChild);
    target.label.append(link);
  }
}

/** Resolve only explicit local anchors and same-volume TOC page indices.
 * Do not guess an anchor from a printed folio or a footnote number. */
export function fixedPageLinks(pages: readonly FixedEpubPage[]): FixedEpubPage[] {
  const docs = pages.map(page=>new DOMParser().parseFromString(page.html,'text/html'));
  const anchors = new Map<string,Set<number>>();
  docs.forEach((doc,i)=>{
    const local = new Set<string>();
    for (const el of Array.from(doc.body.querySelectorAll('[id]'))) {
      const id = el.getAttribute('id')!;
      if (local.has(id)) throw new Error('固定版式 EPUB 頁面錨點重複：'+id);
      local.add(id);
      const indices = anchors.get(id) ?? new Set<number>();
      indices.add(i);
      anchors.set(id,indices);
    }
  });
  const linked = docs.map((doc,i)=>{
    const target = (id:string, preferLocal:boolean): string => {
      const matches = anchors.get(id);
      if (preferLocal && matches?.has(i)) return '#'+encodeURIComponent(id);
      if (!matches || matches.size!==1) throw new Error('固定版式 EPUB 錨點遺失或不唯一：'+id);
      const page = [...matches][0]!;
      return (page===i?'':pageName(page))+'#'+encodeURIComponent(id);
    };
    for (const a of Array.from(doc.body.querySelectorAll('a[href^="#"]'))) {
      const id = decodeURIComponent(a.getAttribute('href')!.slice(1));
      if (!id) throw new Error('固定版式 EPUB 錨點為空');
      a.setAttribute('href',target(id,true));
    }
    for (const row of Array.from(doc.body.querySelectorAll('.ip-toc[data-toc-page]'))) {
      const raw = row.getAttribute('data-toc-page')!;
      const page = Number(raw);
      if (!/^\d+$/.test(raw) || !Number.isSafeInteger(page) || page>=pages.length) throw new Error('固定版式 EPUB 目錄頁碼無效');
      // Retain original grid children, using the existing print-link overlay.
      const link=doc.createElement('a');
      link.className='ip-toc-link';
      link.href=pageName(page);
      link.setAttribute('aria-label',row.querySelector('.ip-toc-t')?.textContent?.trim() || row.textContent?.trim() || String(page+1));
      row.prepend(link);
    }
    for (const ref of Array.from(doc.body.querySelectorAll('.ip-pref[data-ref]'))) {
      const id = ref.getAttribute('data-ref')!;
      // A reference to another volume cannot be linked inside this package.
      // Keep its resolved printed folio, never invent a same-volume target.
      if (!anchors.has(id)) continue;
      const href=target(id,false);
      const link=doc.createElement('a');
      link.setAttribute('href',href);
      link.className='ip-fixed-page-ref';
      while(ref.firstChild) link.append(ref.firstChild);
      ref.append(link);
    }
    return doc;
  });
  fixedNoteLinks(linked);
  return linked.map((doc,i)=>({...pages[i]!,html:doc.body.innerHTML}));
}

function safeAssetPath(path: string) {
  return /^(images|fonts)\/[a-zA-Z0-9][a-zA-Z0-9._-]*$/.test(path);
}

export async function buildFixedEpub(opt: FixedEpubOptions): Promise<Uint8Array> {
  if (!Number.isSafeInteger(opt.width) || !Number.isSafeInteger(opt.height) || opt.width <= 0 || opt.height <= 0) throw new Error('固定版式 EPUB 頁面尺寸無效');
  if (!opt.pages.length || !opt.title.trim() || !opt.identifier.trim() || !opt.language.trim()) throw new Error('固定版式 EPUB 缺少必要資料');
  if (opt.toc.some(entry => !Number.isSafeInteger(entry.page) || entry.page < 0 || entry.page >= opt.pages.length || !entry.label.trim())) throw new Error('固定版式 EPUB 目錄頁碼無效');
  const coverSize = opt.cover ? jpegSize(opt.cover) : null;
  if (opt.cover && !coverSize) throw new Error('固定版式 EPUB 封面 JPEG 無效');
  const assets = opt.assets ?? [];
  const names = new Set<string>();
  const licenses = opt.fontLicenses ?? [];
  const licenseNames = new Set<string>();
  for (const license of licenses) {
    if (!/^[a-zA-Z0-9][a-zA-Z0-9._-]*\.txt$/.test(license.name) || licenseNames.has(license.name) || !license.text.trim()) throw new Error('固定版式 EPUB 字體授權檔無效');
    licenseNames.add(license.name);
  }
  if (assets.some(asset => asset.mediaType.startsWith('font/')) && !licenses.length) throw new Error('固定版式 EPUB 缺少字體授權檔');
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
  const linkedPages = fixedPageLinks(opt.pages);
  const docs = linkedPages.map((page, i) => {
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
      const internalPage = el.localName === 'a' && href ? /^p(\d{5,})\.xhtml(?:#.*)?$/.exec(href) : null;
      const validPage = internalPage && Number(internalPage[1])>=1 && Number(internalPage[1])<=opt.pages.length;
      if (href && !href.startsWith('#') && !validPage && (!href.startsWith('../') || !names.has(href.slice(3)))) throw new Error('固定版式 EPUB 頁面連結尚未轉換：' + href);
    }
    const doc = document.implementation.createDocument(XHTML, 'html', null);
    const root = doc.documentElement;
    root.setAttribute('lang', opt.language);
    root.setAttributeNS('http://www.w3.org/XML/1998/namespace', 'xml:lang', opt.language);
    root.setAttribute('dir', opt.textDirection ?? 'ltr');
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
  const coverDoc = coverSize ? xml('<html xmlns="' + XHTML + '" lang="' + attr(opt.language) + '" xml:lang="' + attr(opt.language) + '"><head><title>' + esc(opt.title) + '</title><meta name="viewport" content="width=' + coverSize.width + ',height=' + coverSize.height + '"/><style>html,body{margin:0;padding:0;}img{display:block;width:' + coverSize.width + 'px;height:' + coverSize.height + 'px;}</style></head><body><img src="../images/cover.jpg" alt="' + attr(opt.title) + '"/></body></html>') : null;
  if (coverDoc && names.has('images/cover.jpg')) throw new Error('固定版式 EPUB 封面資源路徑重複');
  const toc = opt.toc.length ? opt.toc : [{ page: 0, label: opt.title }];
  const links = (entries: readonly FixedEpubNav[]) => entries.map(entry => '<li><a href="text/' + pageName(entry.page) + '">' + esc(entry.label) + '</a></li>').join('');
  const pageList = opt.pages.flatMap((page, i) => page.folio.trim() ? [{page:i,label:page.folio}] : []);
  const nav = xml('<html xmlns="' + XHTML + '" xmlns:epub="http://www.idpf.org/2007/ops" lang="' + attr(opt.language) + '" xml:lang="' + attr(opt.language) + '"><head><title>' + esc(opt.title) + '</title></head><body><nav epub:type="toc" id="toc"><h1>' + esc(opt.title) + '</h1><ol>' + links(toc) + '</ol></nav>' + (pageList.length ? '<nav epub:type="page-list" id="pages"><ol>' + links(pageList) + '</ol></nav>' : '') + '</body></html>');
  const modified = (opt.now ?? new Date()).toISOString().replace(/\.\d+Z$/, 'Z');
  const manifest = [
    '<item id="nav" href="nav.xhtml" media-type="application/xhtml+xml" properties="nav"/>',
    '<item id="css" href="fixed.css" media-type="text/css"/>',
    ...(coverDoc ? ['<item id="cover" href="text/cover.xhtml" media-type="application/xhtml+xml"/>','<item id="cover-image" href="images/cover.jpg" media-type="image/jpeg" properties="cover-image"/>'] : []),
    ...docs.map((d, i) => '<item id="p' + i + '" href="text/' + d.name + '" media-type="application/xhtml+xml"' + (d.properties ? ' properties="' + d.properties + '"' : '') + '/>'),
    ...assets.map((asset, i) => '<item id="a' + i + '" href="' + attr(asset.path) + '" media-type="' + asset.mediaType + '"/>'),
  ].join('\n');
  const spine = [...(coverDoc ? ['<itemref idref="cover"/>'] : []), ...docs.map((_, i) => '<itemref idref="p' + i + '"/>')].join('\n');
  const opf = xml('<package xmlns="http://www.idpf.org/2007/opf" version="3.0" unique-identifier="uid"><metadata xmlns:dc="http://purl.org/dc/elements/1.1/"><dc:identifier id="uid">' + esc(opt.identifier) + '</dc:identifier><dc:title>' + esc(opt.title) + '</dc:title><dc:language>' + esc(opt.language) + '</dc:language>' + (opt.metadata ?? []).join('') + '<meta property="dcterms:modified">' + modified + '</meta>' + (coverDoc ? '<meta name="cover" content="cover-image"/>' : '') + '<meta property="schema:accessMode">textual</meta>' + (assets.some(asset => asset.mediaType.startsWith('image/')) || coverDoc ? '<meta property="schema:accessMode">visual</meta>' : '') + '<meta property="schema:accessibilityFeature">tableOfContents</meta>' + (pageList.length ? '<meta property="schema:accessibilityFeature">printPageNumbers</meta>' : '') + '<meta property="rendition:layout">pre-paginated</meta><meta property="rendition:orientation">auto</meta><meta property="rendition:spread">none</meta></metadata><manifest>' + manifest + '</manifest><spine page-progression-direction="' + opt.direction + '">' + spine + '</spine></package>');
  const { default: JSZip } = await import('jszip');
  const zip = new JSZip();
  zip.file('mimetype', 'application/epub+zip', { compression:'STORE' });
  zip.file('META-INF/container.xml', xml('<container version="1.0" xmlns="urn:oasis:names:tc:opendocument:xmlns:container"><rootfiles><rootfile full-path="OEBPS/content.opf" media-type="application/oebps-package+xml"/></rootfiles></container>'));
  zip.file('OEBPS/content.opf', opf);
  zip.file('OEBPS/nav.xhtml', nav);
  zip.file('OEBPS/fixed.css', 'html,body{margin:0;padding:0;width:' + opt.width + 'px;height:' + opt.height + 'px;}\n' + opt.css + '\n .ip-fixed-page-ref,.ip-fnref a,.ip-nl a,.ip-endnote .ip-mk a{color:inherit;text-decoration:inherit;} .ip-toc{position:relative;} .ip-toc-link{position:absolute;inset:0;z-index:1;}');
  if (coverDoc && opt.cover) {
    zip.file('OEBPS/text/cover.xhtml',coverDoc);
    zip.file('OEBPS/images/cover.jpg',opt.cover);
  }
  for (const d of docs) zip.file('OEBPS/text/' + d.name, d.text);
  for (const asset of assets) zip.file('OEBPS/' + asset.path, asset.bytes);
  for (const license of licenses) zip.file('META-INF/psg-font-licenses/' + license.name, license.text);
  return zip.generateAsync({ type:'uint8array', compression:'DEFLATE', mimeType:'application/epub+zip' });
}
