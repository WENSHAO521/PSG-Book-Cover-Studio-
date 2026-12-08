/** Preview only our generated EPUB package, with no remote resources and no
 * executable content. The iframe caller must keep sandbox="" (no permissions). */
export async function epubChapterPreview(bytes: Uint8Array, path: string): Promise<string> {
  if (!/^OEBPS\/text\/ch\d+\.xhtml$/.test(path)) throw new Error('無效的 EPUB 章節路徑');
  const { default: JSZip } = await import('jszip');
  const zip = await JSZip.loadAsync(bytes);
  const source = await zip.file(path)?.async('string');
  if (!source) throw new Error('EPUB 章節遺失');
  const doc = new DOMParser().parseFromString(source, 'application/xhtml+xml');
  if (doc.getElementsByTagName('parsererror').length) throw new Error('EPUB 章節格式錯誤');
  const resource = async (ref: string, from: string) => {
    const url = new URL(ref, 'https://epub.invalid/' + from);
    if (url.origin !== 'https://epub.invalid') throw new Error('預覽不允許外部資源');
    const name = decodeURIComponent(url.pathname.slice(1));
    const ext = name.split('.').pop()?.toLowerCase();
    const types: Record<string,string> = { png:'image/png',jpg:'image/jpeg',jpeg:'image/jpeg',gif:'image/gif',webp:'image/webp',svg:'image/svg+xml',woff2:'font/woff2' };
    const type = ext && types[ext];
    const file = zip.file(name);
    if (!type || !file) throw new Error('EPUB 預覽資源遺失：' + name);
    return 'data:' + type + ';base64,' + await file.async('base64');
  };
  const cssFile = 'OEBPS/style.css';
  let css = await zip.file(cssFile)?.async('string') ?? '';
  const refs = [...new Set(Array.from(css.matchAll(/url\(\s*["']?([^"')]+\.woff2)["']?\s*\)/gi), m => m[1]!))];
  for (const ref of refs) css = css.replaceAll('url("' + ref + '")', 'url("' + await resource(ref, cssFile) + '")');
  for (const link of Array.from(doc.getElementsByTagNameNS('*','link'))) link.remove();
  const head = doc.getElementsByTagNameNS('*','head')[0]!;
  const ns = 'http://www.w3.org/1999/xhtml';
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
  for (const node of Array.from(doc.querySelectorAll('script,iframe,object,embed,base,form'))) node.remove();
  // Serialize in an HTML document: empty XHTML spans must not become
  // self-closing non-void HTML elements when the iframe parses srcdoc.
  const html = document.implementation.createHTMLDocument('');
  html.replaceChild(html.importNode(doc.documentElement, true), html.documentElement);
  return '<!DOCTYPE html>' + html.documentElement.outerHTML;
}
