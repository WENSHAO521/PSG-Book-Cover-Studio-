import { expect, test } from '@playwright/test';
import { newBook } from './helpers';

for (const theme of ['light','dark'] as const) {
  test(`UI 2.1 控件、狀態與對話框統一：${theme}`, async ({ page }, info) => {
    await page.emulateMedia({ colorScheme: theme });
    const id = await newBook(page);
    await page.goto(`/#/p/${id}/cover/style`);
    const color = page.locator('.swatch').first();
    await expect(color).toBeVisible();
    await expect(color).toHaveCSS('border-radius','5px');
    const selected = page.locator('.gallery-item[aria-checked="true"]').first();
    await expect(selected).toBeVisible();
    const expected = await selected.evaluate(el => {
      const s = getComputedStyle(el);
      return { color: s.color, background: s.backgroundColor, border: s.borderTopColor };
    });
    await expect(selected).toHaveCSS('border-radius','5px');
    await page.screenshot({path:info.outputPath(`ui-proof-refinement-${theme}-style.png`)});
    await page.getByRole('button',{name:'快速命令',exact:true}).click();
    const command = page.getByRole('dialog',{name:'快速命令'});
    await expect(command.locator('.dialog-head')).toBeVisible();
    await command.getByRole('button',{name:'關閉快速命令'}).click();
    await expect(command).toBeHidden();
    await page.goto(`/#/p/${id}/layout/design`);
    await page.getByRole('button',{name:/瀏覽全部 48 款母版/}).click();
    const master = page.getByRole('dialog',{name:'PSG 編輯母版'});
    await expect(master.locator('.dialog-head')).toBeVisible();
    const chip = master.locator('.chip[aria-pressed="true"]').first();
    await expect(chip).toHaveCSS('background-color',expected.background);
    await expect(chip).toHaveCSS('color',expected.color);
    await expect(chip).toHaveCSS('border-top-color',expected.border);
    await expect(master.locator('.tpl-grid .ip-tpl')).toHaveCount(48);
    await page.screenshot({path:info.outputPath(`ui-proof-refinement-${theme}-templates.png`)});
    await master.getByRole('button',{name:'關閉',exact:true}).click();
    await expect(master).toBeHidden();
    await page.getByRole('button',{name:'版本快照',exact:true}).click();
    const versions = page.getByRole('dialog',{name:'書稿快照'});
    await expect(versions.locator('.dialog-head')).toBeVisible();
    await page.screenshot({path:info.outputPath(`ui-proof-refinement-${theme}-versions.png`)});
    await versions.getByRole('button',{name:'關閉書稿快照'}).click();
    await expect(versions).toBeHidden();
  });
}
