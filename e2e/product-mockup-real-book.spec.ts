import { expect, test, type Page } from '@playwright/test';
import { mkdirSync } from 'node:fs';

/**
 * 成品樣張實景回歸：以一本 170 × 240 mm、有前後勒口的繁體學術書（錯落版式）實際渲染三種場景，
 * 檢查整張樣張在 1440 × 900 的視窗裡不必捲動就完整可見，並截圖留存（CI 上傳為驗收證據）。
 * 書名、作者是測試用的書目資料，版式與尺寸比照實際出版的書。
 */

const DIR = 'test-results/finish-evidence/mockup-real';

async function ready(page: Page) {
  await expect(page.locator('.mockup-view')).toHaveAttribute('data-state', 'ready', { timeout: 60_000 });
  await expect(page.locator('canvas.mockup-canvas')).toBeVisible();
}

test('成品樣張實景：錯落版式的學術書，三種場景完整入鏡', async ({ page }) => {
  test.setTimeout(240_000);
  mkdirSync(DIR, { recursive: true });
  await page.goto('/#/');
  const id = await page.evaluate(async () => {
    const pu = '/src/core/project.ts', su = '/src/core/storage.ts';
    const { createProject, styleFor } = await import(pu) as typeof import('../src/core/project');
    const { saveProject } = await import(su) as typeof import('../src/core/storage');
    const p = createProject('sample', undefined, '中國官僚政治研究', 'tc');
    Object.assign(p.volumes[0]!.spec, { binding: 'flapped', trimWidth: 170, trimHeight: 240, spine: 16.6, frontFlap: 78, backFlap: 78, bleed: 3, autoSpine: false });
    p.style = { ...styleFor('pcm-f-cuoluo'), script: 'tc' };
    p.style.wm.show = false;
    p.content.titleLine1 = '中國官僚';
    p.content.titleConnector = '';
    p.content.titleLine2 = '政治研究';
    p.content.subtitle = '中國官僚政治之經濟的歷史的解析';
    p.content.spineTitle = '';
    p.content.contributors = p.content.contributors.slice(0, 2).map((c, i) => ({ ...c, name: i ? '宋成文' : '王亞南' }));
    await saveProject(p);
    return p.id;
  });
  await page.goto(`/#/p/${id}/cover/style`);
  await expect(page.locator('#canvas-jacket [data-panel="front"]').first()).toBeVisible();

  const view = page.getByRole('radiogroup', { name: '工藝預覽' });
  await view.getByRole('radio', { name: '成品樣張' }).click();
  await ready(page);

  const scenes = page.getByRole('radiogroup', { name: '成品樣張場景' });
  for (const name of ['立放', '疊放', '正面']) {
    await scenes.getByRole('radio', { name }).click();
    await ready(page);
    // 畫布完整落在畫布區的可見範圍內：不必捲動就看得到整本書
    const fit = await page.evaluate(() => {
      const c = document.querySelector('canvas.mockup-canvas')!.getBoundingClientRect();
      const v = document.querySelector('.canvas-viewport')!.getBoundingClientRect();
      return { top: c.top - v.top, bottom: v.bottom - c.bottom, left: c.left - v.left, right: v.right - c.right, w: c.width, h: c.height };
    });
    console.log(`[mockup-real] ${name} ${JSON.stringify(fit)}`);
    expect(fit.top, name).toBeGreaterThanOrEqual(0);
    expect(fit.bottom, name).toBeGreaterThanOrEqual(0);
    expect(fit.left, name).toBeGreaterThanOrEqual(0);
    expect(fit.right, name).toBeGreaterThanOrEqual(0);
    // 畫布撐滿可用的寬或高其中一邊：正面是直式，以高度為準（桌面約 409×327）
    expect(fit.w > 400 || fit.h > 350, `${name} ${fit.w}×${fit.h}`).toBe(true);
    await page.locator('canvas.mockup-canvas').screenshot({ path: `${DIR}/real-${name}.png` });
    await page.screenshot({ path: `${DIR}/page-${name}.png` });
  }

  // 深色背景、亮面覆膜各留一張
  await scenes.getByRole('radio', { name: '立放' }).click();
  await page.getByRole('combobox', { name: '成品樣張紙張' }).selectOption('gloss');
  await page.getByRole('combobox', { name: '成品樣張背景' }).selectOption('dark');
  await ready(page);
  await page.locator('canvas.mockup-canvas').screenshot({ path: `${DIR}/real-立放-亮面-深色.png` });
});
