import { expect, test } from '@playwright/test';
import { mkdirSync } from 'node:fs';
import { newBook } from './helpers';

const dir = process.env.PROOF_DIR;

test('目錄名稱：點選古籍名稱「目次」，預覽的目錄標題跟著換；疏排拉開字距，重新整理後保留', async ({ page }) => {
  test.setTimeout(120_000);
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  const id = await newBook(page, true);
  await page.goto(`/#/p/${id}/layout/pages`);
  const names = page.getByRole('group', { name: '目錄標題常用名稱' });
  await names.getByRole('button', { name: '目次', exact: true }).click();
  await expect(names.getByRole('button', { name: '目次', exact: true })).toHaveAttribute('aria-pressed', 'true');
  const title = page.locator('.pv-stage .ip-chead.kind-toc:not(.kind-settoc) .ip-ctitle').first();
  await expect(title).toHaveText('目次', { timeout: 60_000 });
  if (dir) { mkdirSync(dir, { recursive: true }); await page.screenshot({ path: `${dir}/toc-name-mulu.png` }); }
  await page.getByText('目錄標題疏排', { exact: true }).click();
  await expect(title.locator('.ip-tsp.is-sp2')).toHaveCount(1, { timeout: 60_000 });
  if (dir) { await title.scrollIntoViewIfNeeded(); await page.screenshot({ path: `${dir}/toc-name-spaced.png` }); }
  await expect(page.locator('.save-state')).toHaveText(/已儲存/, { timeout: 15_000 });
  await page.reload();
  await expect(page.locator('.pv-stage .ip-chead.kind-toc .ip-ctitle .ip-tsp').first()).toBeVisible({ timeout: 60_000 });
  expect(errors).toEqual([]);
});
