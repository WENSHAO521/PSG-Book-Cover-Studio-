import { expect, test } from '@playwright/test';
import { newBook } from './helpers';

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

for (const theme of ['light', 'dark'] as const) {
  test('real book title fields keep consistent box geometry: ' + theme, async ({ page }, info) => {
    await page.setViewportSize({ width: 1920, height: 1080 });
    await page.emulateMedia({ colorScheme: theme, reducedMotion: 'reduce' });
    const id = await newBook(page);
    await page.goto(`/#/p/${id}/info/book`);
    const group = page.locator('fieldset.group').filter({ has: page.locator('textarea[name="pinyin"]') });
    const names = ['titleLine1', 'titleConnector', 'titleLine2', 'subtitle', 'pinyin', 'seriesName', 'seriesNo'];
    await expect(group).toBeVisible();
    const form = page.locator('.info-form');
    for (const width of [960, 480, 240]) {
      await form.evaluate((el, w) => {
        el.style.width = w + 'px';
        el.style.paddingInline = '12px';
      }, width);
      const boxes = await group.evaluate((el, fields) => {
        return fields.map(name => {
          const control = el.querySelector<HTMLInputElement | HTMLTextAreaElement>('[name="' + name + '"]')!;
          const { x, y, width, height } = control.getBoundingClientRect();
          return { x, y, width, height };
        });
      }, names);
      const [first, connector, second, subtitle, pinyin, series, number] = boxes;
      const same = (a: number, b: number) => expect(Math.abs(a - b)).toBeLessThanOrEqual(1);
      for (const box of [connector, second, series, number]) same(box.height, first.height);
      same(subtitle.x, pinyin.x);
      same(subtitle.width, pinyin.width);
      same(subtitle.height, pinyin.height);
      same(first.x, subtitle.x);
      expect(pinyin.y).toBeGreaterThan(subtitle.y + subtitle.height);
      expect(series.y).toBeGreaterThan(pinyin.y + pinyin.height);
      if (width > 240) {
        same(first.y, connector.y);
        same(first.y, second.y);
        same(first.width, connector.width);
        same(first.width, second.width);
        same(series.y, number.y);
        same(series.x, subtitle.x);
        same(number.x + number.width, subtitle.x + subtitle.width);
        expect(series.width).toBeGreaterThan(number.width);
      } else {
        for (const box of boxes) {
          same(box.x, first.x);
          same(box.width, first.width);
        }
        for (let i = 1; i < boxes.length; i++) expect(boxes[i].y).toBeGreaterThan(boxes[i - 1].y + boxes[i - 1].height);
      }
      await group.screenshot({ path: info.outputPath('book-title-' + theme + '-' + width + '.png'), animations: 'disabled' });
    }
    const pinyin = group.locator('textarea[name="pinyin"]');
    await pinyin.fill('ZHONG GUO\nGUAN LIAO');
    await expect(pinyin).toHaveValue('ZHONG GUO\nGUAN LIAO');
  });
}
