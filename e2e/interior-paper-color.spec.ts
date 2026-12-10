import { expect, test } from '@playwright/test';
import { newBook, confirmIsbns, openLayoutGroup } from './helpers';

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

for (const theme of ['light', 'dark'] as const) {
  test('paper palette and custom editor have consistent vertical spacing: ' + theme, async ({ page }, info) => {
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.emulateMedia({ colorScheme: theme, reducedMotion: 'reduce' });
    const id = await newBook(page, true);
    await page.goto('/#/p/' + encodeURIComponent(id) + '/layout/design');
    await openLayoutGroup(page, '配色');
    const presets = page.getByRole('group', { name: '紙張底色預設', exact: true });
    const group = page.locator('fieldset.group').filter({ has: presets });
    const custom = group.locator('.ui-color-section');
    const hex = custom.getByLabel('自訂紙張底色色碼');
    await expect(presets.getByRole('button')).toHaveCount(6);
    await expect(custom).toBeVisible();
    for (const width of [240, 320, 390]) {
      await group.evaluate((el, w) => { el.style.width = w + 'px'; el.style.maxWidth = '100%'; }, width);
      const result = await group.evaluate(el => {
        const palette = el.querySelector('.ip-paper-options')!;
        const editor = el.querySelector('.ui-color-section')!;
        const hint = el.querySelector('.field-hint')!;
        const a = palette.getBoundingClientRect(), b = editor.getBoundingClientRect(), c = hint.getBoundingClientRect();
        return {
          gap: b.top - a.bottom, hintGap: c.top - b.bottom,
          left: Math.abs(a.left - b.left), right: Math.abs(a.right - b.right),
          tilesFit: Array.from(palette.querySelectorAll('button')).every(button => {
            const rect = button.getBoundingClientRect();
            return rect.left >= a.left - 1 && rect.right <= a.right + 1 && button.scrollWidth <= button.clientWidth + 1;
          }),
          editorFits: editor.scrollWidth <= editor.clientWidth + 1,
        };
      });
      expect(result.gap).toBeCloseTo(12, 0);
      expect(result.hintGap).toBeCloseTo(8, 0);
      expect(result.left).toBeLessThanOrEqual(1);
      expect(result.right).toBeLessThanOrEqual(1);
      expect(result.tilesFit).toBe(true);
      expect(result.editorFits).toBe(true);
      await group.screenshot({ path: info.outputPath('ui-proof-paper-color-' + theme + '-' + width + '.png'), animations: 'disabled' });
    }
    await presets.getByRole('button', { name: '象牙白', exact: true }).click();
    await expect(hex).toHaveValue('#FAF8F0');
    await hex.fill('#E4E8E1');
    await hex.press('Enter');
    await expect(custom.locator('input[type="color"]')).toHaveValue('#e4e8e1');
    await custom.getByRole('button', { name: '恢復預設' }).click();
    await expect(hex).toHaveValue('#FFFFFF');
    await expect(presets.getByRole('button', { name: '純白', exact: true })).toHaveAttribute('aria-pressed', 'true');
    await expect(group.locator('.field-hint')).toContainText('PDF 預設保留紙色');
  });
}
