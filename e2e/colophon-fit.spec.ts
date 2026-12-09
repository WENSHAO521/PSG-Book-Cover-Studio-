import { expect, test, type Page } from '@playwright/test';
import { mkdirSync } from 'node:fs';
import { PDFDocument } from 'pdf-lib';

/**
 * 版權頁智能精簡與溢出處理。主要驗收案例：《中國官僚政治研究——2027年校勘整理本》，170×240 mm。
 * 權利設定只是測試資料，不是法律結論。設定 PSG_SHOTS 時另存截圖（視覺回歸比對用）。
 */
const shots = process.env.PSG_SHOTS;
if (shots) mkdirSync(shots, { recursive: true });

interface Variant { detail?: 'compact' | 'standard' | 'detailed'; fontSize?: number; language2?: 'en'; bilingual?: 'stack' | 'columns'; minFontSize?: number; allowSplit?: boolean; longNotes?: boolean }

async function openCase(page: Page, v: Variant = {}): Promise<string> {
  await page.goto('/');
  const id = await page.evaluate(async ({ v, projects, storage, interiors, rights }) => {
    const { createProject } = (await import(projects)) as typeof import('../src/core/project');
    const { saveProject } = (await import(storage)) as typeof import('../src/core/storage');
    const { createChapter, ensureInterior } = (await import(interiors)) as typeof import('../src/core/interior');
    const { emptyRightsRecord } = (await import(rights)) as typeof import('../src/core/rights');
    const p = createProject('sample', undefined, undefined, 'tc');
    p.content.titleLine1 = '中國官僚政治研究';
    p.content.titleLine2 = ''; p.content.titleConnector = ''; p.content.subtitle = '2027年校勘整理本';
    p.content.contributors = [
      { id: 'e1', kind: 'person', name: '王亞南', bio: '', roles: [{ role: 'original-author' }], died: '1969', names: { en: { display: 'Wang Yanan' } } },
      { id: 'e2', kind: 'person', name: '宋成文', bio: '', roles: [{ role: 'collator' }, { role: 'introduction' }], names: { en: { display: 'Song Chengwen' } } },
    ];
    p.content.original = {
      title: '中國官僚政治研究', authorIds: ['e1'], authorText: '', firstPublished: '1948', firstPublishedConfirmed: true, publisher: '時代文化出版社', place: '上海',
      edition: '1948年初版', baseText: '1948年時代文化出版社初版', collated: '1981年中國社會科學出版社版', editionYear: '2027', notes: '', sources: '', identifier: '',
      history: [{ year: '1948', label: '', publisher: '時代文化出版社' }, { year: '1981', label: '新版', publisher: '中國社會科學出版社' }],
    };
    const col = p.content.colophon;
    Object.assign(col, { jurisdiction: 'HK', date: '2027.1', distributionMarkets: 'HK', editor: '陳編輯', printer: '全景印務有限公司', edition: '2027年1月第1版', printing: '2027年1月第1次印刷' });
    const book = p.volumes[0]!;
    book.isbn = '978-962-000-000-3';
    // 頁數手動固定：正文排版不會改寫版權頁的頁數與印張，各處比較同一份內容
    book.spec = { ...book.spec, trimWidth: 170, trimHeight: 240, pages: 416, pagesManual: true };
    col.isbnRecords = [{ isbn: '9789620000003', product: 'print', volumeId: book.id, agency: '香港公共圖書館書刊註冊組', registrant: '全景學術集團有限公司', title: '', date: '2026-11-20', evidence: '', confirmed: true }];
    const rec = (id: string, scope: Parameters<typeof emptyRightsRecord>[1], extra: object) => ({ ...emptyRightsRecord(id, scope), confirmed: true, ...extra });
    Object.assign(col.rights, {
      mode: 'records', publicationType: 'critical-edition', publisher: '全景學術集團有限公司',
      records: [
        rec('r1', 'original-work', { contributorIds: ['e1'], status: 'public-domain', jurisdiction: 'HK', basis: '測試資料：作者1969年逝世，保護期屆滿', pdBasis: 'term-expired', verified: '2026-11-30' }),
        rec('r2', 'editorial', { contributorIds: ['e2'], status: 'copyright', holder: '宋成文', year: '2027' }),
        rec('r3', 'introduction', { contributorIds: ['e2'], status: 'copyright', holder: '宋成文', year: '2027' }),
        rec('r4', 'typography', { status: 'copyright', holder: '全景學術集團有限公司', year: '2027', jurisdiction: 'HK', medium: 'print' }),
        ...(v.longNotes ? Array.from({ length: 6 }, (_, i) => rec('t' + i, 'third-party', { status: 'licensed', holder: '第三方權利人' + (i + 1) + '（測試資料）', scopeNote: '第' + (i + 1) + '章插圖及其說明文字', basis: '測試授權書 2026-' + (i + 1) })) : []),
      ],
    });
    col.layout.typeTemplate = 'critical-edition';
    if (v.detail) col.layout.detail = v.detail;
    if (v.fontSize) col.layout.fontSize = v.fontSize;
    if (v.minFontSize) col.layout.minFontSize = v.minFontSize;
    if (v.allowSplit === false) col.layout.allowSplit = false;
    if (v.language2) { col.language2 = v.language2; col.bilingual = v.bilingual ?? 'stack'; }
    const interior = ensureInterior(p);
    interior.chapters = [createChapter('# 導讀\n\n本書據1948年時代文化出版社初版整理，參校1981年中國社會科學出版社版。', 0)];
    interior.front.toc = false;
    interior.front.setToc = 'off';
    await saveProject(p);
    return p.id;
  }, { v, projects: '/src/core/project.ts', storage: '/src/core/storage.ts', interiors: '/src/core/interior.ts', rights: '/src/core/rights.ts' });
  await page.goto('/#/p/' + id + '/info/colophon');
  await expect(page.locator('.cp-preview .cp-page').first()).toBeVisible({ timeout: 20_000 });
  // 版權頁字體載入完成後的量度才是正式結果
  await expect(page.locator('.cp-preview-pages')).toHaveAttribute('data-fonts-ready', 'true', { timeout: 20_000 });
  return id;
}

/** 每一頁的內容都在成品頁面內：沒有被裁切（scroll 不超出）、.cp 的下緣不超過頁面下緣。 */
async function expectInsidePages(page: Page, scope: string) {
  const report = await page.locator(scope + ' .cp-page').evaluateAll((pages) => pages.map((el) => {
    const box = el.getBoundingClientRect();
    const cp = el.querySelector('.cp')!.getBoundingClientRect();
    const size = parseFloat(getComputedStyle(el.querySelector('.cp')!).fontSize) * 72 / 96;
    return { page:el.getAttribute('data-page'), clipped: el.scrollHeight - el.clientHeight > 1 || el.scrollWidth - el.clientWidth > 1, top: cp.top - box.top, bottom: box.bottom - cp.bottom, size, scroll:[el.scrollWidth,el.scrollHeight], client:[el.clientWidth,el.clientHeight] };
  }));
  expect(report.length).toBeGreaterThan(0);
  for (const r of report) {
    expect(r.clipped,JSON.stringify(r)).toBe(false);
    expect(r.top).toBeGreaterThanOrEqual(-0.5);
    expect(r.bottom).toBeGreaterThanOrEqual(-0.5);
    expect(r.size).toBeGreaterThanOrEqual(6.5 - 0.01);
  }
  return report;
}

async function printColophon(page: Page, path: string) {
  await page.evaluate(() => { window.print = () => { document.body.dataset.proofPrint = 'ready'; }; });
  await page.getByRole('button', { name: '列印版權頁 PDF', exact: true }).click();
  await expect(page.locator('body')).toHaveAttribute('data-proof-print', 'ready');
  const blocks = await page.locator('#print-root .cp').evaluateAll((els) => els.map((e) => e.outerHTML));
  const pdf = await PDFDocument.load(await page.pdf({ path, printBackground: true, preferCSSPageSize: true }));
  const size = pdf.getPage(0).getSize();
  await page.evaluate(() => { delete document.body.dataset.proofPrint; window.dispatchEvent(new Event('afterprint')); });
  return { blocks, pages: pdf.getPageCount(), ...size };
}

const MM_PT = 72 / 25.4;

test('三種資訊輸出模式：主要驗收案例 170×240 mm', async ({ page }) => {
  await openCase(page);
  const rows = page.locator('.cp-preview .cp-rows');
  await expect(page.getByRole('radio', { name: /標準版/ })).toBeChecked();
  await expect(rows).toContainText('原著初版上海：時代文化出版社，1948年');
  await expect(rows).toContainText('底本與版本底本：原著初版本；參校：1981年中國社會科學出版社版');
  await expect(rows).toContainText('版次／印次2027年1月第1版　2027年1月第1次印刷');
  await expect(rows).not.toContainText('原出版者');
  await expectInsidePages(page, '.cp-preview');
  if (shots) await page.locator('.cp-preview-page').first().screenshot({ path: shots + '/01-標準版.png' });

  await page.getByRole('radio', { name: /精簡版/ }).check();
  await expect(rows).not.toContainText('責任編輯');
  await expect(rows).not.toContainText('成品尺寸');
  await expect(rows).toContainText('整理底本原著初版本');
  await expect(rows).toContainText('書號ISBN 978-962-000-000-3');
  await expect(page.locator('.cp-preview .cp-notice')).toContainText('不及於原著文本');
  if (shots) await page.locator('.cp-preview-page').first().screenshot({ path: shots + '/02-精簡版.png' });

  // 詳細版內容較多，170×240 用 9 pt 會溢出而自動合併；改用 7 pt 檢查不合併的詳細版
  await page.getByRole('radio', { name: /詳細版/ }).check();
  await page.getByLabel('字號', { exact: true }).fill('7');
  await page.getByLabel('字號', { exact: true }).blur();
  await expect(rows).toContainText('原出版者時代文化出版社');
  await expect(rows).toContainText('參校版本1981年中國社會科學出版社版');
  await expect(rows).toContainText('版本記錄1981年中國社會科學出版社新版');
  if (shots) await page.locator('.cp-preview-page').first().screenshot({ path: shots + '/03-詳細版.png' });

  // 逐欄隱藏：只影響印出
  await page.getByLabel('字號', { exact: true }).fill('9');
  await page.getByLabel('字號', { exact: true }).blur();
  await page.getByRole('radio', { name: /標準版/ }).check();
  // 逐欄顯示預設展開，每欄一個開關
  await page.getByLabel('網址顯示方式').uncheck();
  await expect(rows).not.toContainText('網址');
  await page.getByLabel('書號顯示方式', { exact: true }).uncheck();
  await expect(page.getByRole('alert').filter({ hasText: '已手動隱藏必要項目：書號' })).toBeVisible();
  await page.getByLabel('書號顯示方式', { exact: true }).check();
  if (shots) await page.locator('[data-field-wrap="colophon-fields"]').screenshot({ path: shots + '/04-逐欄顯示與隱藏.png' });
});

test('溢出處理：合併 → 間距 → 字號 → 雙語各一頁；預覽、獨立 PDF、正文書頁與整書 PDF 一致', async ({ page }, info) => {
  const id = await openCase(page, { detail: 'detailed', fontSize: 10.5, language2: 'en' });
  const report = page.locator('.cpf-report');
  await expect(report).toBeVisible();
  const steps = await report.locator('li').evaluateAll((li) => li.map((x) => x.getAttribute('data-step')));
  // 次序固定：先合併、再間距、最後字號
  expect(steps[0]).toBe('merge');
  expect(steps.filter((s) => s !== 'split')).toEqual(['merge', 'spacing', 'font'].slice(0, steps.filter((s) => s !== 'split').length));
  const pagesN = Number(await page.locator('.cp-preview-pages').getAttribute('data-pages'));
  // 雙語同頁放不下：每種語言各一頁，剛好兩頁
  expect(pagesN).toBe(2);
  const inside = await expectInsidePages(page, '.cp-preview');
  if (steps.includes('font') && !steps.includes('split')) expect(inside[0]!.size).toBeLessThan(10.5);
  if (shots) for (let i = 0; i < pagesN; i++) await page.locator('.cp-preview-page').nth(i).screenshot({ path: shots + '/05-溢出-自動適配-第' + (i + 1) + '頁.png' });

  const preview = await page.locator('.cp-preview .cp-page .cp').evaluateAll((els) => els.map((e) => e.outerHTML));
  const single = await printColophon(page, info.outputPath('fit-colophon.pdf'));
  expect(single.blocks).toEqual(preview);
  expect(single.pages).toBe(pagesN);
  expect(Math.abs(single.width - 170 * MM_PT)).toBeLessThan(2);
  expect(Math.abs(single.height - 240 * MM_PT)).toBeLessThan(2);

  await page.goto('/#/p/' + id + '/layout/design');
  const book = page.locator('.ip-preview .kind-colophon .cp');
  await expect(book).toHaveCount(pagesN, { timeout: 30_000 });
  expect(await book.evaluateAll((els) => els.map((e) => e.outerHTML))).toEqual(preview);
  await page.getByRole('button', { name: '輸出正文', exact: true }).click();
  await page.evaluate(() => { window.print = () => { document.body.dataset.proofPrint = 'ready'; }; });
  await page.getByRole('button', { name: '列印為 PDF', exact: true }).click();
  await expect(page.locator('body')).toHaveAttribute('data-proof-print', 'ready');
  expect(await page.locator('#print-root .kind-colophon .cp').evaluateAll((els) => els.map((e) => e.outerHTML))).toEqual(preview);
  const whole = await PDFDocument.load(await page.pdf({ path: info.outputPath('fit-interior.pdf'), printBackground: true, preferCSSPageSize: true }));
  expect(whole.getPageCount()).toBeGreaterThan(pagesN);
});

test('仍放不下：分為兩頁，字號恢復設定值，內容完整不截斷；關閉分頁時阻擋列印', async ({ page }, info) => {
  const id = await openCase(page, { detail: 'detailed', fontSize: 13, minFontSize: 12, language2: 'en', longNotes: true });
  const report = page.locator('.cpf-report');
  await expect(report.locator('li[data-step="split"]')).toBeVisible();
  await expect(report).not.toHaveAttribute('data-fit-overflow', 'true');
  const pages = page.locator('.cp-preview .cp-page');
  const n = await pages.count();
  expect(n).toBeGreaterThanOrEqual(2);
  const inside = await expectInsidePages(page, '.cp-preview');
  for (const r of inside) expect(Math.abs(r.size - 13)).toBeLessThan(0.05);
  // 內容完整：所有第三方權利聲明、兩種語言都在
  const all = (await pages.allInnerTexts()).join('\n');
  for (let i = 1; i <= 6; i++) expect(all).toContain('第三方權利人' + i);
  expect(all).toContain('no copyright-protected part of this publication');
  expect(all).toContain('原著初版');
  await expect(page.getByRole('alert').filter({ hasText: '超出版心' })).toHaveCount(0);
  if (shots) for (let i = 0; i < n; i++) await page.locator('.cp-preview-page').nth(i).screenshot({ path: shots + '/06-溢出-分頁-第' + (i + 1) + '頁.png' });

  const single = await printColophon(page, info.outputPath('split-colophon.pdf'));
  expect(single.pages).toBe(n);
  await page.goto('/#/p/' + id + '/layout/design');
  await expect(page.locator('.ip-preview .kind-colophon .cp')).toHaveCount(n, { timeout: 30_000 });

  // 關閉分頁 → 溢出警示，列印被擋
  await page.goto('/#/p/' + id + '/info/colophon');
  await page.getByLabel(/仍放不下時分為兩頁/).uncheck();
  await expect(page.locator('.cpf-report')).toHaveAttribute('data-fit-overflow', 'true');
  await expect(page.getByRole('alert').filter({ hasText: '超出版心' })).toBeVisible();
  let alerted = '';
  page.once('dialog', (d) => { alerted = d.message(); void d.dismiss(); });
  await page.getByRole('button', { name: '列印版權頁 PDF', exact: true }).click();
  await expect.poll(() => alerted).toContain('超出版心');
});

test('七種正式出版語言：標準版合併行與溢出處理', async ({ page }) => {
  const id = await openCase(page);
  for (const lang of ['zh-Hans', 'en', 'ja', 'ko', 'de', 'fr', 'zh-Hant']) {
    await page.getByLabel('版權頁語言', { exact: true }).selectOption(lang);
    const cp = page.locator('.cp-preview .cp').first();
    await expect(cp).toHaveAttribute('lang', lang);
    await expectInsidePages(page, '.cp-preview');
    await expect(cp.locator('.cp-rows')).toContainText('1948');
    if (shots && lang !== 'zh-Hant') await page.locator('.cp-preview-page').first().screenshot({ path: shots + '/07-語言-' + lang + '.png' });
  }
  void id;
});


test('新版法域母版：雙語對齊、紙本獨立 PDF 與預覽一致',async({page},info)=>{
  await openCase(page,{language2:'en'});
  await page.evaluate(async()=>{
    const url='/src/ui/store.ts';const {useEditor}=await import(url) as typeof import('../src/ui/store');
    useEditor.getState().edit('colophon-3-layout-fixture',p=>{
      const c=p.content.colophon;c.layout.autoJurisdictionTemplate=true;c.bilingual='columns';
      c.publisherAddress='PUBLICATION ADDRESS SAMPLE';c.publisherEmail='publisher@example.test';
      p.volumes[0]!.printRun='500 copies';
    });
  });
  await expect(page.locator('.cp-preview .cp-publication-record').first()).toBeVisible();
  await expect(page.locator('.cp-preview-pages')).toHaveAttribute('data-fonts-ready','true');
  await expectInsidePages(page,'.cp-preview');
  const preview=await page.locator('.cp-preview .cp-page .cp').evaluateAll(els=>els.map(e=>e.outerHTML));
  const printed=await printColophon(page,info.outputPath('colophon-3-hong-kong.pdf'));
  expect(printed.blocks).toEqual(preview);expect(printed.pages).toBe(preview.length);
  if(shots) await page.locator('.cp-preview-page').first().screenshot({path:shots+'/colophon-3-hong-kong.png'});
  await page.getByLabel('預覽出版形式').selectOption('pdf');
  await expect(page.locator('.cp-preview-pages')).toHaveAttribute('data-fonts-ready','true');
  await expect(page.locator('.cp-preview')).toContainText('PUBLICATION ADDRESS SAMPLE');
  await expect(page.locator('.cp-preview')).not.toContainText('500 copies');
  await expectInsidePages(page,'.cp-preview');
});

test('responsive rights records and matrix retain full text at five inspector widths',async({page})=>{
  await openCase(page,{longNotes:true});
  // Exercise the real rendered components; fix only panel width, not the children.
  const longName='學術整理內容（校勘記、標點與版本整理之獨創性表述）';
  const longHolder='InternationalAssociationForAcademicPublicationAndResearch'.repeat(3);
  const rr=page.locator('.rr-card[data-record="r2"]');
  await expect(rr).toBeVisible();
  await page.evaluate(async({longName,longHolder})=>{
    const url='/src/ui/store.ts';
    const {useEditor}=await import(url) as typeof import('../src/ui/store');
    useEditor.getState().edit('responsive-rights-fixture',p=>{
      const r=p.content.colophon.rights.records!.find(x=>x.id==='r2')!;
      r.scopeNote=longName; r.holder=longHolder;
      // Eight real markets ensure an intrinsically wide table without altering its CSS.
      p.content.colophon.distributionMarkets='HK,CN,GB,US,MO,TW,EU,DE';
    });
  },{longName,longHolder});
  await expect(rr.locator('.rr-label')).toContainText(longName);
  await expect(rr.locator('.rr-summary')).toContainText(longHolder);
  for(const width of [280,320,360,400,480]){
    await page.evaluate(w=>{
      for(const panel of document.querySelectorAll<HTMLElement>('.cp-inspector,.cp-rules')){
        panel.style.width=w+'px'; panel.style.maxWidth='none';
        panel.style.justifySelf='start';
      }
    },width);
    for(const selector of ['.rr-card[data-record="r2"] .rr-label','.rr-card[data-record="r2"] .rr-summary','.rm-wrap > .field-hint','.rr-card[data-record="r4"] .field-hint']){
      const element=page.locator(selector).first();
      await expect(element).toBeVisible();
      const fits=await element.evaluate(el=>{
        const panel=el.closest('.panel-scroll')!;
        const a=el.getBoundingClientRect(),b=panel.getBoundingClientRect();
        return el.scrollWidth<=el.clientWidth+1 && a.right<=b.left+panel.clientWidth+1 && getComputedStyle(el).whiteSpace!=='nowrap';
      });
      expect(fits,selector+' at '+width).toBe(true);
    }
    await expect(rr.locator('.rr-actions')).toBeVisible();
    const matrix=page.getByRole('region',{name:'多法域權利矩陣表格',exact:true});
    await expect(matrix).toBeVisible();
    await expect(matrix.getByRole('columnheader')).toHaveCount(9);
    const dimensions=await matrix.evaluate(el=>{
      const panel=el.closest('.panel-scroll')!;
      const table=el.querySelector('table')!;
      const a=el.getBoundingClientRect(), b=panel.getBoundingClientRect();
      return {
        inside: a.left>=b.left+panel.clientLeft-1 &&
          a.right<=b.left+panel.clientLeft+panel.clientWidth+1,
        overflow: el.scrollWidth-el.clientWidth,
        tableWidth: table.getBoundingClientRect().width,
        clientWidth: el.clientWidth,
        overflowX: getComputedStyle(el).overflowX,
      };
    });
    expect(dimensions.inside,'matrix scroller inside panel at '+width).toBe(true);
    expect(['auto','scroll']).toContain(dimensions.overflowX);
    if(width===280){
      expect(dimensions.tableWidth).toBeGreaterThan(dimensions.clientWidth+1);
      expect(dimensions.overflow).toBeGreaterThan(1);
      await matrix.focus();
      await expect(matrix).toBeFocused();
      await matrix.evaluate(el=>{el.scrollLeft=0;});
      await expect.poll(()=>matrix.evaluate(el=>el.scrollLeft)).toBe(0);
      await matrix.press('ArrowRight');
      await expect.poll(()=>matrix.evaluate(el=>el.scrollLeft)).toBeGreaterThan(0);
    }
  }
  const button=rr.locator('.rr-toggle');
  if(await button.getAttribute('aria-expanded')==='false') await button.click();
  await expect(rr.locator('.rr-grid').first()).toBeVisible();
  expect(await rr.locator('.rr-grid').first().evaluate(el=>el.scrollWidth<=el.clientWidth+1)).toBe(true);
});

test('colophon preview toolbar aligns controls and wraps as a group at narrow widths', async ({ page }) => {
  await openCase(page);
  const toolbar = page.locator('.cp-toolbar');
  const medium = toolbar.getByRole('combobox', { name: '預覽出版形式' });
  const detail = toolbar.getByRole('radiogroup', { name: '資訊輸出模式' });
  await expect(medium).toHaveValue('print');
  await expect(detail.getByRole('radio')).toHaveCount(3);
  await toolbar.evaluate(el => {
    const node = el as HTMLElement;
    node.style.width = '760px';
    node.style.maxWidth = 'none';
    node.style.boxSizing = 'border-box';
  });
  await expect.poll(() => toolbar.evaluate(el => {
    const a = el.querySelector('.cpf-seg')!.getBoundingClientRect();
    const b = el.querySelector('.cp-medium')!.getBoundingClientRect();
    const c = el.querySelector('.cp-size')!.getBoundingClientRect();
    const z = el.querySelector('.cp-zoom-tools select')!.getBoundingClientRect();
    const center = (r: DOMRect) => (r.top + r.bottom) / 2;
    return { aligned: [b,c,z].every(r => Math.abs(center(a) - center(r)) <= 1), equalHeight: [b,z].every(r => Math.abs(a.height-r.height) <= 1), adjacent: z.left >= b.right && c.left >= z.right };
  })).toEqual({ aligned: true, equalHeight: true, adjacent: true });
  await toolbar.evaluate(el => { (el as HTMLElement).style.width = '220px'; });
  await expect.poll(() => toolbar.evaluate(el => {
    const bounds = el.getBoundingClientRect();
    const children = Array.from(el.children).map(c => c.getBoundingClientRect());
    return { wrapped: children[1]!.top >= children[0]!.bottom - 1, inside: children.every(b => b.left >= bounds.left - 1 && b.right <= bounds.right + 1), overflow: el.scrollWidth > el.clientWidth + 1 };
  })).toEqual({ wrapped: true, inside: true, overflow: false });
  await medium.selectOption('pdf');
  await expect(medium).toHaveValue('pdf');
  await medium.selectOption('epub');
  await expect(medium).toHaveValue('epub');
  await expect(toolbar.getByLabel('預覽縮放', { exact: true })).toHaveCount(0);
  await medium.selectOption('print');
  await expect(medium).toHaveValue('print');
  await expect(toolbar.getByLabel('預覽縮放', { exact: true })).toBeVisible();
});

test('eight professional colophon masters preserve publication content', async ({ page }) => {
  test.setTimeout(180_000);
  await openCase(page);
  const select = page.getByRole('combobox',{name:'專業排印母版',exact:true});
  const preview = page.locator('.cp-preview-pages');
  await expect(select).toHaveValue('cp01');
  for (const id of ['cp01','cp02','cp03','cp04','cp05','cp06','cp07','cp08']) {
    await select.selectOption(id);
    await expect(preview.locator('.cp').first()).toHaveClass(new RegExp('cp-master-' + id));
    await expect(preview).toContainText('中國官僚政治研究');
    await expect(preview).toContainText('宋成文');
    await expect(preview).toHaveAttribute('data-fonts-ready','true');
    await expectInsidePages(page,'.cp-preview-pages');
    if (shots) await preview.screenshot({ path: shots + '/colophon-master-' + id + '.png' });
  }
  await select.selectOption('cp01');
  await expect(preview.locator('.cp').first()).toHaveClass(/cp-master-cp01/);
});

test('new aligned masters cap label widths in non-CJK bilingual columns', async ({ page }) => {
  test.setTimeout(120_000);
  await openCase(page, { language2: 'en', bilingual: 'columns', detail: 'compact' });
  const select = page.getByRole('combobox',{name:'專業排印母版',exact:true});
  for (const [id, cap] of [['cp01',.35],['cp02',.32],['cp05',.40],['cp07',.30],['cp08',.36]] as const) {
    await select.selectOption(id);
    await expect(page.locator('.cp-preview .cp').first()).toHaveClass(new RegExp('cp-master-' + id));
    await expect(page.locator('.cp-preview .cp-bilingual-columns')).toHaveCount(1);
    await expect(page.locator('.cp-preview-pages')).toHaveAttribute('data-fonts-ready','true');
    const rows=page.locator('.cp-preview .cp-bilingual-columns .cp-lang[lang="en"] .cp-rows');
    await expect(rows.first()).toBeVisible();
    // Font-ready state and resolved grid tracks are both required; NaN is
    // never accepted as a passing width.
    await expect.poll(async()=>rows.evaluateAll((elements,limit)=>elements.length>0&&elements.every(row=>{
      const el=row as HTMLElement,style=getComputedStyle(el);
      const tracks=style.gridTemplateColumns.trim().split(/\s+/);
      const first=parseFloat(tracks[0]??'');
      return style.display==='grid'&&tracks.length===2&&Number.isFinite(first)&&el.clientWidth>0&&first<=el.clientWidth*limit+1;
    }),cap),{message:id+' resolved bilingual label tracks'}).toBe(true);
    const widths=await rows.evaluateAll(elements=>elements.map(row=>{
      const el=row as HTMLElement,style=getComputedStyle(el);
      return {first:parseFloat(style.gridTemplateColumns),total:el.clientWidth,tracks:style.gridTemplateColumns,display:style.display};
    }));
    for(const w of widths){
      expect(w.display,JSON.stringify(w)).toBe('grid');
      expect(Number.isFinite(w.first),JSON.stringify(w)).toBe(true);
      expect(w.total,JSON.stringify(w)).toBeGreaterThan(0);
      expect(w.first,JSON.stringify(w)).toBeLessThanOrEqual(w.total*cap+1);
    }
  }
});

test('visual master gallery selects only the eight new designs', async ({ page }) => {
  await openCase(page);
  const select = page.getByRole('combobox',{name:'專業排印母版',exact:true});
  await expect(select.locator('option')).toHaveCount(8);
  await page.getByText('瀏覽八款排印母版', { exact: true }).click();
  const gallery = page.getByRole('group', { name: '專業排印母版圖庫' });
  await expect(gallery.getByRole('button')).toHaveCount(8);
  const choice = gallery.getByRole('button', { name: 'CP06 · 博雅' });
  await choice.click();
  await expect(choice).toHaveAttribute('aria-pressed','true');
  await expect(select).toHaveValue('cp06');
  await expect(page.locator('.cp-preview .cp').first()).toHaveClass(/cp-master-cp06/);
  await select.selectOption('cp02');
  await expect(gallery.getByRole('button', { name: 'CP02 · 經綸' })).toHaveAttribute('aria-pressed','true');
});

test('master font and divider changes remain in the shared preview', async ({ page }) => {
  await openCase(page);
  const select = page.getByRole('combobox',{name:'專業排印母版',exact:true});
  const cp = page.locator('.cp-preview .cp').first();
  await select.selectOption('cp05');
  await expect(page.locator('.cp-preview-pages')).toHaveAttribute('data-fonts-ready','true');
  await expect(cp).toHaveCSS('font-family', /QJ Latin Sans/);
  await select.selectOption('cp02');
  await expect(cp).toHaveCSS('font-family', /QJ Latin Serif/);
  await expect(cp.locator(':scope > :first-child')).toHaveCSS('border-top-style','double');
  await page.getByLabel('顯示分隔線').uncheck();
  await expect(cp.locator(':scope > :first-child')).toHaveCSS('border-top-width','0px');
});

for (const master of ['cp01','cp02','cp03','cp04','cp05','cp06','cp07','cp08']) {
  test('professional master ' + master + ' — preview and independent PDF', async ({ page }, info) => {
    test.setTimeout(120_000);
    await openCase(page,{ detail: 'compact' });
    await page.getByRole('combobox',{name:'專業排印母版',exact:true}).selectOption(master);
    await expect(page.locator('.cp-preview .cp').first()).toHaveClass(new RegExp('cp-master-' + master));
    await expect(page.locator('.cp-preview-pages')).toHaveAttribute('data-fonts-ready','true');
    await expectInsidePages(page,'.cp-preview');
    await page.getByText('瀏覽八款排印母版', { exact: true }).click();
    const preview = await page.locator('.cp-preview .cp-page .cp').evaluateAll(els => els.map(e => e.outerHTML));
    const pages = page.locator('.cp-preview .cp-preview-page');
    for (let i = 0; i < preview.length; i++) {
      await pages.nth(i).screenshot({ path: info.outputPath('colophon-master-' + master + '-page-' + (i + 1) + '.png') });
    }
    const output = await printColophon(page,info.outputPath('colophon-master-' + master + '.pdf'));
    expect(output.blocks).toEqual(preview);
    expect(output.pages).toBe(preview.length);
    expect(Math.abs(output.width - 170 * MM_PT)).toBeLessThan(2);
    expect(Math.abs(output.height - 240 * MM_PT)).toBeLessThan(2);
    expect(output.blocks.every(html => html.includes('cp-master-' + master))).toBe(true);
    expect(output.blocks.join('')).not.toContain('排印示例，非正式權利聲明');
  });
}

// Regression: the combined credit is one semantic label, not an empty author row.
// A full-size page has room for it; a genuinely narrow column may wrap safely.
test('combined Chinese credit labels fit one line on a 170 × 240 mm colophon', async ({ page }, info) => {
  test.setTimeout(120_000);
  await openCase(page);
  const select = page.getByRole('combobox',{name:'專業排印母版',exact:true});
  const preview = page.locator('.cp-preview-pages');
  for (const id of ['cp01','cp02','cp05','cp07','cp08']) {
    await select.selectOption(id);
    await expect(preview.locator('.cp').first()).toHaveClass(new RegExp('cp-master-' + id));
    await expect(preview).toHaveAttribute('data-fonts-ready','true');
    const label = preview.locator('dt').filter({ hasText: /^整理者、導讀作者$/ });
    await expect(label).toHaveCount(1);
    await expect(label.locator('xpath=following-sibling::dd')).toHaveText('宋成文');
    const metrics = await label.evaluate(el => {
      const range = document.createRange();
      range.selectNodeContents(el);
      const lines = Array.from(range.getClientRects()).filter(rect => rect.width > 0);
      const value = el.nextElementSibling!.getBoundingClientRect();
      return { singleLine: lines.length > 0 && lines.every(r => Math.abs(r.top - lines[0]!.top) < 1), fits: lines.every(r => r.right <= value.left + 1) };
    });
    expect(metrics).toEqual({ singleLine: true, fits: true });
    await expectInsidePages(page,'.cp-preview-pages');
  }
  await select.selectOption('cp02');
  await expect(preview.locator('.cp').first()).toHaveClass(/cp-master-cp02/);
  await expect(preview).toHaveAttribute('data-fonts-ready','true');
  const before = await preview.locator('.cp-page .cp').evaluateAll(els => els.map(e => e.outerHTML));
  const printed = await printColophon(page,info.outputPath('colophon-label-fit.pdf'));
  expect(printed.blocks).toEqual(before);
});

// Geometry test with the real loaded master CSS, using a narrow proof container.
// A very long label/value must never consume the other column or extend past the page.
test('adaptive record labels respect actual narrow column width', async ({ page }) => {
  await openCase(page);
  for (const [id, cap] of [['cp01',.35],['cp02',.32],['cp05',.40],['cp07',.30],['cp08',.36]] as const) {
    const report = await page.evaluate(({ id, cap }) => {
      const proof = document.createElement('div');
      proof.className = 'cp cp-master-' + id;
      proof.lang = 'zh-Hant';
      Object.assign(proof.style,{ width: '140px', position: 'absolute', visibility: 'hidden', fontSize: '12px', margin: '0' });
      const dl = document.createElement('dl');
      dl.className = 'cp-rows';
      const row = document.createElement('div');
      const dt = document.createElement('dt');
      dt.textContent = '整理者、導讀作者、校勘者及非常長的自訂出版署名';
      const dd = document.createElement('dd');
      dd.textContent = 'https://example.test/' + 'long-unbroken-value'.repeat(10);
      row.append(dt,dd); dl.append(row); proof.append(dl); document.body.append(proof);
      try {
        const a = dt.getBoundingClientRect(), b = dd.getBoundingClientRect(), box = dl.getBoundingClientRect();
        const lr = document.createRange(), vr = document.createRange();
        lr.selectNodeContents(dt); vr.selectNodeContents(dd);
        const labels = Array.from(lr.getClientRects()), values = Array.from(vr.getClientRects());
        return { labelFits: a.width <= box.width * cap + 1, valueRoom: b.width > box.width * .4, noOverlap: labels.every(r => r.right <= b.left + 1), valueFits: values.every(r => r.right <= box.right + 1), noOverflow: proof.scrollWidth <= proof.clientWidth + 1 };
      } finally { proof.remove(); }
    },{id,cap});
    expect(report).toEqual({ labelFits: true, valueRoom: true, noOverlap: true, valueFits: true, noOverflow: true });
  }
});

// Force pagination with the same real project and manual type size. Compare
// rendered label tracks across pages of each language rather than HTML alone.
test('multi-page records retain a common label track per language', async ({ page }) => {
  test.setTimeout(120_000);
  await openCase(page, { detail: 'detailed', fontSize: 12, language2: 'en', longNotes: true });
  await page.evaluate(async () => {
    const url = '/src/ui/store.ts';
    const { useEditor } = await import(url) as typeof import('../src/ui/store');
    useEditor.getState().edit('colophon-label-track-proof', p => {
      const c = p.content.colophon;
      c.layout.master = 'cp02';
      c.layout.autoFit = false;
      c.layout.allowSplit = true;
      c.bilingual = 'pages';
      p.volumes[0]!.spec.trimHeight = 180;
      p.volumes[0]!.spec.trimWidth = 148;
    });
  });
  await expect(page.locator('.cp-preview .cp').first()).toHaveClass(/cp-master-cp02/);
  await expect(page.locator('.cp-preview-pages')).toHaveAttribute('data-fonts-ready','true');
  await expect.poll(async () => page.locator('.cp-preview .cp-page').count()).toBeGreaterThan(2);
  const tracks = await page.locator('.cp-preview .cp-page .cp .cp-rows').evaluateAll(els => els.map(el => ({
    lang: el.closest('.cp')!.getAttribute('lang'),
    width: parseFloat(getComputedStyle(el).gridTemplateColumns),
    shared: el.closest<HTMLElement>('.cp')!.style.getPropertyValue('--cp-label-track'),
  })));
  expect(tracks.length).toBeGreaterThan(0);
  for (const lang of new Set(tracks.map(t => t.lang))) {
    const group = tracks.filter(t => t.lang === lang);
    expect(group.every(t => t.shared !== '' && Number.isFinite(t.width))).toBe(true);
    expect(group.every(t => Math.abs(t.width - group[0]!.width) <= 1)).toBe(true);
  }
  expect([...new Set(tracks.map(t => t.lang))]).toEqual(expect.arrayContaining(['zh-Hant','en']));
  await expectInsidePages(page,'.cp-preview-pages');
});

test('switching master keeps manual typography until applying its recommended preset', async ({ page }) => {
  await openCase(page,{fontSize: 11});
  const master = page.getByRole('combobox',{name:'專業排印母版',exact:true});
  const font = page.locator('input[name="colophon.layout.fontSize"]');
  const leading = page.locator('input[name="colophon.layout.leading"]');
  const side = page.locator('input[name="colophon.layout.marginSide"]');
  await expect(font).toHaveValue('11');
  await master.selectOption('cp06');
  await expect(font).toHaveValue('11');
  const apply = page.getByRole('button',{ name: '套用母版推薦參數', exact: true });
  await expect(apply).toBeEnabled();
  await apply.click();
  await expect(font).toHaveValue('9.5');
  await expect(leading).toHaveValue('1.65');
  await expect(side).toHaveValue('25');
  await expect(apply).toBeDisabled();
  await master.selectOption('cp02');
  await expect(font).toHaveValue('9.5');
  await expect(side).toHaveValue('25');
  await expect(apply).toBeEnabled();
  await apply.click();
  await expect(font).toHaveValue('9');
  await expect(leading).toHaveValue('1.6');
  await expect(side).toHaveValue('20');
  await expect(page.locator('.cp-preview .cp').first()).toHaveClass(/cp-master-cp02/);
  await expect(page.locator('.cp-preview-pages')).toContainText('宋成文');
});

test('preview zoom changes only screen scale, not fitted publication HTML', async ({ page }) => {
  await openCase(page);
  const zoom = page.getByLabel('預覽縮放', { exact: true });
  const proof = page.locator('.cp-preview-pages');
  const paper = proof.locator('.cp-page').first();
  const before = await proof.locator('.cp').evaluateAll(els => els.map(el => el.outerHTML));
  await zoom.selectOption('50');
  const half = await paper.evaluate(el => el.getBoundingClientRect().width);
  // At a fitting zoom, every visible sheet row should be centered.
  await expect.poll(() => proof.evaluate(el => {
    const bounds = el.getBoundingClientRect();
    const first = el.firstElementChild!.getBoundingClientRect();
    const row = Array.from(el.children).map(c=>c.getBoundingClientRect()).filter(r=>Math.abs(r.top-first.top)<1);
    return Math.abs((row[0]!.left + row[row.length-1]!.right)/2 - (bounds.left+bounds.right)/2);
  })).toBeLessThanOrEqual(1);
  await zoom.selectOption('100');
  const full = await paper.evaluate(el => el.getBoundingClientRect().width);
  expect(Math.abs(full / half - 2)).toBeLessThan(.05);
  await zoom.selectOption('200');
  const viewport = page.locator('.cp-preview-viewport');
  expect(await viewport.evaluate(el => el.scrollWidth > el.clientWidth)).toBe(true);
  // At oversized zoom, the first sheet's left edge remains reachable.
  expect(await viewport.evaluate(el => {
    el.scrollLeft = 0;
    const page = el.querySelector('.cp-preview-page')!.getBoundingClientRect();
    return page.left >= el.getBoundingClientRect().left - 1;
  })).toBe(true);
  expect(await proof.locator('.cp').evaluateAll(els => els.map(el => el.outerHTML))).toEqual(before);
  await zoom.selectOption('fit');
  expect(await page.locator('.cp-preview-viewport').evaluate(el => el.scrollWidth <= el.clientWidth + 1)).toBe(true);
});

test('master gallery compares current book proofs without changing project settings', async ({ page }) => {
  test.setTimeout(120_000);
  await openCase(page, { fontSize: 11 });
  const font = page.locator('input[name="colophon.layout.fontSize"]');
  const picker = page.locator('.cpm-picker');
  await expect(picker.locator('.cpm-proof')).toHaveCount(0);
  await picker.locator('summary').click();
  const gallery = page.getByRole('group', { name: '專業排印母版圖庫' });
  await expect(gallery).toHaveAttribute('data-proofs-ready','true',{timeout:60_000});
  await expect(gallery.locator('.cpm-proof')).toHaveCount(8);
  await expect(gallery.locator('.cpm-proof').first()).toContainText('中國官僚政治研究');
  await expect(gallery.locator('.cp-page')).toHaveCount(0);
  await expect(font).toHaveValue('11');
  await gallery.getByRole('button',{name:'CP05 · 方略',exact:true}).click();
  await expect(page.getByRole('combobox',{name:'專業排印母版',exact:true})).toHaveValue('cp05');
  await expect(font).toHaveValue('11');
  await picker.locator('summary').click();
  await expect(picker.locator('.cpm-proof')).toHaveCount(0);
});

test('saved typography is reusable across books and can be renamed and deleted', async ({ page }) => {
  test.setTimeout(120_000);
  await openCase(page,{fontSize:11});
  await page.getByRole('combobox',{name:'專業排印母版',exact:true}).selectOption('cp02');
  const manager = page.locator('.cpm-saved');
  await manager.locator('summary').click();
  const name = page.getByLabel('排印方案名稱',{exact:true});
  await name.fill('校勘整理常用');
  await manager.getByRole('button',{name:'儲存目前排印方案',exact:true}).click();
  await expect(manager.getByRole('status')).toHaveText('已儲存新排印方案。');
  const id = await page.getByLabel('已儲存排印方案').inputValue();
  expect(id).not.toBe('');
  await openCase(page,{fontSize:8});
  await manager.locator('summary').click();
  const saved = page.getByLabel('已儲存排印方案');
  await expect(saved.locator('option').filter({hasText:'校勘整理常用'})).toHaveCount(1);
  await saved.selectOption(id);
  await manager.getByRole('button',{name:'套用已儲存方案',exact:true}).click();
  await expect(page.getByRole('combobox',{name:'專業排印母版',exact:true})).toHaveValue('cp02');
  await expect(page.locator('input[name="colophon.layout.fontSize"]')).toHaveValue('11');
  await name.fill('校勘新版');
  await manager.getByRole('button',{name:'重新命名方案',exact:true}).click();
  await expect(saved.locator('option').filter({hasText:'校勘新版'})).toHaveCount(1);
  await manager.getByRole('button',{name:'刪除方案',exact:true}).click();
  await manager.getByRole('button',{name:'確認刪除',exact:true}).click();
  await expect(manager.getByRole('status')).toHaveText('已刪除排印方案。');
  await expect(saved.locator('option').filter({hasText:'校勘新版'})).toHaveCount(0);
  await expect(page.locator('input[name="colophon.layout.fontSize"]')).toHaveValue('11');
});

test('EPUB mode is reflowable and never displays fixed print sheets', async ({page}) => {
  await openCase(page);
  await page.getByLabel('預覽出版形式').selectOption('epub');
  await expect(page.locator('.cp-preview .cp-page')).toHaveCount(0);
  await expect(page.getByRole('button',{name:'預覽 EPUB 正式版權頁',exact:true})).toBeVisible();
  await page.getByText('EPUB 版權頁草稿文字',{exact:true}).click();
  await expect(page.locator('.cp-epub-draft')).toContainText('宋成文');
  await page.getByLabel('預覽出版形式').selectOption('print');
  await expect(page.locator('.cp-preview .cp-page').first()).toBeVisible();
});

test('smart colophon alignment justifies prose, not short record fields, and preserves print parity', async ({page},info) => {
  test.setTimeout(120_000);
  await openCase(page);
  const alignment = page.getByLabel('段落對齊方式',{exact:true});
  const proof = page.locator('.cp-preview-pages');
  await expect(alignment).toHaveValue('smart');
  const prose = proof.locator('.cp-notice .cp-prose').first();
  await expect(prose).toBeVisible();
  expect(await prose.evaluate(el=>getComputedStyle(el).textAlign)).toBe('justify');
  expect(await prose.evaluate(el=>getComputedStyle(el).textAlignLast)).toBe('start');
  const name = proof.locator('dd').filter({hasText:/^宋成文$/}).first();
  await expect(name).toBeVisible();
  expect(await name.evaluate(el=>getComputedStyle(el).textAlign)).not.toBe('justify');
  await alignment.selectOption('start');
  await expect(proof.locator('.cp').first()).toHaveClass(/cp-align-start/);
  await expect(proof.locator('.cp-prose')).toHaveCount(0);
  await alignment.selectOption('smart');
  await expect(proof.locator('.cp').first()).toHaveClass(/cp-align-smart/);
  await expect(proof).toHaveAttribute('data-fonts-ready','true');
  await expectInsidePages(page,'.cp-preview-pages');
  const blocks = await proof.locator('.cp').evaluateAll(els=>els.map(el=>el.outerHTML));
  const printed = await printColophon(page,info.outputPath('colophon-smart-alignment.pdf'));
  expect(printed.blocks).toEqual(blocks);
});
