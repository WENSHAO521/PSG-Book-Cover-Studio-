/** Preview only our generated EPUB package, with no remote resources and no
 * executable content. The iframe caller must keep sandbox="" (no permissions). */
export async function epubChapterPreview(bytes: Uint8Array, path: string): Promise<string> {
  if (!/^OEBPS\/text\/ch\d+\.xhtml$/.test(path)) throw new Error('無效的 EPUB 章節路徑');
  return packagedPreview(bytes, path, 'OEBPS/style.css');
}

/** Fixed pages are read from the same archive as the eventual download. */
export async function epubFixedPagePreview(bytes: Uint8Array, path: string): Promise<string> {
  if (!/^OEBPS\/text\/p\d{5,}\.xhtml$/.test(path)) throw new Error('無效的 EPUB 固定頁面路徑');
  return packagedPreview(bytes, path, 'OEBPS/fixed.css');
}

async function packagedPreview(bytes: Uint8Array, path: string, cssFile: string): Promise<string> {
  const { default: JSZip } = await import('jszip');
  const zip = await JSZip.loadAsync(bytes);
  const source = await zip.file(path)?.async('string');
  if (!source) throw new Error('EPUB 章節遺失');
  const doc = new DOMParser().parseFromString(source, 'application/xhtml+xml');
  const ns = 'http://www.w3.org/1999/xhtml';
  const root = doc.documentElement;
  const head = doc.getElementsByTagNameNS(ns,'head')[0];
  const body = doc.getElementsByTagNameNS(ns,'body')[0];
  if (doc.getElementsByTagName('parsererror').length || root.namespaceURI !== ns || root.localName !== 'html' || !head || !body) throw new Error('EPUB 章節格式錯誤');
  // A sandboxed iframe can still navigate itself. Discard packaged refresh/CSP
  // directives and active elements before installing our own offline policy.
  for (const node of Array.from(doc.getElementsByTagName('*'))) {
    if (['script','iframe','object','embed','base','form'].includes(node.localName) || (node.localName === 'meta' && node.hasAttribute('http-equiv'))) { node.remove(); continue; }
    for (const attr of Array.from(node.attributes)) if (/^on/i.test(attr.localName) || ['srcset','ping','formaction'].includes(attr.localName.toLowerCase())) node.removeAttributeNode(attr);
  }
  const resource = async (ref: string, from: string) => {
    const url = new URL(ref, 'https://epub.invalid/' + from);
    if (url.origin !== 'https://epub.invalid') throw new Error('預覽不允許外部資源');
    const name = decodeURIComponent(url.pathname.slice(1));
    const ext = name.split('.').pop()?.toLowerCase();
    const types: Record<string,string> = { png:'image/png',jpg:'image/jpeg',jpeg:'image/jpeg',gif:'image/gif',webp:'image/webp',svg:'image/svg+xml',woff2:'font/woff2',otf:'font/otf',ttf:'font/ttf' };
    const type = ext && types[ext];
    const file = zip.file(name);
    if (!type || !file) throw new Error('EPUB 預覽資源遺失：' + name);
    return 'data:' + type + ';base64,' + await file.async('base64');
  };
  const originalCss = await zip.file(cssFile)?.async('string');
  if (originalCss === undefined) throw new Error('EPUB 預覽樣式遺失');
  const urls = Array.from(originalCss.matchAll(/url\(\s*(?:"([^"]*)"|'([^']*)'|([^)"']+))\s*\)/gi));
  let css = '';
  let cursor = 0;
  const cached = new Map<string,string>();
  for (const match of urls) {
    const ref = (match[1] ?? match[2] ?? match[3] ?? '').trim();
    if (!ref) throw new Error('EPUB 預覽資源路徑為空');
    let data = cached.get(ref);
    if (!data) { data = await resource(ref, cssFile); cached.set(ref,data); }
    const index = match.index!;
    css += originalCss.slice(cursor,index) + 'url("' + data + '")';
    cursor = index + match[0].length;
  }
  css += originalCss.slice(cursor);
  for (const link of Array.from(doc.getElementsByTagNameNS('*','link'))) link.remove();
  const csp = doc.createElementNS(ns, 'meta');
  csp.setAttribute('http-equiv','Content-Security-Policy');
  csp.setAttribute('content',"default-src 'none'; img-src data:; font-src data:; style-src data: 'unsafe-inline'; base-uri 'none'; form-action 'none'");
  head.prepend(csp);
  const sheet = doc.createElementNS(ns,'link');
  sheet.setAttribute('rel','stylesheet');
  sheet.setAttribute('href','data:text/css;charset=utf-8,' + encodeURIComponent(css));
  head.append(sheet);
  for (const img of Array.from(doc.getElementsByTagNameNS('*','img'))) img.setAttribute('src',await resource(img.getAttribute('src') ?? '',path));
  // No navigation out of the sandbox; intra-chapter note links remain usable.
  for (const a of Array.from(doc.getElementsByTagNameNS('*','a'))) {
    const href = a.getAttribute('href');
    if (href && !href.startsWith('#')) a.removeAttribute('href');
    a.removeAttributeNS('http://www.w3.org/1999/xlink','href');
  }
  // Serialize in an HTML document: empty XHTML spans must not become
  // self-closing non-void HTML elements when the iframe parses srcdoc.
  const html = document.implementation.createHTMLDocument('');
  html.replaceChild(html.importNode(doc.documentElement, true), html.documentElement);
  return '<!DOCTYPE html>' + html.documentElement.outerHTML;
}
