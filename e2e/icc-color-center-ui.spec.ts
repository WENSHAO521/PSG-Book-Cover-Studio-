import {expect,test} from '@playwright/test';
import {newBook} from './helpers';

for(const theme of ['light','dark'] as const){
  test('color management center in actual export dialog: '+theme,async({page},info)=>{
    test.skip(process.env.PSG_ICC_UI_PROOF!=='1','Dedicated ICC UI proof');
    test.setTimeout(120_000);
    await page.emulateMedia({colorScheme:theme,reducedMotion:'reduce'});
    const id=await newBook(page);
    await page.goto('/#/p/'+id+'/deliver/all');
    await page.getByRole('button',{name:'開啟封面輸出',exact:true}).click();
    const dialog=page.getByRole('dialog',{name:'輸出',exact:true});
    await expect(dialog).toBeVisible();
    await dialog.getByRole('radiogroup',{name:'輸出版本'}).getByRole('radio',{name:/印刷版/}).click();
    const fold=dialog.locator('details.fold').filter({has:page.locator('summary').filter({hasText:'進階：點陣 CMYK 交印 PDF'})});
    await fold.locator(':scope > summary').click();
    const center=dialog.locator('.icc-center');
    await expect(center).toBeVisible();
    await center.locator(':scope > summary').click();
    const list=center.locator('.icc-center-entry');
    await expect(list).toHaveCount(14);
    const selection=dialog.getByLabel('色彩設定檔',{exact:true});
    await expect(selection).toBeVisible();
    await expect(selection.locator('option[value^="psg-open-v1-"]')).toHaveCount(9);
    await expect(selection.locator('option[value="psg-open-v1-fogra51"]')).toHaveCount(1);
    const region=center.getByLabel('印刷地區'),status=center.getByLabel('驗收狀態');
    await region.selectOption('North America');
    await expect(list).toHaveCount(6);
    await status.selectOption('ink-limit-failed');
    await expect(list).toHaveCount(3);
    await expect(list.first()).toContainText('未啟用');
    await list.first().locator('summary').click();
    await expect(list.first()).toContainText('墨量超限，暫不准入');
    await expect(list.first().getByRole('link',{name:'數位分色證據'})).toBeVisible();
    await expect(list.first().locator('button, [download]')).toHaveCount(0);
    await region.selectOption('');
    await status.selectOption('fit-recorded');
    await expect(list).toHaveCount(9);
    const first=list.filter({hasText:'FOGRA51'});
    await first.locator('summary').click();
    await expect(first.getByRole('link',{name:'擬合證據'})).toBeVisible();
    await expect(first.locator('.icc-center-hash')).toHaveText(/^[a-f0-9]{64}$/);
    for(const width of [1440,390,320]){
      await page.setViewportSize({width,height:900});
      await page.evaluate(()=>document.fonts.ready.then(()=>undefined));
      await expect.poll(()=>center.evaluate(el=>el.scrollWidth<=el.clientWidth+1)).toBe(true);
      await expect.poll(()=>first.locator('.icc-center-hash').evaluate(el=>el.scrollWidth<=el.clientWidth+1)).toBe(true);
      await first.scrollIntoViewIfNeeded();
      await dialog.screenshot({path:info.outputPath('icc-center-'+theme+'-'+width+'.png'),animations:'disabled'});
    }
    await selection.selectOption('psg-open-v1-fogra51');
    const acceptance=dialog.getByRole('checkbox',{name:/我了解此設定檔僅供試印/});
    await expect(acceptance).not.toBeChecked();
    await expect(dialog.getByRole('button',{name:'產生 CMYK PDF'})).toBeDisabled();
    await acceptance.check();
    await selection.selectOption('psg-open-v1-jcs2011');
    for(const blocked of ['crpc1','crpc3','crpc5','tr003','tr006'])await expect(selection.locator('option[value="psg-open-v1-'+blocked+'"]')).toHaveCount(0);
    await expect(acceptance).not.toBeChecked();
    await expect(dialog.getByRole('button',{name:'產生 CMYK PDF'})).toBeDisabled();
  });
}
