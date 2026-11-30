import { expect, test } from '@playwright/test';

test('Maritime twelve tracks match geometry in production pages', async ({page}) => {
  test.setTimeout(120000);
  await page.goto('/masters/?master=psg-maritime');
  await expect(page.locator('#proof-output')).toHaveAttribute('data-master','psg-maritime',{timeout:60000});
  await expect(page.locator('#proof-summary')).toContainText('十二軌道（8＋4）');
  const result=await page.evaluate(async ({engineURL,coreURL,composeURL})=>{
    const {Measurer,bookClass,bookLang,bookVars,loadFonts,prepareChapter,paginateChapter,modularGrid,PX_PER_MM}=(await import(engineURL)) as typeof import('../src/interior/engine');
    const {createChapter,layoutFor}=(await import(coreURL)) as typeof import('../src/core/interior');
    const {pageHTML}=(await import(composeURL)) as typeof import('../src/interior/compose');
    const layout=layoutFor('psg-maritime','tc');
    const size={width:185,height:260};
    const grid=modularGrid(layout,size);
    if(!grid?.ok) throw Error('Missing modular grid');
    const source='# 海洋研究方法\n\n'+Array.from({length:25},(_,i)=>'研究段落'+i+'。'+'海洋研究的資料需要經過驗證與整理。'.repeat(12)).join('\n\n')+'\n\n正文完整性檢核。';
    const chapter=prepareChapter(createChapter(source,0,'body'),1,layout,[]);
    await loadFonts(layout,chapter.text);
    const m=new Measurer(layout,size);
    const book=document.createElement('div');
    book.className=bookClass(layout);
    book.lang=bookLang(layout);
    book.style.cssText='position:absolute;left:-10000px;top:0';
    for(const [k,v] of Object.entries(bookVars(layout,size)))book.style.setProperty(k,v);
    document.body.append(book);
    try{
      const layoutResult=paginateChapter(chapter,m,layout,[]);
      const body=layoutResult.pages.find(p=>p.kind==='body'&&p.frames[1]?.length);
      if(!body)throw Error('Missing second body flow');
      const sample=(recto:boolean)=>{
        book.innerHTML=pageHTML({...body,recto,head:'',folio:'1',showHead:false,showFolio:false},0);
        const cols=book.querySelector<HTMLElement>('.ip-cols')!;
        const frames=Array.from(cols.querySelectorAll<HTMLElement>('.ip-frame')).map(e=>e.getBoundingClientRect());
        return {tracks:getComputedStyle(cols).gridTemplateColumns.split(/\s+/).length, widths:frames.map(f=>f.width/PX_PER_MM), gap:(frames[1]!.left-frames[0]!.right)/PX_PER_MM};
      };
      return {right:sample(true),left:sample(false),expected:grid.grid.body.map(f=>f.width),gutter:grid.grid.gutterMm,
        fallback:modularGrid(layout,{width:100,height:260})?.ok,complete:layoutResult.pages.flatMap(p=>p.frames.flat()).join('').includes('正文完整性檢核'),
        overflow:layoutResult.pages.some(p=>p.overflow)};
    }finally{m.destroy();book.remove();}
  },{engineURL:'/src/interior/engine.ts',coreURL:'/src/core/interior.ts',composeURL:'/src/interior/compose.ts'});
  for(const side of [result.right,result.left]){
    expect(side.tracks).toBe(12);
    expect(side.widths[0]).toBeCloseTo(result.expected[0]!,1);
    expect(side.widths[1]).toBeCloseTo(result.expected[1]!,1);
    expect(side.gap).toBeCloseTo(result.gutter,1);
  }
  expect(result.fallback).toBe(false);
  expect(result.complete).toBe(true);
  expect(result.overflow).toBe(false);
});
