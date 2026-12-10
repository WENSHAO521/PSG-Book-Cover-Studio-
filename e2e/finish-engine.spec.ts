import { expect, test, type Page } from '@playwright/test';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import JSZip from 'jszip';
import { PDFArray, PDFDict, PDFDocument, PDFName } from 'pdf-lib';
import { FINISH_PRESETS } from '../src/finish/presets';
import { confirmIsbns, newBook } from './helpers';

/**
 * PSG Print Finish Engine 1.0 實際瀏覽器回歸：
 * 1. 母版註冊表上的每一款現行母版（數量從母版圖庫讀出，不寫死）都套用母版推薦工藝，
 *    擷取「設計原稿／工藝效果／每一種加工分版」的畫面，並檢查分版只含加工元素、不含整層圖層。
 * 2. 換母版不覆蓋工藝設定，沒有對應元素的設定會提示並排除於正式輸出。
 * 3. 輸出：效果校樣、工藝預檢、專色分版 PDF 與工藝交付包實際下載並檢查內容。
 * 截圖與輸出檔放在 test-results/finish-evidence/，CI 會上傳為驗收證據。
 */

const EVIDENCE = 'test-results/finish-evidence';
/** 驗收樣本（燙金、凹凸、燙銀、局部 UV、組合工藝）：取自 Finish Preset Registry，另存封面近照。 */
const SAMPLES: Record<string, string> = Object.fromEntries(
  FINISH_PRESETS.filter((p) => p.sample).map((p) => [p.master === 'pcm-wenheng' ? 'classic' : p.master, p.sample!]));

async function openGallery(page: Page) {
  await page.getByRole('button', { name: /瀏覽全部 \d+ 款母版/ }).click();
  return page.getByRole('dialog', { name: '封面母版' });
}

async function pickMaster(page: Page, id: string) {
  await (await openGallery(page)).locator(`.gallery-item[data-template="${id}"]`).click();
  await page.keyboard.press('Escape');
  const cover = id === 'classic'
    ? page.locator('#canvas-jacket [data-panel="front"] .psg-jacket.tpl-classic')
    : page.locator(`#canvas-jacket .cm-flat[data-master="${id}"]`);
  await expect(cover.first()).toBeVisible();
}

/** 等封面的去背遮罩與兩個繪製週期。 */
const settle = (page: Page) => page.evaluate(() => new Promise<void>((r) => requestAnimationFrame(() => requestAnimationFrame(() => setTimeout(r, 120)))));

/** 畫布上目前套用了 psgfx 濾鏡（材質或遮罩）的可見元素。 */
const fxState = (page: Page) => page.locator('#canvas-jacket').evaluate((root) => {
  const all = [...root.querySelectorAll<HTMLElement>('*')];
  const styled = all.filter((e) => getComputedStyle(e).filter.includes('psgfx'));
  const visible = styled.filter((e) => {
    const cs = getComputedStyle(e);
    const r = e.getBoundingClientRect();
    return cs.visibility === 'visible' && r.width > 0 && r.height > 0;
  });
  return {
    styled: styled.length,
    visible: visible.length,
    masked: visible.filter((e) => getComputedStyle(e).filter.includes('psgfx-mask')).length,
    layers: styled.filter((e) => e.hasAttribute('data-layer')).length,
    keys: [...new Set(visible.map((e) => e.dataset.el ?? e.dataset.fx ?? e.dataset.ghostOf ?? e.closest<HTMLElement>('[data-el],[data-fx]')?.dataset.el ?? '?'))],
  };
});

test('現行母版全部套用推薦工藝：工藝效果與加工分版實際渲染', async ({ page }) => {
  test.setTimeout(1_200_000);
  const id = await newBook(page);
  await page.goto(`/#/p/${id}/cover/style`);

  const dlg = await openGallery(page);
  const label = await page.getByRole('button', { name: /瀏覽全部 \d+ 款母版/ }).textContent();
  const total = Number(/(\d+)/.exec(label ?? '')?.[1]);
  const ids = await dlg.locator('.gallery-item[data-template]').evaluateAll((els) => els.map((e) => (e as HTMLElement).dataset.template!));
  await page.keyboard.press('Escape');
  // 數量以母版圖庫為準，不寫死；圖庫按鈕上的數字要和實際列出的母版一致
  expect(ids.length).toBe(total);
  expect(new Set(ids).size).toBe(ids.length);

  const finish = page.getByRole('group', { name: '特殊工藝' });
  const view = page.getByRole('radiogroup', { name: '工藝預覽' });
  const summary: Record<string, unknown> = {};

  for (const mid of ids) {
    const dir = `${EVIDENCE}/${mid}`;
    mkdirSync(dir, { recursive: true });
    mkdirSync(`${EVIDENCE}/_samples`, { recursive: true });
    await pickMaster(page, mid);

    // 新選母版：書稿沒有工藝，三種檢視只有設計原稿可用
    await expect(finish.getByRole('button', { name: '清除全部工藝' }), mid).toHaveCount(0);
    await expect(view.getByRole('radio', { name: '工藝效果' }), mid).toBeDisabled();

    // 母版推薦工藝：先預覽涉及元素，再一鍵套用
    await finish.getByRole('radio', { name: '母版推薦工藝' }).click();
    const plan = finish.locator('.finish-plan li');
    await expect(plan.first(), mid).toBeVisible();
    const apply = finish.getByRole('button', { name: /^套用推薦方案/ });
    await expect(apply, mid).toBeEnabled({ timeout: 15_000 });
    const planText = await plan.allTextContents();
    await apply.click();
    await expect(finish.getByRole('radio', { name: '自訂特殊工藝' }), mid).toHaveAttribute('aria-checked', 'true');
    const checked = await finish.locator('.finish-table input[type="checkbox"]:checked').evaluateAll((els) => els.map((e) => e.getAttribute('aria-label')));
    expect(checked.length, mid).toBeGreaterThan(0);

    // 工藝效果：材質濾鏡只加在元素上，不加在整層圖層
    await expect(view.getByRole('radio', { name: '工藝效果' }), mid).toHaveAttribute('aria-checked', 'true');
    await settle(page);
    const effect = await fxState(page);
    expect(effect.visible, `${mid} 工藝效果`).toBeGreaterThan(0);
    expect(effect.layers, `${mid} 整層圖層不應套材質`).toBe(0);
    await page.locator('#canvas-jacket').screenshot({ path: `${dir}/effect.png` });
    if (SAMPLES[mid]) {
      const front = page.locator('#canvas-jacket [data-panel="front"]').first();
      await front.scrollIntoViewIfNeeded();
      await front.screenshot({ path: `${EVIDENCE}/_samples/${SAMPLES[mid]}-${mid}-effect.png` });
    }

    // 加工分版：每一版只有該工藝的元素以遮罩顯示
    await view.getByRole('radio', { name: '加工分版' }).click();
    const select = page.getByRole('combobox', { name: '顯示哪一種工藝的加工遮罩' });
    const plates = await select.locator('option').evaluateAll((os) => os.map((o) => ({ value: (o as HTMLOptionElement).value, label: o.textContent ?? '' })));
    expect(plates.length, mid).toBeGreaterThan(0);
    const plateInfo: Record<string, string[]> = {};
    for (const p of plates) {
      await select.selectOption(p.value);
      await settle(page);
      const st = await fxState(page);
      expect(st.masked, `${mid} ${p.label} 應有加工元素`).toBeGreaterThan(0);
      expect(st.layers, `${mid} ${p.label} 不應整層上版`).toBe(0);
      plateInfo[p.value] = st.keys;
      await page.locator('#canvas-jacket').screenshot({ path: `${dir}/plate-${p.value}.png` });
    }

    // 設計原稿：完全沒有工藝濾鏡
    await view.getByRole('radio', { name: '設計原稿' }).click();
    await settle(page);
    expect((await fxState(page)).styled, `${mid} 設計原稿`).toBe(0);
    await page.locator('#canvas-jacket').screenshot({ path: `${dir}/design.png` });

    summary[mid] = { plan: planText, finishes: checked, plates: plateInfo };
    // CI 記錄：每款母版每一版實際加工的元素
    console.log(`[finish-evidence] ${mid} effect=${effect.visible} ${Object.entries(plateInfo).map(([p, k]) => `${p}:${k.join('|')}`).join(' ')}`);

    // 清除全部工藝，下一款從空白開始
    await finish.getByRole('button', { name: '清除全部工藝' }).click();
    await expect(finish.getByRole('button', { name: '清除全部工藝' }), mid).toHaveCount(0);
  }
  writeFileSync(`${EVIDENCE}/summary.json`, JSON.stringify({ count: ids.length, masters: summary }, null, 2));
});

test('換母版保留工藝設定，沒有對應元素的設定會提示；效果校樣、專色分版 PDF 與交付包', async ({ page }) => {
  test.setTimeout(300_000);
  mkdirSync(EVIDENCE, { recursive: true });
  const id = await newBook(page);
  await confirmIsbns(page, id);
  await page.goto(`/#/p/${id}/cover/style`);
  await expect(page.locator('#canvas-jacket [data-panel="front"] .psg-jacket.tpl-classic')).toBeVisible();

  // 文衡：套用推薦（燙金＋擊凸），其中飾線、大字、印章是文衡獨有元素
  const finish = page.getByRole('group', { name: '特殊工藝' });
  await finish.getByRole('radio', { name: '母版推薦工藝' }).click();
  await expect(finish.getByRole('button', { name: /^套用推薦方案/ })).toBeEnabled({ timeout: 15_000 });
  await finish.getByRole('button', { name: /^套用推薦方案/ }).click();
  const count = await finish.locator('.finish-table input[type="checkbox"]:checked').count();
  expect(count).toBeGreaterThan(1);

  // 換成經典：設定不被覆蓋，文衡獨有元素的設定提示並排除
  await pickMaster(page, 'pcm-b-jingdian');
  await expect(finish.getByRole('button', { name: '清除全部工藝' })).toBeVisible();
  const warn = finish.locator('.finish-warn');
  await expect(warn).toContainText('不會進入正式加工輸出');
  await page.locator('#canvas-jacket').screenshot({ path: `${EVIDENCE}/switch-master-design.png` });
  await page.getByRole('radiogroup', { name: '工藝預覽' }).getByRole('radio', { name: '工藝效果' }).click();
  await settle(page);
  await page.locator('#canvas-jacket').screenshot({ path: `${EVIDENCE}/switch-master-effect.png` });

  // 換回文衡：原設定全部回來，提示消失（復原不需要重設）
  await pickMaster(page, 'classic');
  await expect(warn).toHaveCount(0);

  // 復原與重做：清除全部工藝後可以復原
  await finish.getByRole('button', { name: '清除全部工藝' }).click();
  await expect(finish.getByRole('button', { name: '清除全部工藝' })).toHaveCount(0);
  await page.keyboard.press('Control+z');
  await expect(finish.getByRole('button', { name: '清除全部工藝' })).toBeVisible();

  // 輸出：效果校樣是獨立的印刷內容；分版與交付包在折疊區
  await page.getByRole('button', { name: '輸出', exact: true }).click();
  const dialog = page.getByRole('dialog', { name: '輸出' });
  const content = dialog.getByRole('radiogroup', { name: '印刷內容' });
  await expect(content.getByRole('radio', { name: '燙金版' })).toBeVisible();
  await expect(content.getByRole('radio', { name: '擊凸版' })).toBeVisible();
  await content.getByRole('radio', { name: '工藝效果校樣' }).click();
  await expect(dialog.getByText(/螢幕模擬|非交印/).first()).toBeVisible();
  await dialog.screenshot({ path: `${EVIDENCE}/export-effect-proof.png` });

  await dialog.getByText('特殊工藝分版與交付（專色 PDF、效果校樣、工藝說明）').click();
  await dialog.getByRole('button', { name: '工藝預檢' }).click();
  await expect(dialog.getByText(/工藝預檢（門檻為可調建議值/)).toBeVisible({ timeout: 60_000 });
  await dialog.screenshot({ path: `${EVIDENCE}/export-preflight.png` });

  // 專色分版 PDF：每種工藝一頁加刀模，Separation 專色、疊印、裁切框與出血框
  const [pdfDl] = await Promise.all([page.waitForEvent('download', { timeout: 120_000 }), dialog.getByRole('button', { name: '專色分版 PDF' }).click()]);
  expect(pdfDl.suggestedFilename()).toMatch(/特殊工藝分版_專色\.pdf$/);
  const pdfPath = `${EVIDENCE}/${pdfDl.suggestedFilename()}`;
  await pdfDl.saveAs(pdfPath);
  const doc = await PDFDocument.load(readFileSync(pdfPath));
  const names: string[] = [];
  for (const pg of doc.getPages()) {
    const res = pg.node.lookup(PDFName.of('Resources'), PDFDict);
    const cs = res.lookup(PDFName.of('ColorSpace'), PDFDict).lookup(PDFName.of('CS0'), PDFArray);
    expect(String(cs.get(0))).toBe('/Separation');
    names.push(String(cs.get(1)));
    const gs = res.lookup(PDFName.of('ExtGState'), PDFDict).lookup(PDFName.of('GS0'), PDFDict);
    expect(String(gs.get(PDFName.of('OPM')))).toBe('1');
    expect(pg.getTrimBox().width).toBeLessThan(pg.getBleedBox().width);
  }
  expect(names).toEqual(expect.arrayContaining(['/Foil_Gold', '/Emboss', '/Dieline']));
  expect(names).not.toContain('/Deboss');
  const sizes = new Set(doc.getPages().map((pg) => `${pg.getWidth().toFixed(2)}x${pg.getHeight().toFixed(2)}`));
  expect(sizes.size).toBe(1);

  // 工藝交付包：分版 PDF、效果校樣圖、元素清單、工藝說明與預檢
  const [zipDl] = await Promise.all([page.waitForEvent('download', { timeout: 180_000 }), dialog.getByRole('button', { name: '工藝交付包' }).click()]);
  const zipPath = `${EVIDENCE}/${zipDl.suggestedFilename()}`;
  await zipDl.saveAs(zipPath);
  const zip = await JSZip.loadAsync(readFileSync(zipPath));
  const entries = Object.keys(zip.files);
  expect(entries.some((n) => n.endsWith('_特殊工藝分版_專色.pdf'))).toBe(true);
  expect(entries.some((n) => /工藝效果模擬.*\.png$/.test(n))).toBe(true);
  expect(entries.some((n) => n.endsWith('_工藝元素清單.csv'))).toBe(true);
  const spec = entries.find((n) => n.endsWith('_特殊工藝說明與預檢.txt'));
  expect(spec).toBeTruthy();
  const text = await zip.file(spec!)!.async('string');
  expect(text).toContain('非交印文件');
  expect(text).toContain('未做第三方 PDF/X 預檢');
  writeFileSync(`${EVIDENCE}/package-entries.json`, JSON.stringify(entries, null, 2));
});
