import { expect, test } from '@playwright/test';
import { mkdirSync, readFileSync } from 'node:fs';
import { newBook } from './helpers';
const dir = process.env.PROOF_DIR;
test('樣式工作室：另存自訂樣式、收藏、改名、刪除檢查、匯出匯入；換模板時全部重設', async ({ page }) => {
    test.setTimeout(180_000);
    const errors = [];
    page.on('pageerror', (e) => errors.push(e.message));
    const id = await newBook(page, true);
    await page.goto(`/#/p/${id}/layout/chapters`);
    await page.getByText('章首設計', { exact: true }).click();
    const gallery = page.getByRole('radiogroup', { name: '章首頁樣式' });
    await expect(gallery.locator('.ip-page .ip-chead').first()).toBeVisible({ timeout: 30_000 });
    await gallery.getByRole('radio', { name: /經界/ }).click();
    await expect(page.locator('.pv-stage .ip-chead.es-CH-05').first()).toBeVisible({ timeout: 60_000 });
    // 另存：該範圍改用自訂樣式，預覽外觀不變
    await page.getByRole('button', { name: '另存為自訂樣式' }).first().click();
    await page.getByLabel('自訂樣式名稱').fill('本社章首');
    await page.getByRole('button', { name: '儲存', exact: true }).click();
    await expect(gallery.getByRole('radio', { name: /本社章首/ })).toHaveAttribute('aria-checked', 'true');
    await expect(page.locator('.pv-stage .ip-chead.es-CH-05').first()).toBeVisible({ timeout: 60_000 });
    await page.getByRole('button', { name: '☆ 收藏這款' }).first().click();
    await expect(page.getByRole('button', { name: '★ 取消收藏' }).first()).toBeVisible();
    await expect(gallery.getByRole('radio', { name: /已收藏本社章首/ })).toBeVisible();
    // 收藏的排在母版設計之後
    await expect(gallery.getByRole('radio').nth(1)).toHaveAccessibleName(/本社章首/);
    // 樣式庫：仍在使用中不能刪
    await page.getByText('樣式庫', { exact: true }).click();
    const nameInput = page.getByLabel('章首頁自訂樣式名稱');
    await expect(nameInput).toHaveValue('本社章首');
    await page.getByRole('button', { name: '刪除' }).click();
    await expect(page.getByRole('alert').filter({ hasText: '仍在使用中' })).toBeVisible();
    if (dir) {
        mkdirSync(dir, { recursive: true });
        await page.screenshot({ path: `${dir}/ui-style-library.png` });
    }
    // 匯出
    const [dl] = await Promise.all([page.waitForEvent('download'), page.getByRole('button', { name: '匯出樣式檔' }).click()]);
    const json = readFileSync((await dl.path()), 'utf8');
    expect(JSON.parse(json)).toMatchObject({ format: 'psg-editorial-styles', presets: [{ name: '本社章首', base: 'CH-05', kind: 'chapter' }] });
    // 改名：按 Enter 寫入，挑選器跟著換
    await nameInput.fill('本社章首・甲');
    await nameInput.press('Enter');
    await expect(gallery.getByRole('radio', { name: /本社章首・甲/ })).toBeVisible();
    // 匯入：同一份檔案再匯入一次，ID 換新、成為第二款
    await page.getByLabel('選擇樣式檔').setInputFiles({ name: 'styles.json', mimeType: 'application/json', buffer: Buffer.from(json) });
    await expect(page.getByRole('status').filter({ hasText: '已匯入 1 款樣式' })).toBeVisible();
    await expect(page.getByLabel('章首頁自訂樣式名稱')).toHaveCount(2);
    // 換模板：全部重設 → 章首回到新模板預設，樣式庫保留
    await page.goto(`/#/p/${id}/layout/design`);
    const resetMode = page.getByRole('radiogroup', { name: '換模板時的正文樣式' }).getByRole('radio', { name: '全部重設' });
    await resetMode.click();
    await expect(resetMode).toHaveAttribute('aria-checked', 'true');
    const title = await page.locator('.ip-gallery [role="radio"][aria-checked="false"]').first().getAttribute('title');
    const target = page.locator(`.ip-gallery [role="radio"][title="${title}"]`);
    await target.click();
    await expect(target).toHaveAttribute('aria-checked', 'true');
    await expect(page.locator('.pv-stage .ip-page').first()).toBeVisible({ timeout: 60_000 });
    await expect(page.locator('.pv-stage .ip-chead.es-CH-05')).toHaveCount(0, { timeout: 60_000 });
    await expect(page.locator('.save-state')).toHaveText('已儲存', { timeout: 15_000 });
    await page.reload();
    await page.goto(`/#/p/${id}/layout/chapters`);
    await expect(page.locator('.es-current').first()).toHaveText(/目前：母版設計/);
    // 收合狀態會記住；樣式庫前面已經打開過
    await expect(page.getByLabel('章首頁自訂樣式名稱')).toHaveCount(2);
    expect(errors).toEqual([]);
});
