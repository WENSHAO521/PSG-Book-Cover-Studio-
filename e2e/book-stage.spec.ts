import { expect, test, type Page } from '@playwright/test';
import { mkdirSync, readFileSync } from 'node:fs';
import { confirmIsbns, newBook } from './helpers';

/**
 * 成品樣張 › 立體翻頁：實際瀏覽器回歸。
 * 旋轉與固定視角要改變畫面、掀開封面後看得到這本書排好的內頁、透明底圖片四角真的透明、影片能播放且尺寸正確。
 * 截圖放在 test-results/finish-evidence/stage/，CI 會一起上傳。
 */

const DIR = 'test-results/finish-evidence/stage';

/** TEMP：把縮圖寫進 CI 紀錄供目視（這個分支不合併）。 */
async function thumb(page: Page, file: string, width = 900) {
  const b64 = await page.evaluate(async ({ b, width }) => {
    const img = new Image(); img.src = `data:image/png;base64,${b}`; await img.decode();
    const w = Math.min(width, img.width), h = Math.round(img.height * w / img.width);
    const c = Object.assign(document.createElement('canvas'), { width: w, height: h }), x = c.getContext('2d')!;
    x.fillStyle = '#9ec9a8'; x.fillRect(0, 0, w, h); x.imageSmoothingQuality = 'high'; x.drawImage(img, 0, 0, w, h);
    return c.toDataURL('image/jpeg', 0.85).split(',')[1]!;
  }, { b: readFileSync(`${DIR}/${file}.png`).toString('base64'), width });
  for (let i = 0; i * 3000 < b64.length; i++) console.log(`PSGSHOT ${file} ${i} ${b64.slice(i * 3000, i * 3000 + 3000)}`);
}

const canvasOf = (page: Page) => page.locator('canvas.stage-canvas');

async function ready(page: Page) {
  await expect(page.locator('.mockup-view[data-mode="stage"]')).toHaveAttribute('data-state', 'ready', { timeout: 60_000 });
  await expect(canvasOf(page)).toBeVisible();
}

/** 等畫面靜止：連續兩次取樣相同。回傳縮小後的灰階樣本。 */
async function still(page: Page): Promise<number[]> {
  const sample = () => canvasOf(page).evaluate((el) => {
    const c = Object.assign(document.createElement('canvas'), { width: 48, height: 32 });
    const x = c.getContext('2d')!;
    x.drawImage(el as HTMLCanvasElement, 0, 0, 48, 32);
    const d = x.getImageData(0, 0, 48, 32).data;
    return Array.from({ length: 48 * 32 }, (_, i) => d[i * 4]!);
  });
  let last = await sample();
  await expect.poll(async () => {
    await page.waitForTimeout(400);
    const next = await sample();
    const same = next.every((v, i) => v === last[i]);
    last = next;
    return same;
  }, { timeout: 60_000 }).toBe(true);
  return last;
}
const diff = (a: number[], b: number[]) => a.reduce((n, v, i) => n + Math.abs(v - b[i]!), 0) / a.length;

test('立體翻頁：旋轉、固定視角、翻看內頁，輸出透明底圖片與影片', async ({ page }) => {
  test.setTimeout(900_000);
  mkdirSync(DIR, { recursive: true });
  const warnings: string[] = [];
  page.on('console', (m) => { if (m.type() === 'warning' && m.text().includes('立體翻頁')) warnings.push(m.text()); });
  const id = await newBook(page, true);
  await confirmIsbns(page, id);
  await page.goto(`/#/p/${id}/cover/style`);
  await expect(page.locator('#canvas-jacket [data-panel="front"]').first()).toBeVisible();
  await page.getByRole('radiogroup', { name: '工藝預覽' }).getByRole('radio', { name: '成品樣張' }).click();
  const scenes = page.getByRole('radiogroup', { name: '成品樣張場景' });
  await scenes.getByRole('radio', { name: '立體翻頁' }).click();
  await ready(page);
  const shot = async (name: string) => { await canvasOf(page).screenshot({ path: `${DIR}/${name}.png` }); await thumb(page, name, 1000); };

  // 整張畫布不必捲動就看得到
  const fit = await page.evaluate(() => {
    const c = document.querySelector('canvas.stage-canvas')!.getBoundingClientRect(), v = document.querySelector('.canvas-viewport')!.getBoundingClientRect();
    return { top: c.top - v.top, bottom: v.bottom - c.bottom };
  });
  expect(fit.top).toBeGreaterThanOrEqual(0);
  expect(fit.bottom).toBeGreaterThanOrEqual(0);

  // 固定視角：每個角度的畫面都不一樣
  const oblique = await still(page);
  await shot('view-oblique');
  await page.screenshot({ path: `${DIR}/page-oblique.png` }); await thumb(page, 'page-oblique', 1300);
  const views = page.getByRole('group', { name: '固定視角' });
  const seen = [oblique];
  for (const [name, file] of [['正面', 'front'], ['書脊', 'spine'], ['封底', 'back'], ['俯視', 'top']] as const) {
    await views.getByRole('button', { name }).click();
    const now = await still(page);
    for (const s of seen) expect(diff(now, s), name).toBeGreaterThan(1.5);
    seen.push(now);
    await shot(`view-${file}`);
  }

  // 拖曳旋轉
  await views.getByRole('button', { name: '斜側' }).click();
  const before = await still(page);
  const box = (await canvasOf(page).boundingBox())!;
  const mid = { x: box.x + box.width / 2, y: box.y + box.height * 0.45 };
  await page.mouse.move(mid.x, mid.y);
  await page.mouse.down();
  await page.mouse.move(mid.x + 160, mid.y + 20, { steps: 8 });
  await page.mouse.up();
  expect(diff(await still(page), before)).toBeGreaterThan(1.5);
  await expect(canvasOf(page)).toHaveAttribute('data-spread', 'closed');

  // 點封面掀開，再翻到內頁
  await views.getByRole('button', { name: '正面' }).click();
  await still(page);
  await page.mouse.click(mid.x, mid.y);
  await expect(canvasOf(page)).toHaveAttribute('data-spread', '0');
  const nav = page.getByRole('group', { name: '翻頁' });
  await expect(nav.getByRole('textbox', { name: '跳到頁碼' })).toBeVisible({ timeout: 90_000 });
  await still(page);
  await shot('open-cover');
  await nav.getByRole('button', { name: '往後翻' }).click();
  await expect(canvasOf(page)).toHaveAttribute('data-spread', '1', { timeout: 30_000 });
  // 跳到正文第 2 頁：頁面影像畫好後，左頁要看得到這本書的正文（深色筆畫），不是空白紙
  await nav.getByRole('textbox', { name: '跳到頁碼' }).fill('2');
  await nav.getByRole('button', { name: '跳到' }).click();
  await expect(nav.getByRole('status')).toContainText('第 2 頁', { timeout: 60_000 });
  await expect(canvasOf(page)).toHaveAttribute('data-pages', 'ready', { timeout: 60_000 });
  const inside = await still(page);
  await shot('inside-pages');
  await page.screenshot({ path: `${DIR}/page-inside.png` }); await thumb(page, 'page-inside', 1300);
  console.log('PSGWARN', JSON.stringify(warnings)); expect(warnings).toEqual([]);
  const ink = await canvasOf(page).evaluate((el) => {
    // 只看左頁中間一塊，避開書溝與影子
    const c = el as HTMLCanvasElement, x = c.getContext('2d')!;
    const w = Math.round(c.width * 0.12), h = Math.round(c.height * 0.24);
    const d = x.getImageData(Math.round(c.width * 0.33), Math.round(c.height * 0.34), w, h).data;
    let dark = 0;
    for (let i = 0; i < d.length; i += 4) if (d[i]! < 170) dark++;
    return dark / (w * h);
  });
  expect(ink).toBeGreaterThan(0.02);

  // 鍵盤往回翻
  await canvasOf(page).focus();
  await page.keyboard.press('PageUp');
  await expect(nav.getByRole('status')).toContainText('第 1 頁', { timeout: 60_000 });
  await expect(canvasOf(page)).toHaveAttribute('data-pages', 'ready', { timeout: 60_000 });
  expect(diff(await still(page), inside)).toBeGreaterThan(0.2);
  await shot('inside-opening');
  await page.keyboard.press('PageDown');
  await expect(nav.getByRole('status')).toContainText('第 2 頁', { timeout: 60_000 });
  await still(page);

  // 透明底 PNG：尺寸正確、四角透明、中間有書
  await page.getByRole('button', { name: '輸出圖片或影片' }).click();
  const dialog = page.getByRole('dialog', { name: '輸出立體書' });
  await dialog.getByRole('radiogroup', { name: '長邊' }).getByRole('radio', { name: '1200 px' }).click();
  await dialog.getByRole('checkbox', { name: /右下角標示/ }).uncheck();
  await dialog.screenshot({ path: `${DIR}/dialog-image.png` }); await thumb(page, 'dialog-image', 1300);
  const [png] = await Promise.all([page.waitForEvent('download', { timeout: 120_000 }), dialog.getByRole('button', { name: '下載圖片' }).click()]);
  expect(png.suggestedFilename()).toMatch(/_立體書_透明底_1200x900\.png$/);
  await png.saveAs(`${DIR}/clear.png`); await thumb(page, 'clear', 1000);
  const alpha = await page.evaluate(async (b64) => {
    const img = new Image();
    img.src = `data:image/png;base64,${b64}`;
    await img.decode();
    const c = Object.assign(document.createElement('canvas'), { width: img.width, height: img.height });
    const x = c.getContext('2d')!;
    x.drawImage(img, 0, 0);
    // 左頁中間一塊的深色比例：匯出的書頁上要有正文
    const ink = (g: CanvasRenderingContext2D, w: number, h: number) => {
      const d = g.getImageData(Math.round(w * 0.25), Math.round(h * 0.35), Math.round(w * 0.2), Math.round(h * 0.25)).data;
      let dark = 0;
      for (let i = 0; i < d.length; i += 4) if (d[i]! < 170) dark++;
      return dark / (d.length / 4);
    };
    const at = (px: number, py: number) => x.getImageData(px, py, 1, 1).data[3]!;
    return { w: img.width, h: img.height, corners: [at(2, 2), at(img.width - 3, 2), at(2, img.height - 3), at(img.width - 3, img.height - 3)], middle: at(Math.round(img.width * 0.4), Math.round(img.height * 0.5)), ink: ink(x, img.width, img.height) > 0.02 };
  }, readFileSync(`${DIR}/clear.png`).toString('base64'));
  expect(alpha).toEqual({ w: 1200, h: 900, corners: [0, 0, 0, 0], middle: 255, ink: true });

  // 影片：能播放、尺寸與長度正確
  await dialog.getByRole('radiogroup', { name: '種類' }).getByRole('radio', { name: '影片' }).click();
  await dialog.getByRole('radiogroup', { name: '內容' }).getByRole('radio', { name: '旋轉一圈' }).click();
  await dialog.getByRole('radiogroup', { name: '影片比例' }).getByRole('radio', { name: '1:1' }).click();
  await dialog.getByRole('radiogroup', { name: '解析度' }).getByRole('radio', { name: '720p' }).click();
  const [mp4] = await Promise.all([page.waitForEvent('download', { timeout: 240_000 }), dialog.getByRole('button', { name: '製作影片' }).click()]);
  expect(mp4.suggestedFilename()).toMatch(/_立體書_旋轉一圈_720x720\.mp4$/);
  await mp4.saveAs(`${DIR}/turntable.mp4`);
  const video = await page.evaluate(async (b64) => {
    const v = document.createElement('video');
    v.muted = true;
    v.src = URL.createObjectURL(new Blob([Uint8Array.from(atob(b64), (c) => c.charCodeAt(0))], { type: 'video/mp4' }));
    await new Promise((ok, no) => { v.onloadeddata = ok; v.onerror = () => no(new Error(v.error?.message ?? 'video error')); });
    v.currentTime = 4;
    await new Promise((ok) => { v.onseeked = ok; });
    return { w: v.videoWidth, h: v.videoHeight, seconds: v.duration };
  }, readFileSync(`${DIR}/turntable.mp4`).toString('base64'));
  expect(video).toMatchObject({ w: 720, h: 720 });
  expect(video.seconds).toBeCloseTo(8, 1);
  await dialog.getByRole('radiogroup', { name: '內容' }).getByRole('radio', { name: '翻書展示' }).click();
  await dialog.getByRole('radiogroup', { name: '影片比例' }).getByRole('radio', { name: '16:9' }).click();
  await dialog.screenshot({ path: `${DIR}/dialog-video.png` }); await thumb(page, 'dialog-video', 1300);
  const t0 = Date.now();
  const [flip] = await Promise.all([page.waitForEvent('download', { timeout: 300_000 }), dialog.getByRole('button', { name: '製作影片' }).click()]);
  await flip.saveAs(`${DIR}/flip.mp4`);
  const mp = readFileSync(`${DIR}/flip.mp4`).toString('base64');
  console.log('PSGCLIP', flip.suggestedFilename(), mp.length, Date.now() - t0);
  for (let i = 0; i * 3000 < mp.length; i++) console.log(`PSGSHOT flipmp4 ${i} ${mp.slice(i * 3000, i * 3000 + 3000)}`);
  await dialog.getByRole('button', { name: '關閉' }).click();

  // 回到固定場景，照舊可用
  await scenes.getByRole('radio', { name: '立放' }).click();
  await expect(page.locator('.mockup-view[data-mode="photo"]')).toHaveAttribute('data-state', 'ready', { timeout: 60_000 });
});

test('設計檔與模板：下載 PSD 模板、匯入成封面、移除後改回書稿封面', async ({ page }) => {
  test.setTimeout(240_000);
  mkdirSync(DIR, { recursive: true });
  const id = await newBook(page);
  await page.goto(`/#/p/${id}/cover/style`);
  await expect(page.locator('#canvas-jacket [data-panel="front"]').first()).toBeVisible();
  await page.getByRole('radiogroup', { name: '工藝預覽' }).getByRole('radio', { name: '成品樣張' }).click();
  await page.getByRole('radiogroup', { name: '成品樣張場景' }).getByRole('radio', { name: '立體翻頁' }).click();
  await ready(page);
  await page.getByRole('group', { name: '固定視角' }).getByRole('button', { name: '正面' }).click();
  const own = await still(page);

  await page.getByRole('button', { name: '設計檔與模板' }).click();
  const dialog = page.getByRole('dialog', { name: '設計檔與模板' });
  await dialog.getByRole('radiogroup', { name: '模板解析度' }).getByRole('radio', { name: '150 ppi' }).click();
  const [psd] = await Promise.all([page.waitForEvent('download', { timeout: 60_000 }), dialog.getByRole('button', { name: '下載 PSD 模板' }).click()]);
  expect(psd.suggestedFilename()).toMatch(/_封面展開面模板_150ppi\.psd$/);
  const file = `${DIR}/template.psd`;
  await psd.saveAs(file);

  // 模板直接匯入：認得出是整張展開面、含出血，並提醒參考圖層還開著
  await dialog.locator('input[type="file"][aria-label="封面檔"]').setInputFiles(file);
  await expect(dialog.getByRole('img', { name: /匯入的封面檔/ })).toBeVisible({ timeout: 60_000 });
  await expect(dialog.getByRole('combobox', { name: '檔案內容' })).toHaveValue('spread');
  await expect(dialog.getByRole('checkbox', { name: /出血/ })).toBeChecked();
  await expect(dialog).toContainText('「參考」圖層群組還開著');
  await dialog.screenshot({ path: `${DIR}/dialog-art.png` }); await thumb(page, 'dialog-art', 1300);
  await dialog.getByRole('button', { name: '關閉' }).click();
  const imported = await still(page);
  expect(diff(imported, own)).toBeGreaterThan(1.5);
  await canvasOf(page).screenshot({ path: `${DIR}/imported.png` }); await thumb(page, 'imported', 1300);

  // 重新整理後仍在；移除後改回書稿封面
  await page.reload();
  await page.getByRole('radiogroup', { name: '工藝預覽' }).getByRole('radio', { name: '成品樣張' }).click();
  await page.getByRole('button', { name: '已匯入封面檔' }).click();
  await dialog.getByRole('button', { name: '移除，改回書稿封面' }).click();
  await expect(dialog.getByRole('img', { name: /匯入的封面檔/ })).toHaveCount(0);
  await dialog.getByRole('button', { name: '關閉' }).click();
  await expect(page.getByRole('button', { name: '設計檔與模板' })).toBeVisible();
});
