import { expect, test } from '@playwright/test';
import { newBook } from './helpers';

const thumb = async (tag: string, buf: Buffer) => console.log(`[paper-stocks-thumb] ${tag} ${buf.toString('base64')}`);

for (const theme of ['light', 'dark'] as const) {
  test('內文紙張依地區分組，選紙帶入紙厚並重算書脊: ' + theme, async ({ page }, info) => {
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.emulateMedia({ colorScheme: theme, reducedMotion: 'reduce' });
    const id = await newBook(page);
    await page.goto('/#/p/' + encodeURIComponent(id) + '/info/spec');
    const select = page.locator('select[name="paper"]');
    await expect(select).toBeVisible();
    await expect(select.locator('optgroup')).toHaveCount(6);
    expect(await select.locator('optgroup').evaluateAll((gs) => gs.map((g) => g.getAttribute('label'))))
      .toEqual(['中國大陸', '台灣、香港', '日本（四六判連量）', '韓國', '歐洲', '美國、加拿大']);

    const auto = page.locator('input[name="autoSpine"]');
    if (!(await auto.isChecked())) await auto.check();
    const pages = page.locator('input[name="pages"]');
    await pages.fill('320');
    await pages.blur();

    // 韓國미색 모조지 80 g：每張 0.09 mm，320 頁 → 160 × 0.09 + 1 = 15.4 mm
    await select.selectOption('kr-mise80');
    await expect(select).toHaveValue('kr-mise80');
    await expect(page.locator('input[name="paperThickness"]')).toHaveValue('0.09');
    await expect(page.locator('input[name="spine"]')).toHaveValue('15.4');
    const field = select.locator('xpath=ancestor::fieldset[1]');
    await expect(field).toContainText('非塗布・米黃・約 80 g/m²');

    // 同樣 0.1 mm 的台灣道林紙 80 磅不會被認成 80g 雙膠紙；說明列出數據出處
    await select.selectOption('tw-wf80');
    await expect(select).toHaveValue('tw-wf80');
    await expect(page.locator('input[name="paperThickness"]')).toHaveValue('0.1');
    await expect(field).toContainText('約 84 g/m²');
    await expect(field).toContainText('數據：');

    // 北美 55 lb natural：每張 0.14 mm → 23.4 mm
    await select.selectOption('us-natural55');
    await expect(page.locator('input[name="spine"]')).toHaveValue('23.4');
    await expect(field).toContainText('約 360 PPI');

    // 手動改紙厚 → 自訂
    const thick = page.locator('input[name="paperThickness"]');
    await thick.fill('0.123');
    await thick.blur();
    await expect(select).toHaveValue('custom');
    // 手動填的值剛好等於某種紙的舊紙厚（0.085），也不會跳出「舊數據」提示
    await thick.fill('0.085');
    await thick.blur();
    await expect(select).toHaveValue('custom');
    await expect(page.getByTestId('paper-outdated')).toHaveCount(0);

    await select.selectOption('jp-shoseki72');
    await field.scrollIntoViewIfNeeded();
    const path = info.outputPath('paper-stocks-' + theme + '.png');
    await field.screenshot({ path, animations: 'disabled' });
    await thumb(theme + ' field', await field.screenshot({ type: 'jpeg', quality: 55, animations: 'disabled' }));

    if (await select.evaluate((el) => getComputedStyle(el).appearance === 'base-select')) {
      await select.click();
      await expect.poll(() => select.evaluate((el) => el.matches(':open'))).toBe(true);
      await thumb(theme + ' open', await page.screenshot({ type: 'jpeg', quality: 45, animations: 'disabled' }));
      await page.keyboard.press('Escape');
    }
  });
}
