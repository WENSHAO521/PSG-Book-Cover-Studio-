import {expect,test} from '@playwright/test';
import {newBook} from './helpers';

test('cover export restores the cover print root and prepares fonts before window.print',async({page})=>{
  test.setTimeout(120000);
  const id=await newBook(page);
  await page.goto('/#/p/'+id+'/cover/cover');
  await expect(page.locator('#print-root > .psg-sheet').first()).toBeAttached();
  await page.evaluate(async()=>{
    const url='/src/ui/store.ts';
    const {useEditor}=await import(url) as typeof import('../src/ui/store');
    // Simulate returning from a cancelled colophon print.
    useEditor.getState().setPrintKind('colophon');
    window.print=()=>{
      document.body.dataset.qaPrinted=String(document.querySelectorAll('#print-root > .psg-sheet').length);
      document.body.dataset.qaFonts=document.fonts.status;
    };
  });
  await page.getByRole('button',{name:'輸出',exact:true}).click();
  const dialog=page.getByRole('dialog',{name:'輸出',exact:true});
  await expect(dialog).toBeVisible();
  await dialog.getByRole('radio',{name:/電子版/}).click();
  await expect(page.locator('#print-root > .psg-sheet')).toHaveCount(1);
  const button=dialog.getByRole('button',{name:'列印為 PDF',exact:true});
  await expect(button).toBeEnabled({timeout:90000});
  await button.click();
  await expect(page.locator('body')).toHaveAttribute('data-qa-printed','1',{timeout:90000});
  await expect(page.locator('body')).toHaveAttribute('data-qa-fonts','loaded');
  await page.evaluate(()=>window.dispatchEvent(new Event('afterprint')));
});
