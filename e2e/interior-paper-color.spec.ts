import { expect, test } from '@playwright/test';
import { newBook, confirmIsbns, openLayoutGroup } from './helpers';
import { PDFArray, PDFDocument, PDFRawStream, decodePDFRawStream } from 'pdf-lib';

// Check the actual Chromium PDF content stream, not just the print DOM.
async function containsPaperFill(bytes: Uint8Array, rgb: number[]): Promise<boolean> {
  const pdf = await PDFDocument.load(bytes);
  const contents = pdf.getPage(0).node.Contents();
  const streams = contents instanceof PDFArray ? contents.asArray().map(ref => pdf.context.lookup(ref)) : [contents];
  const operators = streams.map(stream => stream instanceof PDFRawStream ? Buffer.from(decodePDFRawStream(stream).decode()).toString('latin1') : '').join('\n');
  return Array.from(operators.matchAll(/(?:^|\s)([\d.]+)\s+([\d.]+)\s+([\d.]+)\s+(?:rg|scn|sc)(?=\s|$)/g)).some(match => rgb.every((value, i) => Math.abs(Number(match[i + 1]) - value / 255) < 0.003));
}

for (const { vertical, stock, stockColor } of [
  { vertical: false, stock: '#e4e8e1', stockColor: 'rgb(228, 232, 225)' },
  { vertical: true, stock: '#ffffff', stockColor: 'rgb(255, 255, 255)' },
  { vertical: true, stock: '#e2c9b1', stockColor: 'rgb(226, 201, 177)' },
]) for (const includePaper of [true, false]) {
  test((vertical ? '和式縱書章首頁 PDF ' : '正文 PDF ') + stock + ' ' + (includePaper ? '預設保留紙色' : '可取消紙色輸出'), async ({ page }, info) => {
    test.setTimeout(120_000);
    const id = await newBook(page, true);
    await confirmIsbns(page, id);
    await page.goto('/#/');
    await page.reload();
    await page.evaluate(async ({ id, vertical, stock }) => {
      const url = '/src/core/storage.ts';
      const { loadProject, saveProject } = await import(url) as typeof import('../src/core/storage');
      const project = await loadProject(id);
      if (!project?.interior) throw new Error('Missing sample interior');
      if (vertical) {
        const { layoutFor, createChapter } = await import('/src/core/interior.ts' as string) as typeof import('../src/core/interior');
        project.interior.layout = { ...layoutFor('psg-jp-bunko', 'tc'), direction: 'vertical' };
        project.interior.chapters.unshift({ ...createChapter('# 整理凡例\n\n本書依原著整理，保留原文用字與標點。', 0), kind: 'front' });
      }
      project.interior.layout.paperColor = stock;
      await saveProject(project);
      window.print = () => { document.body.dataset.paperPrint = 'ready'; };
    }, { id, vertical, stock });
    await page.goto('/#/p/' + id + '/layout/design');
    const preview = vertical
      ? page.locator('.ip-preview .ip-page.kind-opening:has(.ip-p)').filter({ hasText: '整理凡例' }).first()
      : page.locator('.ip-preview .ip-page').first();
    const previewColor = vertical ? 'rgb(228, 232, 225)' : stockColor;
    await expect(preview).toHaveCSS('background-color', previewColor, { timeout: 90000 });
    if (vertical) {
      await expect(preview).toContainText('整理凡例');
      await expect(page.locator('.ip-preview .ip-page:not(.kind-opening)').first()).toHaveCSS('background-color', stockColor);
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
    const colors = await pages.evaluateAll(nodes => nodes.map(node => ({
      opening: node.matches('.kind-opening:has(.ip-p)'),
      color: getComputedStyle(node).backgroundColor,
    })));
    expect(colors.length).toBeGreaterThan(0);
    expect(colors.some(page => !page.opening)).toBe(true);
    if (vertical) expect(colors.some(page => page.opening)).toBe(true);
    for (const item of colors) {
      expect(item.color).toBe(vertical && item.opening
        ? 'rgb(228, 232, 225)' : includePaper ? stockColor : 'rgb(255, 255, 255)');
    }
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
    // The chapter-opening tint is a design color, not a stock color: retain it even if paper printing is disabled.
    if (vertical) expect(await containsPaperFill(pdf, [228, 232, 225])).toBe(true);
    await page.emulateMedia({ media: 'screen' });
    await page.evaluate(() => window.dispatchEvent(new Event('afterprint')));
    await expect(preview).toHaveCSS('background-color', previewColor);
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
