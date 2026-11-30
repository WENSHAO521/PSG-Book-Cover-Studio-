import {expect,test} from '@playwright/test';

test('Universal R2 A01–A06 real engine proofs',async({page},info)=>{
  test.setTimeout(360000);
  const ids=['wenheng','yunzhang','shuyuan','jinshi','jingshi','gezhi'];
  for(const id of ids){
    const master='psg-'+id;
    await page.goto('/masters/?master='+master+'&uniform');
    await expect(page.locator('#proof-output')).toHaveAttribute('data-master',master,{timeout:60000});
    const book=page.locator('#proof-output .proof-book');
    const opening=book.locator('.ip-page.has-deco').first();
    await expect(opening).toBeVisible();
    const decoration=opening.locator(id==='jingshi'?'[data-composition="edict"]':'.u-'+id);
    await expect(decoration).toBeVisible();
    const result=await opening.evaluate((el,masterId)=>{
      const d=el.querySelector(masterId==='jingshi'?'[data-composition="edict"]':'.u-'+masterId)!;
      const t=el.querySelector('.ip-ctitle')!;
      const b=el.getBoundingClientRect(),a=d.getBoundingClientRect(),h=t.getBoundingClientRect();
      const inside=(r:DOMRect)=>r.left>=b.left-1&&r.top>=b.top-1&&r.right<=b.right+1&&r.bottom<=b.bottom+1;
      return {inside:inside(a)&&inside(h),visible:a.width>10&&a.height>10,title:t.textContent?.trim(),text:d.textContent?.trim(),vector:d.querySelectorAll('svg,canvas,img').length};
    },id);
    expect(result.inside,master).toBe(true);
    expect(result.visible,master).toBe(true);
    expect(result.title,master).toBeTruthy();
    expect(result.text,master).toBe('');
    expect(result.vector,master).toBe(0);
    const body=book.locator('.ip-page.kind-body').first();
    const toc=book.locator('.ip-page.kind-toc-first').first();
    await expect(body).toBeVisible();
    await expect(toc).toBeVisible();
    await opening.screenshot({path:info.outputPath('editorial-proof-'+master+'-universal-opening.png')});
    await body.screenshot({path:info.outputPath('editorial-proof-'+master+'-universal-body.png')});
    await toc.screenshot({path:info.outputPath('editorial-proof-'+master+'-universal-toc.png')});
  }
});
