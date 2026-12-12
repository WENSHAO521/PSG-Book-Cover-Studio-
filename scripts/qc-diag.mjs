// Temporary diagnostics for psg-cn-guji 橫雙 overflow (will be deleted).
import { chromium } from 'playwright';
const base = process.env.QC_BASE || 'http://localhost:5180';
const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: 1400, height: 1000 } });
const fontLog = [];
page.on('console', (m) => { if (/diag/.test(m.text())) fontLog.push(m.text()); });
await page.goto(`${base}/design/interior/psg-cn-guji/?dir=h&cols=2`, { waitUntil: 'commit' });
await page.waitForSelector('body[data-ready="1"] .ds-book .ds-leaf .ip-page', { timeout: 150_000, state: 'attached' });
const out = await page.evaluate(async () => {
  const res = {};
  const leaves = [...document.querySelectorAll('.ds-leaf')];
  const pg = (n) => leaves[n - 1].querySelector('.ip-page');
  const book = document.querySelector('.ds-book');
  res.bookStyle = (book.getAttribute('style') || '').slice(0, 1500);
  res.ancestors = [];
  for (let e = pg(15); e; e = e.parentElement) { const cs = getComputedStyle(e); if (cs.zoom !== '1' || cs.transform !== 'none') res.ancestors.push({ tag: e.tagName, cls: String(e.className).slice(0, 80), zoom: cs.zoom, transform: cs.transform }); }
  res.fonts = [...document.fonts].map((f) => `${f.family}|${f.weight}|${f.style}|${f.status}`).slice(0, 60);
  const probe = (n, sel) => {
    const p = pg(n);
    const el = [...p.querySelectorAll(sel)].pop();
    const cs = getComputedStyle(el);
    const frame = el.closest('.ip-frame');
    // clone the page into an unscaled copy of the book
    const host = document.createElement('div');
    host.style.cssText = 'position:absolute;left:0;top:0;visibility:hidden;zoom:1;transform:none';
    const b2 = document.createElement('div');
    b2.className = book.className.replace(/\bds-book\b/, '');
    b2.setAttribute('style', book.getAttribute('style') || '');
    b2.lang = book.lang;
    b2.appendChild(p.cloneNode(true));
    host.appendChild(b2); document.body.appendChild(host);
    const el2 = [...b2.querySelectorAll(sel)].pop();
    const f2 = el2.closest('.ip-frame');
    const r = {
      n, fontFamily: cs.fontFamily, fontWeight: cs.fontWeight, letterSpacing: cs.letterSpacing, fontKerning: cs.fontKerning, fontFeature: cs.fontFeatureSettings, textWrap: cs.textWrap || cs.textWrapStyle, lineBreak: cs.lineBreak,
      rendered: { elH: el.offsetHeight, elW: el.offsetWidth, frameSH: frame.scrollHeight, frameCH: frame.clientHeight, frameCW: frame.clientWidth, lines: el.getClientRects().length },
      clone: { elH: el2.offsetHeight, elW: el2.offsetWidth, frameSH: f2.scrollHeight, frameCH: f2.clientHeight, frameCW: f2.clientWidth },
      frameChildren: [...frame.children].map((c) => `${c.className}:${c.offsetHeight}`),
      cloneChildren: [...f2.children].map((c) => `${c.className}:${c.offsetHeight}`),
    };
    host.remove();
    return r;
  };
  res.p15 = probe(15, '.ip-frame:nth-child(2) .ip-li, .ip-li');
  res.p27 = probe(27, '.ip-endnote.ip-split');
  return res;
});
console.log('=== diag2');
console.log(JSON.stringify(out, null, 1));
await browser.close();
