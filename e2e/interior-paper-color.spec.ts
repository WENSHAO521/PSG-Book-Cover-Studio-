import { expect, test } from '@playwright/test';
import { newBook, confirmIsbns } from './helpers';
import { PDFArray, PDFDocument, PDFRawStream, decodePDFRawStream } from 'pdf-lib';

// Check the actual Chromium PDF content stream, not just the print DOM.
async function containsPaperFill(bytes: Uint8Array, rgb: number[]): Promise<boolean> {
  const pdf = await PDFDocument.load(bytes);
  const contents = pdf.getPage(0).node.Contents();
  const streams = contents instanceof PDFArray ? contents.asArray().map(ref => pdf.context.lookup(ref)) : [contents];
  const operators = streams.map(stream => stream instanceof PDFRawStream ? Buffer.from(decodePDFRawStream(stream).decode()).toString('latin1') : '').join('\n');
  return Array.from(operators.matchAll(/(?:^|\s)([\d.]+)\s+([\d.]+)\s+([\d.]+)\s+(?:rg|scn|sc)(?=\s|$)/g)).some(match => rgb.every((value, i) => Math.abs(Number(match[i + 1]) - value / 255) < 0.003));
}

for (const vertical of [false, true]) for (const includePaper of [true, false]) {
  test((vertical ? '直排章首頁 PDF ' : '正文 PDF ') + (includePaper ? '預設保留紙色' : '可取消紙色輸出'), async ({ page }, info) => {
    test.setTimeout(120_000);
    const id = await newBook(page, true);
    await confirmIsbns(page, id);
    await page.goto('/#/');
    await page.reload();
    await page.evaluate(async ({ id, vertical }) => {
      const url = '/src/core/storage.ts';
      const { loadProject, saveProject } = await import(url) as typeof import('../src/core/storage');
      const project = await loadProject(id);
      if (!project?.interior) throw new Error('Missing sample interior');
      if (vertical) {
        const { layoutFor, createChapter } = await import('/src/core/interior.ts' as string) as typeof import('../src/core/interior');
        project.interior.layout = { ...layoutFor('psg-jp-bunko', 'tc'), direction: 'vertical' };
        project.interior.chapters.unshift({ ...createChapter('# 整理凡例\n\n本書依原著整理，保留原文用字與標點。', 0), kind: 'front' });
      }
      project.interior.layout.paperColor = vertical ? '#e2c9b1' : '#e4e8e1';
      await saveProject(project);
      window.print = () => { document.body.dataset.paperPrint = 'ready'; };
    }, { id, vertical });
    await page.goto('/#/p/' + id + '/layout/design');
    const preview = page.locator(vertical ? '.ip-preview .ip-page.kind-opening:has(.ip-p)' : '.ip-preview .ip-page').first();
    const previewColor = vertical ? 'rgb(226, 201, 177)' : 'rgb(228, 232, 225)';
    await expect(preview).toHaveCSS('background-color', previewColor, { timeout: 90000 });
    if (vertical) {
      await expect(preview).toContainText('整理凡例');
      expect(await preview.evaluate(node => getComputedStyle(node, '::before').display)).toBe('none');
    }
    await page.getByRole('button', { name: '輸出正文', exact: true }).click();
    const dialog = page.getByRole('dialog', { name: '輸出正文', exact: true });
    const paper = dialog.locator('input[name="interiorPaperColor"]');
    await expect(paper).toBeChecked();
    if (!includePaper) await paper.uncheck();
    const print = dialog.getByRole('button', { name: '列印為 PDF', exact: true });
    await expect(print).toBeEnabled({ timeout: 90000 });
    await print.click();
    await expect(page.locator('body')).toHaveAttribute('data-paper-print', 'ready', { timeout: 90000 });
    await page.emulateMedia({ media: 'print' });
    const pages = page.locator('#print-root .ip-page');
    await expect(pages.first()).toBeVisible();
    const colors = await pages.evaluateAll(nodes => nodes.map(node => getComputedStyle(node).backgroundColor));
    expect(colors.length).toBeGreaterThan(0);
    expect(colors.every(color => color === (includePaper ? previewColor : 'rgb(255, 255, 255)'))).toBe(true);
    const target = vertical ? pages.filter({ has: page.locator('.ip-p') }).filter({ hasText: '整理凡例' }).first() : pages.first();
    await expect(target).toBeVisible();
    if (vertical) await expect(target).toHaveClass(/kind-opening/);
    const pageNumber = Number(await target.getAttribute('data-index')) + 1;
    // Produce an actual Chromium PDF, not just a DOM color assertion.
    const pdf = await page.pdf({
      path: info.outputPath(includePaper ? 'paper-preserved.pdf' : 'paper-white.pdf'),
      printBackground: true,
      preferCSSPageSize: true,
      pageRanges: String(pageNumber),
    });
    if (vertical) expect(await containsPaperFill(pdf, [226, 201, 177])).toBe(includePaper);
    await page.emulateMedia({ media: 'screen' });
    await page.evaluate(() => window.dispatchEvent(new Event('afterprint')));
    await expect(preview).toHaveCSS('background-color', previewColor);
  });
}
