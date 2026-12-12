// Temporary diagnostics for psg-cn-guji 橫雙 overflow (will be deleted).
import { chromium } from 'playwright';
const base = process.env.QC_BASE || 'http://localhost:5180';
const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: 1400, height: 1000 } });
for (const q of ['dir=h&cols=2', 'dir=h&cols=1']) {
  await page.goto(`${base}/design/interior/psg-cn-guji/?${q}`, { waitUntil: 'commit' });
  await page.waitForSelector('body[data-ready="1"] .ds-book .ds-leaf .ip-page', { timeout: 150_000, state: 'attached' });
  const out = await page.evaluate(() => {
    const r4 = (r) => [r.left, r.top, r.right, r.bottom].map((v) => Math.round(v * 10) / 10);
    const res = [];
    const leaves = [...document.querySelectorAll('.ds-leaf')];
    const first = leaves[0]?.querySelector('.ip-page');
    const book = document.querySelector('.ip-book');
    res.push({ bookClass: book?.className, firstPage: first && { cls: first.className, style: first.getAttribute('style'), rect: r4(first.getBoundingClientRect()) } });
    leaves.forEach((leaf, i) => {
      const pg = leaf.querySelector('.ip-page') || leaf;
      const R = pg.getBoundingClientRect();
      for (const el of pg.querySelectorAll('p, li, h2, h3')) {
        if (!el.textContent.trim()) continue;
        const range = document.createRange(); range.selectNodeContents(el);
        const bad = [...range.getClientRects()].filter((r) => r.width && r.height && (r.left < R.left - 2 || r.right > R.right + 2 || r.top < R.top - 2 || r.bottom > R.bottom + 2));
        if (!bad.length) continue;
        const cs = getComputedStyle(el);
        const frame = el.closest('.ip-frame');
        const frames = [...pg.querySelectorAll('.ip-frame')].map((f) => ({ rect: r4(f.getBoundingClientRect()), sh: f.scrollHeight, ch: f.clientHeight, sw: f.scrollWidth, cw: f.clientWidth, ov: getComputedStyle(f).overflow }));
        const body = pg.querySelector('.ip-body');
        res.push({
          page: i + 1, kind: leaf.dataset.kind, cls: el.className, text: el.textContent.trim().slice(0, 40),
          pageRect: r4(R), elRect: r4(el.getBoundingClientRect()), bad: bad.slice(0, 4).map(r4), badCount: bad.length,
          fs: cs.fontSize, lh: cs.lineHeight, pad: cs.padding, ws: cs.whiteSpace, wb: cs.wordBreak, ow: cs.overflowWrap, ta: cs.textAlign, tal: cs.textAlignLast,
          html: el.outerHTML.slice(0, 600),
          frameIdx: frame ? [...pg.querySelectorAll('.ip-frame')].indexOf(frame) : -1, frames,
          body: body && { rect: r4(body.getBoundingClientRect()), cls: body.className, style: body.getAttribute('style') },
          notes: pg.querySelector('.ip-notes') && r4(pg.querySelector('.ip-notes').getBoundingClientRect()),
          pageCls: pg.className, pageStyle: (pg.getAttribute('style') || '').slice(0, 400),
          prev: el.previousElementSibling?.outerHTML.slice(0, 200), next: el.nextElementSibling?.outerHTML.slice(0, 200),
        });
      }
    });
    return res;
  });
  console.log('=== ' + q);
  for (const o of out) console.log(JSON.stringify(o));
}
await browser.close();
