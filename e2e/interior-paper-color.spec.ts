import { expect, test } from '@playwright/test';
import { newBook, confirmIsbns } from './helpers';

for (const includePaper of [true, false]) {
  test('正文 PDF ' + (includePaper ? '預設保留紙色' : '可取消紙色輸出'), async ({ page }, info) => {
    test.setTimeout(120_000);
    const id = await newBook(page, true);
    await confirmIsbns(page, id);
    await page.goto('/#/');
    await page.reload();
    await page.evaluate(async id => {
      const url = '/src/core/storage.ts';
      const { loadProject, saveProject } = await import(url) as typeof import('../src/core/storage');
      const project = await loadProject(id);
      if (!project?.interior) throw new Error('Missing sample interior');
      project.interior.layout.paperColor = '#e4e8e1';
      await saveProject(project);
      window.print = () => { document.body.dataset.paperPrint = 'ready'; };
    }, id);
    await page.goto('/#/p/' + id + '/layout/design');
    await expect(page.locator('.ip-preview .ip-page').first()).toHaveCSS('background-color', 'rgb(228, 232, 225)', { timeout: 90000 });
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
    expect(colors.every(color => color === (includePaper ? 'rgb(228, 232, 225)' : 'rgb(255, 255, 255)'))).toBe(true);
    // Produce an actual Chromium PDF, not just a DOM color assertion.
    await page.pdf({
      path: info.outputPath(includePaper ? 'paper-preserved.pdf' : 'paper-white.pdf'),
      printBackground: true,
      preferCSSPageSize: true,
      pageRanges: '1',
    });
    await page.emulateMedia({ media: 'screen' });
    await page.evaluate(() => window.dispatchEvent(new Event('afterprint')));
    await expect(page.locator('.ip-preview .ip-page').first()).toHaveCSS('background-color', 'rgb(228, 232, 225)');
  });
}
