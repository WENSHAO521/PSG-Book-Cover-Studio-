import { expect, test } from '@playwright/test';

test('封面母版樣張庫：50 款縮圖、文衡走正式 Jacket、標準內容不溢出', async ({ page }) => {
  test.setTimeout(120_000);
  await page.goto('/cover-masters/');
  await expect(page.locator('.card')).toHaveCount(50);
  await page.evaluate(() => document.fonts.ready);
  await expect(page.locator('[data-master="pcm-wenheng"] .psg-jacket.tpl-classic').first()).toBeVisible();
  await expect(page.locator('[data-over]')).toHaveCount(0);
  await page.getByRole('button', { name: '科技現代' }).click();
  await expect(page.locator('.card')).toHaveCount(7);
});

test('母版詳頁：全部視圖、灰階與無裝飾、書名可選取', async ({ page }) => {
  test.setTimeout(120_000);
  await page.goto('/cover-masters/#/m/pcm-shanhe?v=all&z=0.4');
  await expect(page.locator('.vs')).toHaveCount(10);
  await expect(page.locator('[data-master="pcm-shanhe"] [data-field="title"]').first()).toContainText('中國發展戰略與政策實踐');
  await expect(page.locator('.credits')).toContainText('Landscape in the Style of Mi Fu');
  await page.getByLabel('無裝飾').check();
  await expect(page.locator('[data-master="pcm-shanhe"] image')).toHaveCount(0);
  await page.getByLabel('灰階').check();
  await expect(page.locator('main.stage.bw')).toBeVisible();
});

test('並排比較三款母版', async ({ page }) => {
  await page.goto('/cover-masters/#/c/pcm-yazheng,pcm-xingtu,pcm-cangzhen?v=spine');
  await expect(page.locator('main.compare > section')).toHaveCount(3);
});

/**
 * 等每份展開面的安全區檢查跑完，回傳有問題的母版與內容。
 * 文衡版面維持原樣（小開本封底資訊會超出、長書名不自動縮字，與正式編輯器印前檢查的報錯一致），這裡不計入。
 */
async function safety(page: import('@playwright/test').Page) {
  await page.evaluate(() => document.fonts.ready);
  await page.waitForFunction(() => ![...document.querySelectorAll<HTMLElement>('[data-safety]')].some((e) => e.dataset.safety === 'pending'), null, { timeout: 60_000 });
  return page.$$eval('[data-safety]', (els) => els.filter((e) => (e as HTMLElement).dataset.safety !== 'ok' && !e.querySelector('[data-master="pcm-wenheng"]')).map((e) => `${e.querySelector<HTMLElement>('.cm-flat')?.dataset.master} ${(e as HTMLElement).dataset.safety}`));
}

test('Cover-05 引擎：49 款新母版在多種開本、精裝部件與書脊厚度下都在安全區內', async ({ page }) => {
  test.setTimeout(300_000);
  for (const q of ['v=spread', 'v=case&t=a5&p=multi', 'v=jacket&t=d16k&p=mixed', 'v=paperback&t=32k&p=long', 'v=spread&sp=thick&t=b5&p=multi', 'v=spread&sp=thin']) {
    await page.goto('/cover-masters/#/?' + q);
    await expect(page.locator('.card')).toHaveCount(50);
    expect(await safety(page), q).toEqual([]);
  }
});

test('Cover-05 引擎：文衡改由引擎渲染，仍用原有版面並套用所選開本', async ({ page }) => {
  await page.goto('/cover-masters/#/m/pcm-wenheng?v=spread&t=a5');
  const flat = page.locator('.cm-flat[data-master="pcm-wenheng"]');
  await expect(flat).toBeVisible();
  await expect(flat).not.toHaveAttribute('data-renderer', 'jacket');
  await expect(flat.locator('.cm-layer .psg-jacket.tpl-classic')).toBeVisible();
  // A5：展開寬 = 80 + 148 + 書脊 + 148 + 80，加 3 mm 出血
  const w = await flat.evaluate((e) => e.style.width);
  expect(w).toBe(`${80 + 148 + 28 + 148 + 80 + 6}mm`);
});
