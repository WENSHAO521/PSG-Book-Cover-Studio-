import { expect, test, type Page } from '@playwright/test';
import { mkdirSync } from 'node:fs';
import { newBook } from './helpers';

const dir = process.env.PROOF_DIR;
const shot = async (page: Page, name: string) => {
  if (!dir) return;
  mkdirSync(dir, { recursive: true });
  await page.screenshot({ path: `${dir}/${name}.png` });
};

async function openRounds(page: Page) {
  await page.getByRole('button', { name: '版本與校次', exact: true }).click();
  const dialog = page.getByRole('dialog', { name: '版本與校次' });
  await dialog.getByRole('radio', { name: '校次對紅' }).click();
  return dialog;
}

test('校次：存一校、改稿後逐頁對紅，存二校後對紅一校→二校，可跳到預覽那一頁', async ({ page }) => {
  test.setTimeout(180_000);
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await page.setViewportSize({ width: 1440, height: 1000 });
  const id = await newBook(page, true);
  await page.goto(`/#/p/${id}/layout/design`);
  await expect(page.locator('.ip-page').first()).toBeVisible({ timeout: 60_000 });
  // 排完後頁數會自動寫回開本（版權頁「頁數、印張」跟著出現），等寫回後再存一校
  await expect(page.locator('.ip-page', { hasText: '印张' }).first()).toBeAttached({ timeout: 60_000 });

  let dialog = await openRounds(page);
  await expect(dialog.getByText('還沒有校次')).toBeVisible();
  await dialog.getByLabel('校次備註').fill('初排送作者');
  await dialog.getByRole('button', { name: '存為一校' }).click();
  await expect(dialog.getByRole('status').filter({ hasText: /已存為一校，共 \d+ 頁/ })).toBeVisible({ timeout: 60_000 });
  // 一校對目前：完全相同
  await expect(dialog.getByText('一校與目前排版逐頁相同')).toBeVisible({ timeout: 60_000 });
  await shot(page, '01-存一校');
  await dialog.getByRole('button', { name: '關閉', exact: true }).click();

  // 作者回改：改第一章的幾個字、刪一個標點
  await page.goto(`/#/p/${id}/manuscript/text`);
  const text = page.locator('#ce-text');
  await expect(text).toBeVisible();
  const before = await text.inputValue();
  const para = before.split('\n').find((l) => l.length > 30 && !l.startsWith('#'))!;
  // 加一句長的，讓後面幾頁走版
  const added = '作者校改時補入一段說明文字，用來交代資料來源與統計口徑，篇幅約佔四五行，排版後會把後面的文字往後推。'.repeat(3);
  const changed = para.slice(0, 6) + '（校改）' + para.slice(6, 20) + para.slice(21) + added;
  await text.fill(before.replace(para, changed));
  await page.waitForTimeout(600);

  dialog = await openRounds(page);
  const thumbs = dialog.locator('.pr-thumb');
  await expect(dialog.locator('.pr-chip.is-text')).toBeVisible({ timeout: 60_000 });
  await expect(thumbs.first()).toBeVisible();
  const detail = dialog.locator('.pr-detail');
  // 目錄頁的頁碼也跟著變（同樣算改字）；點第 1 頁看校改處
  await dialog.getByRole('button', { name: /^第 1 頁，改字/ }).click();
  await expect(detail.locator('.pr-marks ins').first()).toContainText('校改');
  await expect(detail.locator('.pr-page ins').first()).toBeVisible();
  await expect(dialog.locator('.pr-chip.is-reflow')).toBeVisible();
  await shot(page, '02-一校對目前');

  // 存二校，自動對紅一校 → 二校
  await dialog.getByRole('button', { name: '存為二校' }).click();
  await expect(dialog.getByRole('status').filter({ hasText: /已存為二校/ })).toBeVisible({ timeout: 60_000 });
  await expect(dialog.getByLabel('舊校')).toHaveValue(/snap:/);
  await expect(dialog.getByLabel('新校')).not.toHaveValue('current');
  await expect(dialog.locator('.pr-chip.is-text')).toBeVisible();
  await expect(dialog.locator('.pr-rounds > li')).toHaveCount(2);
  await shot(page, '03-一校對二校');

  // 改名：三校 → 付印樣的情境，用二校試
  await dialog.locator('.pr-rounds > li').nth(1).getByRole('button', { name: '改名' }).click();
  await dialog.getByLabel('校次名稱').fill('二校（作者確認）');
  await dialog.getByLabel('校次名稱').press('Enter');
  await expect(dialog.locator('.pr-rounds')).toContainText('二校（作者確認）');

  // 版本快照分頁也看得到校次，標上校次記號
  await dialog.getByRole('radio', { name: '版本快照' }).click();
  await expect(dialog.locator('.snapshot-list .pr-badge')).toHaveCount(2);
  await dialog.getByRole('radio', { name: '校次對紅' }).click();

  // 對紅目前：跳回排版預覽那一頁
  await dialog.getByLabel('新校').selectOption('current');
  await dialog.getByLabel('舊校').selectOption({ index: 0 });
  await expect(detail.getByRole('button', { name: '在排版預覽中看這頁' })).toBeVisible({ timeout: 60_000 });
  await detail.getByRole('button', { name: '在排版預覽中看這頁' }).click();
  await expect(page).toHaveURL(/\/layout\//);
  await expect(page.locator('.ip-preview [data-preview-index].is-flash')).toHaveCount(1, { timeout: 30_000 });
  await page.waitForTimeout(800);
  await shot(page, '04-跳到預覽');

  // 刪掉正在對紅的那一校：退回「最近一校對目前」，不會卡在讀取中
  dialog = await openRounds(page);
  await dialog.getByLabel('新校').selectOption({ index: 1 });
  await expect(dialog.getByLabel('新校')).not.toHaveValue('current');
  await dialog.locator('.pr-rounds > li').nth(1).getByRole('button', { name: '刪除' }).click();
  await expect(dialog.locator('.pr-rounds > li')).toHaveCount(1);
  await expect(dialog.getByLabel('新校')).toHaveValue('current');
  await expect(dialog.locator('.pr-chips')).toBeVisible({ timeout: 30_000 });
  expect(errors).toEqual([]);
});
