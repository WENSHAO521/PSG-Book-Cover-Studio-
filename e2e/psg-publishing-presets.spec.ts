import { expect, test } from '@playwright/test';
import { newBook } from './helpers';

for (const theme of ['light', 'dark'] as const) {
  test('PSG 開本與精裝預設：選取、同尺寸別名、手動修改、重新開啟 (' + theme + ')', async ({ page }, info) => {
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.emulateMedia({ colorScheme: theme, reducedMotion: 'reduce' });
    const id = await newBook(page);
    await page.goto('/#/p/' + encodeURIComponent(id) + '/info/spec');
    const trim = page.locator('select[name="trimAll"]');
    const quick = page.getByRole('radiogroup', { name: '常用開本' });
    const width = page.locator('input[name="trimWidth"]');
    const height = page.locator('input[name="trimHeight"]');

    await expect(trim).toBeVisible();
    await expect(trim.locator('optgroup').first()).toHaveAttribute('label', 'PSG · 全景出版規格');
    await expect(trim.locator('optgroup').first().locator('option')).toHaveCount(8);
    // 相同成品尺寸仍應保留使用者明確選取的名稱。
    await trim.selectOption('16k');
    await expect(trim).toHaveValue('16k');
    await quick.getByRole('radio', { name: 'PSG-06', exact: true }).click();
    await expect(trim).toHaveValue('psg-06');
    await expect(width).toHaveValue('170');
    await expect(height).toHaveValue('240');
    await expect(quick.getByRole('radio', { name: '16 開', exact: true })).toHaveAttribute('aria-checked', 'false');

    await trim.selectOption('psg-05');
    await expect(width).toHaveValue('150');
    await expect(height).toHaveValue('230');
    await width.fill('151');
    await width.blur();
    await expect(trim).toHaveValue('');
    await trim.selectOption('psg-04');
    await expect(trim).toHaveValue('psg-04');
    await expect(width).toHaveValue('148');
    await expect(height).toHaveValue('210');

    const hardcover = page.getByRole('checkbox', { name: '精裝（硬殼）' });
    await hardcover.check();
    const printer = page.getByLabel('印廠參數', { exact: true });
    const board = page.locator('input[name="hc.board"]');
    const hinge = page.locator('input[name="hc.hinge"]');
    await expect(printer).toHaveValue('std');
    await expect(printer.locator('optgroup')).toHaveCount(2);
    await expect(printer.locator('optgroup').nth(0).locator('option')).toHaveCount(5);
    await expect(printer.locator('optgroup').nth(1).locator('option')).toHaveCount(3);
    for (const [key, boardValue, hingeValue] of [
      ['light', '1.5', '6'], ['heavy', '3', '9'], ['academic', '2.5', '8'],
      ['collector', '3.5', '11'], ['art', '3', '10'],
    ]) {
      await printer.selectOption(key!);
      await expect(printer).toHaveValue(key!);
      await expect(board).toHaveValue(boardValue!);
      await expect(hinge).toHaveValue(hingeValue!);
      if (key === 'collector') {
        const extra = page.locator('input[name="hc.roundExtra"]');
        await expect(extra).toHaveValue('4');
        await expect(page.getByRole('button', { name: '套用建議補償值' })).toBeVisible();
      }
    }
    await printer.selectOption('thin');
    await expect(printer).toHaveValue('thin');
    await expect(board).toHaveValue('2');
    await expect(hinge).toHaveValue('7');
    await board.fill('2.2');
    await board.blur();
    await expect(printer).toHaveValue('');
    await expect(printer.locator('option:checked')).toHaveText('自訂印廠參數');

    await printer.selectOption('round');
    await expect(printer).toHaveValue('round');
    await expect(board).toHaveValue('3');
    await expect(page.locator('input[name="hc.roundExtra"]')).toHaveValue('3');
    await printer.selectOption('thin');
    await expect(printer).toHaveValue('thin');
    await expect(board).toHaveValue('2');

    // 等實際存檔完成，避免只驗證 React 元件尚未持久化的值。
    await expect.poll(() => page.evaluate(async (projectId) => {
      const storagePath = '/src/core/storage.ts';
      const { loadProject } = await import(storagePath) as typeof import('../src/core/storage');
      const p = await loadProject(projectId);
      const s = p?.volumes[0]?.spec;
      return [s?.trimPresetId, s?.hardcover?.board, s?.hardcover?.hinge];
    }, id), { timeout: 15000 }).toEqual(['psg-04', 2, 7]);

    await page.reload();
    await expect(trim).toHaveValue('psg-04');
    await expect(printer).toHaveValue('thin');
    await expect(board).toHaveValue('2');
    await expect(hinge).toHaveValue('7');

    await page.evaluate(() => document.fonts.ready.then(() => undefined));
    const trimField = page.locator('fieldset.group').filter({ has: trim });
    const hcField = page.locator('fieldset.group').filter({ has: printer });
    await info.attach('PSG 開本 - ' + theme, { body: await trimField.screenshot({ type: 'jpeg', quality: 75, animations: 'disabled' }), contentType: 'image/jpeg' });
    await info.attach('薄板精裝 - ' + theme, { body: await hcField.screenshot({ type: 'jpeg', quality: 75, animations: 'disabled' }), contentType: 'image/jpeg' });
  });
}
