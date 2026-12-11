import { expect, test } from '@playwright/test';
import { newBook } from './helpers';

test('Cover-06：在樣式面板換成新母版，畫布改由母版引擎渲染並保存', async ({ page }) => {
  test.setTimeout(120_000);
  const id = await newBook(page);
  await page.goto(`/#/p/${id}/cover/style`);
  await page.getByRole('button', { name: /瀏覽全部 41 款母版/ }).click();
  const gallery = page.getByRole('dialog', { name: '封面母版' }).getByRole('radiogroup', { name: '封面母版' });
  await expect(gallery.locator('.gallery-item')).toHaveCount(41);
  await expect(gallery.locator('.gallery-item[aria-checked="true"]')).toHaveAttribute('data-template', 'classic');
  await expect(gallery.locator('.gallery-item[data-template="grid"]')).toHaveCount(0);

  await gallery.locator('.gallery-item[data-template="pcm-c-huayi"]').click();
  const flat = page.locator('#canvas-jacket .cm-flat[data-master="pcm-c-huayi"]');
  await expect(flat).toBeVisible();
  await expect(page.locator('#canvas-jacket .psg-jacket')).toHaveCount(0);
  await expect(page.getByText('母版自帶的元素', { exact: true })).toBeVisible();
  await expect(page.locator('.palette-grid input[type="color"]')).toHaveCount(4);

  // 等書稿寫入儲存再重新整理（儲存有防抖）
  await page.waitForTimeout(800);
  await expect(page.locator('.save-state')).toHaveText('已儲存', { timeout: 15_000 });
  await page.reload();
  await expect(page.locator('#canvas-jacket .cm-flat[data-master="pcm-c-huayi"]')).toBeVisible({ timeout: 15_000 });

  // 換回文衡，畫布回到原有版面
  await page.getByRole('button', { name: /瀏覽全部 41 款母版/ }).click();
  await page.getByRole('dialog', { name: '封面母版' }).locator('.gallery-item[data-template="classic"]').click();
  await expect(page.locator('#canvas-jacket [data-panel="front"] .psg-jacket.tpl-classic')).toBeVisible();
});

test('Cover-06：新母版的書名來自書稿，修改後畫布即時更新', async ({ page }) => {
  const id = await newBook(page);
  await page.goto(`/#/p/${id}/cover/style`);
  await page.getByRole('button', { name: /瀏覽全部 41 款母版/ }).click();
  await page.getByRole('dialog', { name: '封面母版' }).locator('.gallery-item[data-template="pcm-e-qihao"]').click();
  const front = page.locator('#canvas-jacket .cm-flat [data-panel="front"]');
  await expect(front).toContainText('中国发展战略');
  await page.goto(`/#/p/${id}/info/book`);
  const field = page.locator('input[name="titleLine1"]');
  await field.fill('測試新書名');
  // 書目頁右側是書目卡（不再放封面展開圖），書名即時更新；封面設計的畫布也跟著變
  await expect(page.locator('.bib-card-title')).toContainText('測試新書名');
  await page.goto(`/#/p/${id}/cover/cover`);
  await expect(page.locator('#canvas-jacket .cm-flat [data-panel="front"]')).toContainText('測試新書名');
});

test('Cover-07：封面樣式中心的搜尋、分類、收藏、預覽方式與比較', async ({ page }) => {
  test.setTimeout(120_000);
  const id = await newBook(page);
  await page.goto(`/#/p/${id}/cover/style`);
  await page.getByRole('button', { name: /瀏覽全部 41 款母版/ }).click();
  const dlg = page.getByRole('dialog', { name: '封面母版' });
  const cells = dlg.locator('.tpl-cell');
  await expect(cells).toHaveCount(41);
  await dlg.locator('.tpl-cats').getByRole('button', { name: /^E 現代平面/ }).click();
  await expect(cells).toHaveCount(5);
  await dlg.locator('.tpl-cats').getByRole('button', { name: /^全部/ }).click();
  await dlg.getByRole('searchbox', { name: '搜尋封面母版' }).fill('題簽');
  await expect(dlg.locator('.gallery-item[data-template="pcm-c-tiqian"]')).toBeVisible();
  await dlg.getByRole('searchbox', { name: '搜尋封面母版' }).fill('');
  await dlg.getByLabel('色調').selectOption('dark');
  // 篩選後的重繪可能晚一個畫格，等數量落在預期範圍
  await expect.poll(() => cells.count()).toBeGreaterThan(2);
  expect(await cells.count()).toBeLessThan(15);
  await dlg.getByLabel('色調').selectOption('');
  await dlg.getByRole('button', { name: '收藏期號' }).click();
  await dlg.locator('.tpl-cats').getByRole('button', { name: /^收藏/ }).click();
  await expect(cells).toHaveCount(1);
  await dlg.locator('.tpl-cats').getByRole('button', { name: /^全部/ }).click();
  await dlg.getByRole('button', { name: '展開', exact: true }).click();
  await expect(dlg.locator('.cover-grid.view-spread')).toBeVisible();
  await dlg.getByRole('button', { name: '套書', exact: true }).click();
  await expect(dlg.locator('.cover-grid .bookshelf').first()).toBeVisible();
  await expect(dlg.locator('.cover-grid .bookshelf').first().locator('.spine-thumb')).toHaveCount(3);
  await dlg.getByLabel('黑白預覽').check();
  await expect(dlg.locator('.cover-grid.is-bw')).toBeVisible();
  await dlg.getByRole('checkbox', { name: '比較畫意' }).check();
  await dlg.getByRole('checkbox', { name: '比較長天' }).check();
  await expect(dlg.locator('.tpl-compare-table thead th')).toHaveCount(3);
  await dlg.getByRole('button', { name: '套用長天' }).click();
  await expect(page.locator('#canvas-jacket .cm-flat[data-master="pcm-d-changtian"]')).toBeVisible();
  // 收藏出現在畫布下方膠片條
  await expect(page.getByRole('radiogroup', { name: '快速套用母版' }).locator('.gallery-item[data-template="pcm-e-qihao"]')).toBeVisible();
});

test('Cover-08：專業編輯拖曳、圖層隱藏、自訂母版並保存', async ({ page }) => {
  test.setTimeout(120_000);
  const id = await newBook(page);
  await page.goto(`/#/p/${id}/cover/style`);
  await page.getByRole('button', { name: /瀏覽全部 41 款母版/ }).click();
  await page.getByRole('dialog', { name: '封面母版' }).locator('.gallery-item[data-template="pcm-a-yedu"]').click();
  await page.keyboard.press('Escape');
  await expect(page.locator('#canvas-jacket .cm-flat[data-master="pcm-a-yedu"]')).toBeVisible();

  const pro = page.getByRole('group', { name: '專業編輯' });
  await pro.getByRole('checkbox', { name: /在畫布上點選、拖曳個別文字/ }).check();
  const title = page.locator('#canvas-jacket [data-el="front.title"]').first();
  await expect(title).toBeVisible();
  const box = (await title.boundingBox())!;
  // 直排書名分兩列時，兩列文字各是書名分行元素；從書名框下緣的空白處拖曳整個書名
  const gx = box.x + box.width / 2;
  const gy = box.y + box.height * 0.95;
  await page.mouse.move(gx, gy);
  await page.mouse.down();
  await page.mouse.move(gx + 10, gy + 30, { steps: 6 });
  await page.mouse.up();
  await expect(title).toHaveAttribute('style', /translate:\s*[\d.]+mm [\d.]+mm/);
  await expect(page.getByLabel('調整封面・主書名')).toBeVisible();
  const fonts=page.getByRole('button',{name:'選擇元素字體庫'});
  await expect(fonts.locator('svg.fl-slot-chevron')).toHaveCount(1);
  await expect(page.getByRole('combobox',{name:'元素快速字體'})).toBeVisible();
  await fonts.click();
  const library=page.getByRole('dialog',{name:'選擇字體：這個元素'});
  await expect(library).toBeVisible();
  await library.getByRole('button',{name:'取消',exact:true}).click();
  await expect(fonts).toHaveAttribute('aria-expanded','false');
  await page.keyboard.press('ArrowRight');

  await pro.getByRole('button', { name: '隱藏封面・副書名' }).click();
  await expect(page.locator('#canvas-jacket [data-el="front.subtitle"]').first()).toHaveAttribute('data-hidden', '');

  await page.waitForTimeout(800);
  await expect(page.locator('.save-state')).toHaveText('已儲存', { timeout: 15_000 });
  await page.reload();
  await expect(page.locator('#canvas-jacket [data-el="front.title"]').first()).toHaveAttribute('style', /translate/, { timeout: 15_000 });
  await expect(page.locator('#canvas-jacket [data-el="front.subtitle"]').first()).toHaveAttribute('data-hidden', '');

  // 另存自訂母版，還原全部後再套用回來
  await page.getByLabel('自訂母版名稱').fill('我的墨韻');
  await page.getByRole('button', { name: '另存自訂母版' }).click();
  await expect(page.getByText('已存成「我的墨韻」。')).toBeVisible();
  await page.getByRole('button', { name: /還原全部 \d+ 項調整/ }).click();
  await expect(page.locator('#canvas-jacket [data-el="front.subtitle"]').first()).not.toHaveAttribute('data-hidden', '');
  await page.locator('.pro-custom li', { hasText: '我的墨韻' }).getByRole('button', { name: '套用' }).click();
  await expect(page.locator('#canvas-jacket [data-el="front.subtitle"]').first()).toHaveAttribute('data-hidden', '');
});

test('Cover-09：新母版的工藝版、正文配對建議與印前檢查', async ({ page }) => {
  test.setTimeout(120_000);
  const id = await newBook(page);
  await page.goto(`/#/p/${id}/cover/style`);
  await page.getByRole('button', { name: /瀏覽全部 41 款母版/ }).click();
  await page.getByRole('dialog', { name: '封面母版' }).locator('.gallery-item[data-template="pcm-b-jingdian"]').click();
  await page.keyboard.press('Escape');
  await expect(page.locator('#canvas-jacket .cm-flat[data-master="pcm-b-jingdian"]')).toBeVisible();

  // 工藝：逐元素列出這款母版的加工元素
  const finish = page.getByRole('group', { name: '特殊工藝' });
  await finish.getByRole('radio', { name: '自訂特殊工藝' }).click();
  // 只列封面上實際畫出的元素：經典有書法水印，沒有文衡的印章與飾線
  await expect(finish.getByRole('rowheader', { name: /書法水印/ })).toHaveCount(1);
  await expect(finish.getByRole('rowheader', { name: /印章|飾線一/ })).toHaveCount(0);
  // 逐元素加工：主書名燙金、色塊壓凹（不再整層選裝飾）
  await finish.getByRole('checkbox', { name: '封面・主書名燙金' }).check();
  await finish.getByRole('checkbox', { name: '版面・色塊壓凹' }).check();
  await page.getByLabel('輔助線').check();
  await expect(page.locator('#canvas-jacket [data-el="front.title"]').first()).toHaveCSS('outline-style', 'dashed');
  await expect(page.locator('#canvas-jacket [data-fx="base.panel1"]').first()).toHaveCSS('outline-style', 'dashed');

  // 正文配對：沒有同名正文母版時，依書系推薦（書系色碼→國標政經）
  await expect(page.getByRole('group', { name: '正文配對建議' }).locator('li').first()).toContainText('國標政經');

  // 輸出：印刷內容列出燙金版與壓凹版
  await page.getByRole('button', { name: '輸出', exact: true }).click();
  const plates = page.getByRole('radiogroup', { name: '印刷內容' });
  await expect(plates.getByRole('radio', { name: '燙金版' })).toBeVisible();
  await expect(plates.getByRole('radio', { name: '壓凹版' })).toBeVisible();
  // 點陣 CMYK 收在「進階」折疊裡
  await page.getByText('進階：點陣 CMYK 交印 PDF').click();
  await expect(page.getByText(/點陣 CMYK 交印 PDF（PDF\/X-1a 結構，未經獨立預檢）/)).toBeVisible();
});

test('Cover-08：文衡的元素也能在畫布上拖曳，移出安全區時印前檢查報錯', async ({ page }) => {
  test.setTimeout(120_000);
  const id = await newBook(page);
  await page.goto(`/#/p/${id}/cover/style`);
  await expect(page.locator('#canvas-jacket [data-panel="front"] .psg-jacket.tpl-classic')).toBeVisible();
  const pro = page.getByRole('group', { name: '專業編輯' });
  await pro.getByRole('checkbox', { name: /在畫布上點選、拖曳個別文字/ }).check();
  const pinyin = page.locator('#canvas-jacket [data-el="front.pinyin"]').first();
  await expect(pinyin).toBeVisible();
  const box = (await pinyin.boundingBox())!;
  const gx = box.x + box.width / 2;
  const gy = box.y + box.height / 2;
  await page.mouse.move(gx, gy);
  await page.mouse.down();
  await page.mouse.move(gx + 400, gy, { steps: 8 });
  await page.mouse.up();
  await expect(pinyin).toHaveAttribute('style', /translate:\s*[\d.]+px/);
  await expect(page.getByLabel(/^調整封面・/)).toBeVisible();
  await expect(page.locator('#cover-preflight-panel')).toContainText(/封面「.*」超出安全區/, { timeout: 15_000 });
});
