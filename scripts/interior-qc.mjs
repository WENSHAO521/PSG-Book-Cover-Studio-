// 正文母版品質檢查：每款 × 橫單／橫雙／直單／直雙，查溢出、文字出界、空白正文頁與頁面錯誤。
// 用法：先 `npx vite --port 5180`，再 `node scripts/interior-qc.mjs [母版 id …]`；
//       可用 QC_BASE 指定網址。結果寫到 interior-qc.json，有問題時以非零碼結束。
import { chromium } from 'playwright';
import { readdirSync, writeFileSync } from 'node:fs';

const base = process.env.QC_BASE || 'http://localhost:5180';
const all = readdirSync(new URL('../design/interior/', import.meta.url), { withFileTypes: true })
  .filter((d) => d.isDirectory() && d.name.startsWith('psg-')).map((d) => d.name).sort();
const ids = process.argv.length > 2 ? process.argv.slice(2) : all;
const unknown = ids.filter((id) => !all.includes(id));
if (!ids.length || unknown.length) throw new Error('Unknown or empty template selection: ' + unknown.join(', '));
const modes = [['橫單', 'dir=h&cols=1'], ['橫雙', 'dir=h&cols=2'], ['直單', 'dir=v&cols=1'], ['直雙', 'dir=v&cols=2']];
const jobs = ids.flatMap((id) => modes.map(([mode, q]) => ({ id, mode, q })));

function audit() {
  const res = { overflow: document.querySelectorAll('.ds-book .is-overflow').length, pages: 0, outside: [], empty: [], titleCollisions: [] };
  const leaves = [...document.querySelectorAll('.ds-leaf')];
  res.pages = leaves.length;
  const sel = 'p, h1, h2, h3, h4, h5, li, td, th, figcaption, .ip-ctitle, .ip-cnum, .ip-t-main, .ip-toc-t, .ip-toc-p, .ip-folio, .ip-rights-credit, .psg-vtext';
  const textRects = (el) => {
    if (!el.textContent.trim() || getComputedStyle(el).visibility === 'hidden' || !el.getClientRects().length) return [];
    const range = document.createRange();
    range.selectNodeContents(el);
    return [...range.getClientRects()].filter((r) => r.width && r.height);
  };
  leaves.forEach((leaf, i) => {
    const page = leaf.querySelector('.ip-page') || leaf;
    const R = page.getBoundingClientRect();
    for (const el of page.querySelectorAll(sel)) {
      // 只量可見文字，不把隱藏的母版裝飾計入。
      for (const r of textRects(el)) {
        if (r.left < R.left - 2 || r.right > R.right + 2 || r.top < R.top - 2 || r.bottom > R.bottom + 2) {
          res.outside.push(`第 ${i + 1} 頁 ${leaf.dataset.kind}：${el.className || el.tagName}「${el.textContent.trim().slice(0, 16)}」`);
          break;
        }
      }
    }
    // Running heads are intentionally clipped with an ellipsis. Inspect the
    // rendered box, not the complete unpainted text range.
    for (const el of page.querySelectorAll('.ip-rh-t')) {
      if (!el.getClientRects().length || getComputedStyle(el).visibility === 'hidden') continue;
      const r = el.getBoundingClientRect();
      if (r.left < R.left - 2 || r.right > R.right + 2 || r.top < R.top - 2 || r.bottom > R.bottom + 2) {
        res.outside.push(`第 ${i + 1} 頁：書眉超出成品尺寸`);
      }
    }
    const body = page.querySelector('.ip-body');
    if (leaf.dataset.kind === 'body' && !body?.textContent.trim() &&
        !body?.querySelector('img, svg, canvas, table, .ip-mathd')) res.empty.push(i + 1);
    // 扉頁：檢查不同文字區域的實際行框相交，不把容器留白或裝飾線算作碰撞。
    const title = page.querySelector('.ip-title');
    if (title) {
      const groups = [...title.querySelectorAll(':scope > :is(.ip-t-main, .ip-t-sub, .ip-t-vol, .ip-t-authors, .ip-t-pub)')]
        .map(el => ({ name: el.className, rects: textRects(el) }));
      for (let a = 0; a < groups.length; a++) for (let b = a + 1; b < groups.length; b++) {
        const A = groups[a], B = groups[b];
        if (A.rects.some(r => B.rects.some(s =>
          Math.min(r.right, s.right) - Math.max(r.left, s.left) > 2 &&
          Math.min(r.bottom, s.bottom) - Math.max(r.top, s.top) > 2))) {
          res.titleCollisions.push(`第 ${i + 1} 頁：${A.name} × ${B.name}`);
        }
      }
    }
  });
  res.outside = [...new Set(res.outside)].slice(0, 5);
  return res;
}

const browser = await chromium.launch();
const out = [];
async function worker() {
  const page = await browser.newPage({ viewport: { width: 1600, height: 1000 } });
  const errors = [];
  page.on('pageerror', (e) => errors.push(String(e).slice(0, 160)));
  for (let job; (job = jobs.shift()); ) {
    errors.length = 0;
    const start = Date.now();
    let stage = 'navigation';
    let navigationMs;
    let readyMs;
    try {
      // The sample runtime sets data-ready only after fonts, pagination and
      // volume composition. Do not gate that stronger check on the global
      // load event, which also waits for unrelated page resources.
      const response = await page.goto(`${base}/design/interior/${job.id}/?${job.q}`, { waitUntil: 'commit', timeout: 30_000 });
      if (!response?.ok()) throw new Error('Sample navigation HTTP status: ' + (response?.status() ?? 'no response'));
      navigationMs = Date.now() - start;
      stage = 'layout-ready';
      await page.waitForSelector('body[data-ready="1"] .ds-book .ds-leaf .ip-page', { timeout: 150_000, state: 'attached' });
      readyMs = Date.now() - start;
      stage = 'audit';
      out.push({ id: job.id, mode: job.mode, ...(await page.evaluate(audit)), errors: [...errors], navigationMs, readyMs });
    } catch (e) {
      out.push({ id: job.id, mode: job.mode, stage, navigationMs, readyMs, elapsedMs: Date.now() - start, errors: [...errors], fail: String(e).slice(0, 500) });
    }
    process.stdout.write('.');
  }
  await page.close();
}
await Promise.all(Array.from({ length: Number(process.env.QC_WORKERS || 6) }, worker));
await browser.close();

out.sort((a, b) => a.id.localeCompare(b.id) || a.mode.localeCompare(b.mode));
writeFileSync('interior-qc.json', JSON.stringify(out, null, 1));
const bad = out.filter((o) => o.fail || o.overflow || o.outside?.length || o.empty?.length || o.titleCollisions?.length || !o.pages || o.errors?.length);
console.log(`\n${ids.length} 款 × ${modes.length} 種排法 = ${out.length} 次；有問題 ${bad.length} 次`);
for (const o of bad) console.log(o.id, o.mode, JSON.stringify({ fail: o.fail, stage: o.stage, navigationMs: o.navigationMs, readyMs: o.readyMs, elapsedMs: o.elapsedMs, overflow: o.overflow, outside: o.outside, empty: o.empty, titleCollisions: o.titleCollisions, errors: o.errors }));
process.exit(bad.length ? 1 : 0);
