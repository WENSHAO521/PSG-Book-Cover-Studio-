import { expect, test } from '@playwright/test';

test('Data Studies uses actual unequal flow widths and safe equal-column fallback', async ({page}) => {
  test.setTimeout(120000);
  await page.goto('/masters/?master=psg-shuju');
  await expect(page.locator('#proof-output')).toHaveAttribute('data-master','psg-shuju',{timeout:60000});
  const results = await page.evaluate(async ({engineURL,coreURL,composeURL}) => {
    const { Measurer, bookClass, bookLang, bookVars, prepareChapter, paginateChapter, loadFonts, asymmetricGrid, PX_PER_MM } =
      (await import(engineURL)) as typeof import('../src/interior/engine');
    const { layoutFor, createChapter } = (await import(coreURL)) as typeof import('../src/core/interior');
    const { pageHTML } = (await import(composeURL)) as typeof import('../src/interior/compose');
    const layout = layoutFor('psg-shuju','tc');
    const text = '# 資料與方法\n\n' + Array.from({length:30},(_,i)=>'段落'+i+'。'+'排印測試應保留正文內容與順序。'.repeat(15)).join('\n\n')+'\n\n終段唯一識別。';
    const prepared = prepareChapter(createChapter(text,0,'body'),1,layout,[]);
    await loadFonts(layout,prepared.text);
    const size={width:185,height:260};
    const m=new Measurer(layout,size);
    const book=document.createElement('div');
    book.className=bookClass(layout);
    book.lang=bookLang(layout);
    book.style.cssText='position:absolute;left:-10000px;top:0';
    for(const [k,v] of Object.entries(bookVars(layout,size)))book.style.setProperty(k,v);
    document.body.append(book);
    try {
      const result=paginateChapter(prepared,m,layout,[]);
      const body=result.pages.find(p=>p.kind==='body' && p.frames[1]?.length);
      if(!body)throw Error('No two-flow body page');
      const widths=(recto:boolean)=>{
        book.innerHTML=pageHTML({...body,recto,head:'',folio:'1',showHead:false,showFolio:false},0);
        const frames=Array.from(book.querySelectorAll<HTMLElement>('.ip-frame')).map(e=>e.getBoundingClientRect().width/PX_PER_MM);
        return frames;
      };
      const right=widths(true),left=widths(false);
      const narrow=asymmetricGrid(layout,{width:115,height:260});
      const fallbackVars=bookVars(layout,{width:115,height:260});
      return {right,left,narrow:narrow?.ok,hasFallbackVar:!!fallbackVars['--asym-first'],complete:result.pages.flatMap(p=>p.frames.flat()).join('').includes('終段唯一識別'),overflow:result.pages.some(p=>p.overflow)};
    }finally{m.destroy();book.remove();}
  },{engineURL:'/src/interior/engine.ts',coreURL:'/src/core/interior.ts',composeURL:'/src/interior/compose.ts'});
  expect(results.right[0]!/results.right[1]!).toBeCloseTo(7/5,2);
  expect(results.left[0]).toBeCloseTo(results.right[0]!,1);
  expect(results.left[1]).toBeCloseTo(results.right[1]!,1);
  expect(results.narrow).toBe(false);
  expect(results.hasFallbackVar).toBe(false);
  expect(results.complete).toBe(true);
  expect(results.overflow).toBe(false);
});
