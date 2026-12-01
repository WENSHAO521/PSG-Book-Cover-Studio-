import { expect, test } from '@playwright/test';
import { legacy } from './redesigned';

test('scholarly component proof renders semantic components and six structured table families', async ({page})=>{
  test.setTimeout(120000);
  await page.goto('/masters/?master=psg-wenheng&components');
  await expect(page.locator('#proof-output')).toHaveAttribute('data-master','psg-wenheng',{timeout:60000});
  const kinds=['policy-brief','legal-provision','judgment','historical-source','apparatus','learning-objective','catalogue-entry'];
  for(const kind of kinds){
    const first=page.locator('#proof-output .ip-box-'+kind+'.is-box-first');
    await expect(first).toHaveCount(1);
    await expect(first.locator('.ip-box-l')).toBeVisible();
  }
  await expect(page.locator('#proof-output .ip-box-learning-objective .ip-mk')).toHaveCount(2);
  await expect(page.locator('#proof-output .ip-box-catalogue-entry .ip-box-l')).toContainText('1.1');
  await expect(page.locator('#proof-output .ip-box-judgment')).toContainText('並非真實判例');
  for(const kind of ['policy-matrix','timeline','variants','research-model','artwork-record','edition-record']){
    const table=page.locator('#proof-output .ip-structured-'+kind+' table');
    await expect(table).toHaveCount(1);
    await expect(table.locator('thead th[scope=col]').first()).toBeVisible();
    await expect(table.locator('tbody th[scope=row]')).toHaveCount(kind==='artwork-record'?4:['research-model','edition-record'].includes(kind)?2:1);
  }
  await expect(page.locator('#proof-output .ip-structured-variants')).toContainText('尚待考證');
  await expect(page.locator('#proof-output .ip-structured-research-model')).toContainText('待檢驗');
  await expect(page.locator('#proof-output .ip-structured-artwork-record')).toContainText('尚待確認');
  await expect(page.locator('#proof-output .ip-structured-edition-record')).toContainText('待核實');
  const graph=page.locator('#proof-output .ip-research-diagram');
  await expect(graph).toHaveCount(1);
  await expect(graph.locator('svg')).toBeVisible();
  await expect(graph.locator('svg rect')).toHaveCount(3);
  await expect(graph.locator('.ip-model-legend li')).toHaveCount(2);
  await expect(graph).toContainText('H2：待檢驗');
  for(const kind of ['artwork','facsimile']){
    const plate=page.locator('#proof-output .ip-plate-'+kind);
    await expect(plate).toHaveCount(1);
    await expect(plate.locator('figure img')).toBeVisible();
    await expect(plate.locator('dl dt')).toHaveCount(2);
    await expect(plate.locator('dl dd')).toHaveCount(2);
  }
  await expect(page.locator('#proof-output #art-proof')).toHaveCount(1);
  await expect(page.locator('#proof-output #source-proof')).toHaveCount(1);
});

test('master component treatments affect real composed scholarly text', async ({page})=>{
  test.setTimeout(120000);
  for(const [id,treatment,padding,display] of [
    ['psg-wenheng','classic',.9,'inline'],
    ['psg-lixing','plain',.35,'inline'],
    ['psg-celue','band',.9,'block'],
  ] as const){
    if(!legacy(id))continue;
    await page.goto('/masters/?master='+id+'&components&uniform');
    await expect(page.locator('#proof-output')).toHaveAttribute('data-master',id,{timeout:60000});
    const book=page.locator('#proof-output .proof-book');
    await expect(book).toHaveClass(new RegExp('ec-'+treatment+'(?: |$)'));
    const box=book.locator('.ip-box-policy-brief.is-box-first').first();
    await expect(box).toBeVisible();
    const metrics=await box.evaluate(el=>{
      const css=getComputedStyle(el);
      return {padding:parseFloat(css.paddingInlineStart)/parseFloat(css.fontSize),
        labelDisplay:getComputedStyle(el.querySelector('.ip-box-l')!).display};
    });
    expect(metrics.padding).toBeCloseTo(padding,2);
    expect(metrics.labelDisplay).toBe(display);
  }
});

test('modern opening structures render eight distinct chapter label treatments',async({page})=>{
  test.setTimeout(180000);
  const ids=['jingwei','lixing','shuju','guancha','lunzheng','celue','pinggu','moxing'];
  // 現代理性 8 款已改為 3.0 整本設計，外觀由 design-interior.spec.ts 驗收
  test.skip(ids.some(id=>!legacy('psg-'+id)),'modern masters redesigned in 3.0');
  const results=[];
  for(const id of ids){
    const master='psg-'+id;
    await page.goto('/masters/?master='+master+'&uniform');
    await expect(page.locator('#proof-output')).toHaveAttribute('data-master',master,{timeout:60000});
    const opening=page.locator('#proof-output .proof-book .has-deco .ip-chead.kind-body').first();
    await expect(opening).toBeVisible();
    const metrics=await opening.evaluate(el=>{
      const label=el.querySelector<HTMLElement>('.ip-cnum')!,title=el.querySelector<HTMLElement>('.ip-ctitle')!;
      const style=getComputedStyle(label),type=getComputedStyle(title);
      const top=parseFloat(style.borderTopWidth),bottom=parseFloat(style.borderBottomWidth),left=parseFloat(style.borderLeftWidth),right=parseFloat(style.borderRightWidth);
      return {top,bottom,left,right,font:style.fontFamily,weight:style.fontWeight,leading:parseFloat(type.lineHeight)/parseFloat(type.fontSize),numeric:style.fontVariantNumeric,text:title.textContent};
    });
    expect(metrics.text?.trim()).toBeTruthy();
    results.push(metrics);
  }
  expect(results[0]!.top).toBeGreaterThan(0);
  expect(results[1]!.weight).toBe('400');
  expect(results[1]!.leading).toBeCloseTo(1.55,2);
  expect(results[2]!.top).toBeGreaterThan(0);
  expect(results[3]!.left).toBeGreaterThan(0);
  expect(results[4]!.bottom).toBeGreaterThan(0);
  expect(results[5]!.top).toBeGreaterThan(0);
  expect(results[5]!.right).toBeGreaterThan(0);
  expect(results[6]!.numeric).toContain('tabular-nums');
  expect(results[7]!.font).toContain('IBM Plex Mono');
  expect(new Set(results.map(style=>JSON.stringify([style.top,style.bottom,style.left,style.right,style.font,style.weight,style.leading,style.numeric]))).size).toBe(8);
});

test('humanities openings have distinct measured heading rhythm and retain their original text',async({page})=>{
  test.setTimeout(180000);
  const cases=[
    ['qingxu',1.6,8],['modian',1.5,0],['yaji',1.7,5],['cangshu',1.4,8],
    ['fengwu',1.35,4],['boya-humanities',1.45,7],['shiyi',1.8,14],['shilun',1.4,5],
  ] as const;
  // 人文典藏 8 款已改為 3.0 整本設計，外觀由 design-interior.spec.ts 驗收
  test.skip(cases.some(([id])=>!legacy('psg-'+id)),'humanities masters redesigned in 3.0');
  const fingerprints:string[]=[];
  for(const [id,leading,spacing] of cases){
    const master='psg-'+id;
    await page.goto('/masters/?master='+master+'&uniform');
    await expect(page.locator('#proof-output')).toHaveAttribute('data-master',master,{timeout:60000});
    const opening=page.locator('#proof-output .proof-book .has-deco .ip-chead.kind-body').first();
    await expect(opening).toBeVisible();
    const result=await opening.evaluate(el=>{
      const title=el.querySelector<HTMLElement>('.ip-ctitle')!,label=el.querySelector<HTMLElement>('.ip-cnum')!;
      const t=getComputedStyle(title),l=getComputedStyle(label);
      return {leading:parseFloat(t.lineHeight)/parseFloat(t.fontSize),spacing:parseFloat(t.marginBlockStart)*25.4/96,title:title.textContent?.trim(),label:label.textContent?.trim(),fingerprint:JSON.stringify([t.lineHeight,t.marginBlockStart,l.fontFamily,l.borderBlockStartWidth,l.borderBlockEndWidth,l.borderInlineStartWidth,l.letterSpacing])};
    });
    expect(result.title).toBeTruthy();
    expect(result.label).toBeTruthy();
    expect(result.leading).toBeCloseTo(leading,2);
    expect(result.spacing,id).toBeCloseTo(spacing,1);
    if(id==='modian'){
      const slip=opening.locator('.ip-cnum-t');
      await expect(slip).toBeVisible();
      const geometry=await opening.evaluate(el=>{
        const label=el.querySelector<HTMLElement>('.ip-cnum')!,title=el.querySelector<HTMLElement>('.ip-ctitle')!,slip=label.querySelector<HTMLElement>('.ip-cnum-t')!;
        const a=label.getBoundingClientRect(),b=title.getBoundingClientRect();
        // The proof gallery applies CSS zoom (.56 desktop, .43 on narrow screens).
        // DOMRects are screen pixels; normalize by the actual page scale before converting to mm.
        const leaf=el.closest<HTMLElement>('.ip-page')!;
        const scale=leaf.getBoundingClientRect().width/parseFloat(getComputedStyle(leaf).width);
        const cssGap=parseFloat(getComputedStyle(el).columnGap)*25.4/96;
        return {display:getComputedStyle(el).display,writingMode:getComputedStyle(slip).writingMode,labelSize:parseFloat(getComputedStyle(slip).fontSize),cssGap,scale,gap:Math.max(b.left-a.right,a.left-b.right)*25.4/96/scale,overlap:a.left<b.right&&a.right>b.left&&a.top<b.bottom&&a.bottom>b.top};
      });
      expect(geometry.display).toBe('grid');
      expect(geometry.writingMode).toBe('vertical-rl');
      expect(geometry.labelSize).toBeCloseTo(20,1);
      expect(geometry.scale).toBeGreaterThan(0);
      expect(geometry.cssGap).toBeCloseTo(6,1);
      expect(geometry.gap).toBeCloseTo(6,1);
      expect(geometry.overlap).toBe(false);
    }
    fingerprints.push(result.fingerprint);
  }
  expect(new Set(fingerprints).size).toBe(8);
});

test('international masters retain distinct ordinary quotation geometry without artwork',async({page})=>{
  test.setTimeout(180000);
  const cases=[
    ['collegiate',1.6,1.6],['english-humanities',2,1],['english-theory',1.25,1.25],
    ['modern-academic',.5,1],['comparative',.6,.6],['global-studies',0,1],
    ['interdisciplinary',.5,.5],['international',.8,.8],
  ] as const;
  // 國際學術 8 款已改為 3.0 整本設計，外觀由 design-interior.spec.ts 驗收
  test.skip(cases.some(([id])=>!legacy('psg-'+id)),'international masters redesigned in 3.0');
  const fingerprints:string[]=[];
  for(const [id,start,end] of cases){
    const master='psg-'+id;
    await page.goto('/masters/?master='+master+'&uniform&nodeco&mono');
    await expect(page.locator('#proof-output')).toHaveAttribute('data-master',master,{timeout:60000});
    const book=page.locator('#proof-output .proof-book');
    const quote=book.locator('.ip-quote').first();
    await expect(quote).toBeVisible();
    await expect(quote).toContainText('引文校樣');
    const metrics=await quote.evaluate(el=>{
      const css=getComputedStyle(el),size=parseFloat(css.fontSize);
      const box=el.getBoundingClientRect(),frame=el.closest('.ip-frame')?.getBoundingClientRect();
      return {start:parseFloat(css.marginInlineStart)/size,end:parseFloat(css.marginInlineEnd)/size,
        indent:parseFloat(css.textIndent),fit:!!frame&&box.left>=frame.left-1&&box.right<=frame.right+1&&box.bottom<=frame.bottom+1,
        fingerprint:JSON.stringify([css.marginInlineStart,css.marginInlineEnd,css.paddingInlineStart,css.borderInlineStartWidth,css.borderBlockStartWidth,css.fontSize])};
    });
    expect(metrics.start,id).toBeCloseTo(start,2);
    expect(metrics.end,id).toBeCloseTo(end,2);
    expect(metrics.indent,id).toBe(0);
    expect(metrics.fit,id).toBe(true);
    fingerprints.push(metrics.fingerprint);
  }
  expect(new Set(fingerprints).size).toBe(8);
});
