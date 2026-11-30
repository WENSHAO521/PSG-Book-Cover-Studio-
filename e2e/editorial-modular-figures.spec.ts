import { expect, test } from '@playwright/test';

test('explicit modular figures retain order, physical spans, and inline fallback', async ({page}) => {
  test.setTimeout(120000);
  await page.goto('/masters/?master=psg-maritime');
  await expect(page.locator('#proof-output')).toHaveAttribute('data-master','psg-maritime',{timeout:60000});
  const result=await page.evaluate(async ({engineURL,coreURL,composeURL,geometryURL})=>{
    const {Measurer,bookClass,bookLang,bookVars,loadFonts,prepareChapter,paginateChapter,modularGrid,PX_PER_MM}=(await import(engineURL)) as typeof import('../src/interior/engine');
    const {createChapter,layoutFor}=(await import(coreURL)) as typeof import('../src/core/interior');
    const {pageHTML}=(await import(composeURL)) as typeof import('../src/interior/compose');
    const {moduleSpanRect}=(await import(geometryURL)) as typeof import('../src/interior/masters/gridGeometry');
    const layout=layoutFor('psg-maritime','tc'),size={width:185,height:260};
    const grid=modularGrid(layout,size);
    if(!grid?.ok)throw Error('No modular grid');
    const svg='<svg xmlns="http://www.w3.org/2000/svg" width="1200" height="600"><rect width="1200" height="600" fill="#64748b"/></svg>';
    const images=[{id:'test-grid',name:'figure.svg',src:'data:image/svg+xml,'+encodeURIComponent(svg),width:1200,height:600}];
    const md='# 軌道校樣\n\n前文唯一識別。\n\n![圖帶唯一識別](figure.svg){tracks=3:8 width=90%}\n\n後文唯一識別。\n\n![回退唯一識別](figure.svg){tracks=11:5}';
    const prepared=prepareChapter(createChapter(md,0,'body'),1,layout,images);
    await loadFonts(layout,prepared.text);
    const m=new Measurer(layout,size),book=document.createElement('div');
    book.className=bookClass(layout);book.lang=bookLang(layout);book.style.cssText='position:absolute;left:-10000px;top:0';
    for(const [key,value] of Object.entries(bookVars(layout,size)))book.style.setProperty(key,value);
    document.body.append(book);
    try {
      const output=paginateChapter(prepared,m,layout,images);
      const index=output.pages.findIndex(p=>p.span?.includes('data-track-count="8"'));
      const band=output.pages[index];
      if(!band)throw Error('No figure band');
      book.innerHTML=pageHTML({...band,recto:true,head:'',folio:'1',showHead:false,showFolio:false},0);
      const holder=book.querySelector<HTMLElement>('.ip-module-figure')!.getBoundingClientRect();
      const body=book.querySelector<HTMLElement>('.ip-body')!.getBoundingClientRect();
      const expected=moduleSpanRect(grid.grid.tracks,{start:2,count:8})!;
      const all=output.pages.map(p=>(p.span??'')+p.frames.flat().join(''));
      const text=all.join('');
      return {width:holder.width/PX_PER_MM,offset:(holder.left-body.left)/PX_PER_MM,expectedWidth:expected.width,expectedOffset:expected.x-grid.grid.content.x,
        tracks:book.querySelector('.ip-module-figure')?.getAttribute('data-track-start'),
        before:text.indexOf('前文唯一識別'),figure:text.indexOf('圖帶唯一識別'),after:text.indexOf('後文唯一識別'),
        fallback:text.includes('回退唯一識別')&&output.warnings.some(w=>w.includes('指定圖像軌道無法套用')),
        overflow:output.pages.some(p=>p.overflow)};
    }finally{m.destroy();book.remove();}
  },{engineURL:'/src/interior/engine.ts',coreURL:'/src/core/interior.ts',composeURL:'/src/interior/compose.ts',geometryURL:'/src/interior/masters/gridGeometry.ts'});
  expect(result.width).toBeCloseTo(result.expectedWidth,1);
  expect(result.offset).toBeCloseTo(result.expectedOffset,1);
  expect(result.tracks).toBe('3');
  expect(result.before).toBeGreaterThanOrEqual(0);
  expect(result.figure).toBeGreaterThan(result.before);
  expect(result.after).toBeGreaterThan(result.figure);
  expect(result.fallback).toBe(true);
  expect(result.overflow).toBe(false);
});
