import { expect, test } from '@playwright/test';
import { newBook } from './helpers';

for (const theme of ['light', 'dark'] as const) {
  test(`共用主按鈕與輸入控制項：${theme}`, async ({ page }) => {
    await page.emulateMedia({ colorScheme: theme });
    await page.goto('/#/');
    const button = page.getByRole('button', { name: /新建/ }).first();
    await expect(button).toBeVisible();
    await expect(button).toHaveCSS('border-radius', '8px');
    const before = await button.evaluate((el) => getComputedStyle(el).backgroundColor);
    await button.hover();
    await expect(button).not.toHaveCSS('background-color', before);
    await button.focus();
    await expect(button).toHaveCSS('outline-style', 'solid');
    await button.click();
    const dialog = page.getByRole('dialog');
    await expect(dialog).toBeVisible();
    await expect(dialog).toHaveCSS('border-radius', '14px');
  });
}


test('封面檢查面板可收合，重新開啟仍保留偏好', async ({ page }) => {
  const id = await newBook(page);
  const toggle = page.getByRole('button', { name: '切換印前檢查面板' });
  const panel = page.locator('#cover-preflight-panel');
  await expect(panel).toBeVisible();
  await toggle.click();
  await expect(panel).toBeHidden();
  await expect(toggle).toHaveAttribute('aria-expanded', 'false');
  await page.goto(`/#/p/${id}/cover/cover`);
  await expect(panel).toBeHidden();
  await toggle.click();
  await expect(panel).toBeVisible();
});

test('書庫預設書架，可切換列表及排序', async ({ page }) => {
  await newBook(page);
  await page.goto('/#/');
  await expect(page.locator('.library-card')).toHaveCount(1);
  await page.getByRole('button', { name: '列表', exact: true }).click();
  await expect(page.locator('.book-table tbody tr')).toHaveCount(1);
  await page.getByRole('button', { name: '書架', exact: true }).click();
  await expect(page.locator('.library-card')).toHaveCount(1);
  await expect(page.locator('.library-card .thumb')).toBeVisible();
  await page.getByLabel('書庫排序').selectOption('title');
  await page.getByRole('button', { name: '列表', exact: true }).click();
  await expect(page.locator('.book-table tbody tr')).toHaveCount(1);
});

test('快速命令可搜尋並開啟品質檢查', async ({ page }) => {
  await newBook(page);
  await page.getByRole('button', { name: '快速命令', exact: true }).click();
  const dialog = page.getByRole('dialog', { name: '快速命令' });
  await expect(dialog).toBeVisible();
  await dialog.getByRole('searchbox', { name: '搜尋命令' }).fill('品質檢查');
  await dialog.getByRole('searchbox', { name: '搜尋命令' }).press('Enter');
  await expect(page).toHaveURL(/\/check\/overview$/);
  await expect(dialog).toBeHidden();
  await page.getByLabel('檢查等級').selectOption('not-run');
  await expect(page.locator('.q-row')).not.toHaveCount(0);
  await expect(page.locator('.q-row .check-badge:not(.q-not-run)')).toHaveCount(0);
});

test('緊湊導航保留可存取名稱及偏好', async ({ page }) => {
  const id = await newBook(page);
  const toggle = page.getByRole('button', { name: '緊湊導航' });
  await toggle.click();
  await expect(page.locator('.shell')).toHaveClass(/is-nav-compact/);
  await expect(page.getByRole('navigation', { name: '工作區' }).getByRole('link', { name: '正文排版' })).toBeVisible();
  await page.reload();
  await expect(page.locator('.shell')).toHaveClass(/is-nav-compact/);
  await page.goto(`/#/p/${id}/layout/design`);
  await expect(page.locator('.shell')).toHaveClass(/is-nav-compact/);
  await toggle.click();
  await expect(page.locator('.shell')).not.toHaveClass(/is-nav-compact/);
});

test('書庫保留視圖與排序偏好', async ({ page }) => {
  await newBook(page);
  await page.goto('/#/');
  await page.getByRole('button', { name: '列表', exact: true }).click();
  await page.getByLabel('書庫排序').selectOption('created');
  await page.reload();
  await expect(page.locator('.book-table tbody tr')).toHaveCount(1);
  await expect(page.getByLabel('書庫排序')).toHaveValue('created');
});

test('正文預覽檢視偏好可恢復', async ({ page }) => {
  const id = await newBook(page);
  await page.goto(`/#/p/${id}/layout/design`);
  await page.getByRole('radio', { name: '單頁', exact: true }).click();
  await expect(page.getByRole('radio', { name: '單頁', exact: true })).toHaveAttribute('aria-checked', 'true');
  await page.reload();
  await expect(page.getByRole('radio', { name: '單頁', exact: true })).toHaveAttribute('aria-checked', 'true');
});

test('母版大圖模式不改變篩選結果或目前模板', async ({ page }) => {
  const id = await newBook(page);
  await page.goto(`/#/p/${id}/layout/design`);
  await page.getByRole('button', { name: /瀏覽全部 10 款母版/ }).click();
  const dialog = page.getByRole('dialog', { name: 'PSG 編輯母版' });
  await expect(dialog.locator('.tpl-grid .ip-tpl')).toHaveCount(10);
  await dialog.getByRole('button', { name: '大圖', exact: true }).click();
  await expect(dialog.locator('.tpl-grid')).toHaveClass(/is-large/);
  await expect(dialog.locator('.tpl-grid .ip-tpl')).toHaveCount(10);
  await dialog.getByRole('button', { name: '標準', exact: true }).click();
  await expect(dialog.locator('.tpl-grid')).not.toHaveClass(/is-large/);
});

test('各工作區獨立記憶編輯面板寬度，重置不影響其他工作區', async ({ page }) => {
  const id = await newBook(page);
  const panel = page.getByRole('separator', { name: '調整面板寬度' });
  await panel.focus();
  await panel.press('Home');
  await expect(panel).toHaveAttribute('aria-valuenow', '280');
  await page.goto(`/#/p/${id}/layout/design`);
  await panel.focus();
  await panel.press('End');
  await expect(panel).toHaveAttribute('aria-valuenow', '640');
  await page.goto(`/#/p/${id}/cover/cover`);
  await expect(panel).toHaveAttribute('aria-valuenow', '280');
  await page.reload();
  await expect(panel).toHaveAttribute('aria-valuenow', '280');
  await page.goto(`/#/p/${id}/layout/design`);
  await expect(panel).toHaveAttribute('aria-valuenow', '640');
  await page.getByRole('button', { name: '快速命令', exact: true }).click();
  const search = page.getByRole('searchbox', { name: '搜尋命令' });
  await search.fill('恢復編輯面板寬度');
  await search.press('Enter');
  await expect(panel).not.toHaveAttribute('aria-valuenow', '640');
  await page.goto(`/#/p/${id}/cover/cover`);
  await expect(panel).toHaveAttribute('aria-valuenow', '280');
});

test('較窄桌面保留畫布空間，放大視窗恢復已設定面板寬度', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await newBook(page);
  const handle = page.getByRole('separator', { name: '調整面板寬度' });
  const editor = page.locator('.cover-bench .panel-edit');
  const canvas = page.locator('.cover-bench .canvas');
  await handle.focus();
  await handle.press('End');
  await expect.poll(async () => Math.round((await editor.boundingBox())!.width)).toBe(640);
  for (const width of [1366, 1280, 1024]) {
    await page.setViewportSize({ width, height: 800 });
    await expect.poll(async () => Math.round((await canvas.boundingBox())!.width), { message: `${width}px 下畫布保留空間` }).toBeGreaterThanOrEqual(318);
    await expect.poll(() => page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(0);
  }
  await page.setViewportSize({ width: 1440, height: 900 });
  await expect.poll(async () => Math.round((await editor.boundingBox())!.width)).toBe(640);
  await page.getByRole('button', { name: '專注模式', exact: true }).click();
  await expect(editor).toBeHidden();
  await expect(canvas).toBeVisible();
  await page.getByRole('button', { name: '專注模式', exact: true }).click();
  await expect(editor).toBeVisible();
});

for (const theme of ['light', 'dark'] as const) {
  test(`導航選中短指示線與統一圖標：${theme}`, async ({ page }) => {
    await page.emulateMedia({ colorScheme: theme, reducedMotion: 'reduce' });
    await newBook(page);
    const nav = page.getByRole('navigation', { name: '工作區' });
    const cover = nav.getByRole('link', { name: '封面設計', exact: true });
    const layout = nav.getByRole('link', { name: '正文排版', exact: true });
    await expect(cover).toHaveAttribute('aria-current', 'page');
    await expect(cover).toHaveCSS('border-left-width', '0px');
    await expect(cover).toHaveCSS('border-radius', '8px');
    await expect(cover.locator('svg')).toHaveCSS('width', '16px');
    const marker = () => nav.locator('a[aria-current="page"]').evaluate(el => {
      const s = getComputedStyle(el, '::before');
      return { width: s.width, height: s.height, background: s.backgroundColor };
    });
    // 介面 2.0：朱紅 2px 短線，只在導航選中處出現
    expect(await marker()).toEqual({ width: '2px', height: '16px', background: theme === 'dark' ? 'rgb(224, 56, 79)' : 'rgb(200, 16, 46)' });
    await layout.hover();
    await expect(layout).not.toHaveAttribute('aria-current', 'page');
    await layout.click();
    await expect(layout).toHaveAttribute('aria-current', 'page');
    await expect(cover).not.toHaveAttribute('aria-current', 'page');
    // 點擊後焦點仍屬滑鼠模式；以真正的 Tab 導航驗證 :focus-visible。
    await layout.press('Shift+Tab');
    await expect(cover).toBeFocused();
    await page.keyboard.press('Tab');
    await expect(layout).toBeFocused();
    await expect(layout).toHaveCSS('outline-style', 'solid');
    await nav.getByRole('button', { name: '緊湊導航' }).click();
    await expect.poll(async () => (await marker()).height).toBe('16px');
    await expect(layout.locator('svg')).toHaveCSS('width', '16px');
  });
}
