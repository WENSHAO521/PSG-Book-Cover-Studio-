// 正文母版品質檢查：每款 × 橫單／橫雙／直單／直雙，查溢出、文字出界、空白正文頁與頁面錯誤。
// 用法：先 `npx vite --port 5180`，再 `node scripts/interior-qc.mjs [母版 id …]`；
//       可用 QC_BASE 指定網址。結果寫到 interior-qc.json，有問題時以非零碼結束。
import { chromium } from 'playwright';
import { readdirSync, writeFileSync } from 'node:fs';

const base = process.env.QC_BASE || 'http://localhost:5180';
const all = readdirSync(new URL('../design/interior/', import.meta.url)).filter((d) => d.startsWith('psg-'));
const ids = process.argv.length > 2 ? process.argv.slice(2) : all;
const modes = [['橫單', 'dir=h&cols=1'], ['橫雙', 'dir=h&cols=2'], ['直單', 'dir=v&cols=1'], ['直雙', 'dir=v&cols=2']];
const jobs = ids.flatMap((id) => modes.map(([mode, q]) => ({ id, mode, q })));

function audit() {
  const res = { overflow: document.querySelectorAll('.is-overflow').length, pages: 0, outside: [], empty: [] };
  const leaves = [...document.querySelectorAll('.ds-leaf')];
  res.pages = leaves.length;
  const sel = 'p, h1, h2, h3, h4, h5, li, td, th, .ip-ctitle, .ip-cnum, .ip-t-main, .ip-rh, .ip-folio';
  leaves.forEach((leaf, i) => {
    const page = leaf.querySelector('.ip-page') || leaf;
    const R = page.getBoundingClientRect();
    for (const el of page.querySelectorAll(sel)) {
      if (!el.textContent.trim()) continue;
      const range = document.createRange();
      range.selectNodeContents(el);
      // 只量看得見的字：隱藏的子元素不算
      for (const r of range.getClientRects()) {
        if (!r.width || !r.height) continue;
        if (r.left < R.left - 2 || r.right > R.right + 2 || r.top < R.top - 2 || r.bottom > R.bottom + 2) {
          res.outside.push(`第 ${i + 1} 頁 ${leaf.dataset.kind}：${el.className || el.tagName}「${el.textContent.trim().slice(0, 16)}」`);
          break;
        }
      }
    }
    if (leaf.dataset.kind === 'body' && !page.querySelector('.ip-body')?.textContent.trim()) res.empty.push(i + 1);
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
    try {
      await page.goto(`${base}/design/interior/${job.id}/?${job.q}`);
      await page.waitForSelector('body[data-ready]', { timeout: 150_000 });
      out.push({ id: job.id, mode: job.mode, ...(await page.evaluate(audit)), errors: [...errors] });
    } catch (e) {
      out.push({ id: job.id, mode: job.mode, fail: String(e).slice(0, 200) });
    }
    process.stdout.write('.');
  }
  await page.close();
}
await Promise.all(Array.from({ length: Number(process.env.QC_WORKERS || 6) }, worker));
await browser.close();

out.sort((a, b) => a.id.localeCompare(b.id) || a.mode.localeCompare(b.mode));
writeFileSync('interior-qc.json', JSON.stringify(out, null, 1));
const bad = out.filter((o) => o.fail || o.overflow || o.outside?.length || o.empty?.length || o.errors?.length);
console.log(`\n${ids.length} 款 × ${modes.length} 種排法 = ${out.length} 次；有問題 ${bad.length} 次`);
for (const o of bad) console.log(o.id, o.mode, JSON.stringify({ fail: o.fail, overflow: o.overflow, outside: o.outside, empty: o.empty, errors: o.errors }));
process.exit(bad.length ? 1 : 0);
