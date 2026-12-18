import { expect, test } from '@playwright/test';

/**
 * 書末空白紙：印刷版在最後一頁之後補到偶數，再加一整張空白紙（兩頁）；電子 PDF 不加。
 * 兩種收尾都排一次（最後一頁在左頁、在右頁），把最後兩個對頁拍下來當樣張。
 */
const CASES = [
  { name: 'horizontal', vertical: false, paras: 18 },
  { name: 'horizontal-odd', vertical: false, paras: 30 },
  { name: 'vertical', vertical: true, paras: 18 },
] as const;

test('end blank leaf closes the printed book and stays out of screen PDF', async ({ page }) => {
  test.setTimeout(240000);
  await page.goto('/masters/?master=psg-fr-gallimard');
  await expect(page.locator('#proof-output')).toHaveAttribute('data-master', 'psg-fr-gallimard', { timeout: 60000 });
  const parity = new Set<number>();
  for (const c of CASES) {
    const row = await page.evaluate(async ({ c, engineURL, coreURL, composeURL, projectURL, typesetURL }) => {
      const { bookClass, bookLang, bookVars } = (await import(engineURL)) as typeof import('../src/interior/engine');
      const { defaultInterior, createChapter } = (await import(coreURL)) as typeof import('../src/core/interior');
      const { pageHTML } = (await import(composeURL)) as typeof import('../src/interior/compose');
      const { createProject } = (await import(projectURL)) as typeof import('../src/core/project');
      const { runTypeset } = (await import(typesetURL)) as typeof import('../src/interior/useTypeset');
      const project = createProject('blank');
      project.content.titleLine1 = '中國制度與公共治理研究';
      const interior = defaultInterior('tc');
      if (c.vertical) interior.layout = { ...interior.layout, direction: 'vertical' };
      interior.front = { ...interior.front, toc: false, colophon: false };
      const para = '制度的形式與實質之間常有落差，研究者需要從文件、訪談與檔案中交互比對，才能說明一項規定在基層究竟如何運作。';
      interior.chapters = [createChapter(`# 第一章\u3000導論\n\n${Array.from({ length: c.paras }, () => para).join('\n\n')}\n\n全書正文到此結束。`, 0)];
      project.interior = interior;
      const run = async (medium: 'print' | 'pdf', front = interior.front) => {
        const it = { ...interior, front };
        const out = await runTypeset({ ...project, interior: it }, it, 0, '', () => true, () => undefined, medium);
        return out!.result!;
      };
      const print = await run('print');
      const off = await run('print', { ...interior.front, endLeaf: false });
      const pdf = await run('pdf');
      const size = { width: 148, height: 210 };
      document.getElementById('end-proof')?.remove();
      const wrap = document.createElement('div');
      wrap.id = 'end-proof';
      wrap.style.cssText = 'position:fixed;left:0;top:0;z-index:9999;background:#e8e6e1;padding:16px;display:flex;gap:28px;align-items:flex-start';
      document.body.append(wrap);
      // 最後兩個對頁：左頁、右頁依頁序排；右翻直排書把右頁放左邊
      const pages = print.pages;
      const last = pages.length - 1;
      const spreads: number[][] = [];
      for (let i = last; i > 0 && spreads.length < 2; i -= 2) spreads.unshift([i - 1, i]);
      for (const pair of spreads) {
        const spread = document.createElement('div');
        spread.style.cssText = `display:flex;gap:0;flex-direction:${c.vertical ? 'row-reverse' : 'row'};box-shadow:0 2px 8px rgba(0,0,0,.25)`;
        for (const idx of pair) {
          const book = document.createElement('div');
          book.className = bookClass(interior.layout);
          book.lang = bookLang(interior.layout);
          book.style.cssText = 'position:relative;background:#fff;outline:1px solid #ccc';
          for (const [k, v] of Object.entries(bookVars(interior.layout, size))) book.style.setProperty(k, v);
          const p = pages[idx]!;
          book.innerHTML = pageHTML(p, idx) + `<div style="position:absolute;left:0;right:0;bottom:-22px;text-align:center;font:12px sans-serif;color:#555">#${idx + 1}${p.endLeaf ? '・書末空白' : p.kind === 'blank' ? '・空白' : ''}</div>`;
          spread.append(book);
        }
        wrap.append(spread);
      }
      wrap.style.paddingBottom = '36px';
      return {
        total: print.pages.length,
        offTotal: off.pages.length,
        pdfTotal: pdf.pages.length,
        endBlank: print.endBlank,
        pdfEndBlank: pdf.endBlank,
        tailKinds: print.pages.slice(-2).map((p) => p.kind),
        tailEndLeaf: print.pages.slice(-2).every((p) => p.endLeaf && !p.showFolio),
        bodyLast: print.bodyLast,
        offBodyLast: off.bodyLast,
      };
    }, { c, engineURL: '/src/interior/engine.ts', coreURL: '/src/core/interior.ts', composeURL: '/src/interior/compose.ts', projectURL: '/src/core/project.ts', typesetURL: '/src/interior/useTypeset.ts' });
    const shot = page.locator('#end-proof');
    await shot.screenshot({ path: test.info().outputPath(`book-title-end-leaf-${c.name}.png`) });
    console.log(`[end-leaf-shot] ${c.name} ${JSON.stringify(row)} ${(await shot.screenshot({ type: 'jpeg', quality: 80 })).toString('base64')}`);
    parity.add(row.offTotal % 2);
    expect(row.total % 2, c.name).toBe(0);
    expect(row.tailKinds, c.name).toEqual(['blank', 'blank']);
    expect(row.tailEndLeaf, c.name).toBe(true);
    expect(row.total, c.name).toBe(row.offTotal + (row.offTotal % 2) + 2);
    expect(row.endBlank, c.name).toBe(2 + (row.offTotal % 2));
    expect(row.pdfEndBlank, c.name).toBe(0);
    expect(row.pdfTotal, c.name).toBeLessThan(row.total);
    expect(row.bodyLast, c.name).toBe(row.offBodyLast);
  }
  console.log(`[end-leaf] parity cases ${[...parity].join(',')}`);
});

test('end blank leaf switch and page count readout', async ({ page }) => {
  test.setTimeout(120000);
  await page.goto('/');
  const id = await page.evaluate(async ({ projectURL, coreURL, storageURL }) => {
    const { createProject } = (await import(projectURL)) as typeof import('../src/core/project');
    const { defaultInterior, createChapter } = (await import(coreURL)) as typeof import('../src/core/interior');
    const { saveProject } = (await import(storageURL)) as typeof import('../src/core/storage');
    const project = createProject('blank');
    project.content.titleLine1 = '書末空白紙介面驗收';
    project.interior = defaultInterior('tc');
    project.interior.chapters = [createChapter('# 第一章\n\n正文。', 0)];
    await saveProject(project);
    return project.id;
  }, { projectURL: '/src/core/project.ts', coreURL: '/src/core/interior.ts', storageURL: '/src/core/storage.ts' });
  await page.goto('/#/p/' + encodeURIComponent(id) + '/layout/pages');
  const toggle = page.getByRole('checkbox', { name: '書末空白紙', exact: true });
  await expect(toggle).toBeChecked({ timeout: 60000 });
  const stats = page.locator('dl.readout').filter({ hasText: '正文與書後' });
  await expect(stats).toContainText('書末空白', { timeout: 60000 });
  await toggle.uncheck();
  await expect(toggle).not.toBeChecked();
  await expect(stats).not.toContainText('書末空白', { timeout: 60000 });
});
