import { expect, test } from '@playwright/test';
import { newBook } from './helpers';

const widths = [280, 320, 360, 480, 640];
const longLabel = 'InternationalAcademicPublicationResearchArchive'.repeat(3) + '｜한국어繁體中文';

for (const theme of ['light', 'dark'] as const) {
  test('shared select overflow and native compact fallback: ' + theme, async ({ page }, info) => {
    await page.emulateMedia({ colorScheme: theme, reducedMotion: 'reduce' });
    await page.goto('/#/');
    await page.evaluate((label) => {
      const host = document.createElement('section');
      host.id = 'select-overflow-fixture';
      host.className = 'dialog-body';
      host.style.cssText = 'position:fixed;top:10px;left:10px;padding:12px;gap:6px;z-index:10000;background:var(--ui-surface);max-height:96vh;overflow-y:auto';
      const add = (cls: string, parentClass = '') => {
        const row = document.createElement('div');
        row.className = parentClass;
        const select = document.createElement('select');
        select.className = cls;
        select.append(new Option(label, 'long'), new Option('短字', 'short'));
        row.append(select);
        host.append(row);
      };
      for (const cls of ['input', 'vol-select', 'ms-role', 'select select-sm', 'chip']) add(cls);
      add('input', 'publication-type-pair');
      add('input select-compact');
      add('input', 'pr-pick');
      add('input input-sm');
      const browser = document.createElement('div');
      browser.className = 'cover-browser';
      const filters = document.createElement('div');
      filters.className = 'tpl-filters';
      const filter = document.createElement('select');
      filter.className = 'input';
      filter.append(new Option(label, 'long'), new Option('短字', 'short'));
      filters.append(filter);
      browser.append(filters);
      host.append(browser);
      document.body.append(host);
    }, longLabel);
    const host = page.locator('#select-overflow-fixture');
    const selects = host.locator('select');
    await expect(selects).toHaveCount(10);
    for (const width of widths) {
      await host.evaluate((el, w) => { el.style.width = w + 'px'; }, width);
      for (let i = 0; i < 10; i++) {
        const control = selects.nth(i);
        await control.selectOption('long');
        await expect(control).toHaveValue('long');
        const result = await control.evaluate((node) => {
          const el = node as HTMLSelectElement;
          const parent = el.parentElement!;
          const a = el.getBoundingClientRect(), b = parent.getBoundingClientRect();
          const css = getComputedStyle(el);
          const supportsEnhanced = CSS.supports('appearance', 'base-select') && CSS.supports('selector(::picker(select))');
          return { inside: a.left >= b.left - 2 && a.right <= b.right + 2,
            appearance: css.appearance, supportsEnhanced, scrollFits: el.scrollWidth <= el.clientWidth + 2, whiteSpace: css.whiteSpace,
            overflowWrap: css.overflowWrap, textOverflow: css.textOverflow,
            height: a.height, iconShrink: getComputedStyle(el, '::picker-icon').flexShrink };
        });
        const context = 'control ' + i + ' @ ' + width;
        expect(result.inside, context).toBe(true);
        expect(await control.evaluate(el => {
          const host = el.closest('#select-overflow-fixture')!;
          const a = el.getBoundingClientRect(), b = host.getBoundingClientRect();
          return a.left >= b.left - 2 && a.right <= b.left + host.clientWidth + 2;
        }), context + ' / outer container').toBe(true);
        if (i === 0 && result.supportsEnhanced) {
          expect(result.appearance, context).toBe('base-select');
          expect(result.scrollFits, context).toBe(true);
          expect(result.whiteSpace).toBe('normal');
          expect(result.overflowWrap).toBe('anywhere');
          expect(result.iconShrink).toBe('0');
          await control.selectOption('short');
          const shortHeight = await control.evaluate(el => el.getBoundingClientRect().height);
          expect(result.height, context).toBeGreaterThan(shortHeight);
        } else {
          expect(result.appearance, context).not.toBe('base-select');
          expect(result.whiteSpace).toBe('nowrap');
          expect(result.textOverflow).toBe('ellipsis');
          await control.selectOption('short');
          const shortHeight = await control.evaluate(el => el.getBoundingClientRect().height);
          expect(Math.abs(result.height - shortHeight), context).toBeLessThanOrEqual(1);
        }
        await control.selectOption('short');
        await expect(control).toHaveValue('short');
        await control.selectOption('long');
      }
      await host.screenshot({ path: info.outputPath('select-overflow-' + theme + '-' + width + '.png'), animations: 'disabled' });
    }
  });

  test('real cover CMYK export stays within the dialog: ' + theme, async ({ page }, info) => {
    await page.emulateMedia({ colorScheme: theme, reducedMotion: 'reduce' });
    await newBook(page);
    await page.getByRole('button', { name: '輸出', exact: true }).click();
    const dialog = page.getByRole('dialog', { name: '輸出' });
    await dialog.getByRole('radio', { name: /印刷版/ }).click();
    const summary = dialog.locator('summary').filter({ hasText: '進階：點陣 CMYK 交印 PDF' });
    if (!(await summary.evaluate(el => (el.parentElement as HTMLDetailsElement).open))) await summary.click();
    const grid = dialog.locator('.cmyk-grid');
    const profile = grid.locator('select').first();
    await expect(profile).toBeVisible();
    await profile.selectOption('psg-v2-eu-coated');
    await expect(profile.locator('option:checked')).toContainText('FOGRA51');
    await expect(profile).toHaveAttribute('title', /FOGRA51/);
    await expect(profile).toHaveCSS('text-overflow', 'ellipsis');
    for (const width of widths) {
      await page.setViewportSize({ width: width + 32, height: 900 });
      await expect.poll(() => grid.evaluate(el => {
        const b = el.getBoundingClientRect();
        return Array.from(el.querySelectorAll('select')).every(s => {
          const a = s.getBoundingClientRect();
          return a.left >= b.left - 2 && a.right <= b.right + 2;
        }) && el.scrollWidth <= el.clientWidth + 2;
      })).toBe(true);
      await expect(profile).toHaveValue('psg-v2-eu-coated');
      await grid.screenshot({ path: info.outputPath('cmyk-select-' + theme + '-' + width + '.png'), animations: 'disabled' });
    }
    await profile.selectOption('psg-v2-eu-uncoated');
    await expect(profile).toHaveValue('psg-v2-eu-uncoated');
  });
}

for (const theme of ['light', 'dark'] as const) {
  test('opened enhanced picker aligns with its trigger: ' + theme, async ({ page }, info) => {
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.emulateMedia({ colorScheme: theme, reducedMotion: 'reduce' });
    await page.goto('/#/');
    test.skip(!(await page.evaluate(() => CSS.supports('appearance', 'base-select') &&
      CSS.supports('selector(::picker(select))') && CSS.supports('inline-size', 'anchor-size(width)'))),
      'Browser uses its platform native picker');
    await page.evaluate((label) => {
      const host = document.createElement('section');
      host.id = 'opened-select-fixture';
      host.className = 'panel-scroll';
      host.style.cssText = 'position:fixed;top:30px;left:30px;padding:12px;z-index:10000;background:var(--ui-surface)';
      const select = document.createElement('select');
      select.className = 'input';
      select.style.width = '100%';
      const group = document.createElement('optgroup');
      group.label = '中國大陸（GB／ISO）';
      group.append(new Option('16 開　170×240 mm', 'short'), new Option(label, 'long'));
      for (let i = 0; i < 20; i++) group.append(new Option('開本 ' + i, 'item-' + i));
      select.append(group);
      host.append(select);
      document.body.append(host);
    }, longLabel);
    const host = page.locator('#opened-select-fixture');
    const select = host.locator('select');
    for (const width of [240, 320, 480]) {
      await host.evaluate((el, w) => { el.style.width = w + 'px'; }, width);
      await select.selectOption('short');
      await select.click();
      await expect.poll(() => select.evaluate(el => el.matches(':open'))).toBe(true);
      const bounds = await select.evaluate(el => {
        const a = el.getBoundingClientRect();
        const option = el.querySelector('option[value="short"]')!.getBoundingClientRect();
        const picker = getComputedStyle(el, '::picker(select)');
        return { leftInset: option.left - a.left, rightInset: a.right - option.right,
          optionWidth: option.width, triggerWidth: a.width, scrollbar: picker.scrollbarWidth };
      });
      expect(bounds.leftInset).toBeGreaterThanOrEqual(0);
      expect(bounds.leftInset).toBeLessThanOrEqual(16);
      expect(bounds.rightInset).toBeGreaterThanOrEqual(0);
      expect(bounds.rightInset).toBeLessThanOrEqual(24);
      expect(bounds.optionWidth).toBeGreaterThan(bounds.triggerWidth - 40);
      expect(bounds.scrollbar).toBe('thin');
      await page.screenshot({ path: info.outputPath('ui-proof-picker-' + theme + '-' + width + '.png'), animations: 'disabled' });
      await page.keyboard.press('Escape');
      await expect.poll(() => select.evaluate(el => el.matches(':open'))).toBe(false);
      await expect(select).toHaveValue('short');
    }
  });

  test('real publication trim picker hides inactive placeholder and stays aligned: ' + theme, async ({ page }, info) => {
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.emulateMedia({ colorScheme: theme, reducedMotion: 'reduce' });
    const id = await newBook(page);
    await page.goto('/#/p/' + encodeURIComponent(id) + '/info/spec');
    const select = page.locator('select[name="trimAll"]');
    await expect(select).toBeVisible();
    const first = await select.locator('optgroup option').first().getAttribute('value');
    if (!first) throw new Error('Missing trim preset');
    await select.selectOption(first);
    await expect(select).toHaveValue(first);
    await expect(select.locator('option[value=""]')).toHaveAttribute('hidden', '');
    if (await select.evaluate(el => getComputedStyle(el).appearance === 'base-select' &&
      CSS.supports('inline-size', 'anchor-size(width)'))) {
      await select.click();
      await expect.poll(() => select.evaluate(el => el.matches(':open'))).toBe(true);
      const result = await select.evaluate(el => {
        const a = el.getBoundingClientRect();
        const b = el.querySelector('option:checked')!.getBoundingClientRect();
        return { left: b.left - a.left, right: a.right - b.right };
      });
      expect(result.left).toBeGreaterThanOrEqual(0);
      expect(result.left).toBeLessThanOrEqual(16);
      expect(result.right).toBeGreaterThanOrEqual(0);
      expect(result.right).toBeLessThanOrEqual(24);
      await page.screenshot({ path: info.outputPath('ui-proof-trim-picker-' + theme + '.png'), animations: 'disabled' });
      await page.keyboard.press('Escape');
    }
    await expect(select).toHaveValue(first);
  });
}

for (const theme of ['light', 'dark'] as const) {
  test('quick trim identifiers remain on one line in a responsive grid: ' + theme, async ({ page }, info) => {
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.emulateMedia({ colorScheme: theme, reducedMotion: 'reduce' });
    const id = await newBook(page);
    await page.goto('/#/p/' + encodeURIComponent(id) + '/info/spec');
    const group = page.getByRole('radiogroup', { name: '常用開本' });
    const buttons = group.getByRole('radio');
    const expectedQuickLabels = ['PSG-04', 'PSG-05', 'PSG-06', 'B5', '16 開', '大 16 開', 'A5', '大 32 開', '6×9 in'];
    await expect(buttons).toHaveCount(expectedQuickLabels.length);
    await expect(buttons).toHaveText(expectedQuickLabels);
    await expect(group).toHaveCSS('display', 'grid');
    for (const width of [240, 320, 400]) {
      await group.evaluate((el, w) => { el.style.width = w + 'px'; }, width);
      const geometry = await group.evaluate(el => {
        const parent = el.getBoundingClientRect();
        const children = Array.from(el.querySelectorAll('button'));
        const boxes = children.map(b => b.getBoundingClientRect());
        return {
          columns: getComputedStyle(el).gridTemplateColumns.trim().split(/\s+/).length,
          width: parent.width,
          fits: children.every(b => getComputedStyle(b).whiteSpace === 'nowrap' && b.scrollWidth <= b.clientWidth + 1),
          inside: boxes.every(b => b.left >= parent.left && b.right <= parent.right + 1),
          rowCount: new Set(boxes.map(b => Math.round(b.top))).size,
        };
      });
      expect(geometry.fits).toBe(true);
      expect(geometry.inside).toBe(true);
      expect(geometry.columns).toBe(geometry.width >= 274 ? 3 : geometry.width >= 184 ? 2 : 1);
      expect(geometry.rowCount).toBe(Math.ceil(expectedQuickLabels.length / geometry.columns));
      await page.screenshot({ path: info.outputPath('ui-proof-trim-quick-' + theme + '-' + width + '.png'), animations: 'disabled' });
    }
    await group.getByRole('radio', { name: 'PSG-04', exact: true }).click();
    await expect(group.getByRole('radio', { name: 'PSG-04', exact: true })).toHaveAttribute('aria-checked', 'true');
    await expect(group.getByRole('radio', { name: 'A5', exact: true })).toHaveAttribute('aria-checked', 'false');
    await expect(page.locator('select[name="trimAll"]')).toHaveValue('psg-04');
    await group.getByRole('radio', { name: 'A5', exact: true }).click();
    await expect(group.getByRole('radio', { name: 'A5', exact: true })).toHaveAttribute('aria-checked', 'true');
    await expect(page.locator('select[name="trimAll"]')).toHaveValue('a5');
  });
}
