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
        if (ws === 'info') {
          const nav = page.locator('.info-nav');
          await expect(nav).toBeVisible();
          const items = nav.locator(':scope > ul > li > a');
          for (const item of await items.all()) {
            await expect(item).toHaveCSS('white-space', 'nowrap');
            expect(await item.evaluate(el => el.scrollWidth <= el.clientWidth + 1)).toBe(true);
          }
          for (const sub of await nav.locator('.info-nav-sub').all()) await expect(sub).toBeHidden();
        }
        await page.screenshot({path:info.outputPath(`ui-proof-mobile-${theme}-${ws}-${panel}.png`)});
      }
    }
    await page.goto(`/#/p/${id}/layout/design`);
    await page.getByRole('button', { name: /全部版式模板/ }).click();
    await expect(page.locator('.ip-gallery .ip-tpl')).toHaveCount(13);
    await page.screenshot({path:info.outputPath(`ui-proof-mobile-${theme}-templates.png`)});
    await page.goto('/#/');
    await expect(page.getByRole('button',{name:/新建/}).first()).toBeVisible();
    await page.screenshot({path:info.outputPath(`ui-proof-mobile-${theme}-library.png`)});
  });
}
