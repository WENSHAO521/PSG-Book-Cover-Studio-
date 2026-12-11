import { expect, test, type Locator, type TestInfo } from '@playwright/test';
import { newBook } from './helpers';

/**
 * 2026-12-11 新加的書籍樣式：古籍版式（參數化版框）、杏林醫案正文、H 古典書衣 7 款封面；2026-12-12 加 I 全景經典學術 10 款封面。
 * 每項都截圖附在測試報告裡，方便核對版面。
 */

async function shot(info: TestInfo, name: string, el: Locator) {
  const body = await el.screenshot({ type: 'jpeg', quality: 70 });
  await info.attach(name, { body, contentType: 'image/jpeg' });
  console.log(`PSGSHOT ${name} ${(await el.screenshot({ type: 'jpeg', quality: 60, scale: 'css' })).toString('base64')} PSGEND`);
}

test('H 古典書衣：7 款封面在樣張庫裡排得下，山水、山月、紋樣都畫出來', async ({ page }, info) => {
  test.setTimeout(120_000);
  await page.setViewportSize({ width: 1500, height: 1100 });
  await page.goto('/cover-masters/');
  await page.getByRole('button', { name: 'H 古典書衣' }).click();
  await expect(page.locator('.card')).toHaveCount(7);
  await page.evaluate(() => document.fonts.ready);
  for (const key of ['deco:landscape', 'deco:goldline', 'deco:pattern', 'deco:cartouche']) {
    await expect(page.locator(`[data-el="${key}"]`).first()).toBeVisible();
  }
  await expect(page.locator('[data-over]')).toHaveCount(0);
  await shot(info, 'H 古典書衣 7 款', page.locator('main').first());
});

test('I 全景經典學術：10 款封面在樣張庫裡排得下，城影、綢帶、銘文帶都畫出來', async ({ page }, info) => {
  test.setTimeout(120_000);
  await page.setViewportSize({ width: 1500, height: 1100 });
  await page.goto('/cover-masters/');
  await page.getByRole('button', { name: 'I 全景經典學術' }).click();
  await expect(page.locator('.card')).toHaveCount(10);
  await page.evaluate(() => document.fonts.ready);
  for (const key of ['deco:print', 'deco:hills', 'deco:landscape', 'deco:panel', 'deco:skyline', 'deco:ribbon', 'deco:bronze', 'deco:quote']) {
    await expect(page.locator(`[data-el="${key}"]`).first()).toBeVisible();
  }
  await expect(page.locator('[data-over]')).toHaveCount(0);
  await shot(info, 'I 全景經典學術 10 款', page.locator('main').first());
});

test('古籍版式：套用古籍刻本後出現版式面板，換預設會重排版框與字級', async ({ page }, info) => {
  test.setTimeout(120_000);
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  const id = await newBook(page);
  await page.goto(`/#/p/${id}/layout/design`);
  await page.getByRole('button', { name: /全部版式模板/ }).click();
  await page.getByRole('radio', { name: /古籍刻本/ }).click();
  await expect(page.locator('.tpl-current-name')).toContainText('古籍刻本');
  const panel = page.getByTestId('guji-panel');
  await expect(panel).toBeVisible();
  const book = page.locator('.ip-preview .ip-book').first();
  await expect(book).toHaveAttribute('style', /--gj-recto/, { timeout: 20_000 });
  await expect(panel).toContainText('半葉 10 行');
  await shot(info, '古籍版式面板（朱絲單邊）', panel);
  await panel.getByRole('radio', { name: '墨板大字' }).click();
  await expect(panel).toContainText('半葉 7 行');
  await expect(book).toHaveAttribute('style', /--gj-recto/);
  await expect(page.locator('.ip-preview .is-overflow')).toHaveCount(0);
  await shot(info, '古籍版式面板（墨板大字）', panel);
  await shot(info, '古籍版式預覽', page.locator('.ip-preview').first());
  expect(errors).toEqual([]);
});

for (const [id, name] of [['psg-cn-guji', '古籍刻本'], ['psg-cn-yian', '杏林醫案']] as const) {
  test(`設計樣張截圖：${name}`, async ({ page }, info) => {
    test.setTimeout(120_000);
    await page.setViewportSize({ width: 1400, height: 1000 });
    await page.goto(`/design/interior/${id}/`);
    await expect(page.locator('body[data-ready="1"]')).toBeAttached({ timeout: 90_000 });
    const pages = page.locator('.ds-book .ip-page');
    await shot(info, `${name} 書名頁`, pages.first());
    await shot(info, `${name} 正文首頁`, page.locator('.ds-book .ip-page.kind-opening').first());
    await shot(info, `${name} 正文`, page.locator('.ds-book .ip-page.kind-body').nth(1));
  });
}
