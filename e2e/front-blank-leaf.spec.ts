import { expect, test } from '@playwright/test';

/**
 * 書前空白紙：印刷版在全書最前面（扉頁之前）先放一整張空白紙（兩頁）；有贈書頁時不加，電子 PDF 不加。
 * 橫排、直排與開了贈書頁各排一次，把翻開封面後的前三個對頁拍下來當樣張。
 */
const CASES = [
  { name: 'horizontal', vertical: false, gift: false, preface: true },
  { name: 'vertical', vertical: true, gift: false, preface: false },
  { name: 'with-presentation', vertical: false, gift: true, preface: false },
] as const;

test('front blank leaf opens the printed book, skipped with a presentation leaf and in screen PDF', async ({ page }) => {
  test.setTimeout(240000);
  await page.goto('/masters/?master=psg-fr-gallimard');
  await expect(page.locator('#proof-output')).toHaveAttribute('data-master', 'psg-fr-gallimard', { timeout: 60000 });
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
      interior.front = {
        ...interior.front, toc: false, colophon: false, halfTitle: true,
        ...(c.gift ? { presentation: { on: true, mode: 'blank' as const, place: 'first' as const } } : {}),
      };
      const para = '制度的形式與實質之間常有落差，研究者需要從文件、訪談與檔案中交互比對，才能說明一項規定在基層究竟如何運作。';
      const preface = c.preface ? createChapter(`# 序\n\n${Array.from({ length: 6 }, () => para).join('\n\n')}`, 0, 'front') : null;
      interior.chapters = [
        ...(preface ? [preface] : []),
        createChapter(`# 第一章\u3000導論\n\n${Array.from({ length: 12 }, () => para).join('\n\n')}`, 0),
      ];
      project.interior = interior;
      const run = async (medium: 'print' | 'pdf', front = interior.front) => {
        const it = { ...interior, front };
        const out = await runTypeset({ ...project, interior: it }, it, 0, '', () => true, () => undefined, medium);
        return out!.result!;
      };
      const print = await run('print');
      const off = await run('print', { ...interior.front, frontLeaf: false });
      const pdf = await run('pdf');
      const size = { width: 148, height: 210 };
      document.getElementById('front-proof')?.remove();
      const wrap = document.createElement('div');
      wrap.id = 'front-proof';
      wrap.style.cssText = 'position:fixed;left:0;top:0;z-index:9999;background:#e8e6e1;padding:16px 16px 40px;display:flex;gap:28px;align-items:flex-start';
      document.body.append(wrap);
      // 翻開封面後的前三個對頁：第一頁單獨在右（右翻直排書在左），其後兩頁一組
      const pages = print.pages;
      const spreads: (number | null)[][] = [[null, 0], [1, 2], [3, 4]];
      for (const pair of spreads) {
        const spread = document.createElement('div');
        spread.style.cssText = `display:flex;gap:0;flex-direction:${c.vertical ? 'row-reverse' : 'row'};box-shadow:0 2px 8px rgba(0,0,0,.25)`;
        for (const idx of pair) {
          const book = document.createElement('div');
          book.className = bookClass(interior.layout);
          book.lang = bookLang(interior.layout);
          book.style.cssText = `position:relative;outline:1px solid #ccc;${idx === null ? 'background:#c9c2b4' : 'background:#fff'}`;
          for (const [k, v] of Object.entries(bookVars(interior.layout, size))) book.style.setProperty(k, v);
          const p = idx === null ? undefined : pages[idx];
          const label = idx === null ? '封面內側' : `#${idx + 1}${p?.frontLeaf ? '・書前空白' : p?.kind === 'blank' ? '・空白' : p?.folio ? `・${p.folio}` : ''}`;
          // 封面內側沒有書頁：借一張空白頁撐出同樣的尺寸，底色換成紙板色
          const leaf = p && idx !== null ? pageHTML(p, idx) : pageHTML({ ...pages[0]!, kind: 'blank', html: undefined, frontLeaf: false, showFolio: false, showHead: false }, -1).replace('class="ip-page', 'style="background:#c9c2b4" class="ip-page');
          book.innerHTML = leaf + `<div style="position:absolute;left:0;right:0;bottom:-22px;text-align:center;font:12px sans-serif;color:#555">${label}</div>`;
          spread.append(book);
        }
        wrap.append(spread);
      }
      const prefaceFolio = (v: typeof print) => (preface ? v.pages.find((p) => p.chapter === preface.id)?.folio ?? '' : '');
      return {
        total: print.pages.length,
        offTotal: off.pages.length,
        pdfFrontBlank: pdf.frontBlank,
        frontBlank: print.frontBlank,
        headKinds: print.pages.slice(0, 2).map((p) => p.kind),
        headLeaf: print.pages.slice(0, 2).every((p) => p.frontLeaf && !p.showFolio),
        firstRecto: print.pages[0]!.recto,
        frontCount: print.frontCount - print.frontBlank,
        offFrontCount: off.frontCount,
        prefaceFolio: prefaceFolio(print),
        offPrefaceFolio: prefaceFolio(off),
        bodyFirst: print.bodyFirst,
        offBodyFirst: off.bodyFirst,
      };
    }, { c, engineURL: '/src/interior/engine.ts', coreURL: '/src/core/interior.ts', composeURL: '/src/interior/compose.ts', projectURL: '/src/core/project.ts', typesetURL: '/src/interior/useTypeset.ts' });
    const shot = page.locator('#front-proof');
    await shot.screenshot({ path: test.info().outputPath(`book-title-front-leaf-${c.name}.png`) });
    console.log(`[front-leaf-shot] ${c.name} ${JSON.stringify(row)} ${(await shot.screenshot({ type: 'jpeg', quality: 80 })).toString('base64')}`);
    expect(row.total % 2, c.name).toBe(0);
    expect(row.pdfFrontBlank, c.name).toBe(0);
    expect(row.frontCount, c.name).toBe(row.offFrontCount);
    expect(row.bodyFirst, c.name).toBe(row.offBodyFirst);
    expect(row.prefaceFolio, c.name).toBe(row.offPrefaceFolio);
    if (c.gift) {
      expect(row.frontBlank, c.name).toBe(0);
      expect(row.total, c.name).toBe(row.offTotal);
    } else {
      expect(row.frontBlank, c.name).toBe(2);
      expect(row.headKinds, c.name).toEqual(['blank', 'blank']);
      expect(row.headLeaf, c.name).toBe(true);
      expect(row.firstRecto, c.name).toBe(true);
      expect(row.total, c.name).toBe(row.offTotal + 2);
    }
  }
});

test('front blank leaf switch and page count readout', async ({ page }) => {
  test.setTimeout(120000);
  await page.goto('/');
  const id = await page.evaluate(async ({ projectURL, coreURL, storageURL }) => {
    const { createProject } = (await import(projectURL)) as typeof import('../src/core/project');
    const { defaultInterior, createChapter } = (await import(coreURL)) as typeof import('../src/core/interior');
    const { saveProject } = (await import(storageURL)) as typeof import('../src/core/storage');
    const project = createProject('blank');
    project.content.titleLine1 = '書前空白紙介面驗收';
    project.interior = defaultInterior('tc');
    project.interior.chapters = [createChapter('# 第一章\n\n正文。', 0)];
    await saveProject(project);
    return project.id;
  }, { projectURL: '/src/core/project.ts', coreURL: '/src/core/interior.ts', storageURL: '/src/core/storage.ts' });
  await page.goto('/#/p/' + encodeURIComponent(id) + '/layout/pages');
  const toggle = page.getByRole('checkbox', { name: '書前空白紙', exact: true });
  await expect(toggle).toBeChecked({ timeout: 60000 });
  const stats = page.locator('dl.readout').filter({ hasText: '正文與書後' });
  await expect(stats).toContainText('書前空白', { timeout: 60000 });
  await toggle.uncheck();
  await expect(toggle).not.toBeChecked();
  await expect(stats).not.toContainText('書前空白', { timeout: 60000 });
});
