import { expect, test } from '@playwright/test';
import { PDFDocument } from 'pdf-lib';
import { newBook } from './helpers';

/**
 * 自動書脊排版引擎：41 款母版 × 多種厚度與內容都在安全區內、沒有「文字過長」；
 * 畫布與列印（PDF）用同一份計算結果。
 */

async function settled(page: import('@playwright/test').Page) {
  await page.evaluate(() => document.fonts.ready);
  await page.waitForFunction(() => ![...document.querySelectorAll<HTMLElement>('[data-lab-cell]')].some((e) => e.dataset.safety === 'pending'), null, { timeout: 90_000 });
}

test('書脊實驗室：41 款母版 × 6–50 mm × 標準／長書名／英文書／多分冊，全部在安全區內', async ({ page }) => {
  test.setTimeout(300_000);
  for (const kase of ['std', 'long', 'en', 'vols', 'full']) {
    await page.goto(`/cover-masters/#/spines?case=${kase}&sp=6,12,28,50&z=0.3`);
    await expect(page.locator('[data-lab-cell]')).toHaveCount(41 * 4);
    await settled(page);
    const bad = await page.$$eval('[data-lab-cell]', (els) => els.filter((e) => (e as HTMLElement).dataset.safety !== 'ok').map((e) => `${e.closest<HTMLElement>('[data-lab-master]')!.dataset.labMaster} ${(e as HTMLElement).dataset.s}mm ${(e as HTMLElement).dataset.safety}`));
    expect(bad, kase).toEqual([]);
    // 每一格都有引擎的版式標記，沒有「文字過長」
    await expect(page.locator('.lab [data-spine-mode]')).toHaveCount(41 * 4);
    await expect(page.locator('.lab [data-panel="spine"] [data-over]')).toHaveCount(0);
    if (kase !== 'en') {
      const split = await page.$$eval('.lab [data-el="spine.spineTitle"] .cm-fit-in', (els) => els.filter((e) => e.textContent?.includes('\n') || getComputedStyle(e).whiteSpace !== 'nowrap').map((e) => e.closest<HTMLElement>('[data-lab-master]')?.dataset.labMaster));
      expect(split, `${kase} 預設書名必須單列`).toEqual([]);
    }
  }
  // 英文書在 12 mm 旋轉排、50 mm 厚書脊橫排
  await page.goto('/cover-masters/#/spines/pcm-a-sujian?case=en&sp=12,50');
  await expect(page.locator('[data-lab-cell][data-s="12"] [data-spine-mode]')).toHaveAttribute('data-spine-mode', 'rotated');
  await expect(page.locator('[data-lab-cell][data-s="50"] [data-spine-mode]')).toHaveAttribute('data-spine-mode', 'horizontal');
});

test('書名隨書脊寬度放大：文衡與版式母版同一套比例', async ({ page }) => {
  await page.goto('/cover-masters/#/spines/pcm-wenheng,pcm-a-sujian?case=std&sp=10,20,40');
  await settled(page);
  for (const id of ['pcm-wenheng', 'pcm-a-sujian']) {
    const sizes = await page.$$eval(`[data-lab-master="${id}"] [data-el="spine.spineTitle"] .cm-fit-in`, (els) => els.map((e) => parseFloat(getComputedStyle(e).fontSize)));
    expect(sizes, id).toHaveLength(3);
    expect(sizes[2]!, id).toBeGreaterThan(sizes[0]!);
  }
  // 短書名：舊版 20 mm 書脊書名約 14 pt（18.7 px），引擎依寬度計算
  const short = await page.$$eval('[data-lab-master="pcm-a-sujian"] [data-el="spine.spineTitle"] .cm-fit-in', (els) => els.map((e) => parseFloat(getComputedStyle(e).fontSize)));
  expect(short[1]!).toBeGreaterThan(short[0]!);
  expect(short[1]!).toBeGreaterThan(30);
});

test('編輯器畫布與列印 PDF 的書脊是同一份排版結果', async ({ page }) => {
  test.setTimeout(180_000);
  const id = await newBook(page);
  await page.goto(`/#/p/${id}/cover/spine`);
  const spine = '[data-panel="spine"] [data-el="spine.spineTitle"] .cm-fit-in';
  const canvas = page.locator(`#canvas-jacket ${spine}`).first();
  await expect(canvas).toBeVisible({ timeout: 30_000 });
  await page.evaluate(() => document.fonts.ready);
  const fullTitle = (await canvas.textContent())!;
  expect(fullTitle).not.toContain('\n');
  await page.getByLabel('書脊書名排版').selectOption('custom');
  const split = page.getByLabel('自訂分列位置');
  const prefix = (await split.locator('option').nth(4).getAttribute('value'))!;
  await split.selectOption(prefix);
  await expect(canvas).toHaveText(prefix + '\n' + fullTitle.slice(prefix.length));
  const read = (root: string) => page.$eval(`${root} [data-panel="spine"]`, (p) => {
    const t = p.querySelector<HTMLElement>('[data-el="spine.spineTitle"] .cm-fit-in')!;
    return { mode: p.querySelector<HTMLElement>('[data-spine-mode]')!.dataset.spineMode, size: t.style.fontSize, track: t.style.letterSpacing, text: t.textContent };
  });
  const onCanvas = await read('#canvas-jacket');
  expect(onCanvas.mode).toBe('vertical');
  expect(onCanvas.text).toBe(prefix + '\n' + fullTitle.slice(prefix.length));

  await page.getByRole('button', { name: '輸出', exact: true }).click();
  await page.getByRole('radio', { name: /電子版/ }).click();
  await page.evaluate(() => { window.print = () => { document.body.dataset.coverPrint = 'ready'; }; });
  await page.getByRole('button', { name: '列印為 PDF', exact: true }).click();
  await expect(page.locator('body')).toHaveAttribute('data-cover-print', 'ready', { timeout: 120_000 });
  expect(await read('#print-root')).toEqual(onCanvas);
  const raw = await page.pdf({ printBackground: true, preferCSSPageSize: true });
  await page.evaluate(() => window.dispatchEvent(new Event('afterprint')));
  const doc = await PDFDocument.load(raw);
  expect(doc.getPageCount()).toBeGreaterThanOrEqual(1);
});

test('書脊多列作者按右至左排列，頂端對齊且不重新斷列', async ({ page }) => {
  await page.goto('/cover-masters/#/spines/pcm-wenheng,pcm-a-sujian?case=full&sp=40,50');
  await settled(page);
  const credits = await page.$$eval('.lab .cm-s-author.cm-v .cm-fit-in', (els) => els.map(e => {
    const rows = [...e.querySelectorAll<HTMLElement>('[data-author-row]')];
    const rects = rows.map(r => r.getBoundingClientRect());
    return {
      count: rows.length,
      ordered: rects.every((r,i) => i === 0 || r.right < rects[i-1]!.right),
      aligned: rects.every(r => Math.abs(r.top - rects[0]!.top) < 2),
      mode: getComputedStyle(e).writingMode,
      space: getComputedStyle(e).whiteSpace,
    };
  }));
  expect(credits.length).toBeGreaterThan(0);
  expect(credits.some(c => c.count > 1)).toBe(true);
  for (const c of credits) {
    expect(c.mode).toBe('vertical-rl');
    expect(c.space).toBe(c.count > 1 ? 'pre' : 'nowrap');
    expect(c.ordered).toBe(true);
    expect(c.aligned).toBe(true);
  }
});
