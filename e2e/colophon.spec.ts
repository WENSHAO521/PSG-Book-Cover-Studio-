import { expect, test, type Page } from '@playwright/test';
import { PDFDocument } from 'pdf-lib';

async function openFixture(page: Page, origin: string, reducedToOne = false) {
  await page.goto(origin + '/');
  const id = await page.evaluate(async ({ projects, booksets, interiors, storage, reducedToOne }) => {
    const { createProject, createVolume } = (await import(projects)) as typeof import('../src/core/project');
    const { defaultBookSet } = (await import(booksets)) as typeof import('../src/core/bookset');
    const { createChapter, ensureInterior } = (await import(interiors)) as typeof import('../src/core/interior');
    const { saveProject } = (await import(storage)) as typeof import('../src/core/storage');
    const project = createProject('sample');
    project.content.titleLine1 = '中国发展战略与政策实践';
    project.content.titleLine2 = '多卷本学术出版示例';
    project.content.titleConnector = '与';
    project.content.subtitle = '“十五五”时期的体制机制改革与现代化路径探索';
    project.content.contributors = ['宋成文', '吴梦舟', '王昕萌', '徐荣利', '陈霏霏'].map((name, i) => ({ id: 'a' + i, kind: 'person' as const, name, bio: '', roles: [{ role: 'compiler-author' as const }] }));
    project.content.colophon.date = '2027.1';
    project.content.colophon.notice = '版权所有，侵权必究。';
    const first = project.volumes[0]!;
    first.label = '上册';
    first.isbn = '';
    first.spec.pages = 160;
    project.volumes.push(createVolume(first.spec, '下册'));
    project.set = { ...defaultBookSet(), isbn: '978-7-01-026817-0', autoPrice: false, price: 'HKD 298' };
    // 智能版權頁 2.0：格式有效的書號須確認正式獲配才可正式輸出
    project.content.colophon.isbnRecords = [{ isbn: '9787010268170', product: 'set', agency: '測試編配機構', registrant: '全景印務', title: '', date: '2026-12-01', evidence: '', confirmed: true }];
    if (reducedToOne) {
      project.volumes.pop();
      first.wordCount = '296 千字';
      project.content.colophon.wordCount = '394 千字';
    }
    const interior = ensureInterior(project);
    interior.chapters = [createChapter('# 研究导论\n\n本章討論中國公共政策與現代化。Public administration.', 0)];
    interior.front.toc = false;
    interior.front.setToc = 'off';
    await saveProject(project);
    return project.id;
  }, {
    reducedToOne, projects: '/src/core/project.ts', booksets: '/src/core/bookset.ts', interiors: '/src/core/interior.ts', storage: '/src/core/storage.ts',
  });
  await page.goto(origin + '/#/p/' + id + '/info/colophon');
  await expect(page.locator('.cp-preview .cp-page')).toBeVisible({ timeout: 15_000 });
  return id;
}

async function printProof(page: Page, button: string, block: string, path: string) {
  await page.evaluate(() => { window.print = () => { document.body.dataset.proofPrint = 'ready'; }; });
  await page.getByRole('button', { name: button, exact: true }).click();
  const printBlock = page.locator('#print-root ' + block);
  await expect(printBlock).toHaveCount(1);
  await expect(page.locator('body')).toHaveAttribute('data-proof-print', 'ready');
  const contents = await printBlock.innerHTML();
  const pdf = await PDFDocument.load(await page.pdf({ path, printBackground: true, preferCSSPageSize: true }));
  const size = pdf.getPage(0).getSize();
  await page.evaluate(() => {
    delete document.body.dataset.proofPrint;
    window.dispatchEvent(new Event('afterprint'));
  });
  return { contents, pages: pdf.getPageCount(), ...size };
}

test('編目、授權、分冊封底、全套、內文與 PDF 共用版權頁資料', async ({ page, baseURL }, info) => {
  const origin = new URL(baseURL!).origin;
  const id = await openFixture(page, origin);
  const preview = page.locator('.cp-preview .cp');
  const standardStatement = page.getByLabel('標準聲明正文');
  await expect(standardStatement).toHaveValue(/^版权所有。/);
  await expect(standardStatement).toHaveAttribute('readonly', '');
  await expect(preview.locator('.cp-cip-head')).toHaveText('出版者编目');
  await page.getByLabel('版權頁語言', { exact: true }).selectOption('zh-Hant');
  await expect(preview.locator('.cp-cip-head')).toHaveText('出版者編目');
  await expect(standardStatement).toHaveValue(/^版權所有。/);
  await page.getByLabel('版權頁語言', { exact: true }).selectOption('en');
  await expect(preview.locator('.cp-cip-head')).toHaveText("Publisher's cataloging data");
  await expect(standardStatement).toHaveValue(/^All rights reserved\./);
  await page.getByLabel('版權頁語言', { exact: true }).selectOption('zh-Hans');
  await page.getByLabel('編目模式').selectOption('official');
  await expect(preview.locator('.cp-cip')).toHaveCount(0);
  await page.getByLabel('匯入 CIP 原文（UTF-8 文字檔）').setInputFiles({
    name: 'cip.txt', mimeType: 'text/plain', buffer: Buffer.from('核發原文\n\nOfficial text'),
  });
  await expect(preview.locator('.cp-cip')).toHaveCount(0);
  await page.getByLabel('編目機構').fill('Fixture Library');
  await page.getByLabel('來源資訊').fill('https://example.org/catalog/1');
  await page.getByLabel('確認核發來源與編目原文').check();
  await expect(preview.locator('.cp-cip')).toContainText('Official text');
  await expect(page.getByLabel('官方 CIP 原文')).toHaveCount(0);
  await page.getByLabel('編目模式').selectOption('none');
  await expect(preview.locator('.cp-cip')).toHaveCount(0);
  await page.getByLabel('編目模式').selectOption('publisher');
  await page.getByLabel('版權聲明方式').selectOption('reserved');
  await expect(preview.locator('.cp-notice')).toContainText('版权所有。');
  await expect(page.getByLabel('確認作品權利人與版權年份')).toHaveCount(0);
  await expect(page.getByLabel('確認版本權利適用、權利人與首次出版年份')).toHaveCount(0);
  const authorAction = page.getByRole('button', { name: '以作者名單填入權利人欄位' });
  const rightsRecords = page.locator('.cp-form .cp-rights-record');
  await expect(rightsRecords).toHaveCount(2);
  await expect(rightsRecords.nth(0).locator('.cp-rights-holder button')).toBeVisible();
  await expect(rightsRecords.nth(1).locator('.cp-rights-holder button')).toBeVisible();
  const gap = await rightsRecords.evaluateAll((records) => records[1]!.getBoundingClientRect().top - records[0]!.getBoundingClientRect().bottom);
  expect(gap).toBeGreaterThanOrEqual(12);
  await authorAction.click();
  await expect(page.getByLabel('確認作品權利人與版權年份')).toHaveCount(0);
  await expect(page.getByLabel('作品著作權年份')).toHaveAttribute('placeholder', '2027');
  await expect(page.getByLabel('作品著作權年份')).toHaveValue('');
  await expect(preview.locator('.cp-notice')).toContainText('作品版权 © 2027');
  await expect(page.getByLabel('確認作品權利人與版權年份')).toHaveCount(0);
  await expect(page.getByLabel('版本首次出版年份')).toHaveAttribute('placeholder', '2027');
  await expect(page.getByLabel('版本首次出版年份')).toHaveValue('');
  await page.getByRole('button', { name: '以法定出版者填入版本權利人欄位' }).click();
  await expect(preview.locator('.cp-notice')).toContainText('排印编排版权 © 2027');
  await expect(page.getByLabel('確認版本權利適用、權利人與首次出版年份')).toHaveCount(0);
  await page.getByRole('button', { name: '使用 PSG 版權與授權政策網址' }).click();
  await page.getByLabel('出版資訊區塊順序').selectOption('international');
  await expect(preview.locator(':scope > :first-child')).toHaveClass('cp-notice');
  await expect(preview.locator('.cp-notice')).toContainText('作品版权 © 2027');
  await expect(preview.locator('.cp-notice')).toContainText('陈霏霏');
  const paragraphs = preview.locator('.cp-notice p');
  await expect(paragraphs).toHaveCount(3);
  await expect(paragraphs.nth(0)).toContainText('作品版权 © 2027');
  await expect(paragraphs.nth(0)).toContainText('排印编排版权 © 2027');
  await expect(paragraphs.nth(0).locator('br')).toHaveCount(1);
  await expect(paragraphs.nth(1)).toContainText('版权所有。');
  await expect(paragraphs.nth(2)).toContainText('版权与授权：');
  await expect(preview.locator('.cp-notice')).toContainText('除《版权条例》（第528章）准许（包括公平处理）或现有许可授权的使用外');

  const mode = page.getByLabel('版權聲明方式');
  await mode.selectOption('cc');
  const ccNotice = page.getByLabel('Creative Commons 聲明正文');
  const ccConfirmation = page.getByLabel('確認作品內容適用此 Creative Commons 授權');
  await expect(ccNotice).toHaveValue(/BY-NC-ND 4\.0/);
  await expect(preview.locator('.cp-notice')).toContainText('BY-NC-ND 4.0');
  await expect(page.getByRole('status').filter({ hasText: '授權草稿預覽' })).toBeVisible();
  await ccConfirmation.check();
  await expect(page.getByRole('status').filter({ hasText: '授權草稿預覽' })).toHaveCount(0);
  await expect(preview.locator('.cp-notice')).toContainText('BY-NC-ND 4.0');
  await page.getByLabel('Creative Commons 授權', { exact: true }).selectOption('CC0');
  await expect(ccNotice).toHaveValue(/publicdomain\/zero\/1\.0/);
  await expect(ccConfirmation).not.toBeChecked();
  await ccConfirmation.check();
  await expect(preview.locator('.cp-notice')).toContainText('CC0 1.0');
  await mode.selectOption('custom');
  await expect(ccNotice).toHaveCount(0);
  await expect(standardStatement).toHaveCount(0);
  const notice = page.getByLabel('自訂版權聲明');
  await expect(notice).toHaveValue('版权所有，侵权必究。');
  await notice.fill('');
  await page.getByRole('button', { name: '帶入標準聲明供修改' }).click();
  await expect(notice).toHaveValue(/除《版权条例》（第528章）准许（包括公平处理）或现有许可授权的使用外/);
  await notice.fill('');
  await mode.selectOption('reserved');
  await mode.selectOption('custom');
  await expect(notice).toHaveValue(/除《版权条例》（第528章）准许（包括公平处理）或现有许可授权的使用外/);
  // 長聲明：自動適配後仍放不下 → 分頁，不截斷、不報溢出（25 段各不相同，去重不會合併）
  await notice.fill(Array.from({ length: 25 }, (_, i) => '第' + (i + 1) + '段 測試文字 Long text for testing. '.repeat(12)).join('\n\n'));
  await expect(page.locator('.cp-preview-pages')).not.toHaveAttribute('data-pages', '1');
  await expect(page.locator('.cpf-report li[data-step="split"]')).toBeVisible();
  await expect(page.locator('.cp-preview-pages')).toContainText('第25段');
  await expect(page.getByRole('alert').filter({ hasText: '超出版心' })).toHaveCount(0);
  await notice.fill('版权所有，侵权必究。');
  await expect(preview.locator('.cp-notice')).toContainText('版权所有，侵权必究。');
  await expect(preview.locator('.cp-notice')).not.toContainText('除《版权条例》（第528章）准许（包括公平处理）或现有许可授权的使用外');
  await page.getByLabel('版權聲明方式').selectOption('reserved');
  await expect(page.getByRole('alert')).toHaveCount(0);
  // 正文排版完成後頁數會自動寫入開本（版權頁的頁數、印張跟著變），先排一次再取版權頁內容
  await page.goto(origin + '/#/p/' + id + '/layout/design');
  await expect(page.locator('.ip-preview .kind-colophon .cp')).toHaveCount(1, { timeout: 20_000 });
  await page.waitForTimeout(500);
  await page.goto(origin + '/#/p/' + id + '/info/colophon');
  await expect(preview).toBeVisible();
  await page.evaluate(() => document.fonts.ready.then(() => true));
  await page.locator('.cp-preview .cp-page').screenshot({ path: info.outputPath('colophon-after-screen.png') });

  const expected = await preview.innerHTML();
  const single = await printProof(page, '列印版權頁 PDF', '.cp', info.outputPath('colophon-after.pdf'));
  expect(single.contents).toBe(expected);
  expect(single.pages).toBe(1);
  expect(single.width).toBeGreaterThan(200);
  expect(single.height).toBeGreaterThan(single.width);

  await page.goto(origin + '/#/p/' + id + '/cover/back');
  await expect(page.locator('[data-panel="back"] .cm-isbn', { hasText: '全套' }).first()).toBeVisible();
  await page.goto(origin + '/#/p/' + id + '/info/set');
  await expect(page.locator('.cp-card .cp')).toHaveCount(1);
  expect(await page.locator('.cp-card .cp').innerHTML()).toBe(expected);
  await page.goto(origin + '/#/p/' + id + '/layout/design');
  await expect(page.locator('.ip-preview .kind-colophon .cp')).toHaveCount(1, { timeout: 20_000 });
  expect(await page.locator('.ip-preview .kind-colophon .cp').innerHTML()).toBe(expected);
  await page.getByRole('button', { name: '輸出正文', exact: true }).click();
  const interior = await printProof(page, '列印為 PDF', '.kind-colophon .cp', info.outputPath('colophon-interior.pdf'));
  expect(interior.contents).toBe(expected);
  expect(interior.pages).toBeGreaterThan(1);
  expect(Math.abs(interior.width - single.width)).toBeLessThan(2);
  expect(Math.abs(interior.height - single.height)).toBeLessThan(2);
});

test('權利聲明可從版權頁設定連結到章首並隨權利變更重排', async ({ page, baseURL }, info) => {
  const origin = new URL(baseURL!).origin;
  const id = await openFixture(page, origin);
  const url = origin + '/#/p/' + id;
  await page.getByLabel('顯示專業出版欄位').check();
  await page.getByRole('button', { name: '新增權利紀錄' }).click();
  await page.getByLabel('章節或材料').fill('研究導論');
  await page.getByLabel('權利人', { exact: true }).fill('作者');
  await page.getByLabel('授權來源或合同依據').fill('私人合同');
  await page.getByLabel('聲明位置').selectOption({ label: '章節 · 上册 · 研究导论' });
  await page.getByLabel('公開聲明', { exact: true }).fill('Chapter © Author');
  await page.getByLabel('確認權利紀錄與公開聲明').check();
  await expect(page.locator('.cp-preview .cp')).not.toContainText('Chapter © Author');
  await page.goto(url + '/layout/design');
  const credit = page.locator('.ip-preview .ip-chead .ip-rights-credit');
  await expect(credit).toHaveText('Chapter © Author', { timeout: 20_000 });
  await page.goto(url + '/info/colophon');
  await page.getByLabel('顯示專業出版欄位').check();
  await page.getByLabel('公開聲明', { exact: true }).fill('Revised chapter credit');
  await page.getByLabel('確認權利紀錄與公開聲明').check();
  await page.goto(url + '/layout/design');
  await expect(credit).toHaveText('Revised chapter credit', { timeout: 20_000 });
  await page.getByRole('button', { name: '輸出正文', exact: true }).click();
  const proof = await printProof(page, '列印為 PDF', '.ip-chead', info.outputPath('chapter-rights.pdf'));
  expect(proof.contents).toContain('Revised chapter credit');
  expect(proof.contents).not.toContain('私人合同');
});

test('多冊改成單冊後，內文統計更新版權頁和 PDF 字數', async ({ page, baseURL }, info) => {
  const origin = new URL(baseURL!).origin;
  const id = await openFixture(page, origin, true);
  const colophon = origin + '/#/p/' + id + '/info/colophon';
  const row = page.locator('.cp-preview .cp-rows > div').filter({ has: page.getByText('字数', { exact: true }) }).locator('dd');
  await expect(row).toHaveText('296 千字');
  await page.goto(origin + '/#/p/' + id + '/layout/pages');
  await page.getByRole('button', { name: '字數寫入版權頁', exact: true }).click();
  await page.goto(colophon);
  await expect(row).toHaveText('1 千字');
  const proof = await printProof(page, '列印版權頁 PDF', '.cp', info.outputPath('single-volume-words.pdf'));
  expect(proof.contents).toContain('<dt>字数</dt><dd>1 千字</dd>');
});

test('整改前同一書稿的 PDF 校樣', async ({ page }, info) => {
  const baseline = process.env.PSG_COLOPHON_BASELINE;
  test.skip(!baseline, '只有提供基準開發伺服器時才產生整改前校樣');
  await openFixture(page, baseline!);
  await expect(page.locator('.cp-preview .cp-cip-head')).toHaveText('出版者编目');
  await page.evaluate(() => document.fonts.ready.then(() => true));
  await page.locator('.cp-preview .cp-page').screenshot({ path: info.outputPath('colophon-before-screen.png') });
  const proof = await printProof(page, '列印版權頁 PDF', '.cp', info.outputPath('colophon-before.pdf'));
  expect(proof.pages).toBe(1);
});
