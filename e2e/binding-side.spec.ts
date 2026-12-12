import { expect, test, type Locator, type Page, type TestInfo } from '@playwright/test';
import { newBook } from './helpers';

/**
 * 2026-12-13 右翻：開本頁選「右翻」後，展開面由左到右是前勒口、封面、書脊、封底、後勒口，
 * 封面版面照原樣只換位置；成品樣張的書脊在封面右側。截圖附在測試報告裡。
 */

async function shot(info: TestInfo, name: string, el: Locator) {
  const body = await el.screenshot({ type: 'jpeg', quality: 70 });
  await info.attach(name, { body, contentType: 'image/jpeg' });
}

/** 畫布上面板最多的那張展開面（頁面上可能另有只含封面與書脊的小預覽），依畫面由左到右排出面板名稱。 */
const order = (page: Page) => page.locator('#canvas-jacket').first().evaluate((root) => {
  const flats = [...root.querySelectorAll<HTMLElement>('.cm-flat')];
  const panels = (f: HTMLElement) => [...f.querySelectorAll<HTMLElement>('.cm-panel[data-panel]')];
  const flat = flats.sort((a, b) => panels(b).length - panels(a).length)[0];
  if (!flat) return [];
  return panels(flat).map((e) => ({ key: e.dataset.panel!, x: e.getBoundingClientRect().left })).sort((a, b) => a.x - b.x).map((p) => p.key);
});

test('右翻：開本頁切換後，展開面與成品樣張都換到書脊在右', async ({ page }, info) => {
  test.setTimeout(180_000);
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await page.setViewportSize({ width: 1500, height: 1000 });
  const id = await newBook(page);
  await page.goto(`/#/p/${encodeURIComponent(id)}/info/spec`);
  const side = page.getByRole('radiogroup', { name: '翻頁方向' });
  await expect(side.getByRole('radio', { name: '左翻' })).toHaveAttribute('aria-checked', 'true');
  await expect.poll(() => order(page)).toEqual(['backFlap', 'back', 'spine', 'front', 'frontFlap']);

  await side.getByRole('radio', { name: '右翻' }).click();
  await expect(side.getByRole('radio', { name: '右翻' })).toHaveAttribute('aria-checked', 'true');
  await expect(page.getByText('書脊在封面右側', { exact: false }).first()).toBeVisible();
  await expect.poll(() => order(page)).toEqual(['frontFlap', 'front', 'spine', 'back', 'backFlap']);
  await expect(page.locator('#canvas-jacket [data-over]')).toHaveCount(0);
  await page.evaluate(() => document.fonts.ready);
  await shot(info, '右翻展開面（帶勒口）', page.locator('#canvas-jacket').first());

  // 無勒口：封面在最左、外緣出血在左
  await page.getByRole('radiogroup', { name: '裝幀' }).getByRole('radio', { name: '無勒口平裝' }).click();
  await expect.poll(() => order(page)).toEqual(['front', 'spine', 'back']);
  await shot(info, '右翻展開面（無勒口）', page.locator('#canvas-jacket').first());

  // 重新整理後仍是右翻（先等自動儲存寫完）
  await page.waitForTimeout(800);
  await expect(page.locator('.save-state').first()).toHaveText('已儲存', { timeout: 15_000 });
  await page.reload();
  await expect(page.getByRole('radiogroup', { name: '翻頁方向' }).getByRole('radio', { name: '右翻' })).toHaveAttribute('aria-checked', 'true');
  await expect.poll(() => order(page)).toEqual(['front', 'spine', 'back']);

  // 成品樣張：書脊在封面右側
  await page.goto(`/#/p/${encodeURIComponent(id)}/cover/style`);
  await expect(page.locator('#canvas-jacket [data-panel="front"]').first()).toBeVisible();
  await page.getByRole('radiogroup', { name: '工藝預覽' }).getByRole('radio', { name: '成品樣張' }).click();
  await expect(page.locator('.mockup-view')).toHaveAttribute('data-state', 'ready', { timeout: 60_000 });
  for (const name of ['立放', '正面']) {
    await page.getByRole('radiogroup', { name: '成品樣張場景' }).getByRole('radio', { name }).click();
    await expect(page.locator('.mockup-view')).toHaveAttribute('data-state', 'ready', { timeout: 60_000 });
    await shot(info, `右翻成品樣張（${name}）`, page.locator('.mockup-stage'));
  }
  expect(errors).toEqual([]);
});
