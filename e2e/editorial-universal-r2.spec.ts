import {expect,test} from '@playwright/test';
import { legacy } from './redesigned';

test('Universal R2 A01–A06 and A18 real engine proofs',async({page},info)=>{
  test.setTimeout(360000);
  // 已改用正文模板 3.0 的母版由 design-interior.spec.ts 驗收
  const ids=['wenheng','yunzhang','shuyuan','jinshi','jingshi','gezhi','modian'].filter(id=>legacy('psg-'+id));
  for(const id of ids){
    const master='psg-'+id;
    await page.goto('/masters/?master='+master+'&uniform');
    await expect(page.locator('#proof-output')).toHaveAttribute('data-master',master,{timeout:60000});
    const book=page.locator('#proof-output .proof-book');
    const opening=book.locator('.ip-page.has-deco').first();
    await expect(opening).toBeVisible();
    const decoration=opening.locator(id==='jingshi'?'[data-composition="edict"]':'.u-'+id);
    if(id==='wenheng'){
      await expect(opening.locator('.psg-art')).toHaveCount(0);
      await expect(opening.locator('.ip-ctitle')).toBeVisible();
    } else {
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
    }
    const body=book.locator('.ip-page.kind-body').first();
    const toc=book.locator('.ip-page.kind-toc-first').first();
    await expect(body).toBeVisible();
    if(id==='modian'){
      await expect(decoration.locator('.leaf')).toHaveCount(2);
      await expect(decoration.locator('.blackmouth')).toBeVisible();
      await expect(decoration.locator('.seal')).toBeVisible();
      expect(await body.evaluate(el=>parseFloat(getComputedStyle(el,'::before').borderTopWidth))).toBeGreaterThan(0);
      expect(await opening.locator('.ip-cnum-t').evaluate(el=>getComputedStyle(el).writingMode)).toBe('vertical-rl');
    }
    await expect(toc).toBeVisible();
    // Check actual computed body and contents styling, not just the existence of the chapter artwork.
    const heading=book.locator('.kind-body .ip-h2').first();
    await expect(heading).toBeVisible();
    const headingStyle=await heading.evaluate(el=>{const s=getComputedStyle(el);return {align:s.textAlign,weight:Number(s.fontWeight),size:parseFloat(s.fontSize),side:parseFloat(s.borderInlineStartWidth)};});
    if(id==='wenheng'){
      expect(await book.evaluate(el=>el.classList.contains('wenheng-42'))).toBe(true);
      expect(headingStyle.size).toBeCloseTo(14*96/72,1);
      const para=book.locator('.kind-body .ip-frame > .ip-p:not(.ip-quote,.ip-ref,.ip-box)').first();
      const metrics=await para.evaluate(el=>{const s=getComputedStyle(el);return {size:parseFloat(s.fontSize),line:parseFloat(s.lineHeight)};});
      expect(metrics.size).toBeCloseTo(10.5*96/72,1);
      expect(metrics.line).toBeCloseTo(17*96/72,1);
      expect(await heading.evaluate(el=>parseFloat(getComputedStyle(el).marginBlockEnd))).toBeCloseTo(3*96/25.4,1);
      const folio=body.locator('.ip-folio');
      expect(await folio.evaluate(el=>parseFloat(getComputedStyle(el).bottom))).toBeCloseTo(13*96/25.4,1);
    }
    const tocTitle=toc.locator('.ip-chead.kind-toc .ip-ctitle');
    await expect(tocTitle).toBeVisible();
    const tocStyle=await tocTitle.evaluate(el=>{const s=getComputedStyle(el);return {size:parseFloat(s.fontSize),align:s.textAlign};});
    const expectedTitle:Record<string,number>={wenheng:25,yunzhang:23,shuyuan:24,jinshi:26,jingshi:24,gezhi:26,modian:24};
    expect(headingStyle.align,master).toMatch(/^(start|left)$/);
    expect(headingStyle.weight,master).toBeGreaterThanOrEqual(600);
    expect(headingStyle.side>0,master).toBe(id==='jingshi');
    expect(tocStyle.size,master).toBeCloseTo(expectedTitle[id]!*96/72,1);
    expect(tocStyle.align,master).toMatch(['jinshi','jingshi','gezhi'].includes(id)?/^(start|left)$/:/^center$/);
    const chapter=book.locator('.ip-toc.is-chapter-bold .ip-toc-t').first();
    await expect(chapter).toBeVisible();
    expect(await chapter.evaluate(el=>Number(getComputedStyle(el).fontWeight)),master).toBeGreaterThanOrEqual(600);
    await opening.screenshot({path:info.outputPath('editorial-proof-'+master+'-universal-opening.png')});
    await body.screenshot({path:info.outputPath('editorial-proof-'+master+'-universal-body.png')});
    await toc.screenshot({path:info.outputPath('editorial-proof-'+master+'-universal-toc.png')});
  }
});
