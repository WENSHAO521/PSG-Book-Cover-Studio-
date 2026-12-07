// 正文模板排印驗收：在設計樣張上逐頁量測孤行寡行、標題落底、段末單字、行首禁則、目錄頁碼、異常留白與出界。
// 用法：先 `npx vite --port 5180`，再 `node scripts/interior-audit.mjs [--q "dir=h&cols=2&lang=en"] [母版 id …]`
// 結果寫到 interior-audit.json；每項都列出頁碼與文字開頭，方便對照截圖。
import { chromium } from 'playwright';
import { readdirSync, writeFileSync } from 'node:fs';

const args = process.argv.slice(2);
const qs = [];
const ids0 = [];
for (let i = 0; i < args.length; i++) {
  if (args[i] === '--q') qs.push(args[++i]);
  else ids0.push(args[i]);
}
if (!qs.length) qs.push('dir=h');
const base = process.env.QC_BASE || 'http://localhost:5180';
const all = readdirSync(new URL('../design/interior/', import.meta.url)).filter((d) => d.startsWith('psg-'));
const ids = ids0.length ? ids0 : all;
const jobs = ids.flatMap((id) => qs.map((q) => ({ id, q })));

function audit() {
  const NO_START = '、。，．：；！？）」』】〕〉》〗〙〛’”…‥・ーゝゞ々ぁぃぅぇぉっゃゅょゎァィゥェォッャュョヮヵヶ,.;:!?)]}%';
  const NO_END = '（「『【〔〈《〖〘〚‘“([{';
  const PUNCT = /[\s、。，．：；！？）」』】〕〉》（「『【〔〈《“”‘’…—\-·,.;:!?() ⁠]/g;
  const vertical = !!document.querySelector('.ip-book.is-vertical');
  const out = { pages: 0, widow: [], orphan: [], headBottom: [], runt: [], lineStart: [], lineEnd: [], toc: [], underfull: [], outside: [], overflow: [...document.querySelectorAll('.is-overflow')].map((e) => { const leaf = e.closest('.ds-leaf'); return (leaf?.querySelector(':scope > figcaption')?.textContent ?? '?') + '：' + (e.className.baseVal ?? e.className) + '：' + (e.textContent ?? '').slice(0, 30); }) };
  const leaves = [...document.querySelectorAll('.ds-leaf')];
  out.pages = leaves.length;
  const folioOf = (leaf) => (leaf.querySelector(':scope > figcaption')?.textContent ?? '').split('·').pop().trim();
  const short = (el) => (el.textContent ?? '').trim().replace(/\s+/g, '').slice(0, 14);
  // 一段的行：依字的位置分組（橫排看 top、直排看 left）
  function lines(el) {
    const res = [];
    const walker = document.createTreeWalker(el, NodeFilter.SHOW_TEXT);
    const range = document.createRange();
    for (let n; (n = walker.nextNode()); ) {
      const host = n.parentElement;
      if (host.closest('.ip-fnref, .ip-mk, .ip-box-l, .ip-box-t, .katex, .ip-box-continued, sup, rt')) continue;
      const s = n.data;
      for (let i = 0; i < s.length; i++) {
        if (/\s/.test(s[i])) continue;
        range.setStart(n, i); range.setEnd(n, i + 1);
        const r = range.getClientRects()[0];
        if (!r || !r.width) continue;
        const key = vertical ? r.left + r.width / 2 : r.top + r.height / 2;
        const last = res[res.length - 1];
        if (last && Math.abs(last.key - key) < (vertical ? r.width : r.height) * 0.6) last.text += s[i];
        else res.push({ key, text: s[i] });
      }
    }
    return res;
  }
  const heads = [];
  leaves.forEach((leaf, pi) => {
    const page = leaf.querySelector('.ip-page') || leaf;
    const kind = leaf.dataset.kind;
    const folio = folioOf(leaf);
    const R = page.getBoundingClientRect();
    for (const el of page.querySelectorAll('.ip-ctitle, .ip-h .ip-ht')) {
      const t = el.textContent.trim().replace(/\s+/g, '');
      if (t) heads.push([t, folio]);
    }
    for (const el of page.querySelectorAll('p, h1, h2, h3, h4, h5, li, td, th, .ip-ctitle, .ip-rh, .ip-folio')) {
      if (!el.textContent.trim()) continue;
      const range = document.createRange(); range.selectNodeContents(el);
      for (const r of range.getClientRects()) {
        if (!r.width || !r.height) continue;
        if (r.left < R.left - 2 || r.right > R.right + 2 || r.top < R.top - 2 || r.bottom > R.bottom + 2) { out.outside.push(`${folio}：${short(el)}`); break; }
      }
    }
    if (!/body|opening/.test(kind)) return;
    const frames = [...page.querySelectorAll('.ip-frame')];
    frames.forEach((f, fi) => {
      const kids = [...f.children].filter((k) => k.textContent.trim() || k.querySelector('img,svg,table'));
      if (!kids.length) return;
      const first = kids[0], last = kids[kids.length - 1];
      if (first.matches('.ip-p.ip-cont') && lines(first).length === 1) out.widow.push(`${folio}：${short(first)}`);
      if (last.matches('.ip-p.ip-split') && lines(last).length === 1 && !last.matches('.ip-cont')) out.orphan.push(`${folio}：${short(last)}`);
      if (last.matches('.ip-h')) out.headBottom.push(`${folio}：${short(last)}`);
      // 欄內容底端與版心底端的距離（不算章末）
      if (!vertical && kind === 'body' && fi === frames.length - 1) {
        const next = leaves[pi + 1];
        const nextBody = next && next.dataset.kind === 'body' && !next.querySelector('.ip-chead');
        if (nextBody) {
          const fr = f.getBoundingClientRect();
          const bottom = Math.max(...kids.map((k) => k.getBoundingClientRect().bottom));
          const lh = parseFloat(getComputedStyle(first).lineHeight) || 16;
          const gap = (fr.bottom - bottom) / lh;
          if (gap > 3.2) out.underfull.push(`${folio}：空 ${gap.toFixed(1)} 行`);
        }
      }
    });
    for (const p of page.querySelectorAll('.ip-frame .ip-p:not(.ip-blank):not(.ip-li):not(.ip-ref)')) {
      const ls = lines(p);
      if (!ls.length) continue;
      ls.forEach((l, i) => {
        if (i > 0 && NO_START.includes(l.text[0])) out.lineStart.push(`${folio}：${l.text.slice(0, 8)}`);
        if (i < ls.length - 1 && NO_END.includes(l.text[l.text.length - 1])) out.lineEnd.push(`${folio}：…${l.text.slice(-6)}`);
      });
      if (ls.length > 1 && !p.matches('.ip-split')) {
        const tail = ls[ls.length - 1].text.replace(PUNCT, '');
        const cjk = /[㐀-鿿가-힯぀-ヿ]/.test(tail);
        if (cjk ? tail.length <= 1 : tail.length <= 3) out.runt.push(`${folio}：…${ls[ls.length - 1].text}`);
      }
    }
  });
  let cursor = 0;
  for (const e of document.querySelectorAll('.ip-toc')) {
    const p = e.querySelector('.ip-toc-p')?.textContent.trim();
    const t = (e.querySelector('.ip-toc-t') ?? e).textContent.trim().replace(/\s+/g, '').replace(p ?? '', '');
    if (!p) continue;
    // 目錄條目依序對照正文標題（同名標題如「本章小結」按出現順序）
    let hit;
    for (let j = cursor; j < heads.length; j++) { const [k, v] = heads[j]; if (t.endsWith(k) || k.endsWith(t)) { hit = v; cursor = j + 1; break; } }
    if (hit !== undefined && hit !== p) out.toc.push(`${t.slice(0, 12)}：目錄 ${p}，實際 ${hit}`);
  }
  for (const k of Object.keys(out)) if (Array.isArray(out[k])) out[k] = [...new Set(out[k])];
  return out;
}

const browser = await chromium.launch();
const results = [];
async function worker() {
  const page = await browser.newPage({ viewport: { width: 1600, height: 1000 } });
  const errors = [];
  page.on('pageerror', (e) => errors.push(String(e).slice(0, 160)));
  for (let job; (job = jobs.shift()); ) {
    errors.length = 0;
    try {
      await page.goto(`${base}/design/interior/${job.id}/?zoom=1&${job.q}`);
      await page.waitForSelector('body[data-ready]', { timeout: 200_000 });
      results.push({ id: job.id, q: job.q, ...(await page.evaluate(audit)), errors: [...errors] });
    } catch (e) {
      results.push({ id: job.id, q: job.q, fail: String(e).slice(0, 200) });
    }
    process.stdout.write('.');
  }
  await page.close();
}
await Promise.all(Array.from({ length: Number(process.env.QC_WORKERS || 5) }, worker));
await browser.close();
results.sort((a, b) => (a.id + a.q).localeCompare(b.id + b.q));
writeFileSync('interior-audit.json', JSON.stringify(results, null, 1));
const keys = ['widow', 'orphan', 'headBottom', 'runt', 'lineStart', 'lineEnd', 'toc', 'underfull', 'outside'];
console.log('\n' + ['模板', '條件', '頁', ...keys, '溢出', '錯誤'].join('\t'));
for (const r of results) console.log([r.id.replace('psg-', ''), r.q, r.fail ? 'FAIL' : r.pages, ...keys.map((k) => r[k]?.length ?? '-'), r.overflow?.length ?? '-', r.errors?.length ?? '-'].join('\t'));
