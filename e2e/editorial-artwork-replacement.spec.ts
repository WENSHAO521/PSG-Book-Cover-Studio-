import { expect, test } from '@playwright/test';

const ids=['qingxu','modian','yaji','fengwu','boya-humanities','shiyi','shilun','hexu','dongya','chosonhak','english-humanities','global-studies','interdisciplinary','international','keji','shengtai','ink-landscape','huizhou','dunhuang','maritime','cosmic','urban','natural-sciences'];

test('twenty-three replacement assets appear on actual uniform chapter proofs',async({page},testInfo)=>{
  test.setTimeout(480000);
  for(const id of ids){
    const master='psg-'+id;
    await page.goto('/masters/?master='+master+'&uniform');
    await expect(page.locator('#proof-output')).toHaveAttribute('data-master',master,{timeout:60000});
    const opening=page.locator('#proof-output .proof-book .ip-page.has-deco').first();
    await expect(opening).toBeVisible();
    const art=opening.locator('.psg-art[data-medium="svg"]').first();
    await expect(art).toBeVisible();
    const result=await art.evaluate(el=>{
      const svg=el.querySelector('svg') as SVGSVGElement;
      const box=svg.getBoundingClientRect(),vb=svg.viewBox.baseVal;
      return {width:box.width,height:box.height,viewWidth:vb.width,viewHeight:vb.height,paths:svg.querySelectorAll('path,ellipse,circle,rect').length};
    });
    expect(result.width,id).toBeGreaterThan(10);
    expect(result.height,id).toBeGreaterThan(10);
    expect(result.viewWidth*result.viewHeight,id).toBeGreaterThan(0);
    expect(result.paths,id).toBeGreaterThan(2);
    await expect(opening.locator('.ip-ctitle')).toBeVisible();
    await testInfo.attach(master+'-opening',{body:await opening.screenshot(),contentType:'image/png'});
  }
});
