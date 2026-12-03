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
    await expect(color).toHaveCSS('border-radius','5px');
    await page.getByRole('button', { name: /瀏覽全部 \d+ 款母版/ }).click();
    const coverDialog = page.getByRole('dialog', { name: '封面母版' });
    const selected = coverDialog.locator('.gallery-item[aria-checked="true"]').first();
    await expect(selected).toBeVisible();
    const expected = await selected.evaluate(el => {
      const s = getComputedStyle(el);
      return { color: s.color, background: s.backgroundColor, border: s.borderTopColor };
    });
    await expect(selected).toHaveCSS('border-radius','5px');
    await coverDialog.getByRole('button', { name: '關閉' }).click();
    await page.screenshot({path:info.outputPath(`ui-proof-refinement-${theme}-style.png`)});
    await page.getByRole('button',{name:'快速命令',exact:true}).click();
    const command = page.getByRole('dialog',{name:'快速命令'});
    await expect(command.locator('.dialog-head')).toBeVisible();
    await command.getByRole('button',{name:'關閉快速命令'}).click();
    await expect(command).toBeHidden();
    await page.goto(`/#/p/${id}/layout/design`);
    await page.getByRole('button',{name:/瀏覽全部 10 款母版/}).click();
    const master = page.getByRole('dialog',{name:'PSG 編輯母版'});
    await expect(master.locator('.dialog-head')).toBeVisible();
    const chip = master.locator('.chip[aria-pressed="true"]').first();
    await expect(chip).toHaveCSS('background-color',expected.background);
    await expect(chip).toHaveCSS('color',expected.color);
    await expect(chip).toHaveCSS('border-top-color',expected.border);
    await expect(master.locator('.tpl-grid .ip-tpl')).toHaveCount(10);
    await page.screenshot({path:info.outputPath(`ui-proof-refinement-${theme}-templates.png`)});
    const cards = master.locator('.tpl-cell');
    const favorite = cards.first().locator('.tpl-fav');
    await favorite.click();
    await expect(favorite).toHaveAttribute('aria-pressed', 'true');
    await master.getByRole('button', {name: /^收藏\s*1$/}).click();
    await expect(cards).toHaveCount(1);
    await master.getByRole('button', {name: /^全部\s*10$/}).click();
    await expect(cards).toHaveCount(10);
    const compare = cards.locator('input[type="checkbox"]');
    for (let i = 0; i < 3; i++) await compare.nth(i).check();
    await expect(compare.nth(3)).toBeDisabled();
    const comparison = master.locator('.tpl-compare-view');
    await expect(comparison).toBeVisible();
    await comparison.scrollIntoViewIfNeeded();
    await page.screenshot({path:info.outputPath(`ui-proof-refinement-${theme}-compare.png`)});
    await master.getByRole('button', {name:'清除比較'}).click();
    await expect(comparison).toHaveCount(0);
    await master.getByRole('searchbox', {name:'搜尋模板'}).fill('zz-no-matching-master-zz');
    await expect(master.getByText('沒有符合條件的模板。')).toBeVisible();
    await page.screenshot({path:info.outputPath(`ui-proof-refinement-${theme}-empty.png`)});
    await master.getByRole('button', {name:'清除篩選'}).click();
    await expect(cards).toHaveCount(10);
    await page.keyboard.press('Escape');
    await expect(master).toBeHidden();
    await page.getByRole('button',{name:'版本快照',exact:true}).click();
    const versions = page.getByRole('dialog',{name:'書稿快照'});
    await expect(versions.locator('.dialog-head')).toBeVisible();
    await page.screenshot({path:info.outputPath(`ui-proof-refinement-${theme}-versions.png`)});
    await versions.getByRole('button',{name:'關閉書稿快照'}).click();
    await expect(versions).toBeHidden();
  });
}
