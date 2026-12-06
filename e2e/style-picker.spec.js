import { expect, test } from '@playwright/test';
import { mkdirSync } from 'node:fs';
import { newBook } from './helpers';
const dir = process.env.PROOF_DIR;
test('章首設計挑選器：縮圖是真的排版，點選後預覽的章首換成該款；編號格式即時生效，重新整理後保留', async ({ page }) => {
    test.setTimeout(150_000);
    const errors = [];
    page.on('pageerror', (e) => errors.push(e.message));
    const id = await newBook(page, true);
    await page.goto(`/#/p/${id}/layout/chapters`);
    await page.getByText('章首設計', { exact: true }).click();
    const gallery = page.getByRole('radiogroup', { name: '章首頁樣式' });
    // 縮圖裡是真的排版頁（.ip-page 帶章首標題）
    await expect(gallery.locator('.ip-page .ip-chead').first()).toBeVisible({ timeout: 30_000 });
    await gallery.getByRole('radio', { name: /經界/ }).click();
    await expect(gallery.getByRole('radio', { name: /經界/ })).toHaveAttribute('aria-checked', 'true');
    await expect(page.locator('.pv-stage .ip-chead.es-CH-05').first()).toBeVisible({ timeout: 60_000 });
    if (dir) {
        mkdirSync(dir, { recursive: true });
        await page.screenshot({ path: `${dir}/ui-chapter-picker.png` });
    }
    // 編號系統：改成兩位數
    await page.getByText('編號系統', { exact: true }).click();
    await page.getByLabel('章號格式').selectOption('pad2');
    await expect(page.locator('.pv-stage .ip-chead .ip-cnum-t').first()).toHaveText(/^0\d$/, { timeout: 60_000 });
    await page.reload();
    await expect(page.locator('.pv-stage .ip-chead.es-CH-05').first()).toBeVisible({ timeout: 60_000 });
    expect(errors).toEqual([]);
});
test('目錄樣式挑選器：在書前與頁碼分頁選一款，預覽的目錄條目換成該款', async ({ page }) => {
    test.setTimeout(120_000);
    const errors = [];
    page.on('pageerror', (e) => errors.push(e.message));
    const id = await newBook(page, true);
    await page.goto(`/#/p/${id}/layout/pages`);
    await page.getByText('目錄樣式', { exact: true }).click();
    const gallery = page.getByRole('radiogroup', { name: '目錄樣式' });
    await expect(gallery.locator('.ip-page .ip-toc').first()).toBeVisible({ timeout: 30_000 });
    await gallery.getByRole('radio', { name: /格錄/ }).click();
    await expect(page.locator('.pv-stage .ip-toc.es-TOC-11').first()).toBeVisible({ timeout: 60_000 });
    if (dir) {
        mkdirSync(dir, { recursive: true });
        await page.screenshot({ path: `${dir}/ui-toc-picker.png` });
    }
    expect(errors).toEqual([]);
});
