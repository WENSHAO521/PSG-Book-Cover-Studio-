import { expect, test, type Page } from '@playwright/test';
import { PDFArray, PDFDocument, PDFRawStream, decodePDFRawStream } from 'pdf-lib';
import { confirmIsbns, newBook } from './helpers';

const TEMPLATES = ['psg-jp-bunko', 'psg-cn-gb', 'psg-kr-essay', 'psg-us-chicago', 'psg-tw-wenku', 'psg-uk-penguin', 'psg-fr-gallimard', 'psg-ch-swiss', 'psg-se-nordic', 'psg-de-bauhaus', 'psg-cn-songya', 'psg-cn-guji', 'psg-cn-yian'];

/** 建一本有範例正文的書，套用模板（和式縱書用直排），開啟輸出正文對話框 */
async function openPrintDialog(page: Page, template: string) {
  const id = await newBook(page, true);
  await confirmIsbns(page, id);
  await page.goto('/#/');
  await page.reload();
  await page.evaluate(async ({ id, template }) => {
    const { loadProject, saveProject } = await import('/src/core/storage.ts' as string) as typeof import('../src/core/storage');
    const { layoutFor } = await import('/src/core/interior.ts' as string) as typeof import('../src/core/interior');
    const project = await loadProject(id);
    if (!project?.interior) throw new Error('Missing sample interior');
    project.interior.layout = { ...layoutFor(template, 'tc'), ...(template === 'psg-jp-bunko' ? { direction: 'vertical' as const } : {}) };
    await saveProject(project);
    window.print = () => { document.body.dataset.monoPrint = 'ready'; };
  }, { id, template });
  await page.goto('/#/p/' + id + '/layout/design');
  await expect(page.locator('.ip-preview .ip-page').first()).toBeVisible({ timeout: 90_000 });
  await page.getByRole('button', { name: '輸出正文', exact: true }).click();
  return page.getByRole('dialog', { name: '輸出正文', exact: true });
}

async function print(page: Page, dialog: ReturnType<Page['getByRole']>) {
  const button = dialog.getByRole('button', { name: '列印為 PDF', exact: true });
  await expect(button).toBeEnabled({ timeout: 90_000 });
  await button.click();
  await expect(page.locator('body')).toHaveAttribute('data-mono-print', 'ready', { timeout: 90_000 });
  await page.emulateMedia({ media: 'print' });
}

/** 截圖寫進記錄（PR 附圖用）；截不到不影響測試 */
async function shot(locator: ReturnType<Page['locator']>, label: string) {
  try {
    console.log(`[mono-shot] ${label} ${(await locator.screenshot({ type: 'jpeg', quality: 70, timeout: 15_000 })).toString('base64')}`);
  } catch (e) {
    console.log(`[mono-shot-missing] ${label} ${(e as Error).message.split('\n')[0]}`);
  }
}

/** 每頁畫出來的顏色裡，不是中性（R=G=B）的有哪些 */
async function pageColors(page: Page) {
  return page.locator('#print-root .ip-page').evaluateAll((pages) => {
    const PROPS = ['color', 'backgroundColor', 'borderTopColor', 'borderRightColor', 'borderBottomColor', 'borderLeftColor', 'outlineColor',
      'textDecorationColor', 'textEmphasisColor', 'columnRuleColor', 'webkitTextFillColor', 'webkitTextStrokeColor', 'fill', 'stroke',
      'stopColor', 'floodColor', 'boxShadow', 'textShadow', 'backgroundImage'] as const;
    const chromatic = (value: string): string[] => {
      const out: string[] = [];
      for (const m of value.matchAll(/rgba?\(([^)]*)\)/g)) {
        const n = m[1]!.split(/[\s,/]+/).filter(Boolean).map(Number);
        if ((n[3] ?? 1) > 0 && Math.max(n[0]!, n[1]!, n[2]!) - Math.min(n[0]!, n[1]!, n[2]!) > 1) out.push(m[0]);
      }
      for (const m of value.matchAll(/color\(srgb ([^)]*)\)/g)) {
        const n = m[1]!.split(/[\s/]+/).filter(Boolean).map(Number);
        if ((n[3] ?? 1) > 0 && Math.max(n[0]!, n[1]!, n[2]!) - Math.min(n[0]!, n[1]!, n[2]!) > 0.005) out.push(m[0]);
      }
      for (const m of value.matchAll(/ok(?:lab|lch)\(([^)]*)\)/g)) {
        const n = m[1]!.split(/[\s/]+/).filter(Boolean).map(parseFloat);
        const neutral = m[0].startsWith('oklab') ? Math.abs(n[1]!) <= 0.003 && Math.abs(n[2]!) <= 0.003 : Math.abs(n[1]!) <= 0.003;
        if (!neutral && (n[3] ?? 1) > 0) out.push(m[0]);
      }
      for (const m of value.matchAll(/%23([0-9a-f]{6})\b/gi)) {
        const h = m[1]!;
        if (!(h.slice(0, 2) === h.slice(2, 4) && h.slice(2, 4) === h.slice(4, 6))) out.push(m[0]);
      }
      return out;
    };
    return pages.map((p) => {
      const bad = new Set<string>();
      for (const el of [p, ...p.querySelectorAll('*')]) {
        for (const pseudo of [null, '::before', '::after']) {
          const s = getComputedStyle(el, pseudo) as unknown as Record<string, string>;
          if (pseudo && (s.content === 'none' || s.content === 'normal')) continue;
          for (const prop of PROPS) {
            const v = s[prop];
            if (!v || v === 'none') continue;
            if (prop === 'outlineColor' && s.outlineStyle === 'none') continue;
            for (const c of chromatic(v)) bad.add(`${el.getAttribute('class') || el.tagName}${pseudo ?? ''} ${prop}: ${c}`);
          }
        }
      }
      const sheet = p.closest('.ip-sheet');
      return {
        index: Number(p.getAttribute('data-index')),
        opening: p.classList.contains('kind-opening'),
        mono: p.classList.contains('ip-mono'),
        background: getComputedStyle(p).backgroundColor,
        sheetMono: sheet ? sheet.classList.contains('ip-mono') : null,
        bad: [...bad].slice(0, 8),
      };
    });
  });
}

/** Chromium 產生的 PDF 裡，每頁用到的 RGB 填色、描邊色都是中性 */
async function pdfColors(bytes: Uint8Array): Promise<string[][]> {
  const pdf = await PDFDocument.load(bytes);
  return pdf.getPages().map((pg) => {
    const contents = pg.node.Contents();
    const streams = contents instanceof PDFArray ? contents.asArray().map((ref) => pdf.context.lookup(ref)) : [contents];
    const ops = streams.map((s) => (s instanceof PDFRawStream ? Buffer.from(decodePDFRawStream(s).decode()).toString('latin1') : '')).join('\n');
    return [...ops.matchAll(/(?:^|\s)([\d.]+)\s+([\d.]+)\s+([\d.]+)\s+(rg|RG|scn|SCN|sc|SC)(?=\s|$)/g)]
      .filter((m) => Math.max(+m[1]!, +m[2]!, +m[3]!) - Math.min(+m[1]!, +m[2]!, +m[3]!) > 0.006)
      .map((m) => m[0].trim());
  });
}

for (const template of TEMPLATES) {
  test(`正文全黑白輸出：${template} 每一頁只剩中性的黑與灰`, async ({ page }, info) => {
    test.setTimeout(180_000);
    const dialog = await openPrintDialog(page, template);
    await dialog.getByRole('radio', { name: /^全黑白/ }).click();
    await expect(dialog.getByRole('radio', { name: /^全黑白/ })).toHaveAttribute('aria-checked', 'true');
    await expect(dialog.locator('.color-thumb').first()).toBeVisible({ timeout: 90_000 });
    if (template === 'psg-jp-bunko') await shot(dialog, 'dialog');
    await print(page, dialog);
    const pages = await pageColors(page);
    expect(pages.length).toBeGreaterThan(2);
    expect(pages.filter((p) => !p.mono).map((p) => p.index)).toEqual([]);
    expect(pages.filter((p) => p.sheetMono === false).map((p) => p.index)).toEqual([]);
    expect(pages.filter((p) => p.bad.length).map((p) => ({ index: p.index, bad: p.bad }))).toEqual([]);
    for (const p of pages) expect(p.background, `page ${p.index}`).toMatch(/^rgba?\((\d+), \1, \1/);
    const pdf = await page.pdf({ path: info.outputPath(`${template}-mono.pdf`), printBackground: true, preferCSSPageSize: true, pageRanges: '1-8' });
    expect((await pdfColors(pdf)).flatMap((ops, i) => ops.map((op) => `p${i + 1} ${op}`)).slice(0, 10)).toEqual([]);
    const opening = pages.find((p) => p.opening);
    if (template === 'psg-jp-bunko' && opening) await shot(page.locator(`#print-root .ip-page[data-index="${opening.index}"]`), 'opening-mono');
  });
}

test('和式縱書彩色黑白混合：找出章首頁保留彩色，其餘頁轉黑白', async ({ page }, info) => {
  test.setTimeout(180_000);
  const dialog = await openPrintDialog(page, 'psg-jp-bunko');
  await dialog.getByRole('radio', { name: /^彩色黑白混合/ }).click();
  const keepOpening = dialog.locator('input[name="colorKeep-opening"]');
  await expect(keepOpening).toBeEnabled({ timeout: 120_000 });
  await expect(keepOpening).toBeChecked();
  await expect(dialog.locator('.color-output .readout')).toContainText('彩色頁');
  await shot(dialog, 'mixed-dialog');
  // 範例正文有一張彩色圖；這裡只留章首頁彩色，檢查其餘頁都轉黑白
  const keepImage = dialog.locator('input[name="colorKeep-image"]');
  if (await keepImage.isEnabled()) await keepImage.uncheck();
  await print(page, dialog);
  const pages = await pageColors(page);
  const colour = pages.filter((p) => !p.mono);
  expect(colour.length).toBeGreaterThan(0);
  expect(colour.every((p) => p.opening), JSON.stringify(colour.map((p) => p.index))).toBe(true);
  // 保留彩色的章首頁確實還帶著和式的顏色
  expect(colour.some((p) => p.bad.length > 0)).toBe(true);
  const mono = pages.filter((p) => p.mono);
  expect(mono.length).toBeGreaterThan(colour.length);
  expect(mono.filter((p) => p.bad.length).map((p) => ({ index: p.index, bad: p.bad }))).toEqual([]);
  const monoIndex = mono.slice(0, 4).map((p) => p.index + 1).join(',');
  const pdf = await page.pdf({ path: info.outputPath('jp-mixed.pdf'), printBackground: true, preferCSSPageSize: true, pageRanges: monoIndex });
  expect((await pdfColors(pdf)).flat()).toEqual([]);
  await shot(page.locator(`#print-root .ip-page[data-index="${colour[0]!.index}"]`), 'opening-colour');

  // 不勾章首頁：全部轉黑白
  await page.emulateMedia({ media: 'screen' });
  await page.evaluate(() => { window.dispatchEvent(new Event('afterprint')); delete document.body.dataset.monoPrint; });
  if (!(await dialog.isVisible())) await page.getByRole('button', { name: '輸出正文', exact: true }).click();
  const again = page.getByRole('dialog', { name: '輸出正文', exact: true });
  if (!(await again.getByRole('radio', { name: /^彩色黑白混合/ }).getAttribute('aria-checked'))?.includes('true')) await again.getByRole('radio', { name: /^彩色黑白混合/ }).click();
  await expect(again.locator('input[name="colorKeep-opening"]')).toBeEnabled({ timeout: 120_000 });
  await again.locator('input[name="colorKeep-opening"]').uncheck();
  await print(page, again);
  expect((await pageColors(page)).filter((p) => !p.mono).map((p) => p.index)).toEqual([]);
});
