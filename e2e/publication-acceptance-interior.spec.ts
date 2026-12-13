import { expect, test, type Locator, type Page } from '@playwright/test';
import { PDFDocument } from 'pdf-lib';
import { mkdirSync, readdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { confirmIsbns, newBook } from './helpers';
import { LONG_MANUSCRIPT, LONG_MANUSCRIPT_MARKERS } from './fixtures/longManuscript';

/**
 * 出版驗收（正文）：用約兩百頁的長篇合成書稿，逐款正文母版檢查
 *  1. 預覽（兩種縮放）與正式列印版面逐頁一致：每頁文字相同、每段的斷行相同、沒有溢出或出界；
 *  2. 全書段落不缺、不重、不亂序；
 *  3. 原色、全黑白、彩色黑白混合三種輸出的瀏覽器原生 PDF，頁數與尺寸和列印版面一致；
 *  4. 記錄各母版正文黑字的顏色，以及它經 PSG 歐洲銅版紙描述檔分色後的 CMYK 值。
 * PDF 的文字與色彩由 scripts/publication-acceptance.py 用 Poppler 逐頁核對。
 * 只在 PSG_PUBLICATION_ACCEPTANCE=1 時執行（CI 的 publication-acceptance 工作）。
 */

const MASTERS = readdirSync(join(process.cwd(), 'design/interior'), { withFileTypes: true })
  .filter((d) => d.isDirectory() && d.name.startsWith('psg-')).map((d) => d.name).sort();
// 各組互不相干：在 CI 的 publication-acceptance 工作裡分給多個 worker 同時跑。
test.describe.configure({ mode: 'parallel' });

const OUT = process.env.PSG_ACCEPTANCE_DIR ?? 'test-results/publication-acceptance';

interface PageData {
  index: number;
  kind: string;
  text: string;
  innerText: string;
  width: number;
  height: number;
  overflow: boolean;
  frameOverflow: string[];
  outside: string[];
  lines: string[];
  mono: boolean;
}

/** 在瀏覽器裡量每一頁：文字、每個文字區塊的斷行（每行字數）、溢出與出界。 */
function measure(pages: Locator): Promise<PageData[]> {
  return pages.evaluateAll((nodes) => {
    const SEL = 'p, h1, h2, h3, h4, h5, h6, li, td, th, figcaption, dt, dd, .ip-ctitle, .ip-cnum, .ip-toc-t, .ip-toc-p, .ip-t-main, .ip-t-sub, .ip-folio';
    const SKIP = '.ip-fnref, .ip-mk, .katex, sup, rt, .ip-rh-t';
    const range = document.createRange();
    /** 一個區塊的行：依每個字的位置分組（橫排看 top、直排看 left），回傳每行字數 */
    const lineSig = (el: Element, vertical: boolean) => {
      const counts: number[] = [];
      let last: number | null = null;
      let lineSize = 0;
      const walker = document.createTreeWalker(el, NodeFilter.SHOW_TEXT);
      for (let n: Node | null; (n = walker.nextNode());) {
        const t = n as Text;
        if (t.parentElement?.closest(SKIP)) continue;
        for (let i = 0; i < t.data.length; i++) {
          if (/\s/.test(t.data[i]!)) continue;
          range.setStart(t, i);
          range.setEnd(t, i + 1);
          const r = range.getClientRects()[0];
          if (!r || !r.width || !r.height) continue;
          const key = vertical ? r.left + r.width / 2 : r.top + r.height / 2;
          const size = vertical ? r.width : r.height;
          // 直排裡橫躺的拉丁字比漢字窄、中心也偏：同一行的門檻用這行最寬的字，行的位置也跟著最寬的字走
          if (last !== null && Math.abs(key - last) < Math.max(size, lineSize) * 0.6) {
            counts[counts.length - 1] = (counts[counts.length - 1] ?? 0) + 1;
            if (size >= lineSize) { lineSize = size; last = key; }
          } else {
            counts.push(1);
            last = key;
            lineSize = size;
          }
        }
      }
      return counts.join('.');
    };
    return nodes.map((page) => {
      const R = page.getBoundingClientRect();
      const body = page.querySelector('.ip-body');
      const frames = [...page.querySelectorAll<HTMLElement>('.ip-frame')];
      const vertical = getComputedStyle(body ?? page).writingMode.startsWith('vertical');
      // 版框溢出只算真的被裁掉的字：scrollHeight 也會算進最後一段的下邊距，那不會少印任何東西
      const scale = R.width / ((page as HTMLElement).offsetWidth || R.width);
      const frameOverflow = frames.flatMap((f) => {
        const cs = getComputedStyle(f);
        if (cs.overflowX === 'visible' && cs.overflowY === 'visible') return [];
        const F = f.getBoundingClientRect();
        const ftol = Math.max(1, 1.5 * scale);
        let worst = 0;
        let sample = '';
        const walker = document.createTreeWalker(f, NodeFilter.SHOW_TEXT);
        for (let n: Node | null; (n = walker.nextNode());) {
          const t = n as Text;
          if (!t.data.trim() || t.parentElement?.closest(SKIP)) continue;
          range.selectNodeContents(t);
          for (const r of range.getClientRects()) {
            if (!r.width || !r.height) continue;
            const over = Math.max(r.bottom - F.bottom, F.top - r.top, r.right - F.right, F.left - r.left);
            if (over > ftol && over > worst) { worst = over; sample = t.data.trim().slice(0, 16); }
          }
        }
        if (!worst) return [];
        return [`${sample}（被版框裁掉 ${(worst / scale).toFixed(1)}px；scroll 高 +${f.scrollHeight - f.clientHeight}px 寬 +${f.scrollWidth - f.clientWidth}px，行高 ${cs.lineHeight}）`];
      });
      const outside: string[] = [];
      const leaves = [...page.querySelectorAll(SEL)].filter((el) => !el.querySelector(SEL) && (el.textContent ?? '').trim() && el.getClientRects().length && getComputedStyle(el).visibility !== 'hidden');
      const tol = Math.max(1, R.width * 0.004);
      for (const el of leaves) {
        range.selectNodeContents(el);
        for (const r of range.getClientRects()) {
          if (!r.width || !r.height) continue;
          if (r.left < R.left - tol || r.right > R.right + tol || r.top < R.top - tol || r.bottom > R.bottom + tol) {
            outside.push((el.textContent ?? '').trim().slice(0, 16));
            break;
          }
        }
      }
      const sheet = (page.closest('.ip-sheet') ?? page) as HTMLElement;
      const box = sheet.getBoundingClientRect();
      return {
        index: Number(page.getAttribute('data-index')),
        kind: [...page.classList].find((c) => c.startsWith('kind-')) ?? '',
        text: body?.textContent ?? '',
        innerText: (page as HTMLElement).innerText,
        width: box.width,
        height: box.height,
        overflow: page.classList.contains('is-overflow'),
        frameOverflow,
        outside,
        lines: leaves.map((el) => lineSig(el, vertical)),
        mono: page.classList.contains('ip-mono'),
      };
    });
  });
}

/** 對照兩組頁面量測，回傳不一致的地方（每類最多列 8 項）。 */
function compare(a: PageData[], b: PageData[]) {
  const text: number[] = [];
  const lines: string[] = [];
  for (const p of a) {
    const q = b.find((x) => x.index === p.index);
    if (!q) { text.push(p.index); continue; }
    if (q.text !== p.text) text.push(p.index);
    else if (q.lines.join('|') !== p.lines.join('|')) {
      const i = p.lines.findIndex((s, k) => s !== q.lines[k]);
      lines.push(`第 ${p.index + 1} 頁第 ${i + 1} 塊：${p.lines[i]} ≠ ${q.lines[i]}`);
    }
  }
  return { text: text.slice(0, 8), textCount: text.length, lines: lines.slice(0, 8), lineCount: lines.length };
}

async function settle(page: Page, master: string) {
  const preview = page.locator('.ip-preview .ip-page');
  const exportButton = page.getByRole('button', { name: '輸出正文', exact: true });
  await expect(preview.first()).toBeVisible({ timeout: 600_000 });
  await expect(page.locator('.ip-preview .ip-book').first()).toHaveClass(new RegExp('tpl-' + master + '(?:\\s|$)'));
  // 先出現的預覽只是暫定版：工作臺會把排出的頁數寫回分冊，再重排版權頁。等兩者一致。
  await expect.poll(async () => {
    const ready = await preview.evaluateAll(async (nodes) => {
      const { printPages } = await import('/src/ui/pageSync.ts' as string) as typeof import('../src/ui/pageSync');
      const rows = nodes.flatMap((el) => Array.from(el.querySelectorAll('.kind-colophon .cp-rows > div')));
      const field = (label: RegExp) => rows.find((row) => label.test(row.querySelector('dt')?.textContent?.trim() ?? ''))?.querySelector('dd')?.textContent?.trim() ?? '';
      return nodes.length > 100 && field(/^(頁數|页数)$/) === String(printPages(nodes.length)) && !!field(/^(印張|印张)$/);
    });
    return ready && await exportButton.isEnabled();
  }, { timeout: 900_000, intervals: [2_000, 5_000, 10_000], message: master + ' settled long-book composition' }).toBe(true);
  await page.evaluate(() => document.fonts.ready.then(() => new Promise<void>((r) => requestAnimationFrame(() => requestAnimationFrame(() => r())))));
}

/** 開輸出對話框，選色彩模式，列印（window.print 已攔截），切到列印媒體。 */
async function printAs(page: Page, colour: '原色' | '全黑白' | '彩色黑白混合') {
  await page.emulateMedia({ media: 'screen' });
  await page.evaluate(() => { window.dispatchEvent(new Event('afterprint')); delete document.body.dataset.acceptPrint; });
  const dialog = page.getByRole('dialog', { name: '輸出正文', exact: true });
  if (!(await dialog.isVisible())) await page.getByRole('button', { name: '輸出正文', exact: true }).click();
  await expect(dialog).toBeVisible();
  const radio = dialog.getByRole('radio', { name: new RegExp('^' + colour) });
  await radio.click();
  await expect(radio).toHaveAttribute('aria-checked', 'true');
  if (colour === '彩色黑白混合') await expect(dialog.locator('input[name="colorKeep-opening"]')).toBeEnabled({ timeout: 300_000 });
  const button = dialog.getByRole('button', { name: '列印為 PDF', exact: true });
  await expect(button).toBeEnabled({ timeout: 300_000 });
  await button.click();
  await expect(page.locator('body')).toHaveAttribute('data-accept-print', 'ready', { timeout: 300_000 });
  await page.emulateMedia({ media: 'print' });
  const pages = page.locator('#print-root .ip-page');
  await expect(pages.first()).toBeVisible();
  return pages;
}

for (const master of MASTERS) {
  test(`出版驗收：長篇書稿 × ${master}`, async ({ page }) => {
    test.skip(process.env.PSG_PUBLICATION_ACCEPTANCE !== '1', 'Dedicated publication acceptance run');
    test.setTimeout(2_400_000);
    const dir = join(OUT, 'interior', master);
    mkdirSync(dir, { recursive: true });
    const errors: string[] = [];
    page.on('pageerror', (e) => errors.push(String(e).slice(0, 200)));
    // 不分段掛載預覽：一次掛上全書，才能逐頁和列印版面比對。
    await page.addInitScript(() => { delete (window as { IntersectionObserver?: unknown }).IntersectionObserver; });
    const id = await newBook(page, true);
    await confirmIsbns(page, id);
    await page.goto('/#/');
    await page.reload();
    await page.evaluate(async ({ id, master, chapters }) => {
      const { loadProject, saveProject } = await import('/src/core/storage.ts' as string) as typeof import('../src/core/storage');
      const { layoutFor, createChapter } = await import('/src/core/interior.ts' as string) as typeof import('../src/core/interior');
      const project = await loadProject(id);
      if (!project?.interior) throw Error('Missing sample interior');
      project.interior.layout = layoutFor(master, 'tc');
      project.interior.chapters = chapters.map((md) => createChapter(md, 0));
      await saveProject(project);
      window.print = () => { document.body.dataset.acceptPrint = 'ready'; };
    }, { id, master, chapters: LONG_MANUSCRIPT });
    await page.goto('/#/p/' + id + '/layout/design');
    await settle(page, master);

    const preview = page.locator('.ip-preview .ip-page');
    const zoomLabel = page.locator('.pv-zoom-value');
    const fit = await measure(preview);
    const fitZoom = (await zoomLabel.textContent())?.trim();
    for (let i = 0; i < 3; i++) await page.locator('.pv-zoom').getByRole('button', { name: '縮小', exact: true }).click();
    await page.evaluate(() => new Promise<void>((r) => requestAnimationFrame(() => requestAnimationFrame(() => r()))));
    const small = await measure(preview);
    const smallZoom = (await zoomLabel.textContent())?.trim();
    await zoomLabel.click();

    // 直排長書（古籍、日式文庫）第一次 page.pdf 擷取會整本空白（列印媒體截圖正常、第二次擷取正常，
    // 是 Chromium 列印管線的暖機問題）；先跑一輪丟棄的暖機列印，正式擷取用第二輪。
    if (await page.evaluate(() => !!document.querySelector('.ip-preview .ip-book.is-vertical'))) {
      await printAs(page, '原色');
      await page.pdf({ printBackground: true, preferCSSPageSize: true, margin: { top: 0, right: 0, bottom: 0, left: 0 } });
    }
    const printPages = await printAs(page, '原色');
    const print = await measure(printPages);
    const ink = await printPages.evaluateAll(async (nodes) => {
      const colours = new Map<string, number>();
      for (const n of nodes) for (const el of n.querySelectorAll('.ip-frame .ip-p')) {
        const c = getComputedStyle(el).color;
        colours.set(c, (colours.get(c) ?? 0) + 1);
      }
      const [body] = [...colours.entries()].sort((a, b) => b[1] - a[1]);
      if (!body) return null;
      const rgb = body[0].match(/\d+(\.\d+)?/g)!.slice(0, 3).map(Number);
      const { loadProfile, rgbaToCmyk } = await import('/src/ui/icc.ts' as string) as typeof import('../src/ui/icc');
      const loaded = await loadProfile('psg-v2-eu-coated');
      if (!loaded) return { rgb, cmyk: null, colours: Object.fromEntries(colours) };
      const { cmyk } = await rgbaToCmyk(new Uint8ClampedArray([...rgb, 255]), loaded.bytes, 'relative');
      return { rgb, cmyk: [...cmyk].map((v) => Math.round(v * 1000 / 255) / 10), colours: Object.fromEntries(colours) };
    });

    // 1. 預覽與列印版面逐頁一致
    expect.soft(fit.length, master + ' preview page count').toBe(print.length);
    const fitDiff = compare(fit, print);
    const smallDiff = compare(small, print);
    expect.soft(fitDiff, `${master} preview ${fitZoom} vs print`).toEqual({ text: [], textCount: 0, lines: [], lineCount: 0 });
    expect.soft(smallDiff, `${master} preview ${smallZoom} vs print`).toEqual({ text: [], textCount: 0, lines: [], lineCount: 0 });
    const problems = (rows: PageData[]) => rows.filter((p) => p.overflow || p.frameOverflow.length || p.outside.length)
      .slice(0, 8).map((p) => ({ page: p.index + 1, overflow: p.overflow, frame: p.frameOverflow.slice(0, 2), outside: p.outside.slice(0, 2) }));
    expect.soft(problems(print), master + ' print overflow / outside').toEqual([]);
    expect.soft(problems(fit), master + ' preview overflow / outside').toEqual([]);

    // 2. 段落不缺、不重、不亂序
    const all = print.map((p) => p.text).join('\n');
    const seen = [...all.matchAll(/〔第 \d+ 章第 \d+ 段〕/g)].map((m) => m[0]);
    const missing = LONG_MANUSCRIPT_MARKERS.filter((m) => !seen.includes(m));
    const dup = seen.filter((m, i) => seen.indexOf(m) !== i);
    expect.soft({ missing: missing.slice(0, 5), missingCount: missing.length, dup: dup.slice(0, 5) }, master + ' paragraph fidelity').toEqual({ missing: [], missingCount: 0, dup: [] });
    expect.soft(seen.filter((m) => LONG_MANUSCRIPT_MARKERS.includes(m)), master + ' paragraph order').toEqual(LONG_MANUSCRIPT_MARKERS.filter((m) => seen.includes(m)));

    // 3. 三種色彩的原生 PDF
    const pdfOf = async (name: string, rows: PageData[]) => {
      const bytes = await page.pdf({ path: join(dir, name + '.pdf'), printBackground: true, preferCSSPageSize: true, margin: { top: 0, right: 0, bottom: 0, left: 0 } });
      const pdf = await PDFDocument.load(bytes);
      expect.soft(pdf.getPageCount(), `${master} ${name} PDF pages`).toBe(rows.length);
      const sizes = pdf.getPages().map((p, i) => Math.max(Math.abs(p.getWidth() - rows[i]!.width * 72 / 96), Math.abs(p.getHeight() - rows[i]!.height * 72 / 96)));
      expect.soft(Math.max(...sizes), `${master} ${name} PDF page size`).toBeLessThan(2);
      return pdf.getPageCount();
    };
    const colourPages = await pdfOf('colour', print);
    const mono = await measure(await printAs(page, '全黑白'));
    expect.soft(mono.filter((p) => !p.mono).map((p) => p.index + 1), master + ' mono flags').toEqual([]);
    expect.soft(compare(print, mono).textCount, master + ' mono text').toBe(0);
    await pdfOf('mono', mono);
    const mixed = await measure(await printAs(page, '彩色黑白混合'));
    expect.soft(mixed.some((p) => p.mono), master + ' mixed has mono pages').toBe(true);
    expect.soft(compare(print, mixed).textCount, master + ' mixed text').toBe(0);
    await pdfOf('mixed', mixed);
    expect.soft(errors, master + ' page errors').toEqual([]);

    const strip = (p: PageData) => ({ index: p.index, kind: p.kind, innerText: p.innerText, width: p.width, height: p.height, overflow: p.overflow, frameOverflow: p.frameOverflow, outside: p.outside });
    writeFileSync(join(dir, 'report.json'), JSON.stringify({
      master, pages: print.length, colourPages, fitZoom, smallZoom, ink,
      previewVsPrint: { fit: fitDiff, small: smallDiff },
      problems: problems(print), paragraphs: { expected: LONG_MANUSCRIPT_MARKERS.length, found: seen.length, missing: missing.length, duplicated: dup.length },
      print: print.map(strip), mono: mono.map((p) => p.mono), mixed: mixed.map((p) => p.mono), errors,
    }, null, 1));
    await page.emulateMedia({ media: 'screen' });
    await page.evaluate(() => window.dispatchEvent(new Event('afterprint')));
  });
}
