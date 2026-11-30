import { expect, test } from '@playwright/test';

test('set and volume contents retain part folios, hierarchy, leaders and actual page mapping',async({page})=>{
  test.setTimeout(120000);
  await page.goto('/masters/?master=psg-lixing');
  await expect(page.locator('#proof-output')).toHaveAttribute('data-master','psg-lixing',{timeout:60000});
  const result=await page.evaluate(async({engineURL,coreURL,composeURL,projectURL})=>{
    const {Measurer,bookClass,bookLang,bookVars,loadFonts,prepareChapter,paginateChapter}=(await import(engineURL)) as typeof import('../src/interior/engine');
    const {layoutFor,createChapter,defaultInterior}=(await import(coreURL)) as typeof import('../src/core/interior');
    const {composeVolume,pageHTML,tocEntryAtoms}=(await import(composeURL)) as typeof import('../src/interior/compose');
    const {createProject}=(await import(projectURL)) as typeof import('../src/core/project');
    const layout={...layoutFor('psg-lixing','tc'),columns:1 as const},size={width:170,height:240};
    const raw=[createChapter('# 第一編 制度研究',0,'body'),createChapter('# 分析研究\n\n'+Array.from({length:38},(_,i)=>'## 小節'+(i+1)+'：'+ '文獻與制度研究'.repeat(4)+'\n\n研究證據。').join('\n\n'),0,'body')];
    const chapters=raw.map((c,i)=>prepareChapter(c,i,layout,[]));
    await loadFonts(layout,chapters.map(c=>c.text).join(''));
    const m=new Measurer(layout,size),book=document.createElement('div');
    book.className=bookClass(layout);book.lang=bookLang(layout);book.style.cssText='position:absolute;left:-10000px;top:0';
    for(const [k,v] of Object.entries(bookVars(layout,size)))book.style.setProperty(k,v);
    document.body.append(book);
    try{
      const layouts=new Map(chapters.map(c=>[c.id,paginateChapter(c,m,layout,[])]));
      const defaults=defaultInterior('tc');
      const interior={...defaults,layout,chapters:raw,front:{...defaults.front,tocDepth:2 as const,setTocDepth:1 as const}};
      const volume=composeVolume({project:createProject('blank'),interior,volume:0,chapters,layouts,startPage:7,measurer:m,setToc:{groups:[{label:'上冊',entries:[]},{label:'下冊',entries:[{level:1,num:'',text:'其他冊章節',folio:'101'}]}]}});
      const part=volume.contents.find(e=>e.part);
      if(!part)throw Error('Missing part heading');
      let set=0,local=0,sectionSet=0,sectionLocal=0,visible=true,leaders=true,bounds=true,partRows=0,remote=false;
      for(const [i,p] of volume.pages.entries()){
        if(p.kind!=='toc'&&p.kind!=='toc-first')continue;
        book.innerHTML=pageHTML(p,i);
        for(const el of book.querySelectorAll<HTMLElement>('.ip-toc[data-toc-scope]')){
          const scope=el.dataset.tocScope;
          if(scope==='set')set++;else local++;
          if(el.classList.contains('l2')){if(scope==='set')sectionSet++;else sectionLocal++;}
          if(el.textContent?.includes('其他冊章節')&&el.textContent.includes('101'))remote=true;
          if(el.classList.contains('is-part')){
            partRows++;
            const folio=el.querySelector<HTMLElement>('.ip-toc-p')!;
            const leader=el.querySelector<HTMLElement>('.ip-toc-d')!;
            visible=visible&&getComputedStyle(folio).visibility==='visible'&&folio.textContent===part.folio;
            leaders=leaders&&getComputedStyle(leader).visibility==='visible'&&parseFloat(getComputedStyle(leader).borderBlockEndWidth)>0;
          }
          const frame=el.closest('.ip-frame')!;
          bounds=bounds&&el.getBoundingClientRect().bottom<=frame.getBoundingClientRect().bottom+1;
        }
      }
      const hierarchy=tocEntryAtoms([{level:1,part:true,num:'',text:'編',folio:'1'},{level:1,inPart:true,num:'',text:'章',folio:'3'},{level:2,num:'',text:'節',folio:'4'}],false,'volume').map(e=>e.keep);
      return {set,local,sectionSet,sectionLocal,visible,leaders,bounds,partRows,remote,hierarchy,mapped:volume.contents.every(e=>volume.pages[e.page]?.folio===e.folio),settled:!volume.warnings.some(w=>w.includes('目錄分頁未達穩定'))};
    }finally{m.destroy();book.remove();}
  },{engineURL:'/src/interior/engine.ts',coreURL:'/src/core/interior.ts',composeURL:'/src/interior/compose.ts',projectURL:'/src/core/project.ts'});
  expect(result.set).toBeGreaterThan(0);
  expect(result.local).toBeGreaterThan(38);
  expect(result.sectionSet).toBe(0);
  expect(result.sectionLocal).toBe(38);
  expect(result.partRows).toBe(2);
  expect(result.hierarchy).toEqual([true,true,false]);
  expect(result.visible&&result.leaders&&result.bounds&&result.remote&&result.mapped&&result.settled).toBe(true);
});
