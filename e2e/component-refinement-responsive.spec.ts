import { expect, test } from '@playwright/test';
import { newBook } from './helpers';
import { WORKSPACE_PANELS, WORKSPACES } from '../src/ui/route';

for (const theme of ['light', 'dark'] as const) {
  test(`UI 2.1 窄屏工作區與母版：${theme}`, async ({ page }, info) => {
    test.setTimeout(180_000);
    await page.setViewportSize({width: 360, height: 800});
    await page.emulateMedia({ colorScheme: theme });
    const id = await newBook(page);
    for (const ws of WORKSPACES) {
      for (const panel of WORKSPACE_PANELS[ws]) {
        await page.goto(`/#/p/${id}/${ws}/${panel}`);
        await expect(page.locator('.gnav-item[aria-current="page"]')).toBeVisible();
        await page.evaluate(() => document.fonts.ready);
        await expect.poll(() => page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth + 1)).toBe(true);
        await page.screenshot({path:info.outputPath(`ui-proof-mobile-${theme}-${ws}-${panel}.png`)});
      }
    }
    await page.goto(`/#/p/${id}/layout/design`);
    await page.getByRole('button',{name:/瀏覽全部 10 款母版/}).click();
    const master = page.getByRole('dialog',{name:'PSG 編輯母版'});
    await expect(master.locator('.tpl-cell')).toHaveCount(10);
    await expect(master.locator('.tpl-fav').first()).toHaveCSS('min-width','44px');
    await expect(master.locator('.tpl-fav').first()).toHaveCSS('min-height','44px');
    await expect.poll(() => master.evaluate(el => el.scrollWidth <= el.clientWidth + 1)).toBe(true);
    await page.screenshot({path:info.outputPath(`ui-proof-mobile-${theme}-templates.png`)});
    const compare = master.locator('.tpl-cell input[type="checkbox"]');
    await compare.nth(0).check();
    await compare.nth(1).check();
    await master.locator('.tpl-compare-view').scrollIntoViewIfNeeded();
    await page.screenshot({path:info.outputPath(`ui-proof-mobile-${theme}-compare.png`)});
    await master.getByRole('button',{name:'關閉',exact:true}).click();
    await expect(master).toBeHidden();
    await page.goto('/#/');
    await expect(page.getByRole('button',{name:/新建/}).first()).toBeVisible();
    await page.screenshot({path:info.outputPath(`ui-proof-mobile-${theme}-library.png`)});
  });
}
