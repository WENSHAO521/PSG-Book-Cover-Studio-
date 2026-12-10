import { expect, test } from '@playwright/test';
import { newBook } from './helpers';

const longText = 'InternationalAcademicPublicationResearchArchive'.repeat(4) + '｜한국어繁體中文';
const widths = [280, 320, 360, 480, 640];

for (const theme of ['light', 'dark'] as const) {
  test('shared text controls contain long content and retain actions: ' + theme, async ({ page }, info) => {
    await page.emulateMedia({ colorScheme: theme, reducedMotion: 'reduce' });
    await page.goto('/#/');
    await page.evaluate((label) => {
      const host = document.createElement('section');
      host.id = 'text-overflow-fixture';
      host.className = 'dialog-body';
      host.style.cssText = 'position:fixed;top:8px;left:8px;padding:12px;gap:8px;z-index:10000;background:var(--ui-surface);max-height:95vh;overflow-y:auto';
      host.innerHTML = '<header class="dialog-head"><h2></h2><button class="icon-btn" aria-label="Close">×</button></header>' +
        '<div class="btn-row"><button class="btn"><svg class="icon" aria-hidden="true"></svg><span></span></button></div>' +
        '<div class="btn-row"><button class="chip"></button></div>' +
        '<div class="fl-slot-row"><button class="input fl-slot-btn"><span class="fl-slot-value"></span><svg class="fl-slot-chevron" aria-hidden="true"></svg></button><button class="icon-btn" aria-label="Reset">×</button></div>' +
        '<div class="save-state is-error"><span class="save-error-message"></span><button class="btn btn-sm">下載專案檔</button></div>' +
        '<div class="lib-card"><a class="lib-card-title" href="#/"></a><span class="lib-card-author"></span></div>' +
        '<div class="dl-card"><ul class="dl-rows"><li class="dl-row"><span class="dl-row-name"></span><span class="dl-row-format"></span><span class="dl-row-state">待處理</span><button class="btn btn-sm">輸出</button></li></ul></div>';
      for (const node of host.querySelectorAll('h2,.btn-row .btn span,.chip,.fl-slot-value,.save-error-message,.lib-card-title,.lib-card-author,.dl-row-name,.dl-row-format')) node.textContent = label;
      document.body.append(host);
    }, longText);
    const host = page.locator('#text-overflow-fixture');
    for (const width of widths) {
      await host.evaluate((el, w) => { el.style.width = w + 'px'; }, width);
      for (const selector of ['h2', '.btn-row .btn', '.chip', '.fl-slot-btn', '.save-state', '.lib-card-title', '.lib-card-author', '.dl-row-name', '.dl-row-format']) {
        const el = host.locator(selector);
        const result = await el.evaluate(node => {
          const parent = node.parentElement!;
          const a = node.getBoundingClientRect(), b = parent.getBoundingClientRect();
          return { inside: a.left >= b.left - 2 && a.right <= b.right + 2, overflow: node.scrollWidth > node.clientWidth + 2 };
        });
        expect(result.inside, selector + ' @ ' + width).toBe(true);
        expect(result.overflow, selector + ' @ ' + width).toBe(false);
      }
      for (const selector of ['.dialog-head .icon-btn', '.fl-slot-chevron', '.fl-slot-row > .icon-btn', '.save-state > button', '.dl-row > button']) {
        expect(await host.locator(selector).evaluate(node => {
          const a = node.getBoundingClientRect(), b = node.parentElement!.getBoundingClientRect();
          return a.width > 0 && a.left >= b.left - 2 && a.right <= b.right + 2;
        }), selector + ' @ ' + width).toBe(true);
      }
      await host.screenshot({ path: info.outputPath('text-overflow-' + theme + '-' + width + '.png'), animations: 'disabled' });
    }
    await host.getByRole('button', { name: 'Reset' }).click();
    await host.getByRole('button', { name: '下載專案檔' }).click();
  });

  test('real topbar recovery stays reachable with a long storage error: ' + theme, async ({ page }) => {
    await page.emulateMedia({ colorScheme: theme });
    await newBook(page);
    // Wait for the editor's initial persistence cycle before injecting an error.
    await expect(page.locator('.save-state')).toHaveText('已儲存');
    const message = longText;
    await page.evaluate(async msg => {
      const url = '/src/ui/store.ts';
      const { useEditor } = await import(url) as typeof import('../src/ui/store');
      useEditor.getState().setSaveState('error', msg);
    }, message);
    const error = page.locator('.save-state.is-error');
    await expect(error).toHaveAttribute('title', message);
    const action = error.getByRole('button', { name: '下載專案檔' });
    for (const width of [1440, 1024, 768, 360, 320]) {
      await page.setViewportSize({ width, height: 900 });
      await expect(action).toBeVisible();
      expect(await action.evaluate(el => {
        const a = el.getBoundingClientRect();
        return a.left >= 0 && a.right <= innerWidth + 2;
      })).toBe(true);
    }
  });
}
