import { expect, test } from '@playwright/test';
import { newBook, openLayoutGroup } from './helpers';

/** 出版字體庫：封面各元素選字、按需載入、正文扉頁字體。 */
test('字體庫：封面主作者改用傳承明體，樣式表用到才載入；首頁不多宣告字型', async ({ page }) => {
  test.setTimeout(120_000);
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await page.goto('/#/');
  await page.waitForTimeout(3000);
  // 第一批新增字體在首頁一個都不宣告
  expect(await page.evaluate(() => [...document.fonts].some((f) => /Chiron|Chuanming|Literata|Crimson|Plex Sans KR|Amiri/.test(f.family)))).toBe(false);
  const id = await newBook(page);
  await page.goto(`/#/p/${id}/cover/style`);
  await page.getByRole('button', { name: /瀏覽全部 \d+ 款母版/ }).click();
  await page.getByRole('dialog', { name: '封面母版' }).locator('.gallery-item[data-template="pcm-a-yedu"]').click();
  await page.getByText('各元素字體（字體庫）').click();
  await page.locator('.fl-slot', { has: page.locator('.field-label', { hasText: /^主作者姓名$/ }) }).locator('.fl-slot-btn').click();
  const d = page.getByRole('dialog', { name: '選擇字體：主作者姓名' });
  await expect(d.getByRole('button', { name: '書法藝術', exact:true })).toBeVisible();
  await d.getByRole('searchbox', { name: '搜尋字體名稱' }).fill('傳承明體');
  await d.locator('.fl-card .fl-pick').first().click();
  await expect(d).toBeVisible();
  await d.getByRole('button',{name:'套用字體',exact:true}).click();
  const authors = page.locator('#canvas-jacket [data-panel="front"] [data-field="authors"] .cm-fit-in').first();
  await expect.poll(() => authors.evaluate((e) => getComputedStyle(e).fontFamily)).toContain('QJ Chuanming');
  await expect.poll(() => page.evaluate(() => [...document.fonts].some((f) => f.family === 'QJ Chuanming' && f.status === 'loaded')), { timeout: 30_000 }).toBe(true);
  await expect(page.locator('.save-state').first()).toHaveText('已儲存', { timeout: 15_000 });
  await page.reload();
  await expect.poll(() => page.locator('#canvas-jacket [data-panel="front"] [data-field="authors"] .cm-fit-in').first().evaluate((e) => getComputedStyle(e).fontFamily), { timeout: 15_000 }).toContain('QJ Chuanming');
  expect(errors).toEqual([]);
});

test('字體庫：正文扉頁獨立選字', async ({ page }) => {
  test.setTimeout(120_000);
  const id = await newBook(page, true);
  await page.goto(`/#/p/${id}/layout/design`);
  await openLayoutGroup(page, '字體與間距');
  await page.locator('.fl-slot', { has: page.locator('.field-label', { hasText: /^扉頁$/ }) }).locator('.fl-slot-btn').click();
  const d = page.getByRole('dialog', { name: '選擇字體：扉頁' });
  await d.getByRole('searchbox', { name: '搜尋字體名稱' }).fill('昭源宋體');
  await d.locator('.fl-card .fl-pick').first().click();
  await expect(d).toBeVisible();
  await d.getByRole('button',{name:'套用字體',exact:true}).click();
  const book = page.locator('.pv-stage').locator('xpath=..');
  await expect.poll(() => book.evaluate((el) => getComputedStyle(el).getPropertyValue('--f-titlepage'))).toContain('Chiron Sung HK Variable');
  await expect(book).toHaveClass(/has-f-titlepage/);
});

test('shared Font Studio stages selections, supports list view and cancels without a font change',async({page})=>{
  const id=await newBook(page);
  await page.goto(`/#/p/${id}/cover/style`);
  await page.getByRole('button',{name:/瀏覽全部 \d+ 款母版/}).click();
  await page.getByRole('dialog',{name:'封面母版'}).locator('.gallery-item[data-template="pcm-a-yedu"]').click();
  await page.getByText('各元素字體（字體庫）').click();
  const slot=page.locator('.fl-slot',{has:page.locator('.field-label',{hasText:/^主作者姓名$/})}).locator('.fl-slot-btn');
  const before=await slot.textContent();
  await slot.click();
  const dialog=page.getByRole('dialog',{name:'選擇字體：主作者姓名'});
  await expect(dialog.getByRole('navigation',{name:'字體分類'})).toBeVisible();
  await expect(dialog.getByRole('complementary',{name:'字體詳情'})).toBeVisible();
  await dialog.getByRole('button',{name:'列表',exact:true}).click();
  await expect(dialog.locator('.fl-grid')).toHaveClass(/fl-list/);
  await dialog.getByRole('searchbox',{name:'搜尋字體名稱'}).fill('傳承明體');
  await dialog.getByRole('button',{name:'選取 傳承明體',exact:true}).click();
  await expect(dialog.getByRole('button',{name:'套用字體',exact:true})).toBeEnabled();
  await dialog.getByRole('button',{name:'取消',exact:true}).click();
  await expect(dialog).toHaveCount(0);
  await expect(slot).toHaveText(before??'');
  expect(await slot.evaluate(el=>getComputedStyle(el).fontFamily)).not.toContain('QJ Chuanming');
});

test('role font choices use shared studio and keep CJK and Latin bindings separate',async({page})=>{
  test.setTimeout(120_000);
  const id=await newBook(page,true);
  await page.goto(`/#/p/${id}/layout/design`);
  await openLayoutGroup(page,'字體與間距');
  const slot=page.locator('.fl-slot',{has:page.locator('.field-label',{hasText:/^宋體（中日韓）$/})}).locator('.fl-slot-btn');
  await slot.click();
  const d=page.getByRole('dialog',{name:'選擇字體：宋體（中日韓）'});
  await expect(d.getByRole('button',{name:'自訂字體',exact:true})).toHaveCount(0);
  await d.getByRole('searchbox').fill('EB Garamond');
  await expect(d.locator('.fl-card')).toHaveCount(0);
  await d.getByRole('searchbox').fill('昭源宋體');
  await d.getByRole('button',{name:'選取 昭源宋體',exact:true}).click();
  await d.getByRole('button',{name:'套用字體',exact:true}).click();
  await expect(slot).toContainText('昭源宋體');
  const latin=page.locator('.fl-slot',{has:page.locator('.field-label',{hasText:/^宋體（西文）$/})}).locator('.fl-slot-btn');
  await latin.click();
  const latinDialog=page.getByRole('dialog',{name:'選擇字體：宋體（西文）'});
  await latinDialog.getByRole('searchbox').fill('EB Garamond');
  await latinDialog.getByRole('button',{name:'選取 EB Garamond',exact:true}).click();
  await latinDialog.getByRole('button',{name:'套用字體',exact:true}).click();
  await expect(latin).toContainText('EB Garamond');
  await expect(slot).toContainText('昭源宋體');
  const storedFaces=()=>page.evaluate(async ()=>{
    const url='/src/ui/store.ts';
    const {useEditor}=await import(url) as typeof import('../src/ui/store');
    return useEditor.getState().project?.interior?.layout.fontFaces;
  });
  await expect.poll(storedFaces).toEqual(expect.objectContaining({serif:'Chiron Sung HK Variable',serifLatin:'EB Garamond'}));
  await expect(page.locator('.save-state').first()).toHaveText('已儲存',{timeout:15_000});
  await page.reload();
  await expect.poll(storedFaces).toEqual(expect.objectContaining({serif:'Chiron Sung HK Variable',serifLatin:'EB Garamond'}));
});

test('reset is forwarded even for language-dependent title fonts without a library ID',async({page})=>{
  const id=await newBook(page);
  await page.goto(`/#/p/${id}/cover/style`);
  await page.getByRole('button',{name:/瀏覽全部 \d+ 款母版/}).click();
  await page.getByRole('dialog',{name:'封面母版'}).locator('.gallery-item[data-template="pcm-a-yedu"]').click();
  const quick=page.getByRole('radiogroup',{name:'書名字體',exact:true});
  const before=await quick.locator('[aria-checked="true"]').textContent();
  const different=before==='黑體'?'楷體':'黑體';
  await quick.getByRole('radio',{name:different,exact:true}).click();
  await expect(quick.getByRole('radio',{name:different,exact:true})).toHaveAttribute('aria-checked','true');
  await page.getByText('各元素字體（字體庫）').click();
  await page.locator('.fl-slot',{has:page.locator('.field-label',{hasText:/^主書名$/})}).locator('.fl-slot-btn').click();
  const d=page.getByRole('dialog',{name:'選擇字體：主書名'});
  await d.getByRole('button',{name:'不指定（照母版）',exact:true}).click();
  await expect(quick.getByRole('radio',{name:different,exact:true})).toHaveAttribute('aria-checked','false');
});

test('shared font comparison uses identical text, stages selection and leaves book untouched on cancel',async({page},info)=>{
  test.setTimeout(120_000);
  const id=await newBook(page);
  await page.goto(`/#/p/${id}/cover/style`);
  await page.getByRole('button',{name:/瀏覽全部 \d+ 款母版/}).click();
  await page.getByRole('dialog',{name:'封面母版'}).locator('.gallery-item[data-template="pcm-a-yedu"]').click();
  const trigger=page.getByRole('button',{name:'特色字體',exact:true});
  const spacing = await page.locator('#ty-title-special-label').evaluate(el => {
    const previous = el.previousElementSibling!;
    return el.getBoundingClientRect().top - previous.getBoundingClientRect().bottom;
  });
  expect(spacing).toBeGreaterThanOrEqual(15);
  const before=await trigger.textContent();
  await expect(trigger.locator('svg.fl-slot-chevron')).toHaveCount(1);
  await trigger.click();
  const d=page.getByRole('dialog',{name:'選擇字體：特色書名字體'});
  for(const label of ['昭源宋體','傳承明體']){
    await d.getByRole('searchbox').fill(label);
    await d.getByRole('button',{name:'選取 '+label,exact:true}).click();
    await d.getByRole('button',{name:'加入比較',exact:true}).click();
  }
  await d.getByRole('button',{name:'比較（2）',exact:true}).click();
  const group=d.getByRole('group',{name:'字體並排比較'});
  await expect(group.locator('.fl-compare-card')).toHaveCount(2);
  await d.getByRole('textbox',{name:'比較文字',exact:true}).fill('學術出版 ABC');
  await expect(group.locator('.fl-compare-sample')).toHaveText(['學術出版 ABC','學術出版 ABC']);
  const families=await group.locator('.fl-compare-sample').evaluateAll(els=>els.map(el=>getComputedStyle(el).fontFamily));
  expect(families[0]).toContain('Chiron Sung HK');
  expect(families[1]).toContain('QJ Chuanming');
  await group.getByRole('status').first().waitFor();
  await expect.poll(()=>group.getByRole('status').allTextContents(),{timeout:30_000}).not.toEqual(expect.arrayContaining(['字體載入中…']));
  await d.screenshot({path:info.outputPath('font-studio-comparison.png')});
  await group.getByRole('button',{name:'移除比較 傳承明體',exact:true}).click();
  await expect(group.locator('.fl-compare-card')).toHaveCount(1);
  await d.getByRole('button',{name:'取消',exact:true}).click();
  await expect(trigger).toHaveText(before??'');
  await trigger.click();
  await d.getByRole('searchbox').fill('昭源宋體');
  await d.getByRole('button',{name:'選取 昭源宋體',exact:true}).click();
  await d.getByRole('button',{name:'套用字體',exact:true}).click();
  await expect(trigger).toContainText('昭源宋體');
});

test('shared picker retains reachable controls, design tokens and keyboard cancellation on narrow screens',async({page},info)=>{
  test.setTimeout(120_000);
  const id=await newBook(page);
  await page.goto(`/#/p/${id}/cover/style`);
  await page.getByRole('button',{name:/瀏覽全部 \d+ 款母版/}).click();
  await page.getByRole('dialog',{name:'封面母版'}).locator('.gallery-item[data-template="pcm-a-yedu"]').click();
  const trigger=page.getByRole('button',{name:'特色字體',exact:true});
  const before=await trigger.textContent();
  await trigger.click();
  const dialog=page.getByRole('dialog',{name:'選擇字體：特色書名字體'});
  await dialog.getByRole('searchbox').fill('昭源宋體');
  await dialog.getByRole('button',{name:'選取 昭源宋體',exact:true}).click();
  await page.setViewportSize({width:1440,height:900});
  await page.emulateMedia({reducedMotion:'reduce'});
  for(const theme of ['light','dark']){
    await page.evaluate(theme=>document.documentElement.setAttribute('data-theme',theme),theme);
    const apply=dialog.getByRole('button',{name:'套用字體',exact:true});
    const expected=await dialog.evaluate(el=>{
      const test=document.createElement('span');test.style.color='var(--ui-primary)';el.append(test);
      const color=getComputedStyle(test).color;test.remove();return color;
    });
    // CSS theme transitions may expose an interpolated value immediately after the toggle.
    await expect(apply).toHaveCSS('background-color',expected);
    await dialog.screenshot({path:info.outputPath('font-studio-'+theme+'.png')});
  }
  await page.setViewportSize({width:390,height:844});
  const details=dialog.getByRole('button',{name:'查看詳情',exact:true});
  await expect(details).toBeVisible();
  await details.click();
  await expect(dialog.getByRole('complementary',{name:'字體詳情'})).toBeFocused();
  await dialog.screenshot({path:info.outputPath('font-studio-mobile-detail.png')});
  await dialog.getByRole('button',{name:'返回字體瀏覽',exact:true}).click();
  await expect(dialog.getByRole('region',{name:'字體瀏覽'})).toBeFocused();
  await dialog.screenshot({path:info.outputPath('font-studio-mobile-browser.png')});
  expect(await dialog.evaluate(el=>el.scrollWidth<=el.clientWidth+1)).toBe(true);
  await page.setViewportSize({width:844,height:390});
  await expect(dialog.getByRole('button',{name:'查看詳情',exact:true})).toBeVisible();
  await dialog.getByRole('button',{name:'查看詳情',exact:true}).click();
  await expect(dialog.getByRole('complementary',{name:'字體詳情'})).toBeFocused();
  await dialog.screenshot({path:info.outputPath('font-studio-landscape.png')});
  await expect(dialog.getByRole('button',{name:'套用字體',exact:true})).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(dialog).toHaveCount(0);
  await page.setViewportSize({width:1280,height:900});
  await expect(trigger).toHaveText(before??'');
});

test('full sample remains visible and language suitability is separate from coverage',async({page})=>{
  test.setTimeout(120_000);
  const id=await newBook(page);
  await page.goto(`/#/p/${id}/cover/style`);
  await page.getByRole('button',{name:/瀏覽全部 \d+ 款母版/}).click();
  await page.getByRole('dialog',{name:'封面母版'}).locator('.gallery-item[data-template="pcm-a-yedu"]').click();
  await page.getByText('各元素字體（字體庫）').click();
  await page.locator('.fl-slot',{has:page.locator('.field-label',{hasText:/^副書名$/})}).locator('.fl-slot-btn').click();
  const d=page.getByRole('dialog',{name:'選擇字體：副書名'});
  const sample='中國官僚政治之經濟的歷史的解析';
  await d.getByRole('textbox',{name:'預覽文字'}).fill(sample);
  await d.getByRole('checkbox',{name:'完整預覽'}).check();
  await d.getByRole('searchbox').fill('Noto Serif JP');
  const proof=d.locator('.fl-card .fl-preview').first();
  await expect(proof).toHaveText(sample);
  expect(await proof.evaluate(el=>getComputedStyle(el).webkitLineClamp)).toBe('none');
  await d.getByRole('button',{name:'選取 源ノ明朝',exact:true}).click();
  await expect(d.getByText('語言適用性',{exact:true})).toBeVisible();
  await expect(d.getByText('收錄文字與字形覆蓋不等於地區字形、正字法或出版規範已驗證。')).toBeVisible();
  await expect(d.getByText('字形檢查',{exact:true})).toBeVisible();
});

test('font studio density and suggested proof do not implicitly select or apply a font',async({page})=>{
  test.setTimeout(120_000);
  const id=await newBook(page);
  await page.goto(`/#/p/${id}/cover/style`);
  await page.getByRole('button',{name:/瀏覽全部 \d+ 款母版/}).click();
  await page.getByRole('dialog',{name:'封面母版'}).locator('.gallery-item[data-template="pcm-a-yedu"]').click();
  await page.getByText('各元素字體（字體庫）').click();
  const slot=page.locator('.fl-slot',{has:page.locator('.field-label',{hasText:/^副書名$/})}).locator('.fl-slot-btn');
  await slot.click();
  const d=page.getByRole('dialog',{name:'選擇字體：副書名'});
  await d.getByRole('button',{name:'不指定（照母版）',exact:true}).click();
  await slot.click();
  await expect(d.getByText('推薦試看 · 尚未選取',{exact:true})).toBeVisible();
  await expect(d.getByRole('button',{name:'套用字體',exact:true})).toBeDisabled();
  const density=d.getByRole('combobox',{name:'圖庫密度'});
  for(const v of ['compact','standard','large']){
    await density.selectOption(v);
    await expect(d.locator('.fl-grid')).toHaveAttribute('data-density',v);
  }
  await d.getByRole('button',{name:'選取此字體',exact:true}).click();
  await expect(d.getByRole('button',{name:'套用字體',exact:true})).toBeEnabled();
  const details=d.locator('.fl-technical');
  await expect(details).not.toHaveAttribute('open','');
  await d.getByText('完整字體及授權資訊',{exact:true}).click();
  await expect(details).toHaveAttribute('open','');
  await expect(d.getByText('可用字重',{exact:true})).toBeVisible();
  const action=await d.getByRole('button',{name:'加入比較',exact:true}).boundingBox();
  const sample=await d.locator('.fl-detail .fl-detail-sample').boundingBox();
  expect(action!.y).toBeLessThan(sample!.y);
  await d.getByRole('button',{name:'取消',exact:true}).click();
  await expect(slot).toContainText('照母版');
});

test('font studio remembers UI preferences without persisting preview text or selecting a font',async({page})=>{
  test.setTimeout(120_000);
  const id=await newBook(page);
  await page.goto(`/#/p/${id}/cover/style`);
  await page.getByRole('button',{name:/瀏覽全部 \d+ 款母版/}).click();
  await page.getByRole('dialog',{name:'封面母版'}).locator('.gallery-item[data-template="pcm-a-yedu"]').click();
  await page.getByText('各元素字體（字體庫）').click();
  const slot=page.locator('.fl-slot',{has:page.locator('.field-label',{hasText:/^副書名$/})}).locator('.fl-slot-btn');
  await slot.click();
  const d=page.getByRole('dialog',{name:'選擇字體：副書名'});
  await d.getByRole('combobox',{name:'圖庫密度'}).selectOption('large');
  await d.getByRole('button',{name:'列表',exact:true}).click();
  await d.getByRole('checkbox',{name:'完整預覽'}).uncheck();
  await d.getByRole('textbox',{name:'預覽文字'}).fill('temporary preview only');
  await d.getByRole('button',{name:'取消',exact:true}).click();
  await slot.click();
  await expect(d.locator('.fl-grid')).toHaveClass(/fl-list/);
  await expect(d.getByRole('checkbox',{name:'完整預覽'})).not.toBeChecked();
  await expect(d.getByRole('textbox',{name:'預覽文字'})).not.toHaveValue('temporary preview only');
  await d.getByRole('button',{name:'圖庫',exact:true}).click();
  await expect(d.getByRole('combobox',{name:'圖庫密度'})).toHaveValue('large');
  await d.getByRole('searchbox').fill('no-font-matches-123456');
  await d.getByRole('button',{name:'清除篩選，瀏覽全部'}).click();
  await expect(d.getByRole('searchbox')).toHaveValue('');
});

test('online discovery is opt-in, searches locally, and never applies unverified metadata',async({page})=>{
  const id=await newBook(page);
  const requests:string[]=[];
  await page.route('https://api.fontsource.org/v1/**',async route=>{
    requests.push(route.request().url());
    const base={id:'test-online-serif',family:'Test Online Serif',subsets:['latin'],weights:[400,700],styles:['normal'],variable:false,category:'serif',version:'v12',type:'google'};
    await route.fulfill({json:route.request().url().endsWith('/fonts')?[base,{...base,id:'noto-serif-tc',family:'Noto Serif TC'}]:{latest:'5.3.1'},headers:{'access-control-allow-origin':'*'}});
  });
  await page.goto(`/#/p/${id}/cover/style`);
  await page.getByRole('button',{name:/瀏覽全部 \d+ 款母版/}).click();
  await page.getByRole('dialog',{name:'封面母版'}).locator('.gallery-item[data-template="pcm-a-yedu"]').click();
  await page.getByText('各元素字體（字體庫）').click();
  const slot=page.locator('.fl-slot',{has:page.locator('.field-label',{hasText:/^副書名$/})}).locator('.fl-slot-btn');
  const before=await slot.textContent();
  await slot.click();const d=page.getByRole('dialog',{name:'選擇字體：副書名'});
  expect(requests).toEqual([]);
  await d.getByRole('button',{name:'線上開源字體',exact:true}).click();
  await expect(d.getByRole('complementary',{name:'字體詳情'})).toHaveCount(0);
  await expect(d.getByRole('button',{name:/Test Online Serif/})).toBeVisible();
  await expect(d.locator('.fl-online-card')).toHaveCount(1);
  await d.getByRole('searchbox',{name:'搜尋線上字體'}).fill('Test Online');
  await d.getByRole('button',{name:/Test Online Serif/}).click();
  await expect(d.locator('dd').filter({hasText:/^靜態 5\.3\.1$/})).toBeVisible();
  const packageVersion=d.getByRole('region',{name:'固定版本套件'}).getByRole('combobox',{name:/套件類型及版本/});
  await expect(packageVersion).toHaveValue('static');
  await expect(packageVersion.locator('option:checked')).toHaveText('靜態 5.3.1');
  await expect(d.getByRole('button',{name:'套用字體',exact:true})).toHaveCount(0);
  expect(requests).toEqual(['https://api.fontsource.org/v1/fonts','https://api.fontsource.org/v1/version/test-online-serif']);
  await d.getByRole('button',{name:'取消',exact:true}).click();
  await expect(slot).toHaveText(before??'');
});

test('online font preview fails closed on license mismatch without downloading font binaries',async({page})=>{
  const id=await newBook(page);
  const requests:string[]=[];
  await page.route('https://api.fontsource.org/v1/**',async route=>{
    const font={id:'test-online-serif',family:'Test Online Serif',subsets:['latin'],weights:[400],styles:['normal'],variable:false,category:'serif',version:'v12',type:'google'};
    await route.fulfill({json:route.request().url().endsWith('/fonts')?[font]:{latest:'5.3.1'},headers:{'access-control-allow-origin':'*'}});
  });
  await page.route('https://cdn.jsdelivr.net/npm/@fontsource/test-online-serif@5.3.1/**',async route=>{
    const url=route.request().url();requests.push(url);
    await route.fulfill({body:url.endsWith('/package.json')?JSON.stringify({name:'@fontsource/test-online-serif',version:'5.3.1',license:'UNLICENSED'}):'not a license',headers:{'access-control-allow-origin':'*'}});
  });
  await page.goto(`/#/p/${id}/cover/style`);
  await page.getByRole('button',{name:/瀏覽全部 \d+ 款母版/}).click();
  await page.getByRole('dialog',{name:'封面母版'}).locator('.gallery-item[data-template="pcm-a-yedu"]').click();
  await page.getByText('各元素字體（字體庫）').click();
  await page.locator('.fl-slot',{has:page.locator('.field-label',{hasText:/^副書名$/})}).locator('.fl-slot-btn').click();
  const d=page.getByRole('dialog',{name:'選擇字體：副書名'});
  await d.getByRole('button',{name:'線上開源字體',exact:true}).click();
  await d.getByRole('button',{name:/Test Online Serif/}).click();
  expect(requests).toEqual([]);
  await d.getByRole('button',{name:'取得試看及授權'}).click();
  await expect(d.getByRole('alert')).toContainText('授權不符合');
  expect(requests).toHaveLength(2);
  expect(requests.every(x=>/\/(package\.json|LICENSE)$/.test(x))).toBe(true);
  await expect(d.locator('.fl-online-proof .fl-detail-sample')).toHaveCount(0);
  await expect(d.getByRole('button',{name:'套用字體',exact:true})).toHaveCount(0);
});

test('fixed resource navigation has one footer action and a stable selector arrow',async({page})=>{
  const id=await newBook(page);
  await page.goto(`/#/p/${id}/cover/style`);
  await page.getByRole('button',{name:/瀏覽全部 \d+ 款母版/}).click();
  await page.getByRole('dialog',{name:'封面母版'}).locator('.gallery-item[data-template="pcm-a-yedu"]').click();
  await page.getByText('各元素字體（字體庫）').click();
  const slot=page.locator('.fl-slot',{has:page.locator('.field-label',{hasText:/^副書名$/})}).locator('.fl-slot-btn');
  const arrow=slot.locator('svg.fl-slot-chevron');
  await expect(arrow).toHaveCount(1);
  const box=await arrow.boundingBox();expect(box?.width).toBe(16);expect(box?.height).toBe(16);
  await slot.click();
  const d=page.getByRole('dialog',{name:'選擇字體：副書名'});
  await d.getByRole('button',{name:'已固定的線上字體',exact:true}).click();
  await expect(d.getByRole('searchbox',{name:'搜尋本機固定字體'})).toBeVisible();
  await expect(d.getByRole('button',{name:'套用至書稿預覽',exact:true})).toHaveCount(1);
  await expect(d.locator('.fl-footer').getByRole('button',{name:'套用至書稿預覽',exact:true})).toBeDisabled();
  await expect(d.getByRole('button',{name:'套用字體',exact:true})).toHaveCount(0);
  await d.getByRole('button',{name:'取消',exact:true}).click();
  await expect(slot).toHaveAttribute('aria-expanded','false');
});
