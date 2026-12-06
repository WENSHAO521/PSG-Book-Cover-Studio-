import { expect, test } from '@playwright/test';
/**
 * 智能版權頁 2.0：《中國官僚政治研究——2027年校勘整理本》跨法域發行。
 * 原著在香港、內地按測試資料屬公有領域；在美國另有權利狀態。權利設定只是測試資料，不是法律結論。
 */
const shots = process.env.PSG_SHOTS;
test('多法域權利矩陣、出版合規檢查、ISBN 正式獲配與正式輸出阻擋', async ({ page }) => {
    await page.goto('/');
    const id = await page.evaluate(async ({ projects, storage }) => {
        const { createProject } = (await import(projects));
        const { saveProject } = (await import(storage));
        const p = createProject('sample', undefined, undefined, 'tc');
        p.content.titleLine1 = '中國官僚政治研究';
        p.content.titleLine2 = '';
        p.content.titleConnector = '';
        p.content.subtitle = '2027年校勘整理本';
        p.content.contributors = [
            { id: 'e1', kind: 'person', name: '王亞南', bio: '', roles: [{ role: 'original-author' }], died: '1969' },
            { id: 'e2', kind: 'person', name: '宋成文', bio: '', roles: [{ role: 'collator' }, { role: 'introduction' }] },
        ];
        p.content.original = {
            title: '中國官僚政治研究', authorIds: ['e1'], authorText: '', firstPublished: '1948', firstPublishedConfirmed: true, publisher: '時代文化出版社', place: '上海',
            edition: '1948年初版', baseText: '1948年時代文化出版社初版', collated: '1981年中國社會科學出版社版', editionYear: '2027', notes: '', sources: '', identifier: '',
            history: [{ year: '1981', label: '新版', publisher: '中國社會科學出版社' }],
        };
        p.content.colophon.jurisdiction = 'HK';
        p.content.colophon.date = '2027.1';
        p.content.colophon.distributionMarkets = 'HK, CN, US';
        p.volumes[0].isbn = '978-962-000-000-3';
        Object.assign(p.content.colophon.rights, { mode: 'records', publicationType: 'critical-edition', publisher: '全景學術集團有限公司', records: [] });
        await saveProject(p);
        return p.id;
    }, { projects: '/src/core/project.ts', storage: '/src/core/storage.ts' });
    await page.goto('/#/p/' + id + '/info/colophon');
    const box = page.locator('[data-field-wrap="rights-records"]');
    await expect(box).toBeVisible({ timeout: 20_000 });
    const panel = page.locator('.cmp');
    await expect(panel).toHaveAttribute('data-blocked', 'true');
    // 智能配置：三個發行地區各一筆原著紀錄（逐法域判定），另有學術整理、導讀、排印編排
    await box.getByRole('button', { name: '智能配置版權頁' }).click();
    await expect(box.locator('.rr-result')).toContainText('新增 6 筆');
    const matrix = box.locator('table.rm');
    await expect(matrix).toBeVisible();
    await expect(matrix.locator('thead th')).toHaveText(['權利範圍', '中國香港', '中國內地', '美國']);
    await expect(panel).toContainText('格式有效，但尚未確認正式獲配');
    // 香港、內地：公有領域（依據、地區、人工確認）；美國：受著作權保護（只作示範）
    const cards = box.locator('.rr-card');
    for (const [i, basis] of [[0, '測試資料：作者1969年逝世；《版權條例》第17條，保護期至2019年底屆滿'], [1, '測試資料：作者1969年逝世；《著作權法》第23條，保護期至2019年12月31日']]) {
        await cards.nth(i).getByLabel(`權利紀錄 ${i + 1} 狀態`).selectOption('public-domain');
        await cards.nth(i).getByLabel(`權利紀錄 ${i + 1} 依據`).fill(basis);
        await cards.nth(i).getByLabel(`權利紀錄 ${i + 1} 公有領域依據類別`).selectOption('term-expired');
        await cards.nth(i).getByText('我已核對此權利紀錄').click();
    }
    await expect(matrix.locator('td[data-region="HK"]').first()).toContainText('公有領域');
    await expect(matrix.locator('td[data-region="US"]').first()).toContainText('待確認');
    // 美國的原著仍待確認 → 阻擋輸出
    await expect(panel).toHaveAttribute('data-blocked', 'true');
    if (shots) {
        await panel.scrollIntoViewIfNeeded();
        await panel.screenshot({ path: shots + '/01-出版合規檢查-阻擋.png' });
        await box.locator('.rm-wrap').screenshot({ path: shots + '/02-多法域權利矩陣.png' });
    }
    // 不在美國發行：取消勾選美國後，美國的原著紀錄變成「可能已不適用」，只提示不刪除
    await page.getByRole('checkbox', { name: '美國' }).uncheck();
    await expect(cards.nth(2).locator('.rr-stale')).toBeVisible();
    await cards.nth(2).getByRole('button', { name: '移除這筆紀錄' }).click();
    await expect(cards).toHaveCount(5);
    // 確認其他紀錄
    for (let i = 2; i < 5; i++) {
        const card = cards.nth(i);
        if (await card.getByText('我已核對此權利紀錄').count() === 0)
            await card.locator('.rr-toggle').click();
        await card.getByText('我已核對此權利紀錄').click();
    }
    // ISBN：記錄編配機構與獲配資料並確認
    const isbn = page.locator('.isbn-rec').first();
    await expect(isbn).toHaveAttribute('data-isbn-state', 'format-valid');
    await expect(isbn.getByLabel('印刷版書號編配機構')).toHaveValue('香港公共圖書館書刊註冊組');
    await isbn.getByRole('button', { name: '填入出版者' }).click();
    await isbn.getByLabel('印刷版書號獲配日期').fill('2026-11-20');
    await isbn.getByText('已核對獲配通知').click();
    await expect(isbn).toHaveAttribute('data-isbn-state', 'assigned');
    await expect(panel).toHaveAttribute('data-blocked', 'false');
    await expect(panel.locator('.rr-state')).toHaveText('可以正式輸出');
    const notice = page.locator('.cp-preview .cp-notice');
    await expect(notice).toContainText('在中國香港、中國內地屬公有領域');
    await expect(notice).toContainText('不及於原著文本');
    await expect(notice).toContainText('《版權條例》（第528章）准許（包括公平處理）');
    await expect(notice).not.toContainText('著作權');
    expect(await notice.innerText()).not.toMatch(/©[^\n]*王亞南/);
    // 版本資訊不重複：本版年份與出版年份相同、底本與原版本不同
    const rows = page.locator('.cp-preview .cp-rows');
    await expect(rows).toContainText('1981年中國社會科學出版社新版');
    await expect(rows).not.toContainText('本版年份');
    await expect(rows).not.toContainText('原著書名');
    await expect(rows).not.toContainText('原著版次');
    if (shots) {
        await panel.scrollIntoViewIfNeeded();
        await panel.screenshot({ path: shots + '/03-出版合規檢查-可以輸出.png' });
        await page.locator('.isbn-rec').first().scrollIntoViewIfNeeded();
        await page.locator('.isbn-rec').first().locator('.rr-toggle').click();
        await page.locator('.isbn-rec').first().screenshot({ path: shots + '/04-ISBN正式獲配.png' });
        await page.locator('.cp-preview-page').screenshot({ path: shots + '/05-版權頁預覽-校勘整理本.png' });
    }
});
