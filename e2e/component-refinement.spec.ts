import { expect, test } from '@playwright/test';
import { newBook } from './helpers';

for (const theme of ['light','dark'] as const) {
  test(`UI 2.1 控件、狀態與對話框統一：${theme}`, async ({ page }, info) => {
    await page.emulateMedia({ colorScheme: theme });
    const id = await newBook(page);
    await page.goto(`/#/p/${id}/cover/style`);
    // The cover artwork uses the same class name as the master gallery.
    // The cover must retain its spread layout, not become a card grid.
    const gridCover = page.locator('.gallery-item .psg-jacket[data-template="classic"]').first();
    await expect(gridCover).toHaveCSS('display', 'flex');
    const color = page.locator('.swatch').first();
    await expect(color).toBeVisible();
    const control=color.locator('xpath=..');
    await expect(control).toHaveClass(/ui-color-control/);
    const radius=await control.evaluate(el=>getComputedStyle(el).getPropertyValue('--ui-control-radius').trim());
    expect(parseFloat(radius)).toBeGreaterThan(0);
    await expect(control).toHaveCSS('border-radius',radius);
    await expect(color).toHaveCSS('border-top-left-radius',radius);
    await expect(color).toHaveCSS('border-top-right-radius','0px');
    const hex=control.locator('.hex-input');
    await expect(hex).toBeEditable();
    await expect(hex).toHaveCSS('border-top-right-radius',radius);
    await expect(hex).toHaveCSS('border-top-left-radius','0px');
    await page.getByRole('button', { name: /瀏覽全部 \d+ 款母版/ }).click();
    const coverDialog = page.getByRole('dialog', { name: '封面母版' });
    const selected = coverDialog.locator('.gallery-item[aria-checked="true"]').first();
    await expect(selected).toBeVisible();
    const expected = await selected.evaluate(el => {
      const s = getComputedStyle(el);
      return { color: s.color, background: s.backgroundColor, border: s.borderTopColor };
    });
    await expect(selected).toHaveCSS('border-radius','10px');
    await coverDialog.getByRole('button', { name: '關閉' }).click();
    await page.screenshot({path:info.outputPath(`ui-proof-refinement-${theme}-style.png`)});
    await page.getByRole('button',{name:'快速命令',exact:true}).click();
    const command = page.getByRole('dialog',{name:'快速命令'});
    await expect(command.locator('.dialog-head')).toBeVisible();
    await command.getByRole('button',{name:'關閉快速命令'}).click();
    await expect(command).toBeHidden();
    await page.goto(`/#/p/${id}/layout/design`);
    // 正文模板不再用對話框：總覽列 6 款常用，「十國版式全部 10 款」依系列列出全部
    await page.getByRole('button', { name: /十國版式全部/ }).click();
    await expect(page.locator('.ip-gallery .ip-tpl')).toHaveCount(10);
    // 選中的正文模板與封面母版用同一套選取樣式
    await expect(page.locator('.ip-gallery .ip-tpl[aria-checked="true"]').first()).toHaveCSS('border-top-color', expected.border);
    await page.screenshot({path:info.outputPath(`ui-proof-refinement-${theme}-templates.png`)});
    await page.getByRole('button',{name:'版本與校次',exact:true}).click();
    const versions = page.getByRole('dialog',{name:'版本與校次'});
    await expect(versions.locator('.dialog-head')).toBeVisible();
    await page.screenshot({path:info.outputPath(`ui-proof-refinement-${theme}-versions.png`)});
    await versions.getByRole('button',{name:'關閉版本與校次'}).click();
    await expect(versions).toBeHidden();
  });
}
