import { expect, test } from '@playwright/test';

// Use the production style cascade, not a copied stylesheet.
for (const theme of ['light', 'dark'] as const) {
  test(`Monet control variants share selected states and focus: ${theme}`, async ({ page }) => {
    await page.emulateMedia({ colorScheme: theme, reducedMotion: 'reduce' });
    await page.goto('/#/');
    await page.evaluate((theme) => {
      document.documentElement.dataset.theme = theme;
      const host = document.createElement('section');
      host.id = 'monet-contract-fixture';
      host.style.cssText = 'position:fixed;inset:20px auto auto 20px;width:300px;z-index:10000;background:var(--ui-surface);padding:12px';
      host.innerHTML = [
        ...['input', 'vol-select', 'ms-role', 'select select-sm', 'chip'].map((cls, i) =>
          '<select aria-label="Fixture ' + i + '" class="' + cls + '"><option value="a">依書籍語言預設</option><option value="b">思源宋體</option></select>'),
        '<button type="button" class="btn" aria-pressed="true">Selected</button>',
        '<button type="button" class="btn btn-primary">Confirm</button>',
        '<div class="segmented"><button type="button" class="segment" aria-checked="true">Active</button><button type="button" class="segment" disabled>Disabled</button></div>',
        '<div class="ui-color-control"><input class="swatch" type="color" value="#f7f1e5" aria-label="Picker"><input class="input hex-input" value="#F7F1E5" aria-label="HEX"></div>',
      ].join('');
      document.body.append(host);
    }, theme);
    const fixture = page.locator('#monet-contract-fixture');
    const tokens = await fixture.evaluate(el => {
      const styles = getComputedStyle(el);
      const resolve = (token: string) => {
        const probe = document.createElement('span');
        probe.style.color = 'var(' + token + ')';
        el.append(probe);
        const color = getComputedStyle(probe).color;
        probe.remove();
        return color;
      };
      return { selected: resolve('--ui-selected'), onSelected: resolve('--ui-on-selected'),
        primary: resolve('--ui-primary'), thumb: resolve('--ui-thumb'),
        radius: styles.getPropertyValue('--ui-control-radius').trim() };
    });
    await expect(fixture.getByRole('button', { name: 'Selected' })).toHaveCSS('background-color', tokens.selected);
    await expect(fixture.getByRole('button', { name: 'Selected' })).toHaveCSS('color', tokens.onSelected);
    await expect(fixture.getByRole('button', { name: 'Confirm' })).toHaveCSS('background-color', tokens.primary);
    await expect(fixture.getByRole('button', { name: 'Active' })).toHaveCSS('background-color', tokens.thumb);
    // Hovering an already selected segment must not clear its selected colors.
    const active = fixture.getByRole('button', { name: 'Active' });
    await active.hover();
    await expect(active).toHaveCSS('background-color', tokens.thumb);
    await expect(active).toHaveCSS('color', tokens.onSelected);
    // Cover navigation uses links rather than buttons, but the state contract is identical.
    await fixture.evaluate(el => {
      const nav = document.createElement('div');
      nav.className = 'seg';
      nav.innerHTML = '<a class="seg-item" href="#/" aria-current="page">Current navigation</a>';
      el.append(nav);
    });
    const current = fixture.getByRole('link', { name: 'Current navigation' });
    await current.hover();
    await expect(current).toHaveCSS('background-color', tokens.thumb);
    await expect(current).toHaveCSS('color', tokens.onSelected);
    await expect(fixture.getByRole('button', { name: 'Disabled' })).toBeDisabled();
    for (let i = 0; i < 5; i++) {
      const select = fixture.getByRole('combobox', { name: 'Fixture ' + i });
      await expect(select).toHaveCSS('border-radius', tokens.radius);
      await select.selectOption('b');
      await expect(select).toHaveValue('b');
      await expect(select.locator('option:checked')).toHaveCSS('background-color', tokens.selected);
      await expect(select.locator('option:checked')).toHaveCSS('color', tokens.onSelected);
    }
    await fixture.getByRole('textbox', { name: 'HEX' }).focus();
    await expect(fixture.getByRole('textbox', { name: 'HEX' })).toHaveCSS('outline-style', 'solid');
  });
}
