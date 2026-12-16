import { expect, test, type Page } from '@playwright/test';
import { newBook } from './helpers';

/** 整個展開面截一張 JPEG 寫進 CI 日誌（artifact 下載不到時也能在 PR 裡附圖）。 */
async function logShot(page: Page, name: string) {
  const shot = await page.locator('#canvas-jacket .cm-flat').first().screenshot({ type: 'jpeg', quality: 70, animations: 'disabled' });
  console.log(`[deco-shot] ${name} ${shot.toString('base64')}`);
}

/**
 * H 古典書衣、I 全景經典學術的裝飾在專業編輯裡可以隱藏、移動與調透明度（原本只有 J 典藏特裝有作用）。
 */
for (const [master, zh, key, label] of [
  ['pcm-h-shanju', '山居', 'deco:landscape', '裝飾・山水'],
  ['pcm-i-cangcui', '蒼翠', 'deco:print', '裝飾・版畫山'],
] as const) {
  test(`裝飾可在專業編輯調整：${zh}`, async ({ page }) => {
    test.setTimeout(120_000);
    await page.emulateMedia({ reducedMotion: 'reduce' });
    const id = await newBook(page);
    await page.goto(`/#/p/${id}/cover/style`);
    await page.getByRole('button', { name: /瀏覽全部 \d+ 款母版/ }).click();
    await page.getByRole('dialog', { name: '封面母版' }).locator(`.gallery-item[data-template="${master}"]`).click();
    await page.keyboard.press('Escape');
    await expect(page.locator(`#canvas-jacket .cm-flat[data-master="${master}"]`)).toBeVisible();

    const deco = page.locator(`#canvas-jacket [data-el="${key}"]`).first();
    await expect(deco).toBeVisible();
    await logShot(page, `${master}-1-original`);

    const pro = page.getByRole('group', { name: '專業編輯' });
    await pro.getByRole('button', { name: `隱藏${label}`, exact: true }).click();
    await expect(deco).toHaveAttribute('data-hidden', '');
    await expect(deco).toBeHidden();
    await logShot(page, `${master}-2-hidden`);
    await pro.getByRole('button', { name: `顯示${label}`, exact: true }).click();
    await expect(deco).not.toHaveAttribute('data-hidden', '');

    await pro.getByRole('list', { name: '圖層' }).getByRole('button', { name: label, exact: true }).click();
    const panel = page.getByLabel(`調整${label}`);
    await panel.getByLabel('不透明度').fill('30');
    await panel.getByLabel('不透明度').press('Tab');
    await panel.getByLabel('垂直位移').fill('-20');
    await panel.getByLabel('垂直位移').press('Tab');
    await expect(deco).toHaveAttribute('style', /opacity:\s*0\.3/);
    await expect(deco).toHaveAttribute('style', /translate:\s*0mm -20mm/);
    await logShot(page, `${master}-3-moved-faded`);
  });
}

/** 自訂母版要連裝飾的調整一起存：原本只存面板裡的文字元素，裝飾（deco:）與圖像（art.）的隱藏、位移、透明度套用到別本書時就不見了。 */
test('自訂母版：裝飾的調整另存後可套用回來', async ({ page }) => {
  test.setTimeout(120_000);
  const id = await newBook(page);
  await page.goto(`/#/p/${id}/cover/style`);
  await page.getByRole('button', { name: /瀏覽全部 \d+ 款母版/ }).click();
  await page.getByRole('dialog', { name: '封面母版' }).locator('.gallery-item[data-template="pcm-h-shanju"]').click();
  await page.keyboard.press('Escape');
  await expect(page.locator('#canvas-jacket .cm-flat[data-master="pcm-h-shanju"]')).toBeVisible();

  const pro = page.getByRole('group', { name: '專業編輯' });
  const deco = page.locator('#canvas-jacket [data-el="deco:landscape"]').first();
  await pro.getByRole('button', { name: '隱藏裝飾・山水', exact: true }).click();
  await expect(deco).toHaveAttribute('data-hidden', '');

  await page.getByLabel('自訂母版名稱').fill('我的山居');
  await page.getByRole('button', { name: '另存自訂母版' }).click();
  await expect(page.getByText('已存成「我的山居」。')).toBeVisible();
  await expect(page.locator('.pro-custom li', { hasText: '我的山居' })).toContainText('1 項調整');

  await page.getByRole('button', { name: /還原全部 \d+ 項調整/ }).click();
  await expect(deco).not.toHaveAttribute('data-hidden', '');
  await page.locator('.pro-custom li', { hasText: '我的山居' }).getByRole('button', { name: '套用' }).click();
  await expect(deco).toHaveAttribute('data-hidden', '');
});
