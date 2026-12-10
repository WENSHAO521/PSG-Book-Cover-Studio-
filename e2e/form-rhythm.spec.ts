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
    await page.evaluate(() => document.fonts.ready.then(() => undefined));
    for (const width of [960, 480, 320, 240]) {
      await form.evaluate((el, w) => {
        el.style.width = w + 'px';
        el.style.maxWidth = w + 'px';
        el.style.paddingInline = '12px';
      }, width);
      // Container-query styles can settle after a resize. Assert the actual
      // container width and column count before comparing control geometry.
      await expect.poll(() => form.evaluate(el => Math.round(el.getBoundingClientRect().width)), {
        message: 'actual editor width ' + width,
      }).toBe(width);
      const wide = width >= 480;
      await expect.poll(() => group.evaluate(el => {
        const trio = el.querySelector('.field-trio');
        const pair = el.querySelector('.field-stack');
        if (!trio || !pair) throw new Error('Missing title form grids');
        const columns = (grid: Element) => getComputedStyle(grid).gridTemplateColumns.trim().split(/\s+/).length;
        return [columns(trio), columns(pair)];
      }), { message: 'title grid column counts at ' + width }).toEqual(wide ? [3, 2] : [1, 1]);
      const boxes = await group.evaluate((el, fields) => {
        return fields.map(name => {
          const control = el.querySelector<HTMLInputElement | HTMLTextAreaElement>('[name="' + name + '"]');
          if (!control) throw new Error('Missing book title control: ' + name);
          const { x, y, width, height } = control.getBoundingClientRect();
          return { x, y, width, height };
        });
      }, names);
      const [first, connector, second, subtitle, pinyin, series, number] = boxes;
      if (!first || !connector || !second || !subtitle || !pinyin || !series || !number) {
        throw new Error('Expected all seven book title controls');
      }
      const same = (a: number, b: number) => expect(Math.abs(a - b), 'control alignment at editor width ' + width).toBeLessThanOrEqual(1);
      for (const box of [connector, second, series, number]) same(box.height, first.height);
      same(subtitle.x, pinyin.x);
      same(subtitle.width, pinyin.width);
      same(subtitle.height, pinyin.height);
      same(first.x, subtitle.x);
      expect(pinyin.y).toBeGreaterThan(subtitle.y + subtitle.height);
      expect(series.y).toBeGreaterThan(pinyin.y + pinyin.height);
      if (wide) {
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
        let previous = first;
        for (const box of boxes.slice(1)) {
          expect(box.y).toBeGreaterThan(previous.y + previous.height);
          previous = box;
        }
      }
      await group.screenshot({ path: info.outputPath('book-title-' + theme + '-' + width + '.png'), animations: 'disabled' });
    }
    const pinyin = group.locator('textarea[name="pinyin"]');
    await pinyin.fill('ZHONG GUO\nGUAN LIAO');
    await expect(pinyin).toHaveValue('ZHONG GUO\nGUAN LIAO');
  });
}

test('shared grid reflows at container widths and fills a conditional single field', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto('/#/');
  await page.evaluate(() => {
    const host = document.createElement('section');
    host.id = 'grid-width-fixture';
    host.className = 'panel-scroll';
    host.style.cssText = 'position:fixed;inset:8px auto auto 8px;padding:12px;z-index:10000;background:var(--ui-surface)';
    const field = (label: string, control = '<input class="input">') =>
      '<label class="field"><span class="field-label">' + label + '</span>' + control + '</label>';
    host.innerHTML =
      '<div id="grid-single" class="field-pair">' + field('責任編輯') + '</div>' +
      '<div id="grid-pair" class="field-pair">' + field('版權頁語言', '<select class="input"><option>繁體中文</option></select>') + field('編目機構') + '</div>' +
      '<div id="grid-trio" class="field-trio">' + field('出版者') + field('出版地') + field('出版年月') + '</div>' +
      '<div id="grid-stack" class="field-stack">' + field('叢書') + field('本冊編號') + '</div>';
    document.body.append(host);
  });
  const host = page.locator('#grid-width-fixture');
  for (const width of [640, 480, 420, 320, 240]) {
    await host.evaluate((el, w) => { el.style.width = w + 'px'; }, width);
    const full = await host.locator('#grid-single').evaluate(el => ({
      row: el.getBoundingClientRect().width,
      control: el.querySelector('.input')!.getBoundingClientRect().width,
    }));
    expect(Math.abs(full.row - full.control)).toBeLessThanOrEqual(1);
    const layout = (selector: string) => host.locator(selector).evaluate(el => {
      const controls = Array.from(el.querySelectorAll('.input')).map(control => control.getBoundingClientRect());
      const bounds = el.getBoundingClientRect();
      const first = controls[0];
      if (!first) throw new Error('Expected at least one grid control');
      return {
        sameRow: controls.every(control => Math.abs(control.top - first.top) <= 1),
        fullWidth: controls.every(control => Math.abs(control.width - bounds.width) <= 1),
        contained: controls.every(control => control.left >= bounds.left - 1 && control.right <= bounds.right + 1),
      };
    });
    for (const [selector, wide] of [['#grid-pair', width >= 420], ['#grid-trio', width >= 480], ['#grid-stack', width >= 420]] as const) {
      const result = await layout(selector);
      expect(result.contained, selector + ' @ ' + width).toBe(true);
      expect(result.sameRow, selector + ' @ ' + width).toBe(wide);
      expect(result.fullWidth, selector + ' @ ' + width).toBe(!wide);
    }
  }
});

for (const theme of ['light', 'dark'] as const) {
  test('cover and back summary actions retain shared spacing: ' + theme, async ({ page }, info) => {
    await page.setViewportSize({ width: 1920, height: 1080 });
    await page.emulateMedia({ colorScheme: theme, reducedMotion: 'reduce' });
    const id = await newBook(page);
    for (const section of ['cover', 'back'] as const) {
      await page.goto(`/#/p/${id}/cover/${section}`);
      const group = page.getByRole('group', { name: section === 'cover' ? '書名與作者' : '內容提要與書號', exact: true });
      await expect(group).toBeVisible();
      const action = group.locator('.readout + .btn');
      await expect(action).toHaveAttribute('href', `#/p/${encodeURIComponent(id)}/info/book`);
      await page.evaluate(() => document.fonts.ready.then(() => undefined));
      for (const width of [240, 320]) {
        await group.evaluate((el, w) => { el.style.width = w + 'px'; el.style.maxWidth = w + 'px'; }, width);
        const geometry = await group.evaluate(el => {
          const readout = el.querySelector('.readout')!.getBoundingClientRect();
          const action = el.querySelector('.readout + .btn')!.getBoundingClientRect();
          const hint = el.querySelector('.readout + .btn + .field-hint')!.getBoundingClientRect();
          return { actionGap: action.top - readout.bottom, hintGap: hint.top - action.bottom,
            actionOffset: Math.abs(action.left - readout.left), hintOffset: Math.abs(hint.left - readout.left),
            actionFits: action.right <= readout.right + 1, hintFits: hint.right <= readout.right + 1 };
        });
        expect(geometry.actionGap).toBeGreaterThanOrEqual(15);
        expect(geometry.hintGap).toBeGreaterThanOrEqual(7);
        expect(geometry.actionOffset).toBeLessThanOrEqual(1);
        expect(geometry.hintOffset).toBeLessThanOrEqual(1);
        expect(geometry.actionFits).toBe(true);
        expect(geometry.hintFits).toBe(true);
        await group.screenshot({ path: info.outputPath('readout-' + section + '-' + theme + '-' + width + '.png'), animations: 'disabled' });
      }
    }
  });
}
