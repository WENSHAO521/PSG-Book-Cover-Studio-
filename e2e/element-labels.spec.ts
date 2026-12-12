import { expect, test, type Locator, type Page } from '@playwright/test';
import { newBook } from './helpers';

/** 把某一列捲到畫面中央，截它所在面板的一段（上下各留幾列），轉成 JPEG 寫進 CI 日誌。 */
async function logShot(page: Page, name: string, row: Locator, panel: Locator) {
  await row.evaluate((el) => el.scrollIntoView({ block: 'center' }));
  const r = (await row.boundingBox())!;
  const p = (await panel.boundingBox())!;
  const vp = page.viewportSize()!;
  const x = Math.max(0, p.x), y = Math.max(0, r.y - 140);
  const clip = { x, y, width: Math.min(p.width, vp.width - x), height: Math.min(300, vp.height - y) };
  const shot = await page.screenshot({ type: 'jpeg', quality: 72, animations: 'disabled', clip });
  console.log(`[label-shot] ${name} ${shot.toString('base64')}`);
}

/**
 * 專業編輯的圖層清單與特殊工藝的元素表，不把元素代碼（例如 deco:shadow、deco:print）原樣顯示。
 * 懸壺有書影格線，蒼翠有版畫山；兩款都用深色主題截圖留證。
 */
for (const [master, zh, expected] of [
  ['pcm-i-xuanhu', '懸壺', '裝飾・書影格線'],
  ['pcm-i-cangcui', '蒼翠', '裝飾・版畫山'],
] as const) {
  test(`元素名稱沒有漏翻：${zh}`, async ({ page }, info) => {
    test.setTimeout(120_000);
    await page.emulateMedia({ colorScheme: 'dark', reducedMotion: 'reduce' });
    const id = await newBook(page);
    await page.goto(`/#/p/${id}/cover/style`);
    await page.getByRole('button', { name: /瀏覽全部 \d+ 款母版/ }).click();
    await page.getByRole('dialog', { name: '封面母版' }).locator(`.gallery-item[data-template="${master}"]`).click();
    await page.keyboard.press('Escape');
    await expect(page.locator(`#canvas-jacket .cm-flat[data-master="${master}"]`)).toBeVisible();

    const layers = page.getByRole('list', { name: '圖層' });
    await expect(layers.getByRole('listitem').first()).toBeVisible();
    await expect(layers.getByRole('button', { name: expected, exact: true })).toBeVisible();
    await expect(layers).not.toContainText('deco:');
    const names = await layers.locator('.pro-layer-name').allInnerTexts();
    expect(names.filter((n) => /[A-Za-z]{2,}/.test(n.replace(/ISBN|QR Code/g, '')))).toEqual([]);
    const row = layers.getByRole('listitem').filter({ has: page.getByRole('button', { name: expected, exact: true }) });
    await row.scrollIntoViewIfNeeded();
    await layers.screenshot({ path: info.outputPath(`ui-proof-element-labels-layers-${master}.png`), animations: 'disabled' });
    // 截圖縮圖寫進 CI 日誌（artifact 下載不到時也能在 PR 裡附圖）
    await logShot(page, `layers-${master}`, row, layers);

    const finish = page.getByRole('group', { name: '特殊工藝' });
    await finish.getByRole('radio', { name: '自訂特殊工藝' }).click();
    await expect(finish.getByRole('rowheader', { name: expected })).toHaveCount(1);
    await expect(finish).not.toContainText('deco:');
    await finish.getByRole('rowheader', { name: expected }).scrollIntoViewIfNeeded();
    await finish.screenshot({ path: info.outputPath(`ui-proof-element-labels-finish-${master}.png`), animations: 'disabled' });
    const head = finish.getByRole('rowheader', { name: expected });
    await logShot(page, `finish-${master}`, head, head.locator('xpath=ancestor::table[1]'));
  });
}
