import { expect, test } from '@playwright/test';

/** 《中國官僚政治研究》校勘整理本：智能配置、上下移動、舊版權利衝突處理。 */
test('智能配置版權頁、權利紀錄上下移動、舊版權利資料停用與恢復', async ({ page }) => {
  await page.goto('/');
  const id = await page.evaluate(async ({ projects, storage }) => {
    const { createProject } = (await import(projects)) as typeof import('../src/core/project');
    const { saveProject } = (await import(storage)) as typeof import('../src/core/storage');
    const p = createProject('sample', undefined, undefined, 'tc');
    p.content.titleLine1 = '中國官僚政治研究';
    p.content.titleLine2 = ''; p.content.titleConnector = ''; p.content.subtitle = '';
    p.content.contributors = [
      { id: 'e1', kind: 'person', name: '王亞南', bio: '', roles: [{ role: 'original-author' }] },
      { id: 'e2', kind: 'person', name: '宋成文', bio: '', roles: [{ role: 'collator' }, { role: 'introduction' }] },
    ];
    p.content.colophon.jurisdiction = 'HK';
    p.content.colophon.date = '2027.1';
    Object.assign(p.content.colophon.rights, { mode: 'records', publicationType: 'critical-edition', publisher: '全景學術集團有限公司', workHolder: '王亞南', workYear: '1948', records: [] });
    await saveProject(p);
    return p.id;
  }, { projects: '/src/core/project.ts', storage: '/src/core/storage.ts' });
  await page.goto('/#/p/' + id + '/info/colophon');
  const box = page.locator('[data-field-wrap="rights-records"]');
  await expect(box).toBeVisible({ timeout: 20_000 });
  // 依權利紀錄生成時不顯示舊欄位
  await expect(page.getByLabel('作品著作權人')).toHaveCount(0);

  await box.getByRole('button', { name: '智能配置版權頁' }).click();
  await expect(box.locator('.rr-result')).toContainText('新增 4 筆');
  const cards = box.locator('.rr-card');
  await expect(cards).toHaveCount(4);
  await expect(cards.nth(1)).toHaveAttribute('data-auto', 'editorial');
  await expect(cards.nth(1).locator('.rr-summary')).toContainText('宋成文');
  // 開合紀錄使用與作者清單一致的透明交互表面，不影響權利狀態標記。
  const disclosure = cards.nth(1).locator('.rr-toggle');
  const originalExpanded = await disclosure.getAttribute('aria-expanded');
  await disclosure.hover();
  await expect(disclosure).toHaveCSS('background-color', 'rgba(0, 0, 0, 0)');
  await expect(disclosure.locator('.ui-disclosure-title')).toHaveCSS('text-decoration-line', 'underline');
  await page.mouse.down();
  await expect(disclosure).toHaveCSS('background-color', 'rgba(0, 0, 0, 0)');
  await page.mouse.up();
  await expect(disclosure).toHaveAttribute('aria-expanded', originalExpanded === 'true' ? 'false' : 'true');
  await disclosure.click();
  await expect(disclosure).toHaveAttribute('aria-expanded', originalExpanded!);
  // 重複執行不新增
  await box.getByRole('button', { name: '智能配置版權頁' }).click();
  await expect(cards).toHaveCount(4);

  // 上下移動
  await box.getByRole('button', { name: '權利紀錄 2 下移' }).click();
  await expect(cards.nth(2)).toHaveAttribute('data-auto', 'editorial');
  await box.getByRole('button', { name: '權利紀錄 3 上移' }).click();
  await expect(cards.nth(1)).toHaveAttribute('data-auto', 'editorial');
  await expect(box.getByRole('button', { name: '權利紀錄 1 上移' })).toBeDisabled();

  // 原著設為公有領域 → 舊欄位衝突；停用後衝突解除，原值可再啟用
  const original = cards.nth(0);
  await original.getByLabel('權利紀錄 1 狀態').selectOption('public-domain');
  const legacy = box.locator('.rr-legacy');
  await expect(legacy).toHaveAttribute('data-legacy-state', 'pending');
  await expect(legacy.locator('.rr-legacy-note')).toContainText('公有領域');
  await expect(legacy.locator('select option[value="original-work"]')).toHaveCount(0);
  await legacy.getByRole('button', { name: '停用' }).click();
  await expect(legacy).toHaveAttribute('data-legacy-state', 'disabled');
  await expect(box.locator('.note-warn[role="alert"]')).toHaveCount(0);
  await legacy.getByRole('button', { name: '清除（保留備份）' }).click();
  await expect(legacy).toHaveAttribute('data-legacy-state', 'cleared');
  await legacy.getByRole('button', { name: '從備份恢復' }).click();
  await expect(legacy).toHaveAttribute('data-legacy-state', 'pending');

  // 預覽是草稿：宋成文的整理與導讀合併，原著不出現 ©
  const preview = page.locator('.cp-preview .cp-notice');
  await expect(preview).toContainText('宋成文');
  await expect(preview).not.toContainText('© 1948');
});
