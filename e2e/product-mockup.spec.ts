import { expect, test, type Page } from '@playwright/test';
import { mkdirSync, readFileSync } from 'node:fs';
import { confirmIsbns, newBook } from './helpers';

/**
 * 成品樣張（立體書本示意）實際瀏覽器回歸：
 * 套用母版推薦工藝後切到「成品樣張」，三種場景、四種紙張、三種背景都要畫得出來（畫布不是空白），
 * 並從「輸出 › 預覽圖片」下載成品樣張 JPG，檢查尺寸。
 * 截圖放在 test-results/finish-evidence/mockup/，CI 會一起上傳。
 */

const DIR = 'test-results/finish-evidence/mockup';

/** 畫布像素的亮度標準差：空白或單色背景接近 0。 */
const variance = (page: Page) => page.locator('canvas.mockup-canvas').evaluate((c) => {
  const cv = c as HTMLCanvasElement;
  const ctx = cv.getContext('2d')!;
  const { data } = ctx.getImageData(0, 0, cv.width, cv.height);
  let n = 0, s = 0, s2 = 0;
  for (let i = 0; i < data.length; i += 4 * 37) {
    const y = 0.299 * (data[i] ?? 0) + 0.587 * (data[i + 1] ?? 0) + 0.114 * (data[i + 2] ?? 0);
    s += y; s2 += y * y; n++;
  }
  const m = s / n;
  return Math.sqrt(Math.max(0, s2 / n - m * m));
});

async function ready(page: Page) {
  const view = page.locator('.mockup-view');
  await expect(view).toHaveAttribute('data-state', 'ready', { timeout: 60_000 });
  await expect(page.locator('canvas.mockup-canvas')).toBeVisible();
}

/** 從 JPEG 的 SOF 區段讀出寬高。 */
function jpegSize(buf: Buffer): { w: number; h: number } {
  let i = 2;
  while (i < buf.length) {
    if (buf[i] !== 0xff) { i++; continue; }
    const marker = buf[i + 1] ?? 0;
    const len = buf.readUInt16BE(i + 2);
    if (marker >= 0xc0 && marker <= 0xc3) return { h: buf.readUInt16BE(i + 5), w: buf.readUInt16BE(i + 7) };
    i += 2 + len;
  }
  throw new Error('not a JPEG');
}

test('成品樣張：立體書本示意的場景、紙張、背景與圖片輸出', async ({ page }) => {
  test.setTimeout(240_000);
  mkdirSync(DIR, { recursive: true });
  const id = await newBook(page);
  await confirmIsbns(page, id);
  await page.goto(`/#/p/${id}/cover/style`);
  await expect(page.locator('#canvas-jacket [data-panel="front"]').first()).toBeVisible();

  // 專業編輯選取封面上的一個元素：之後在成品樣張的選單用方向鍵，不可移動它
  await page.getByRole('group', { name: '專業編輯' }).getByRole('checkbox', { name: /在畫布上點選、拖曳個別文字/ }).check();
  const title = page.locator('#canvas-jacket [data-el^="front."]').first();
  await title.click();
  await expect(page.locator('.pro-inspector')).toBeVisible();
  const titleStyle = await title.getAttribute('style');

  const view = page.getByRole('radiogroup', { name: '工藝預覽' });
  // 沒有工藝也能看成品樣張（紙張與覆膜質感）
  await expect(view.getByRole('radio', { name: '成品樣張' })).toBeEnabled();

  // 套用母版推薦工藝（燙金＋擊凸），成品樣張要帶出工藝效果
  const finish = page.getByRole('group', { name: '特殊工藝' });
  await finish.getByRole('radio', { name: '母版推薦工藝' }).click();
  await expect(finish.getByRole('button', { name: /^套用推薦方案/ })).toBeEnabled({ timeout: 15_000 });
  await finish.getByRole('button', { name: /^套用推薦方案/ }).click();

  await view.getByRole('radio', { name: '成品樣張' }).click();
  await expect(view.getByRole('radio', { name: '成品樣張' })).toHaveAttribute('aria-checked', 'true');
  await ready(page);
  await expect(page.locator('.mockup-view')).toContainText('非印刷打樣');

  const scenes = page.getByRole('radiogroup', { name: '成品樣張場景' });
  for (const name of ['立放', '疊放', '正面']) {
    await scenes.getByRole('radio', { name }).click();
    await ready(page);
    const v = await variance(page);
    expect(v, `${name} 不應是空白畫布`).toBeGreaterThan(8);
    await page.locator('.mockup-stage').screenshot({ path: `${DIR}/scene-${name}.png` });
    console.log(`[mockup-evidence] scene=${name} variance=${v.toFixed(1)}`);
  }

  await scenes.getByRole('radio', { name: '立放' }).click();
  const paper = page.getByRole('combobox', { name: '成品樣張紙張' });
  const papers = await paper.locator('option').evaluateAll((os) => os.map((o) => (o as HTMLOptionElement).value));
  expect(papers.length).toBe(4);
  for (const p of papers) {
    await paper.selectOption(p);
    await ready(page);
    expect(await variance(page), p).toBeGreaterThan(8);
    await page.locator('.mockup-stage').screenshot({ path: `${DIR}/paper-${p}.png` });
  }

  const backdrop = page.getByRole('combobox', { name: '成品樣張背景' });
  for (const b of await backdrop.locator('option').evaluateAll((os) => os.map((o) => (o as HTMLOptionElement).value))) {
    await backdrop.selectOption(b);
    await ready(page);
    await page.locator('.mockup-stage').screenshot({ path: `${DIR}/backdrop-${b}.png` });
  }

  // 選單用方向鍵換紙張：只換紙張，不動封面元素
  await paper.selectOption(papers[0]!);
  await ready(page);
  await paper.focus();
  await page.keyboard.press('ArrowDown');
  await page.keyboard.press('ArrowRight');

  // 切回設計原稿：畫布回到平面封面，主書名位置沒有被方向鍵改動
  await view.getByRole('radio', { name: '設計原稿' }).click();
  await expect(page.locator('.mockup-view')).toHaveCount(0);
  await expect(page.locator('#canvas-jacket [data-panel="front"]').first()).toBeVisible();
  expect(await title.getAttribute('style')).toBe(titleStyle);

  // 輸出 › 預覽圖片 › 成品樣張（立放為正方形）
  await page.getByRole('button', { name: '輸出', exact: true }).click();
  const dialog = page.getByRole('dialog', { name: '輸出' });
  await dialog.getByText('其他檔案：預覽圖片、印製規格單、專案檔').click();
  const row = dialog.locator('.image-targets li', { hasText: '成品樣張' });
  await expect(row).toBeVisible();
  const [dl] = await Promise.all([
    page.waitForEvent('download', { timeout: 120_000 }),
    row.getByRole('button', { name: /1600 px/ }).click(),
  ]);
  expect(dl.suggestedFilename()).toMatch(/_成品樣張_立放_1600px\.jpg$/);
  const path = `${DIR}/${dl.suggestedFilename()}`;
  await dl.saveAs(path);
  const size = jpegSize(readFileSync(path));
  expect(size).toEqual({ w: 1600, h: 1600 });
});
