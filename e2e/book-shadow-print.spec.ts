import { expect, test } from '@playwright/test';
import { PDFDocument } from 'pdf-lib';
import { newBook } from './helpers';

test('I2 書影與署名在原生印張和 CMYK 輸出使用同一版面', async ({ page }) => {
  test.setTimeout(180_000);
  const id = await newBook(page);
  await page.goto('/#/');
  await page.evaluate(async (id) => {
    const path = '/src/core/storage.ts';
    const { loadProject, saveProject } = await import(path) as typeof import('../src/core/storage');
    const project = await loadProject(id);
    if (!project) throw Error('Missing project');
    project.content.contributors = [
      { id: 'a', kind: 'person', name: '王亞南', nameLang: 'zh-Hant', bio: '', roles: [{ role: 'author' }] },
      { id: 'b', kind: 'person', name: '宋成文', nameLang: 'zh-Hant', bio: '', roles: [{ role: 'collator' }, { role: 'introduction' }], show: { cover: true } },
    ];
    project.content.credits = { ...project.content.credits, coverLang: 'zh-Hant', hideSecondary: false };
    project.style.template = 'pcm-i-dianqing';
    project.style.coverType = { bookShadow: { source: 'custom', text: '書影印張對照', columns: 6, opacity: 40, size: 90 } };
    await saveProject(project);
  }, id);
  await page.goto(`/#/p/${id}/cover/style`);
  const print = page.locator('#print-root > .psg-sheet').first();
  await expect(print.locator('[data-book-shadow-text]')).toHaveText('書影印張對照');
  await page.emulateMedia({ media: 'print' });
  const native = await print.evaluate(async (sheet) => {
    const path = '/src/ui/snapshot.ts';
    const { prepareCoverPrintFonts } = await import(path) as typeof import('../src/ui/snapshot');
    await prepareCoverPrintFonts(sheet as HTMLElement);
    return {
      text: Array.from(sheet.querySelectorAll('[data-book-shadow-text] text'), (el) => [el.textContent, el.getAttribute('x'), el.getAttribute('y'), getComputedStyle(el).fontSize]),
      credit: sheet.querySelector('.cm-u-byline')?.textContent,
      overflow: !!sheet.querySelector('.cm-u-byline:is([data-over]), .cm-u-byline [data-over]'),
    };
  });
  expect(native.overflow).toBe(false);
  expect(native.credit).toContain('宋成文');
  const pdf = await PDFDocument.load(await page.pdf({ preferCSSPageSize: true, printBackground: true }));
  expect(pdf.getPageCount()).toBe(1);
  await page.emulateMedia({ media: 'screen' });
  const result = await page.evaluate(async () => {
    const mod = (name: string) => import(/* @vite-ignore */ '/src/' + name);
    const { useEditor } = await mod('ui/store.ts') as typeof import('../src/ui/store');
    const { bookOf } = await mod('core/project.ts') as typeof import('../src/core/project');
    const { geometry } = await mod('core/geometry.ts') as typeof import('../src/core/geometry');
    const { Sheet } = await mod('template/Sheet.tsx') as typeof import('../src/template/Sheet');
    const { renderToCanvas } = await mod('ui/snapshot.ts') as typeof import('../src/ui/snapshot');
    const { builtinProfiles, loadProfile, rgbaToCmyk } = await mod('ui/icc.ts') as typeof import('../src/ui/icc');
    const { preparePsgOutputProfile } = await mod('icc/output-profile.ts') as typeof import('../src/icc/output-profile');
    const { isPsgV2Id } = await mod('icc/open-v2.ts') as typeof import('../src/icc/open-v2');
    const { buildRasterPdf, deflate } = await mod('core/pdfx.ts') as typeof import('../src/core/pdfx');
    const { checkPdfxStructure } = await mod('core/pdfxCheck.ts') as typeof import('../src/core/pdfxCheck');
    const book = bookOf(useEditor.getState().project!, 0, 'jacket');
    const g = geometry(book.spec, 'print');
    const profileId = builtinProfiles()[0]!.id;
    const profile = await loadProfile(profileId);
    if (!profile) throw Error('Missing ICC profile');
    const text: (string | null)[][] = [];
    let credit = '';
    const canvas = await renderToCanvas(Sheet({ book, mode: 'print' }), {
      pixelRatio: 1, physicalSizeMm: g.page, background: book.style.palette.paper,
      select: (root) => root.querySelector('.psg-sheet'),
      inspectLayout(node) {
        credit = node.querySelector('.cm-u-byline')?.textContent ?? '';
        for (const el of node.querySelectorAll('[data-book-shadow-text] text')) {
          text.push([el.textContent, el.getAttribute('x'), el.getAttribute('y'), getComputedStyle(el).fontSize]);
        }
      },
    });
    const { width, height } = canvas;
    const rgba = canvas.getContext('2d')!.getImageData(0, 0, width, height).data;
    const { cmyk } = await rgbaToCmyk(rgba, profile.bytes, 'relative');
    const bytes = await buildRasterPdf({
      title: '書影印張對照', author: 'PSG',
      profile: isPsgV2Id(profileId) ? await preparePsgOutputProfile(profileId, profile.bytes) : { bytes: profile.bytes, name: profile.name },
      pages: [{ widthMm: g.page.width, heightMm: g.page.height,
        trim: { x: g.bleed, y: g.bleed, width: g.trim.width, height: g.trim.height },
        bleed: { x: 0, y: 0, width: g.page.width, height: g.page.height },
        image: { width, height, components: 4, deflated: await deflate(cmyk) } }],
    });
    return { text, credit, size: g.page, failures: (await checkPdfxStructure(bytes)).items.filter((i) => !i.ok) };
  });
  expect(result.failures).toEqual([]);
  expect(result.text).toEqual(native.text);
  expect(result.credit).toEqual(native.credit);
  const size = pdf.getPage(0).getSize();
  for (const dim of ['width', 'height'] as const) {
    expect(Math.abs(size[dim] * 25.4 / 72 - result.size[dim])).toBeLessThan(0.6);
  }
});
