import { expect, type Page } from '@playwright/test';

/** 在書庫新建一本範例書，回傳書稿 ID。預設不帶範例正文（各測試自己載入）；withText 為 true 時帶入。 */
export async function newBook(page: Page, withText = false): Promise<string> {
  await page.goto('/#/');
  await page.getByRole('button', { name: /新建/ }).first().click();
  // PR 對照測試會在舊版（基準分支）上跑同一個流程，舊版沒有這個勾選框
  const create = page.getByRole('button', { name: '建立並開始編輯' });
  await create.waitFor();
  const sample = page.getByLabel(/同時放入範例正文/);
  if (!withText && (await sample.count())) await sample.uncheck();
  await create.click();
  await page.waitForURL(/#\/p\//);
  return decodeURIComponent(page.url().split('#/')[1]!.split('/')[1]!);
}

/**
 * 在版權頁記錄每個書號的正式獲配資料並確認。範例書號只是格式有效，
 * 未確認前正式輸出（版權頁、交印內文、EPUB）會被擋下。
 */
export async function confirmIsbns(page: Page, id: string): Promise<void> {
  await page.goto(`/#/colophon/${id}`);
  const recs = page.locator('.isbn-rec[data-isbn-state="format-valid"]');
  await page.locator('.isbn-rec').first().waitFor();
  for (let n = await recs.count(); n > 0; n--) {
    const rec = recs.first();
    const agency = rec.getByLabel(/書號編配機構$/);
    if (!(await agency.inputValue())) await agency.fill('測試編配機構');
    await rec.getByRole('button', { name: '填入出版者' }).click();
    await rec.locator('input[type="date"]').fill('2026-11-20');
    await rec.getByText('已核對獲配通知').click();
    await expect(recs).toHaveCount(n - 1);
  }
  // The UI updates before the debounced save lands. Wait for storage, so a test that
  // loads and re-saves the project next does not overwrite the confirmation.
  await expect.poll(() => page.evaluate(async (id) => {
    const storage = '/src/core/storage.ts', isbn = '/src/core/isbn.ts';
    const { loadProject } = await import(storage) as typeof import('../src/core/storage');
    const { isbnUses, isbnAssignmentStatus } = await import(isbn) as typeof import('../src/core/isbn');
    const project = await loadProject(id);
    return !!project && isbnUses(project).every((use) => isbnAssignmentStatus(project.content.colophon.isbnRecords, use) !== 'format-valid');
  }, id), { timeout: 15000 }).toBe(true);
}

/** 正文排版右欄先是總覽；點一組（如「字體與間距」）才展開該組設定。 */
export async function openLayoutGroup(page: Page, name: string | RegExp): Promise<void> {
  await page.locator('.lo-panel .lo-row', { hasText: name }).click();
  await expect(page.locator('.lo-title')).toBeVisible();
}
