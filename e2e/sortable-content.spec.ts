import { expect, test } from '@playwright/test';
import { newBook } from './helpers';

for (const theme of ['light', 'dark'] as const) {
  test('flap paragraph ordering uses the grip and preserves editing: ' + theme, async ({ page }, info) => {
    await page.setViewportSize({ width: 1920, height: 1080 });
    await page.emulateMedia({ colorScheme: theme, reducedMotion: 'reduce' });
    const id = await newBook(page);
    await page.goto(`/#/p/${id}/cover/flaps`);
    const list = page.getByRole('group', { name: '著作簡介', exact: true });
    await expect(list).toBeVisible();
    const inputs = list.locator('textarea');
    while (await inputs.count() < 2) await list.getByRole('button', { name: '新增段落' }).click();
    await inputs.nth(0).fill('第一段：保持換行\n第二行');
    await inputs.nth(1).fill('第二段：文獻整理');
    const before = await inputs.evaluateAll(els => els.map(el => (el as HTMLTextAreaElement).value));
    const grips = list.locator('.sort-grip');
    await grips.first().click();
    expect(await inputs.evaluateAll(els => els.map(el => (el as HTMLTextAreaElement).value))).toEqual(before);

    await list.locator('.sortable-row').nth(1).scrollIntoViewIfNeeded();
    const grip = await grips.first().boundingBox();
    const dest = await inputs.nth(1).boundingBox();
    if (!grip || !dest) throw new Error('Missing reorder geometry');
    await page.mouse.move(grip.x + grip.width / 2, grip.y + grip.height / 2);
    await page.mouse.down();
    await page.mouse.move(dest.x + dest.width / 2, dest.y + dest.height / 2, { steps: 12 });
    await expect(list.locator('[data-sort-over="after"]')).toHaveCount(1);
    await page.mouse.up();
    await expect(inputs.nth(0)).toHaveValue(before[1]!);
    await expect(inputs.nth(1)).toHaveValue(before[0]!);

    await grips.nth(1).focus();
    await page.keyboard.press('ArrowUp');
    await expect(inputs.nth(0)).toHaveValue(before[0]!);
    await expect(inputs.nth(1)).toHaveValue(before[1]!);
    await expect(grips.first()).toBeFocused();
    await inputs.nth(0).fill('仍可正常編輯');
    await expect(inputs.nth(0)).toHaveValue('仍可正常編輯');

    for (const width of [240, 320]) {
      await list.evaluate((el, w) => { el.style.width = w + 'px'; el.style.maxWidth = w + 'px'; }, width);
      const geometry = await list.locator('.sortable-row').first().evaluate(el => {
        const row = el.getBoundingClientRect();
        const [grip, input, remove] = Array.from(el.children).map(child => child.getBoundingClientRect());
        if (!grip || !input || !remove) throw new Error('Missing sortable controls');
        return { ordered: grip.right <= input.left + 1 && input.right <= remove.left + 1, fits: grip.left >= row.left - 1 && remove.right <= row.right + 1 };
      });
      expect(geometry.ordered).toBe(true);
      expect(geometry.fits).toBe(true);
      await list.screenshot({ path: info.outputPath('sortable-' + theme + '-' + width + '.png'), animations: 'disabled' });
    }
    await expect(page.locator('.save-state')).toHaveText('已儲存', { timeout: 15000 });
    await page.reload();
    await expect(page.getByRole('group', { name: '著作簡介', exact: true }).locator('textarea').first()).toHaveValue('仍可正常編輯');
  });
}

test('structured research values and book keywords share sorting controls', async ({ page }) => {
  const id = await newBook(page);
  await page.goto(`/#/p/${id}/cover/flaps`);
  const values = page.getByRole('group', { name: '研究價值', exact: true });
  while (await values.locator('.sortable-row').count() < 2) await values.getByRole('button', { name: '新增一項' }).click();
  const titles = values.locator('input');
  const descriptions = values.locator('textarea');
  await titles.nth(0).fill('價值甲');
  await descriptions.nth(0).fill('甲的說明');
  await titles.nth(1).fill('價值乙');
  await descriptions.nth(1).fill('乙的說明');
  await values.locator('.sort-grip').nth(1).focus();
  await page.keyboard.press('ArrowUp');
  await expect(titles.first()).toHaveValue('價值乙');
  await expect(descriptions.first()).toHaveValue('乙的說明');
  await expect(titles.nth(1)).toHaveValue('價值甲');
  await expect(descriptions.nth(1)).toHaveValue('甲的說明');
  await page.goto(`/#/p/${id}/info/book`);
  const keywords = page.getByRole('group', { name: '關鍵詞', exact: true });
  while (await keywords.locator('input').count() < 2) await keywords.getByRole('button', { name: '新增關鍵詞' }).click();
  await keywords.locator('input').nth(0).fill('關鍵詞甲');
  await keywords.locator('input').nth(1).fill('關鍵詞乙');
  await keywords.locator('.sort-grip').nth(1).focus();
  await page.keyboard.press('ArrowUp');
  await expect(keywords.locator('input').first()).toHaveValue('關鍵詞乙');
  await keywords.getByRole('button', { name: '刪除關鍵詞 1', exact: true }).click();
  await expect(keywords.locator('input').first()).toHaveValue('關鍵詞甲');
});
