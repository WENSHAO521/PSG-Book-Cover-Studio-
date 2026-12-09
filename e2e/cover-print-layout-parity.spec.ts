import { expect, test } from '@playwright/test';
import { newBook } from './helpers';

test('cover print sheets have real layout before native print and retain text geometry', async ({ page }) => {
  test.setTimeout(120_000);
  const id = await newBook(page);
  await page.goto('/#/p/' + id + '/cover/cover');
  const sheet = page.locator('#print-root > .psg-sheet').first();
  await expect(sheet).toBeAttached();
  await page.evaluate(async () => {
    const url = '/src/core/fontLoader.ts';
    const { settleFontLoads } = await import(url) as typeof import('../src/core/fontLoader');
    await settleFontLoads();
    await document.fonts.ready;
    await new Promise<void>(resolve => requestAnimationFrame(() => requestAnimationFrame(() => resolve())));
  });
  const measure = () => sheet.evaluate(el => {
    const origin = el.getBoundingClientRect();
    return {
      width: origin.width,
      height: origin.height,
      text: [...el.querySelectorAll<HTMLElement>('.cm-fit-in, .cm-flow-in')].map(node => {
        const r = node.getBoundingClientRect();
        const range = document.createRange();
        range.selectNodeContents(node);
        return {
          fontSize: getComputedStyle(node).fontSize,
          x: r.left - origin.left,
          y: r.top - origin.top,
          width: r.width,
          height: r.height,
          lines: [...range.getClientRects()].map(line => ({
            x: line.left - origin.left, y: line.top - origin.top,
            width: line.width, height: line.height,
          })),
        };
      }),
    };
  });
  const screen = await measure();
  expect(screen.width).toBeGreaterThan(0);
  expect(screen.height).toBeGreaterThan(0);
  expect(screen.text.length).toBeGreaterThan(0);
  expect(screen.text.some(node => node.lines.length > 0)).toBe(true);
  await page.emulateMedia({ media: 'print' });
  const print = await measure();
  expect(print.width).toBeCloseTo(screen.width, 0);
  expect(print.height).toBeCloseTo(screen.height, 0);
  expect(print.text.length).toBe(screen.text.length);
  for (const [i, before] of screen.text.entries()) {
    const after = print.text[i]!;
    expect(after.fontSize).toBe(before.fontSize);
    expect(after.x).toBeCloseTo(before.x, 0);
    expect(after.y).toBeCloseTo(before.y, 0);
    expect(after.width).toBeCloseTo(before.width, 0);
    expect(after.height).toBeCloseTo(before.height, 0);
    expect(after.lines.length).toBe(before.lines.length);
    for (const [j, line] of before.lines.entries()) {
      expect(after.lines[j]!.x).toBeCloseTo(line.x, 0);
      expect(after.lines[j]!.y).toBeCloseTo(line.y, 0);
      expect(after.lines[j]!.width).toBeCloseTo(line.width, 0);
      expect(after.lines[j]!.height).toBeCloseTo(line.height, 0);
    }
  }
  await page.emulateMedia({ media: 'screen' });
});
