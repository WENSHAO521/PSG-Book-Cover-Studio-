import { expect, test } from '@playwright/test';
import { newBook } from './helpers';

/**
 * A–E 版式母版逐款驗收（正式編輯器）：同一本書依序換成 19 款母版，每款都檢查
 * 物理尺寸不變、書稿資料不變、元素可選取、方向鍵微調、復原與重做，最後確認調整已保存。
 */
test('A–I 50 款母版：換母版尺寸與書稿不變，元素可選取、調整、復原、重做並保存', async ({ page }) => {
  test.setTimeout(600_000);
  const id = await newBook(page);
  await page.goto(`/#/p/${id}/cover/style`);
  const open = async () => {
    await page.getByRole('button', { name: /瀏覽全部 51 款母版/ }).click();
    return page.getByRole('dialog', { name: '封面母版' });
  };
  const dlg = await open();
  const ids = await dlg.locator('.gallery-item[data-template^="pcm-"]').evaluateAll((els) => els.map((e) => (e as HTMLElement).dataset.template!));
  expect(ids).toHaveLength(50);
  await page.keyboard.press('Escape');

  const cover = page.locator('#canvas-jacket [data-cover]').first();
  const size = async () => cover.evaluate((e) => [(e as HTMLElement).style.width, (e as HTMLElement).style.height]);
  const sig = async () => page.locator('#canvas-jacket').evaluate((root) =>
    ['front.title1', 'front.title2', 'back.isbn', 'back.price'].map((k) => root.querySelector(`[data-el="${k}"]`)?.textContent?.replace(/\s+/g, '') ?? ''));

  let base: string[] | null = null;
  let baseSig: string[] | null = null;
  let proOn = false;
  for (const mid of ids) {
    await (await open()).locator(`.gallery-item[data-template="${mid}"]`).click();
    await page.keyboard.press('Escape');
    await expect(page.locator(`#canvas-jacket .cm-flat[data-master="${mid}"]`)).toBeVisible();

    // 物理尺寸與書稿資料不因換母版改變
    const s = await size();
    base ??= s;
    expect(s, mid).toEqual(base);
    const g = await sig();
    baseSig ??= g;
    expect(g, mid).toEqual(baseSig);
    expect(g.every(Boolean), mid).toBe(true);

    if (!proOn) {
      await page.getByRole('group', { name: '專業編輯' }).getByRole('checkbox', { name: /在畫布上點選、拖曳個別文字/ }).check();
      proOn = true;
    }
    // 在畫布上點選主書名第一行，方向鍵微調，再復原、重做
    const t1 = page.locator('#canvas-jacket [data-el="front.title1"]').first();
    await t1.scrollIntoViewIfNeeded();
    // 書名造型（F 系列）一字一格：點該段的第一個字
    const hit = (await t1.locator('.cm-l-gch').count()) ? t1.locator('.cm-l-gch').first() : t1;
    // 點在主書名自己露出的地方（窄畫布時連接字等可能疊在書名框的角上）
    const pt = await hit.evaluate((el) => {
      const r = el.getBoundingClientRect();
      for (const fy of [0.5, 0.25, 0.75, 0.1, 0.9]) for (const fx of [0.5, 0.25, 0.75]) {
        const x = r.x + r.width * fx, y = r.y + r.height * fy;
        if (el.contains(document.elementFromPoint(x, y))) return { x, y };
      }
      return { x: r.x + Math.min(6, r.width / 2), y: r.y + Math.min(6, r.height / 2) };
    });
    await page.mouse.click(pt.x, pt.y);
    await expect(page.locator('.pro-inspector'), mid).toHaveAttribute('aria-label', /^調整封面・/);
    await page.locator('.canvas-viewport').focus();
    await page.keyboard.press('Shift+ArrowRight');
    await expect(t1, mid).toHaveAttribute('style', /translate:\s*5mm/);
    await page.keyboard.press('Control+z');
    await expect(t1, mid).not.toHaveAttribute('style', /translate/);
    await page.keyboard.press('Control+Shift+z');
    await expect(t1, mid).toHaveAttribute('style', /translate:\s*5mm/);
    await page.keyboard.press('Escape');
  }

  // 每款的調整依母版分開保存：重新整理後最後一款仍保有位移
  await page.waitForTimeout(800);
  await expect(page.locator('.save-state')).toHaveText('已儲存', { timeout: 15_000 });
  await page.reload();
  await expect(page.locator(`#canvas-jacket .cm-flat[data-master="${ids.at(-1)}"]`)).toBeVisible({ timeout: 15_000 });
  await expect(page.locator('#canvas-jacket [data-el="front.title1"]').first()).toHaveAttribute('style', /translate:\s*5mm/);
});

test('專業編輯：在畫布上直接點選館藏圖像，整層圖層只給位置與透明度', async ({ page }) => {
  test.setTimeout(120_000);
  const id = await newBook(page);
  await page.goto(`/#/p/${id}/cover/style`);
  await page.getByRole('button', { name: /瀏覽全部 51 款母版/ }).click();
  await page.getByRole('dialog', { name: '封面母版' }).locator('.gallery-item[data-template="pcm-d-qiwu"]').click();
  await page.keyboard.press('Escape');
  await page.getByRole('group', { name: '專業編輯' }).getByRole('checkbox', { name: /在畫布上點選、拖曳個別文字/ }).check();
  const img = page.locator('#canvas-jacket [data-el="art.main"]').first();
  await img.evaluate((g) => g.querySelector('image')?.scrollIntoView({ block: 'center', inline: 'center' }));
  // 找一個沒被文字蓋住、命中圖像的點
  const pt = await img.evaluate((g) => {
    const r = g.getBoundingClientRect();
    for (let fy = 0.2; fy < 0.95; fy += 0.1) for (let fx = 0.2; fx < 0.95; fx += 0.1) {
      const x = r.left + r.width * fx, y = r.top + r.height * fy;
      if (document.elementFromPoint(x, y)?.closest('[data-el]') === g) return { x, y };
    }
    return null;
  });
  expect(pt).not.toBeNull();
  await page.mouse.click(pt!.x, pt!.y);
  await expect(page.locator('.pro-inspector')).toHaveAttribute('aria-label', /主圖/);
  await expect(page.getByLabel('選擇替換圖片')).toBeVisible();
  // 從館藏圖庫換畫：畫布上的主圖換成選的作品，可還原
  const artSrc = () => img.evaluate((g) => g.querySelector('image')?.getAttribute('href') ?? getComputedStyle(g).backgroundImage);
  const before = await artSrc();
  const lib = page.getByRole('group', { name: /從館藏圖庫換畫/ });
  await lib.locator('.pro-library-item[aria-pressed="false"]').nth(3).click();
  await expect(lib.locator('.pro-library-item[aria-pressed="true"]')).toHaveCount(1);
  await expect.poll(artSrc).not.toBe(before);
  await page.getByRole('button', { name: '用母版圖片' }).click();
  await expect.poll(artSrc).toBe(before);
  // 整層圖層（裝飾層）從圖層清單選取：沒有替換與裁切
  await page.locator('.pro-layers').getByRole('button', { name: /^圖像・母版插畫|母版插畫/ }).first().click();
  await expect(page.locator('.pro-inspector')).toHaveAttribute('aria-label', /母版插畫/);
  await expect(page.getByLabel('選擇替換圖片')).toHaveCount(0);
});
