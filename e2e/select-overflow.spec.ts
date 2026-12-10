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
    await profile.selectOption('psg-open-v1-fogra51');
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
      await expect(profile).toHaveValue('psg-open-v1-fogra51');
      await grid.screenshot({ path: info.outputPath('cmyk-select-' + theme + '-' + width + '.png'), animations: 'disabled' });
    }
    await profile.selectOption('eci-PSOuncoated_v3_FOGRA52');
    await expect(profile).toHaveValue('eci-PSOuncoated_v3_FOGRA52');
  });
}
