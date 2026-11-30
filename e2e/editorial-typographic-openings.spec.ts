import {expect,test} from '@playwright/test';
import { legacy } from './redesigned';

test('ten pure typographic designs render distinct opening compositions in the production proof',async({page},info)=>{
  test.setTimeout(240000);
  const cases=[['jingshi','edict'],['jingwei','module'],['lixing','silence'],['shuju','register'],['lunzheng','argument'],['collegiate','collegiate'],['english-theory','thesis'],['comparative','parallel'],['fengya','stillness'],['yanxiu','workbook']] as const;
  for(const [id,motif] of cases.filter(([id])=>legacy('psg-'+id))){
    const master='psg-'+id;
    await page.goto('/masters/?master='+master+'&uniform&nodeco&mono');
    await expect(page.locator('#proof-output')).toHaveAttribute('data-master',master,{timeout:60000});
    const book=page.locator('#proof-output .proof-book');
    const opening=book.locator('.ip-page.has-deco').first();
    const mark=opening.locator('[data-composition="'+motif+'"]');
    await expect(mark).toBeVisible();
    await expect(opening.locator('.psg-art')).toHaveCount(0);
    const result=await mark.evaluate(el=>{
      const page=el.closest('.ip-page')!,title=page.querySelector('.ip-chead.kind-body')!;
      const b=page.getBoundingClientRect(),m=el.getBoundingClientRect(),h=title.getBoundingClientRect();
      const overlap=Math.min(m.right,h.right)-Math.max(m.left,h.left)>1&&Math.min(m.bottom,h.bottom)-Math.max(m.top,h.top)>1;
      return {fit:m.left>=b.left-1&&m.right<=b.right+1&&m.top>=b.top-1&&m.bottom<=b.bottom+1&&h.left>=b.left-1&&h.right<=b.right+1&&h.top>=b.top-1&&h.bottom<=b.bottom+1,overlap,title:title.textContent?.trim(),pieces:[...el.children].every(n=>{const r=n.getBoundingClientRect();return r.width>0&&r.height>0;})};
    });
    expect(result.fit,id).toBe(true);
    expect(result.overlap,id).toBe(false);
    expect(result.pieces,id).toBe(true);
    expect(result.title,id).toBeTruthy();
    await opening.screenshot({path:info.outputPath('editorial-proof-'+master+'-type-opening.png')});
    const ordinary=book.locator('.ip-page.kind-body').first();
    await expect(ordinary).toBeVisible();
    await ordinary.screenshot({path:info.outputPath('editorial-proof-'+master+'-type-body.png')});
  }
});
