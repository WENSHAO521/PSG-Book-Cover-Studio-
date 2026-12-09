import { expect, test } from '@playwright/test';

for (const theme of ['light', 'dark'] as const) {
  test('shared field rhythm keeps labels and secondary controls separate: ' + theme, async ({ page }, info) => {
    await page.emulateMedia({ colorScheme: theme, reducedMotion: 'reduce' });
    await page.goto('/#/');
    await page.evaluate(() => {
      const host = document.createElement('section');
      host.id = 'field-rhythm-fixture';
      host.className = 'panel-scroll';
      host.style.cssText = 'position:fixed;inset:8px auto auto 8px;z-index:10000;max-height:96vh;overflow:auto;background:var(--ui-surface);padding:16px';
      host.innerHTML = '<div class="field"><span class="field-label">書名字體</span><div class="segmented" role="radiogroup"><button class="segment">宋體</button><button class="segment">黑體</button><button class="segment">楷體</button></div><span id="secondary-label" class="field-label">特色字體</span><button class="input fl-slot-btn">不指定特色字體</button><p class="field-hint">字體授權與嵌入條件。</p></div>' +
        '<label class="field" id="native-field"><span class="field-label">輸出分冊</span><select class="input select-compact"><option>上冊</option></select></label>' +
        '<div class="field fl-slot"><span class="field-label">正文字體</span><div class="fl-slot-row"><button class="input fl-slot-btn">思源宋體</button></div><select class="input"><option>字重 400</option></select><label class="range-row"><span>字寬</span><input class="range" type="range"><output>100</output></label></div>';
      document.body.append(host);
    });
    const host = page.locator('#field-rhythm-fixture');
    for (const width of [240, 320, 480, 640]) {
      await host.evaluate((el, w) => { el.style.width = w + 'px'; }, width);
      const gap = (selector: string) => host.locator(selector).evaluate(el => el.getBoundingClientRect().top - el.previousElementSibling!.getBoundingClientRect().bottom);
      expect(await gap('#secondary-label')).toBeGreaterThanOrEqual(15);
      expect(await gap('.field > .field-hint')).toBeGreaterThanOrEqual(7);
      expect(await gap('.fl-slot > select')).toBeGreaterThanOrEqual(7);
      expect(await gap('.fl-slot > .range-row')).toBeGreaterThanOrEqual(7);
      await expect(host.locator('#native-field')).toHaveCSS('display', 'block');
      expect(await host.locator('#native-field .input').evaluate(el => el.getBoundingClientRect().top - el.previousElementSibling!.getBoundingClientRect().bottom)).toBeGreaterThanOrEqual(5);
      await host.screenshot({ path: info.outputPath('field-rhythm-' + theme + '-' + width + '.png'), animations: 'disabled' });
    }
  });
}
