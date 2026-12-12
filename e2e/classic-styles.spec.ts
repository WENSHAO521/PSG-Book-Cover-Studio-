import { expect, test, type Locator, type TestInfo } from '@playwright/test';
import { newBook } from './helpers';

/**
 * 2026-12-11 新加的書籍樣式：古籍版式（參數化版框）、杏林醫案正文、H 古典書衣 7 款封面；2026-12-12 加 I 全景經典學術 10 款封面。
 * 每項都截圖附在測試報告裡，方便核對版面。
 */

async function shot(info: TestInfo, name: string, el: Locator) {
  const body = await el.screenshot({ type: 'jpeg', quality: 70 });
  await info.attach(name, { body, contentType: 'image/jpeg' });
}

test('H 古典書衣：7 款封面在樣張庫裡排得下，山水、山月、紋樣都畫出來', async ({ page }, info) => {
  test.setTimeout(120_000);
  await page.setViewportSize({ width: 1500, height: 1100 });
  await page.goto('/cover-masters/');
  await page.getByRole('button', { name: 'H 古典書衣' }).click();
  await expect(page.locator('.card')).toHaveCount(7);
  await page.evaluate(() => document.fonts.ready);
  for (const key of ['deco:landscape', 'deco:goldline', 'deco:pattern', 'deco:cartouche']) {
    await expect(page.locator(`[data-el="${key}"]`).first()).toBeVisible();
  }
  await expect(page.locator('[data-over]')).toHaveCount(0);
  await shot(info, 'H 古典書衣 7 款', page.locator('main').first());
});

test('I 全景經典學術：10 款封面在樣張庫裡排得下，城影、綢帶、銘文帶都畫出來', async ({ page }, info) => {
  test.setTimeout(120_000);
  await page.setViewportSize({ width: 1500, height: 1100 });
  await page.goto('/cover-masters/');
  await page.getByRole('button', { name: 'I 全景經典學術' }).click();
  await expect(page.locator('.card')).toHaveCount(10);
  await page.evaluate(() => document.fonts.ready);
  for (const key of ['deco:print', 'deco:hills', 'deco:landscape', 'deco:panel', 'deco:skyline', 'deco:ribbon', 'deco:bronze', 'deco:quote']) {
    await expect(page.locator(`[data-el="${key}"]`).first()).toBeVisible();
  }
  await expect(page.locator('[data-over]')).toHaveCount(0);
  await shot(info, 'I 全景經典學術 10 款', page.locator('main').first());
});

test('古籍版式：套用古籍刻本後出現版式面板，換預設會重排版框與字級', async ({ page }, info) => {
  test.setTimeout(120_000);
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  const id = await newBook(page);
  await page.goto(`/#/p/${id}/layout/design`);
  await page.getByRole('button', { name: /全部版式模板/ }).click();
  await page.getByRole('radio', { name: /古籍刻本/ }).click();
  await expect(page.locator('.tpl-current-name')).toContainText('古籍刻本');
  const panel = page.getByTestId('guji-panel');
  await expect(panel).toBeVisible();
  const book = page.locator('.ip-preview .ip-book').first();
  await expect(book).toHaveAttribute('style', /--gj-recto/, { timeout: 20_000 });
  await expect(panel).toContainText('半葉 10 行');
  await shot(info, '古籍版式面板（朱絲單邊）', panel);
  await panel.getByRole('radio', { name: '墨板大字' }).click();
  await expect(panel).toContainText('半葉 7 行');
  await expect(book).toHaveAttribute('style', /--gj-recto/);
  await expect(page.locator('.ip-preview .is-overflow')).toHaveCount(0);
  await shot(info, '古籍版式面板（墨板大字）', panel);
  await shot(info, '古籍版式預覽', page.locator('.ip-preview').first());
  expect(errors).toEqual([]);
});

for (const [id, name] of [['psg-cn-guji', '古籍刻本'], ['psg-cn-yian', '杏林醫案']] as const) {
  test(`設計樣張截圖：${name}`, async ({ page }, info) => {
    test.setTimeout(120_000);
    await page.setViewportSize({ width: 1400, height: 1000 });
    await page.goto(`/design/interior/${id}/`);
    await expect(page.locator('body[data-ready="1"]')).toBeAttached({ timeout: 90_000 });
    const pages = page.locator('.ds-book .ip-page');
    await shot(info, `${name} 書名頁`, pages.first());
    await shot(info, `${name} 正文首頁`, page.locator('.ds-book .ip-page.kind-opening').first());
    await shot(info, `${name} 正文`, page.locator('.ds-book .ip-page.kind-body').nth(1));
  });
}

test('H5 / I2：170×240 封面整理與導讀完整位於署名框內，I2 書影使用實際文字', async ({ page }, info) => {
  test.setTimeout(120_000);
  const id = await newBook(page);
  await page.goto('/#/');
  await page.evaluate(async (id) => {
    const storage = '/src/core/storage.ts';
    const { loadProject, saveProject } = await import(storage) as typeof import('../src/core/storage');
    const project = await loadProject(id);
    if (!project) throw new Error('Missing test project');
    Object.assign(project.content, {
      titleLine1: '中國官僚政治研究', titleLine2: '', titleConnector: '',
      subtitle: '中國官僚政治之經濟的歷史的解析',
      abstract: ['本書研究中國政治制度與社會經濟的歷史關係。'],
      contributors: [
        { id: 'original', kind: 'person', name: '王亞南', nameLang: 'zh-Hant', bio: '', roles: [{ role: 'author' }] },
        { id: 'editor', kind: 'person', name: '宋成文', nameLang: 'zh-Hant', bio: '', roles: [{ role: 'collator' }, { role: 'introduction' }], show: { cover: true } },
      ],
      credits: { coverLang: 'zh-Hant', hideSecondary: false },
    });
    project.style.script = 'tc';
    Object.assign(project.volumes[0]!.spec, { trimWidth: 170, trimHeight: 240 });
    await saveProject(project);
  }, id);
  await page.goto(`/#/p/${id}/cover/style`);
  for (const mid of ['pcm-h-mobian', 'pcm-i-dianqing']) {
    await page.getByRole('button', { name: /瀏覽全部 51 款母版/ }).click();
    await page.getByRole('dialog', { name: '封面母版' }).locator(`.gallery-item[data-template="${mid}"]`).click();
    await page.keyboard.press('Escape');
    const cover = page.locator(`#canvas-jacket .cm-flat[data-master="${mid}"]`).first();
    await expect(cover).toBeVisible();
    await page.evaluate(() => document.fonts.ready);
    const credit = cover.locator('.cm-u-byline [data-el="front.byline2"]');
    await expect(credit).toContainText('宋成文');
    await expect(credit).toContainText('整理');
    await expect(credit).toContainText('導讀');
    await expect.poll(() => credit.evaluate((el) => {
      const outer = el.closest('.cm-u-byline')!;
      const box = outer.getBoundingClientRect();
      const range = document.createRange();
      range.selectNodeContents(el);
      const rects = Array.from(range.getClientRects()).filter((r) => r.width > 0 && r.height > 0);
      return rects.length > 0 && !outer.hasAttribute('data-over') &&
        rects.every((r) => r.left >= box.left - 2 && r.right <= box.right + 2 && r.top >= box.top - 2 && r.bottom <= box.bottom + 2);
    })).toBe(true);
    if (mid === 'pcm-i-dianqing') {
      const shadow = cover.locator('[data-book-shadow-text]');
      await expect(shadow).toHaveText('本書研究中國政治制度與社會經濟的歷史關係。');
      const input = page.getByRole('textbox', { name: '自訂書影內容' });
      const source = page.locator('select[name="shadow.source"]');
      const point = await shadow.locator('text').first().boundingBox();
      if (!point) throw Error('書影字形不可見');
      await page.mouse.click(point.x + point.width / 2, point.y + point.height / 2);
      await expect(page).toHaveURL(/\/info\/book$/);
      await expect(input).toBeFocused();
      await expect(source).toHaveValue('auto');
      await page.getByRole('button', { name: '複製目前書影文字到輸入框' }).click();
      await expect(input).toHaveValue('本書研究中國政治制度與社會經濟的歷史關係。');
      await source.selectOption('auto');
      await input.fill('文獻整理與導讀');
      await expect(source).toHaveValue('custom');
      await page.getByRole('link', { name: '查看封面與書影樣式' }).click();
      await expect(shadow).toHaveText('文獻整理與導讀');
      const typography = page.getByRole('group', { name: '字體與間距', exact: true });
      await expect(typography.getByRole('button', { name: '目前為母版預設' })).toBeDisabled();
      const upper = typography.locator('input[name="ty.pinyinUpper"]');
      await upper.click();
      await typography.getByRole('button', { name: /還原母版預設（已調整 1 項）/ }).click();
      await expect(typography.getByRole('button', { name: '目前為母版預設' })).toBeDisabled();
      await expect(shadow).toHaveText('文獻整理與導讀');
      await page.locator('input[name="shadow.rules"]').uncheck();
      await expect(shadow.locator('..').locator('line')).toHaveCount(0);
      await page.getByRole('button', { name: '恢復書影樣式預設' }).click();
      await expect(shadow).toHaveText('文獻整理與導讀');
      await expect(shadow.locator('..').locator('line')).toHaveCount(8);
      await page.getByRole('link', { name: '在出版資訊編輯書影內容' }).click();
      await expect(input).toBeFocused();
      await source.selectOption('auto');
      await expect(input).toHaveValue('文獻整理與導讀');
      await page.getByRole('link', { name: '查看封面與書影樣式' }).click();
      await expect(shadow).toHaveText('本書研究中國政治制度與社會經濟的歷史關係。');
      const errors = await cover.evaluate(async (flat) => {
        const modulePath = '/src/core/preflight.ts';
        const { checkLayout } = await import(modulePath) as typeof import('../src/core/preflight');
        const byline = flat.querySelector('.cm-u-byline')!;
        byline.setAttribute('data-over', '');
        try {
          return checkLayout(flat as HTMLElement).filter((f) => f.severity === 'error' && f.title.includes('署名超出'));
        } finally {
          byline.removeAttribute('data-over');
        }
      });
      expect(errors).toHaveLength(1);
    }
    await shot(info, mid + ' 完整署名', cover.locator('.cm-u-byline'));
  }
});
