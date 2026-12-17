import { expect, test } from '@playwright/test';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

/**
 * 書前頁自適應驗收矩陣（第三輪）：13 款正文母版 × 5 種開本 × 橫直排 × 標準／長內容，
 * 排出半書名頁、書名頁（扉頁）與版權頁，逐頁量：
 * - overflow：排版引擎標記的溢出
 * - outside：文字超出版心（> 0.5 mm）
 * - overlap：不同元素的字互相壓到（逐字字框，重疊超過較小字框 25%）
 * - min-pt：字級低於 4.5 pt
 * 已知問題列在 fixtures/adaptive-front-baseline.json（與封面矩陣同一套規則：新問題失敗，舊項目只提醒）。
 */
const HERE = dirname(fileURLToPath(import.meta.url));
const BASELINE = join(HERE, 'fixtures', 'adaptive-front-baseline.json');
const OUT = join(HERE, '..', 'test-results', 'adaptive-front');

const TEMPLATES = ['psg-cn-gb', 'psg-cn-guji', 'psg-cn-songya', 'psg-cn-yian', 'psg-tw-wenku', 'psg-jp-bunko', 'psg-kr-essay', 'psg-fr-gallimard', 'psg-uk-penguin', 'psg-us-chicago', 'psg-de-bauhaus', 'psg-ch-swiss', 'psg-se-nordic'];
const VERTICAL = new Set(['psg-cn-gb', 'psg-cn-guji', 'psg-cn-songya', 'psg-cn-yian', 'psg-tw-wenku', 'psg-jp-bunko', 'psg-kr-essay']);
const TRIMS: [number, number][] = [[105, 148], [130, 190], [148, 210], [170, 240], [210, 297]];

test('書前頁自適應驗收矩陣：半書名頁、扉頁、版權頁不得出現基準以外的問題', async ({ page }) => {
  test.setTimeout(900_000);
  await page.goto('/masters/?master=psg-fr-gallimard&titles');
  await expect(page.locator('#proof-output')).toHaveAttribute('data-master', 'psg-fr-gallimard', { timeout: 60000 });
  const cases = TEMPLATES.flatMap((t) => (VERTICAL.has(t) ? ['h', 'v'] : ['h']).flatMap((dir) => TRIMS.flatMap((trim) => ['std', 'long'].map((content) => ({ t, dir, trim, content })))));
  const keys = new Set<string>();
  const report: { id: string; pages: { type: string; findings: string[]; fit: number }[] }[] = [];
  for (let i = 0; i < cases.length; i += 10) {
    const rows = await page.evaluate(async ({ batch, urls }) => {
      // 版權頁樣式表在主程式載入（樣張頁沒有）；這裡補上，量的才是實際印出的版權頁
      await import(urls.colophonCss);
      const { Measurer, bookClass, bookLang, bookVars, loadFonts } = (await import(urls.engine)) as typeof import('../src/interior/engine');
      const { layoutFor, defaultInterior } = (await import(urls.core)) as typeof import('../src/core/interior');
      const { composeVolume, pageHTML } = (await import(urls.compose)) as typeof import('../src/interior/compose');
      const { createProject } = (await import(urls.project)) as typeof import('../src/core/project');
      const fontPt = (el: Element) => parseFloat(getComputedStyle(el).fontSize) * 0.75;
      const out: { id: string; pages: { type: string; findings: string[]; fit: number }[] }[] = [];
      for (const c of batch) {
        const project = createProject('sample', undefined, undefined, 'tc');
        if (c.content === 'long') {
          project.content.titleLine1 = '國家治理體系與治理能力現代化進程中的制度邏輯';
          project.content.titleLine2 = '實施機制與政策評估';
          project.content.subtitle = '基於國家治理、經濟、文化、健康、教育與人工智慧六大領域的比較研究（2026—2030）';
          const base = project.content.contributors[0]!;
          project.content.contributors = ['宋成文', '吳夢舟', '王昕萌', '徐榮利', '陳霏霏', '林語澄'].map((name, k) => ({ ...base, id: 'c' + k, name }));
        }
        const start = layoutFor(c.t, 'tc');
        const layout = c.dir === 'v' ? { ...start, direction: 'vertical' as const } : start;
        const size = { width: c.trim[0]!, height: c.trim[1]! };
        // 版權頁的開本欄與量度頁都讀專案的成品尺寸，必須與排版尺寸一致
        for (const v of project.volumes) v.spec = { ...v.spec, trimWidth: size.width, trimHeight: size.height };
        const base = defaultInterior('tc');
        const interior = { ...base, layout, front: { ...base.front, toc: false, halfTitle: true, colophon: true } };
        await loadFonts(layout, JSON.stringify(project.content) + '版權所有翻印必究出版發行印刷開本印張字數版次書號定價');
        const m = new Measurer(layout, size);
        const book = document.createElement('div');
        book.className = bookClass(layout);
        book.lang = bookLang(layout);
        book.style.cssText = 'position:fixed;left:0;top:0;z-index:99999;background:#fff';
        for (const [k, v] of Object.entries(bookVars(layout, size))) book.style.setProperty(k, v);
        document.body.append(book);
        const pages: { type: string; findings: string[]; fit: number }[] = [];
        try {
          const v = composeVolume({ project, interior, volume: 0, chapters: [], layouts: new Map(), startPage: 1, measurer: m });
          for (const [pi, p] of v.pages.entries()) {
            if (p.kind !== 'title' && p.kind !== 'colophon') continue;
            book.innerHTML = pageHTML(p, pi);
            const body = book.querySelector<HTMLElement>('.ip-body');
            if (!body) continue;
            const title = book.querySelector<HTMLElement>('.ip-title');
            const type = p.kind === 'colophon' ? 'colophon' : title?.classList.contains('ip-title-half') ? 'half' : title?.classList.contains('ip-title-presentation') ? 'gift' : 'title';
            if (type === 'gift') continue;
            const findings: string[] = [];
            if (p.overflow) findings.push('overflow');
            const b = body.getBoundingClientRect();
            const mm = 96 / 25.4;
            // 逐字字框（只量真正有字的文字節點）；元素以最近的 class 祖先分組
            const glyphs: { r: DOMRect; g: Element }[] = [];
            let outside = 0;
            let small = Infinity;
            const walker = document.createTreeWalker(body, NodeFilter.SHOW_TEXT);
            for (let node = walker.nextNode(); node; node = walker.nextNode()) {
              const el = node.parentElement!;
              if (!node.textContent?.trim() || getComputedStyle(el).visibility === 'hidden') continue;
              small = Math.min(small, fontPt(el));
              const g = el.closest('[class]') ?? el;
              let offset = 0;
              for (const ch of Array.from(node.textContent)) {
                const range = document.createRange();
                range.setStart(node, offset);
                offset += ch.length;
                range.setEnd(node, offset);
                const r = range.getBoundingClientRect();
                if (!ch.trim() || !r.width || !r.height) continue;
                glyphs.push({ r, g });
                outside = Math.max(outside, b.left - r.left, r.right - b.right, b.top - r.top, r.bottom - b.bottom);
              }
            }
            if (outside > 0.5 * mm) findings.push('outside');
            if (small < 4.495) findings.push('min-pt');
            let overlap = false;
            for (let x = 0; x < glyphs.length && !overlap; x++) for (let y = x + 1; y < glyphs.length; y++) {
              const A = glyphs[x]!, B = glyphs[y]!;
              if (A.g === B.g || A.g.contains(B.g) || B.g.contains(A.g)) continue;
              const ox = Math.min(A.r.right, B.r.right) - Math.max(A.r.left, B.r.left);
              const oy = Math.min(A.r.bottom, B.r.bottom) - Math.max(A.r.top, B.r.top);
              if (ox > 0 && oy > 0 && ox * oy > 0.25 * Math.min(A.r.width * A.r.height, B.r.width * B.r.height)) { overlap = true; break; }
            }
            if (overlap) findings.push('overlap');
            // 扉頁自動適配的比例（沒有縮時為 1）
            const fit = title?.classList.contains('is-fit') ? Number(title.style.getPropertyValue('--ip-title-fit')) : 1;
            pages.push({ type, findings, fit });
          }
        } finally {
          m.destroy();
          book.remove();
        }
        out.push({ id: `${c.t}|${c.trim.join('x')}|${c.dir}|${c.content}`, pages });
      }
      return out;
    }, { batch: cases.slice(i, i + 10), urls: { engine: '/src/interior/engine.ts', core: '/src/core/interior.ts', compose: '/src/interior/compose.ts', project: '/src/core/project.ts', colophonCss: '/src/styles/colophon.css' } });
    for (const r of rows) {
      report.push(r);
      expect(r.pages.length, r.id + ' 至少排出扉頁與版權頁').toBeGreaterThanOrEqual(2);
      for (const p of r.pages) {
        for (const f of p.findings) keys.add(`${r.id}|${p.type}|${f}`);
        // 適配只在 60%～100% 之間按比例縮，不會再小
        expect(p.fit, `${r.id}|${p.type} 扉頁適配比例`).toBeGreaterThanOrEqual(0.5);
        expect(p.fit, `${r.id}|${p.type} 扉頁適配比例`).toBeLessThanOrEqual(1);
      }
    }
  }
  // 古籍扉頁在 148×210 原本超出版心：適配後整區等比縮小、放進雙框，不再標示問題
  const guji = report.find((r) => r.id === 'psg-cn-guji|148x210|h|std')!.pages.find((p) => p.type === 'title')!;
  expect(guji.fit, '古籍 148×210 扉頁應自動適配').toBeLessThan(1);
  expect(guji.findings, '古籍 148×210 扉頁適配後不應有問題').toEqual([]);
  mkdirSync(OUT, { recursive: true });
  const found = [...keys].sort();
  writeFileSync(join(OUT, 'report.json'), JSON.stringify(report, null, 1));
  writeFileSync(join(OUT, 'summary.md'), ['# 書前頁自適應驗收矩陣', '', `${cases.length} 組，問題 ${found.length} 項`, '', ...found.map((k) => `- ${k}`), ''].join('\n'));
  if (process.env.ADAPTIVE_UPDATE_BASELINE) {
    const keep = process.env.ADAPTIVE_UPDATE_BASELINE === 'reset' || !existsSync(BASELINE) ? [] : JSON.parse(readFileSync(BASELINE, 'utf8')) as string[];
    writeFileSync(BASELINE, JSON.stringify([...new Set([...keep, ...found])].sort(), null, 1) + '\n');
    return;
  }
  const baseline = new Set(JSON.parse(readFileSync(BASELINE, 'utf8')) as string[]);
  expect(found.filter((k) => !baseline.has(k)), '新出現的書前頁排版問題（不得退步）').toEqual([]);
  const gone = [...baseline].filter((k) => !keys.has(k));
  if (gone.length) {
    test.info().annotations.push({ type: 'baseline-gone', description: `${gone.length} 項基準問題這次沒出現，確認已修好後可刪除` });
    writeFileSync(join(OUT, 'baseline-gone.txt'), gone.join('\n') + '\n');
  }
});
