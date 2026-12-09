import { expect, test } from '@playwright/test';
import { newBook } from './helpers';

/** 正文排版設定面板：總覽列出各組摘要，點進去才是該組設定；設定搜尋可跨組指路。 */
test('正文排版總覽、設定合併與設定搜尋', async ({ page }) => {
  test.setTimeout(120_000);
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(String(e)));
  const id = await newBook(page, true);
  const panel = page.locator('.ip-panel .panel-scroll');

  // 版式：字體集中在一組（正文、標題角色與各角色字族、正文英文、括號內文字）
  await page.goto(`/#/p/${id}/layout/design`);
  // 總覽：出版模式、常用模板、各組目前值
  await expect(panel.getByRole('radiogroup', { name: '出版模式' })).toBeVisible();
  await expect(panel.getByRole('radiogroup', { name: '常用版式模板' }).locator('.ip-tpl')).toHaveCount(6);
  await expect(panel.getByRole('button', { name: /字體與間距/ })).toContainText('pt');
  await panel.getByRole('button', { name: /字體與間距/ }).click();
  await expect(page.locator('.lo-title')).toHaveText('字體與間距');
  const fonts = panel.locator('details.fold', { has: page.locator('summary', { hasText: /^字體$/ }) });
  await expect(fonts).toHaveAttribute('open', '');
  for (const label of ['正文字體', '標題字體', '正文英文字體', '括號內文字']) await expect(fonts.getByRole('radiogroup', { name: label })).toBeVisible();
  await expect(fonts.getByLabel('宋體（西文）')).toBeVisible();
  // 標點整理一組（出版模式在總覽最上面）
  const punct = panel.locator('details.fold', { has: page.locator('summary', { hasText: '標點與中英混排' }) });
  await punct.locator('summary.fold-title').click();
  await expect(punct.getByText('自動整理標點',{exact:true})).toBeVisible();

  // 設定搜尋：本分頁沒有時指向其他分頁
  const search = page.getByLabel('搜尋設定');
  await search.fill('書眉');
  await expect(page.locator('.ip-filter-hint')).toContainText('這裡沒有');
  await page.locator('.ip-filter-hint').getByRole('button', { name: '書前與頁碼' }).click();
  await expect(page).toHaveURL(/layout\/pages/);
  await search.fill('書眉');
  await expect(page.locator('.ip-filter-hint')).toContainText(/這裡有 \d+ 組相符/);
  const running = panel.locator('details.fold', { has: page.locator('summary', { hasText: '書眉與頁碼' }) });
  await expect(running).toBeVisible();
  await expect(running.getByLabel('頁碼位置')).toBeVisible();
  await expect(panel.locator('fieldset', { hasText: '書前頁' }).first()).toBeHidden();
  await search.fill('');
  await expect(panel.locator('fieldset', { hasText: '書前頁' }).first()).toBeVisible();
  // 目錄設定與目錄樣式在同一組
  const toc = panel.locator('details.fold', { has: page.locator('summary', { hasText: /^目錄$/ }) });
  await expect(toc.getByRole('textbox', { name: '目錄標題' })).toBeVisible();
  await expect(toc.getByRole('radiogroup', { name: '目錄樣式' })).toBeVisible();

  // 章節：起排與章首樣式同組，章號只在章節編號裡設定
  await page.goto(`/#/p/${id}/layout/chapters`);
  const opening = panel.locator('details.fold', { has: page.locator('summary', { hasText: /^章首$/ }) });
  await expect(opening.getByText(/每章從奇數頁/)).toBeVisible();
  await expect(opening.getByRole('radiogroup', { name: '章首頁樣式' })).toBeVisible();
  await expect(panel.getByRole('radiogroup', { name: '章號' })).toHaveCount(0);
  const numbering = panel.locator('details.fold', { has: page.locator('summary', { hasText: '章節編號' }) });
  await numbering.locator('summary.fold-title').click();
  await expect(numbering.getByText('小標自動編號', { exact: true })).toBeVisible();
  await expect(numbering.getByLabel('章號格式')).toBeVisible();
  // 返回總覽
  await page.getByRole('button', { name: /排版總覽/ }).click();
  await expect(page).toHaveURL(/layout\/design/);
  await expect(panel.getByRole('radiogroup', { name: '常用版式模板' })).toBeVisible();
  expect(errors).toEqual([]);
});
