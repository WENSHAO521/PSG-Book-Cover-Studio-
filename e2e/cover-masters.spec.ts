import { expect, test } from '@playwright/test';

test('封面母版樣張庫：現行 41 款縮圖、文衡走正式 Jacket、標準內容不溢出', async ({ page }) => {
  test.setTimeout(120_000);
  await page.goto('/cover-masters/');
  await expect(page.locator('.card')).toHaveCount(41);
  await page.evaluate(() => document.fonts.ready);
  await expect(page.locator('[data-master="pcm-wenheng"] .psg-jacket.tpl-classic').first()).toBeVisible();
  await expect(page.locator('[data-over]')).toHaveCount(0);
  await page.getByRole('button', { name: 'E 現代平面・幾何' }).click();
  await expect(page.locator('.card')).toHaveCount(5);
});

test('母版詳頁：全部視圖、灰階與無裝飾、書名可選取', async ({ page }) => {
  test.setTimeout(120_000);
  await page.goto('/cover-masters/#/m/pcm-c-huayi?v=all&z=0.4');
  await expect(page.locator('.vs')).toHaveCount(10);
  await expect(page.locator('[data-master="pcm-c-huayi"] [data-el="front.title1"]').first()).toContainText('宋元山水畫'); // 樣張庫每款用自己的範例書
  await expect(page.locator('.credits')).toContainText('Autumn Landscape');
  await page.getByLabel('無裝飾').check();
  await expect(page.locator('[data-master="pcm-c-huayi"] .cm-deco')).toHaveCount(0);
  await page.getByLabel('灰階').check();
  await expect(page.locator('main.stage.bw')).toBeVisible();
});

test('並排比較三款母版', async ({ page }) => {
  await page.goto('/cover-masters/#/c/pcm-a-sujian,pcm-e-sejie,pcm-c-tiqian?v=spine');
  await expect(page.locator('main.compare > section')).toHaveCount(3);
});

/**
 * 等每份展開面的安全區檢查跑完，回傳有問題的母版與內容。
 * 文衡另由下方專門的測試檢查（它的版面固定，極端長書名配大 32 開時縮到下限仍放不下，交給印前檢查報錯）。
 */
async function safety(page: import('@playwright/test').Page) {
  await page.evaluate(() => document.fonts.ready);
  await page.waitForFunction(() => ![...document.querySelectorAll<HTMLElement>('[data-safety]')].some((e) => e.dataset.safety === 'pending'), null, { timeout: 60_000 });
  return page.$$eval('[data-safety]', (els) => els.filter((e) => (e as HTMLElement).dataset.safety !== 'ok' && !e.querySelector('[data-master="pcm-wenheng"]')).map((e) => `${e.querySelector<HTMLElement>('.cm-flat')?.dataset.master} ${(e as HTMLElement).dataset.safety}`));
}

test('Cover-05 引擎：A–H 40 款母版在多種開本、精裝部件與書脊厚度下都在安全區內', async ({ page }) => {
  test.setTimeout(300_000);
  for (const q of ['v=spread', 'v=case&t=a5&p=multi', 'v=jacket&t=d16k&p=mixed', 'v=paperback&t=32k&p=long', 'v=spread&sp=thick&t=b5&p=multi', 'v=spread&sp=thin']) {
    await page.goto('/cover-masters/#/?' + q);
    await expect(page.locator('.card')).toHaveCount(41);
    expect(await safety(page), q).toEqual([]);
  }
});

test('Cover-05 引擎：文衡由引擎組裝，封面與書脊沿用原版結構並套用所選開本', async ({ page }) => {
  await page.goto('/cover-masters/#/m/pcm-wenheng?v=spread&t=a5');
  const flat = page.locator('.cm-flat[data-master="pcm-wenheng"]');
  await expect(flat).toBeVisible();
  await expect(flat).not.toHaveAttribute('data-renderer', 'jacket');
  await expect(flat.locator('[data-panel="front"] .psg-jacket.tpl-classic')).toBeVisible();
  await expect(flat.locator('[data-panel="spine"] .psg-jacket.tpl-classic')).toBeVisible();
  // 封底與勒口用共用版式，元素都有永久 ID
  await expect(flat.locator('[data-el="back.abstract"]')).toBeVisible();
  await expect(flat.locator('[data-el="front.title1"]')).toBeVisible();
  // A5：展開寬 = 80 + 148 + 書脊 + 148 + 80，加 3 mm 出血
  const w = await flat.evaluate((e) => e.style.width);
  expect(w).toBe(`${80 + 148 + 28 + 148 + 80 + 6}mm`);
});

test('Cover-06：文衡小開本自動調整封底與長書名，16 開不介入', async ({ page }) => {
  test.setTimeout(120_000);
  const wenheng = async (q: string) => {
    await page.goto('/cover-masters/#/m/pcm-wenheng?' + q);
    await page.evaluate(() => document.fonts.ready);
    await page.waitForFunction(() => ![...document.querySelectorAll<HTMLElement>('[data-safety]')].some((e) => e.dataset.safety === 'pending'), null, { timeout: 30_000 });
    return page.$$eval('[data-safety]', (els) => els.map((e) => (e as HTMLElement).dataset.safety));
  };
  expect(await wenheng('v=spread')).toEqual(['ok']);
  await expect(page.locator('[data-over]')).toHaveCount(0);
  for (const q of ['v=spread&t=a5', 'v=spread&t=32k', 'v=case&t=a5&p=multi', 'v=jacket&t=d16k&p=mixed']) expect(await wenheng(q), q).toEqual(['ok']);
  // 極端長書名縮到下限仍放不下：改成折兩行，不再裁字（#162），安全區檢查不再有溢出
  expect(await wenheng('v=spread&sp=thin&p=long')).toEqual(['ok']);
  const line1 = page.locator('.psg-jacket .face .line1').first();
  await expect(line1).toHaveAttribute('data-fit-wrap', '');
  expect(await line1.evaluate((el) => el.scrollWidth <= el.clientWidth + 1)).toBe(true);
  // 32 開：封底內容提要自動縮字放進版面，不溢出
  await wenheng('v=spread&t=32k');
  await expect(page.locator('[data-over]')).toHaveCount(0);
});

test('新建書稿選了母版，範例文字用那款自己的範例書（簡體書稿轉成簡體）', async ({ page }) => {
  test.setTimeout(60_000);
  for (const [script, title] of [['繁體', '閨秀丹青'], ['簡體', '闺秀丹青']] as const) {
    await page.goto('/');
    await page.getByRole('button', { name: /新建書稿/ }).first().click();
    const d = page.locator('dialog[open]');
    await d.getByRole('radio', { name: script, exact: true }).click();
    await d.locator('button', { hasText: 'F1' }).first().click();
    await d.locator('button[type=submit]').last().click();
    await expect(page.locator('.cm-l-glyph').first()).toHaveText(title);
  }
});
