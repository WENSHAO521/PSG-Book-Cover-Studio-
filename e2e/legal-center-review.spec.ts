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
      await expect(popup.getByRole('heading',{name:'版權與授權 / Legal notices'})).toBeVisible();
      await expect(popup.getByText('Copyright © 2026 Panorama Scholarly Group Ltd.',{exact:true})).toBeVisible();
      await expect(popup.getByText('Based on PSG Book Cover Studio, © 全景印務',{exact:true})).toBeVisible();
      await expect(popup.getByRole('link',{name:'Panorama Scholarly Group Ltd.',exact:true})).toHaveAttribute('href','https://panorama-sg.com/');
      await expect(popup.getByRole('link',{name:/GNU AGPL/})).toHaveAttribute('href','./LICENSE.txt');
      await expect(popup.getByRole('link',{name:/版權與附加條款/})).toHaveAttribute('href','./NOTICE.txt');
      await popup.close();
      expect(page.url()).toBe(current);
      await expect.poll(()=>page.evaluate(()=>document.documentElement.scrollWidth<=window.innerWidth+1)).toBe(true);
    }
    await expect(page.getByText('© 2026 Panorama Scholarly Group Ltd.',{exact:true})).toBeVisible();
    await check();
    const id=await newBook(page);
    await page.goto('/#/p/'+id+'/info/book');
    await expect(page.getByRole('textbox',{name:'書稿名稱'})).toBeVisible();
    const name=await page.getByRole('textbox',{name:'書稿名稱'}).inputValue();
    await check();
    await expect(page.getByRole('textbox',{name:'書稿名稱'})).toHaveValue(name);
  });
}
