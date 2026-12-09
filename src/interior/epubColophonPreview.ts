/** Read the actual copyright-page XHTML and stylesheet from our generated EPUB.
 * The reading frame is deliberately non-interactive, offline and sandboxed.
 * Never render arbitrary imported EPUB HTML in the editor's own document. */
const XHTML = 'http://www.w3.org/1999/xhtml';
const EPUB = 'http://www.idpf.org/2007/ops';
const XML = 'http://www.w3.org/XML/1998/namespace';
const TAGS = new Set(['section','div','p','table','tbody','thead','tfoot','tr','th','td','br']);
const escape = (s: string) => s.replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]!));
const attr = (name: string, value: string | null) => value === null ? '' : ' ' + name + '="' + escape(value) + '"';
const common = (el: Element) => ['class','lang','dir'].map(k => attr(k,el.getAttribute(k))).join('') +
  attr('xml:lang',el.getAttributeNS(XML,'lang'));

/** Allowlist the known output vocabulary. Fail closed on unexpected elements. */
function serialize(el: Element): string {
  const tag = el.localName;
  if (el.namespaceURI !== XHTML || !TAGS.has(tag)) throw new Error('版權頁 XHTML 含不支援的元素：' + tag);
  const attrs = common(el) + attr('epub:type',el.getAttributeNS(EPUB,'type')) + (tag === 'th' ? attr('scope',el.getAttribute('scope')) : '');
  if (tag === 'br') return '<br' + attrs + '>';
  const body = Array.from(el.childNodes).map(n => n.nodeType === 1 ? serialize(n as Element) :
    n.nodeType === 3 || n.nodeType === 4 ? escape(n.nodeValue ?? '') : '').join('');
  return '<' + tag + attrs + '>' + body + '</' + tag + '>';
}

export async function readEpubColophonPreview(bytes: Uint8Array): Promise<{ srcDoc: string; xhtml: string; css: string }> {
  const { default: JSZip } = await import('jszip');
  const zip = await JSZip.loadAsync(bytes);
  const xhtml = await zip.file('OEBPS/text/colophon.xhtml')?.async('string');
  const css = await zip.file('OEBPS/style.css')?.async('string');
  if (!xhtml || !css) throw new Error('EPUB 缺少版權頁或排印樣式');
  const doc = new DOMParser().parseFromString(xhtml,'application/xml');
  if (doc.getElementsByTagName('parsererror').length) throw new Error('版權頁 XHTML 格式無效');
  const root = doc.documentElement;
  const body = doc.getElementsByTagNameNS(XHTML,'body')[0];
  const section = body?.children[0];
  if (root.namespaceURI !== XHTML || root.localName !== 'html' || body?.children.length !== 1 ||
      !section || section.localName !== 'section' || section.getAttributeNS(EPUB,'type') !== 'copyright-page') throw new Error('EPUB 缺少有效版權頁');
  // Resolve only our known packaged font assets, never external URLs.
  let renderedCss = css;
  for (const name of new Set(Array.from(css.matchAll(/url\(["']?(fonts\/inline-\d+\.woff2)["']?\)/g),m=>m[1]!))) {
    const file = zip.file('OEBPS/' + name);
    if (!file) throw new Error('EPUB 字體遺失：' + name);
    const data = await file.async('base64');
    renderedCss = renderedCss.replaceAll('url("' + name + '")','url("data:font/woff2;base64,' + data + '")')
      .replaceAll("url('" + name + "')",'url("data:font/woff2;base64,' + data + '")')
      .replaceAll('url(' + name + ')','url("data:font/woff2;base64,' + data + '")');
  }
  // The CSP is first in the frame head. No scripts, network, forms or same-origin
  // access; the caller must additionally use iframe sandbox="".
  const csp = "default-src 'none'; style-src 'unsafe-inline'; font-src data:; base-uri 'none'; form-action 'none'";
  const safeCss = renderedCss.replace(/</g,'\\3c ');
  const srcDoc = '<!doctype html><html' + common(root) + '><head><meta http-equiv="Content-Security-Policy" content="' + escape(csp) +
    '"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><style>' + safeCss +
    '</style></head><body>' + serialize(section) + '</body></html>';
  return { srcDoc,xhtml,css };
}
