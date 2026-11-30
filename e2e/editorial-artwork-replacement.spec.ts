import { expect, test } from '@playwright/test';

const ids=['shuyuan','xueyuan','qingxu','modian','yaji','fengwu','boya-humanities','shiyi','shilun','hexu','dongya','chosonhak','english-humanities','global-studies','interdisciplinary','international','keji','shengtai','ink-landscape','huizhou','dunhuang','maritime','cosmic','urban','natural-sciences'];

test('twenty-five replacement assets appear on actual uniform chapter proofs',async({page},testInfo)=>{
  test.setTimeout(480000);
  for(const id of ids){
    const master='psg-'+id;
    await page.goto('/masters/?master='+master+'&uniform');
    await expect(page.locator('#proof-output')).toHaveAttribute('data-master',master,{timeout:60000});
    const opening=page.locator('#proof-output .proof-book .ip-page.has-deco').first();
    await expect(opening).toBeVisible();
    const art=opening.locator('.psg-art[data-medium="'+(["qingxu","modian","yaji","boya-humanities","ink-landscape","shuyuan","xueyuan","shilun","chosonhak","huizhou","hexu","dongya"].includes(id)?'css':'svg')+'"]').first();
    await expect(art).toBeVisible();
    if(id==='dongya'){
      const petals=art.locator('.rosette-petal');
      await expect(petals).toHaveCount(8);
      const box=await art.locator('.ed-artwork-dongya-rosette').boundingBox();
      expect(box?.width??0).toBeGreaterThan(10);
      expect(box?.height??0).toBeGreaterThan(10);
    }else if(id==='hexu'){
      await expect(art.locator('.hexu-post')).toHaveCount(2);
      await expect(art.locator('.hexu-cap')).toBeVisible();
      const box=await art.locator('.ed-artwork-hexu-gate').boundingBox();
      expect(box?.width??0).toBeGreaterThan(10);
      expect(box?.height??0).toBeGreaterThan(10);
    }else if(["qingxu","modian","yaji","boya-humanities","ink-landscape","shuyuan","xueyuan","shilun","chosonhak","huizhou"].includes(id)){
      const plate=art.locator('.ed-artwork');
      await expect(plate).toBeVisible();
      await expect(plate.locator('svg,img,canvas')).toHaveCount(0);
      expect(await plate.locator(':scope > i').count(),id).toBeGreaterThan(4);
      const box=await plate.boundingBox();
      expect(box?.width??0,id).toBeGreaterThan(10);
      expect(box?.height??0,id).toBeGreaterThan(10);
    }else{
    const result=await art.evaluate(el=>{
      const svg=el.querySelector('svg') as SVGSVGElement;
      const box=svg.getBoundingClientRect(),vb=svg.viewBox.baseVal;
      return {width:box.width,height:box.height,viewWidth:vb.width,viewHeight:vb.height,paths:svg.querySelectorAll('path,ellipse,circle,rect').length};
    });
    expect(result.width,id).toBeGreaterThan(10);
    expect(result.height,id).toBeGreaterThan(10);
    expect(result.viewWidth*result.viewHeight,id).toBeGreaterThan(0);
    expect(result.paths,id).toBeGreaterThan(2);
    }
    await expect(opening.locator('.ip-ctitle')).toBeVisible();
    await opening.screenshot({path:testInfo.outputPath('editorial-proof-'+master+'-opening.png')});
  }
});
