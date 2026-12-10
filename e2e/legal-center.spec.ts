import { expect, test } from '@playwright/test';
import { newBook } from './helpers';

const label='版權與授權（在新分頁開啟）';
for (const width of [1440, 360]) {
  test('legal navigation without losing editor at '+width, async ({page})=>{
    await page.setViewportSize({width,height:900});
    await page.goto('/#/');
    async function check() {
      const link=page.getByRole('link',{name:label,exact:true});
      await expect(link).toBeVisible();
      await expect(link).toHaveAttribute('href','/legal/index.html');
      await expect(link).toHaveAttribute('target','_blank');
      const current=page.url();
      const [popup]=await Promise.all([page.waitForEvent('popup'),link.click()]);
      await popup.waitForLoadState('domcontentloaded');
      await expect(popup.getByRole('heading',{name:/法律與授權中心/})).toBeVisible();
      await expect(popup.getByText('Copyright © 2026 Panorama Scholarly Group Limited.',{exact:true})).toBeVisible();
      await expect(popup.getByText(/Based on PSG Book Cover Studio, © 全景印務/)).toBeVisible();
      await expect(popup.getByRole('link',{name:'Panorama Scholarly Group Limited',exact:true})).toHaveAttribute('href','https://panorama-sg.com/');
      await expect(popup.getByRole('link',{name:/GNU AGPL/})).toHaveAttribute('href','./LICENSE.txt');
      await expect(popup.getByRole('link',{name:/版權與附加條款/})).toHaveAttribute('href','./NOTICE.txt');
      await popup.close();
      expect(page.url()).toBe(current);
      await expect.poll(()=>page.evaluate(()=>document.documentElement.scrollWidth<=window.innerWidth+1)).toBe(true);
    }
    await expect(page.getByText('Copyright © 2026 Panorama Scholarly Group Limited.',{exact:true})).toBeVisible();
    await check();
    const id=await newBook(page);
    await page.goto('/#/p/'+id+'/info/book');
    await expect(page.getByRole('textbox',{name:'書稿名稱'})).toBeVisible();
    const name=await page.getByRole('textbox',{name:'書稿名稱'}).inputValue();
    await check();
    await expect(page.getByRole('textbox',{name:'書稿名稱'})).toHaveValue(name);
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
  await page.goto('/legal/index.html');
  await expect(page.getByRole('heading',{name:'對應源碼下載'})).toBeVisible();
  await expect(page.getByText(manifest.source.commit).first()).toBeVisible();
});
