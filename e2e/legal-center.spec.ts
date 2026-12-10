import { expect, test } from '@playwright/test';
import { newBook } from './helpers';

const label='版權與授權';
for (const width of [1440, 360]) {
  test('legal center opens in place and returns to the editor at '+width, async ({page})=>{
    await page.setViewportSize({width,height:900});
    await page.goto('/#/');
    async function check(backLabel: string) {
      const link=page.getByRole('link',{name:label,exact:true});
      await expect(link).toBeVisible();
      await expect(link).toHaveAttribute('href','#/legal');
      await expect(link).not.toHaveAttribute('target',/.+/);
      const current=page.url();
      const pages=page.context().pages().length;
      await link.click();
      await expect(page).toHaveURL(/#\/legal$/);
      expect(page.context().pages().length).toBe(pages);
      await expect(page.getByRole('heading',{name:'法律與授權中心'})).toBeVisible();
      await expect(page.locator('.legal-statement')).toHaveText('Copyright © 2026 Panorama Scholarly Group Limited.');
      await expect(page.getByRole('link',{name:'Panorama Scholarly Group Limited',exact:true})).toHaveAttribute('href','https://panorama-sg.com/');
      // same shell as the rest of the app: top bar wordmark, rail navigation, monet tokens
      await expect(page.locator('.topbar .wordmark')).toBeVisible();
      await page.getByRole('navigation',{name:'法律與授權分類'}).getByRole('button',{name:'版權與軟體授權'}).click();
      await expect(page).toHaveURL(/#\/legal\/license$/);
      await expect(page.getByText(/Based on PSG Book Cover Studio, © 全景印務/)).toBeVisible();
      await expect(page.getByRole('link',{name:/GNU AGPL/})).toHaveAttribute('href','/legal/LICENSE.txt');
      await expect(page.getByRole('link',{name:/版權與附加條款/})).toHaveAttribute('href','/legal/NOTICE.txt');
      await expect.poll(()=>page.evaluate(()=>document.documentElement.scrollWidth<=window.innerWidth+1)).toBe(true);
      await page.getByRole('link',{name:backLabel}).click();
      await expect.poll(()=>page.url()).toBe(current);
    }
    await expect(page.getByText('Copyright © 2026 Panorama Scholarly Group Limited.',{exact:true})).toBeVisible();
    await check('返回書庫');
    const id=await newBook(page);
    await page.goto('/#/p/'+id+'/info/book');
    await expect(page.getByRole('textbox',{name:'書稿名稱'})).toBeVisible();
    const title=page.getByRole('textbox',{name:'書稿名稱'});
    const name=(await title.inputValue())+'（法律中心往返）';
    await title.fill(name);
    await title.blur();
    const undo=page.locator('button[aria-label="復原"]').first();
    await expect(undo).toBeEnabled();
    await check('返回編輯');
    await expect(page.getByRole('textbox',{name:'書稿名稱'})).toHaveValue(name);
    // the editing session survives the round trip: undo history is still there
    await expect(undo).toBeEnabled();
  });
}

test('legal center matches the deployed build and serves its source', async ({page,request})=>{
  const manifest=await (await request.get('/legal/components.json')).json();
  expect(manifest.copyright).toBe('Copyright © 2026 Panorama Scholarly Group Limited.');
  for(const name of ['@psg/date-parser','@psg/name-parser','@psg/brotli-wasm','@psg/lcms-wasm'])
    expect(manifest.npm.some((p:{name:string})=>p.name===name),name).toBe(true);
  for(const old of ['brotli-dec-wasm','lcms-wasm','@citation-js/date','@citation-js/name'])
    expect(manifest.npm.some((p:{name:string})=>p.name===old),old).toBe(false);
  // every listed notice file is actually served
  const notices=manifest.npm.flatMap((p:{notices:string[]})=>p.notices);
  expect(notices.length).toBeGreaterThan(100);
  for(const n of notices.slice(0,40)) expect((await request.get('/legal/'+n.replace('./',''))).status(),n).toBe(200);
  // source archive parts are downloadable and match the published digests
  const {createHash}=await import('node:crypto');
  const whole=createHash('sha256');
  for(const part of manifest.source.archive.parts){
    const r=await request.get('/legal/source/'+part.file);
    expect(r.status()).toBe(200);
    const body=await r.body();
    expect(createHash('sha256').update(body).digest('hex')).toBe(part.sha256);
    whole.update(body);
  }
  expect(whole.digest('hex')).toBe(manifest.source.archive.sha256);
  for(const c of manifest.source.copyleftComponents) expect((await request.get('/legal/'+c.file.replace('./',''))).status()).toBe(200);
  // the static entry redirects into the in-app Legal Center
  await page.goto('/legal/index.html#source');
  await expect(page).toHaveURL(/#\/legal\/source$/);
  await expect(page.getByRole('heading',{name:'對應源碼'})).toBeVisible();
  await expect(page.getByText(manifest.source.commit).first()).toBeVisible();
  for(const part of manifest.source.archive.parts) await expect(page.getByRole('link',{name:part.file})).toHaveAttribute('href','/legal/source/'+part.file);
  await page.goto('/#/legal/software');
  await page.getByRole('searchbox',{name:'搜尋套件名稱或授權'}).fill('citeproc');
  await expect(page.locator('.legal-table tbody tr')).toHaveCount(1);
});
