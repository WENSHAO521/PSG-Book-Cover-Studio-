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
      await list.screenshot({ path: info.outputPath('ui-proof-sortable-' + theme + '-' + width + '.png'), animations: 'disabled' });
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

test('each sort has a separate undo step and Escape cancels a drag', async ({ page }) => {
  await page.setViewportSize({ width: 1920, height: 1080 });
  const id = await newBook(page);
  await page.goto(`/#/p/${id}/cover/flaps`);
  const list = page.getByRole('group', { name: '著作簡介', exact: true });
  const inputs = list.locator('textarea');
  while (await inputs.count() < 3) await list.getByRole('button', { name: '新增段落' }).click();
  for (const [i, value] of ['甲', '乙', '丙'].entries()) await inputs.nth(i).fill(value);
  const read = () => inputs.evaluateAll(els => els.map(el => (el as HTMLTextAreaElement).value));
  const before = await read();
  const grips = list.locator('.sort-grip');
  await grips.first().focus();
  await page.keyboard.press('ArrowDown');
  await expect(grips.nth(1)).toBeFocused();
  const once = await read();
  await page.keyboard.press('ArrowDown');
  await expect(inputs.nth(2)).toHaveValue('甲');
  const undo = page.getByRole('button', { name: '復原', exact: true });
  await undo.click();
  expect(await read()).toEqual(once);
  await undo.click();
  expect(await read()).toEqual(before);

  await list.locator('.sortable-row').nth(1).scrollIntoViewIfNeeded();
  const start = await grips.first().boundingBox();
  const end = await inputs.nth(1).boundingBox();
  if (!start || !end) throw new Error('Missing cancel test geometry');
  await page.mouse.move(start.x + start.width / 2, start.y + start.height / 2);
  await page.mouse.down();
  await page.mouse.move(end.x + end.width / 2, end.y + end.height / 2, { steps: 8 });
  await expect(list.locator('[data-sort-over="after"]')).toHaveCount(1);
  await page.keyboard.press('Escape');
  await expect(list.locator('[data-sort-source]')).toHaveCount(0);
  await page.mouse.up();
  expect(await read()).toEqual(before);
});

test('long content list auto-scrolls only its editor panel during drag', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  const id = await newBook(page);
  await page.goto(`/#/p/${id}/cover/flaps`);
  const list = page.getByRole('group', { name: '著作簡介', exact: true });
  const inputs = list.locator('textarea');
  while (await inputs.count() < 12) await list.getByRole('button', { name: '新增段落' }).click();
  await inputs.first().fill('第一段測試');
  const before = await inputs.evaluateAll(els => els.map(el => (el as HTMLTextAreaElement).value));
  const panel = page.locator('.panel-scroll').filter({ has: list });
  await expect(panel).toHaveCount(1);
  const grip = list.locator('.sort-grip').first();
  await grip.scrollIntoViewIfNeeded();
  const start = await grip.boundingBox();
  const bounds = await panel.boundingBox();
  if (!start || !bounds) throw new Error('Missing scroll geometry');
  const scroll = () => panel.evaluate(el => el.scrollTop);
  const initial = await scroll();
  const bottom = Math.min(900, bounds.y + bounds.height);
  await page.mouse.move(start.x + start.width / 2, start.y + start.height / 2);
  await page.mouse.down();
  await page.mouse.move(start.x + start.width / 2, bottom - 10, { steps: 10 });
  await expect.poll(scroll).toBeGreaterThan(initial + 100);
  await page.keyboard.press('Escape');
  await page.mouse.up();
  await expect(list.locator('[data-sort-source]')).toHaveCount(0);
  expect(await inputs.evaluateAll(els => els.map(el => (el as HTMLTextAreaElement).value))).toEqual(before);
  const stopped = await scroll();
  // Allow queued animation callbacks to settle, then ensure scrolling stopped.
  await page.waitForTimeout(200);
  expect(await scroll()).toBe(stopped);
});

for (const theme of ['light', 'dark'] as const) {
  test('contributor sorting uses the shared grip and preserves identity: ' + theme, async ({ page }, info) => {
    await page.setViewportSize({ width: 1920, height: 1080 });
    await page.emulateMedia({ colorScheme: theme, reducedMotion: 'reduce' });
    const id = await newBook(page);
    await page.goto(`/#/p/${id}/info/book`);
    const panel = page.locator('.ctb');
    const list = panel.getByRole('list', { name: '作者與貢獻者排序' });
    const rows = list.locator('[data-contributor]');
    while (await rows.count() < 2) {
      await panel.getByRole('button', { name: '新增個人', exact: true }).click();
      await panel.getByRole('button', { name: '收合', exact: true }).click();
    }
    const ids = () => rows.evaluateAll(els => els.map(el => el.getAttribute('data-contributor')));
    const before = await ids();
    const first = rows.first();
    await first.locator('.ctb-row-main').click();
    const name = first.locator('input[name^="contributor-name-"]');
    await name.fill('排序測試作者');
    const bio = first.locator('textarea').first();
    const originalBio = await bio.inputValue();
    await first.locator('.sort-grip').focus();
    await page.keyboard.press('ArrowDown');
    await expect(rows.nth(1)).toHaveAttribute('data-contributor', before[0]!);
    await expect(rows.nth(1).locator('input[name^="contributor-name-"]')).toHaveValue('排序測試作者');
    await expect(rows.nth(1).locator('textarea').first()).toHaveValue(originalBio);
    await expect(rows.nth(1).locator('.sort-grip')).toBeFocused();
    await panel.getByRole('button', { name: '撤銷', exact: true }).click();
    expect(await ids()).toEqual(before);
    await expect(rows.first().locator('input[name^="contributor-name-"]')).toHaveValue('排序測試作者');
    await rows.first().getByRole('button', { name: '收合', exact: true }).click();
    await expect(rows.first().locator('.ctb-row-main')).toBeVisible();
    await expect(rows.first().locator('.ctb-row-main .sort-grip')).toHaveCount(0);
    await expect(rows.first()).not.toHaveAttribute('draggable', 'true');

    await rows.nth(1).scrollIntoViewIfNeeded();
    const grip = await rows.first().locator('.sort-grip').boundingBox();
    const dest = await rows.nth(1).locator('.ctb-row-main').boundingBox();
    if (!grip || !dest) throw new Error('Missing contributor drag geometry');
    await page.mouse.move(grip.x + grip.width / 2, grip.y + grip.height / 2);
    await page.mouse.down();
    await page.mouse.move(dest.x + dest.width / 2, dest.y + dest.height / 2, { steps: 10 });
    await expect(list.locator('[data-sort-over="after"]')).toHaveCount(1);
    await page.mouse.up();
    await expect(rows.nth(1)).toHaveAttribute('data-contributor', before[0]!);
    await expect(rows.nth(1).locator('.ctb-row-name')).toHaveText('排序測試作者');
    await expect(rows.locator('.ctb-card')).toHaveCount(0);
    await list.screenshot({ path: info.outputPath('ui-proof-contributor-sort-' + theme + '.png'), animations: 'disabled' });
    await expect(page.locator('.save-state')).toHaveText('已儲存', { timeout: 15000 });
    await page.reload();
    await expect(page.locator('.ctb-list [data-contributor]').nth(1)).toHaveAttribute('data-contributor', before[0]!);
  });
}

test('Chromium touch input sorts only from the handle and cancellation preserves content', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  const client = await page.context().newCDPSession(page);
  await client.send('Emulation.setTouchEmulationEnabled', { enabled: true, maxTouchPoints: 2 });
  const id = await newBook(page);
  await page.goto(`/#/p/${id}/cover/flaps`);
  const list = page.getByRole('group', { name: '著作簡介', exact: true });
  const inputs = list.locator('textarea');
  while (await inputs.count() < 2) await list.getByRole('button', { name: '新增段落' }).click();
  await inputs.nth(0).fill('觸控第一段');
  await inputs.nth(1).fill('觸控第二段');
  const read = () => inputs.evaluateAll(els => els.map(el => (el as HTMLTextAreaElement).value));
  const before = await read();
  const gesture = async (cancel: boolean) => {
    await list.locator('.sortable-row').nth(1).scrollIntoViewIfNeeded();
    const a = await list.locator('.sort-grip').first().boundingBox();
    const b = await inputs.nth(1).boundingBox();
    if (!a || !b) throw new Error('Missing touch geometry');
    const from = { x: a.x + a.width / 2, y: a.y + a.height / 2 };
    const to = { x: b.x + b.width / 2, y: b.y + Math.min(15, b.height / 2) };
    await client.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ ...from, id: 0 }] });
    for (let i = 1; i <= 10; i++) {
      await client.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x: from.x + (to.x - from.x) * i / 10, y: from.y + (to.y - from.y) * i / 10, id: 0 }] });
    }
    await expect(list.locator('[data-sort-over="after"]')).toHaveCount(1);
    await client.send('Input.dispatchTouchEvent', { type: cancel ? 'touchCancel' : 'touchEnd', touchPoints: [] });
    await expect(list.locator('[data-sort-source]')).toHaveCount(0);
  };
  await gesture(true);
  expect(await read()).toEqual(before);
  await gesture(false);
  await expect(inputs.nth(0)).toHaveValue(before[1]!);
  await expect(inputs.nth(1)).toHaveValue(before[0]!);
  await client.send('Emulation.setTouchEmulationEnabled', { enabled: false });
  await client.detach();
});

for (const theme of ['light', 'dark'] as const) {
  test('contributor row remains transparent across interaction states with aligned columns: ' + theme, async ({ page }, info) => {
    await page.setViewportSize({ width: 1920, height: 1080 });
    await page.emulateMedia({ colorScheme: theme, reducedMotion: 'reduce' });
    const id = await newBook(page);
    await page.goto(`/#/p/${id}/info/book`);
    const panel = page.locator('.ctb');
    const list = panel.getByRole('list', { name: '作者與貢獻者排序' });
    const rows = list.locator('.ctb-row');
    while (await list.locator('[data-contributor]').count() < 2) {
      await panel.getByRole('button', { name: '新增個人', exact: true }).click();
      await panel.getByRole('button', { name: '收合', exact: true }).click();
    }
    await expect(rows).toHaveCount(await list.locator('[data-contributor]').count());
    await page.evaluate(() => document.fonts.ready);
    const row = rows.nth(1);
    const edit = row.locator('.ctb-row-main');
    const grip = row.locator('.sort-grip');
    const read = () => row.evaluate(el => {
      const button = el.querySelector<HTMLElement>('.ctb-row-main')!;
      const handle = el.querySelector<HTMLElement>('.sort-grip')!;
      return [el, button, handle].map(node => getComputedStyle(node).backgroundColor);
    });
    const transparent = Array(3).fill('rgba(0, 0, 0, 0)');
    await page.mouse.move(0, 0);
    expect(await read()).toEqual(transparent);
    await edit.hover();
    expect(await read()).toEqual(transparent);
    await expect(row.locator('.ctb-row-name')).toHaveCSS('text-decoration-line', 'underline');
    await page.mouse.down();
    expect(await read()).toEqual(transparent);
    await page.mouse.move(0, 0);
    await page.mouse.up();
    await grip.hover();
    expect(await read()).toEqual(transparent);
    await edit.focus();
    await expect(edit).toBeFocused();

    for (const width of [900, 560, 320]) {
      await list.evaluate((el, w) => { el.style.width = w + 'px'; el.style.maxWidth = '100%'; }, width);
      await edit.hover();
      const geometry = await list.evaluate(el => {
        const all = Array.from(el.querySelectorAll<HTMLElement>('.ctb-row'));
        return all.map(row => {
          const box = row.getBoundingClientRect();
          const handle = row.querySelector<HTMLElement>('.sort-grip')!.getBoundingClientRect();
          const button = row.querySelector<HTMLElement>('.ctb-row-main')!.getBoundingClientRect();
          const text = Array.from(row.querySelectorAll<HTMLElement>('.ctb-row-name, .ctb-row-role, .ctb-row-bio'));
          return {
            starts: text.map(node => node.getBoundingClientRect().left - box.left),
            fits: handle.left >= box.left - 1 && handle.right <= button.left + 1 && button.right <= box.right + 1 &&
              text.every(node => node.scrollWidth <= node.clientWidth + 1),
          };
        });
      });
      for (const row of geometry) {
        expect(row.fits).toBe(true);
        row.starts.forEach((start, i) => expect(Math.abs(start - geometry[0]!.starts[i]!)).toBeLessThanOrEqual(1));
      }
      await list.screenshot({ path: info.outputPath('ui-proof-contributor-row-' + theme + '-' + width + '.png'), animations: 'disabled' });
    }
    await list.evaluate(el => { el.style.width = ''; el.style.maxWidth = ''; });
    await edit.click();
    const expanded = list.locator('.ctb-card');
    await expect(expanded).toBeVisible();
    await expect(expanded).toHaveCSS('background-color', 'rgba(0, 0, 0, 0)');
    await expect(expanded).toHaveCSS('box-shadow', 'none');
    await list.screenshot({ path: info.outputPath('ui-proof-contributor-expanded-' + theme + '.png'), animations: 'disabled' });
    await expanded.getByRole('button', { name: '收合', exact: true }).click();
    await expect(row.locator('.ctb-row-main')).toBeVisible();
    expect(await read()).toEqual(transparent);
  });
}
