import { expect, test } from '@playwright/test';
import { newBook } from './helpers';

// 文衡封面：西文副書名縮到下限仍放不下時改折兩行，不能把行尾裁掉（#162）
test('文衡過長西文書名折行而不裁字', async ({ page }) => {
  test.setTimeout(120_000);
  const id = await newBook(page);
  await page.goto('/#/p/' + id + '/cover/cover');
  await expect(page.locator('#print-root > .psg-sheet')).toHaveCount(1);
  const measure = async (title: string) => {
    await page.evaluate(async (title) => {
      const url = '/src/ui/store.ts';
      const { useEditor } = await import(url) as typeof import('../src/ui/store');
      useEditor.getState().edit('title-wrap', (p) => {
        const v = p.volumes[0]!;
        v.spec = { ...v.spec, binding: 'flapped', trimWidth: 148, trimHeight: 240, spine: 22.6, backFlap: 97, frontFlap: 97, bleed: 3 };
        p.style.template = 'classic';
        p.content.titleLine1 = '中國制度研究';
        p.content.titleLine2 = title;
      });
    }, title);
    const line = page.locator('#print-root .line2').first();
    await expect(line).toContainText(title);
    await expect.poll(() => line.evaluate((el) => el.scrollWidth <= el.clientWidth + 1)).toBe(true);
    return line.evaluate((el) => ({ wrap: 'fitWrap' in (el as HTMLElement).dataset, size: parseFloat(getComputedStyle(el).fontSize) }));
  };
  const short = await measure('Governance');
  expect(short.wrap).toBe(false);
  const long = await measure('Governance and Institutions');
  expect(long.wrap).toBe(true);
  // 折行後字級仍比單行下限（40%）大，不會縮成一條細線
  expect(long.size).toBeGreaterThan(46 * 0.4);
});
