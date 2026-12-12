import {expect,test} from '@playwright/test';

test('contents 3: part intros are optional independently and chapter titles are bold across all masters',async({page})=>{
  test.setTimeout(120000);
  await page.goto('/masters/?master=psg-fr-gallimard');
  await expect(page.locator('#proof-output')).toHaveAttribute('data-master','psg-fr-gallimard',{timeout:60000});
  const result=await page.evaluate(async ({engineURL,coreURL,composeURL,projectURL,catalogURL})=>{
    const {Measurer,bookClass,bookLang,bookVars,loadFonts,prepareChapter,paginateChapter}=(await import(engineURL)) as typeof import('../src/interior/engine');
    const {layoutFor,createChapter,defaultInterior}=(await import(coreURL)) as typeof import('../src/core/interior');
    const {composeVolume,pageHTML,tocEntryAtoms}=(await import(composeURL)) as typeof import('../src/interior/compose');
    const {createProject}=(await import(projectURL)) as typeof import('../src/core/project');
    const {CATALOG}=(await import(catalogURL)) as typeof import('../src/interior/masters/catalog');
    const size={width:170,height:240};
    const layout={...layoutFor('psg-fr-gallimard','tc'),headingNumbers:true};
    const raw=[createChapter('# 第三編 文化\n\n## 編首語：導讀\n\n文化研究背景。'),createChapter('# 第七章 文化自信\n\n## 第一節 文化基礎\n\n正文內容。')];
    const chapters=raw.map((c,i)=>prepareChapter(c,i,layout,[]));
    await loadFonts(layout,chapters.map(c=>c.text).join(''));
    const m=new Measurer(layout,size),book=document.createElement('div');
    book.style.cssText='position:absolute;left:-10000px;top:0';
    document.body.append(book);
    const configure=(l:typeof layout)=>{book.className=bookClass(l);book.lang=bookLang(l);for(const [k,v] of Object.entries(bookVars(l,size)))book.style.setProperty(k,v);};
    configure(layout);
    try{
      const layouts=new Map(chapters.map(c=>[c.id,paginateChapter(c,m,layout,[])]));
      const defaults=defaultInterior('tc'),options=[];
      for(const [local,set] of [[false,false],[true,false],[false,true],[true,true]] as const){
        const interior={...defaults,layout,chapters:raw,front:{...defaults.front,tocPartIntro:local,setTocPartIntro:set,tocChapterBold:true,setTocChapterBold:false}};
        const vol=composeVolume({project:createProject('blank'),interior,volume:0,chapters,layouts,startPage:1,measurer:m,setToc:{groups:[{label:'本冊',entries:[]},{label:'下冊',entries:[{level:2,partIntro:true,inPart:true,num:'',text:'遠端編首語',folio:'101'}]}]}});
        let localCount=0,setCount=0,unnum=true,bold=true,regular=true;
        for(const [i,p] of vol.pages.entries())if(p.kind==='toc'||p.kind==='toc-first'){
          book.innerHTML=pageHTML(p,i);
          for(const e of book.querySelectorAll<HTMLElement>('.ip-toc')){
            if(e.classList.contains('is-part-intro')){if(e.dataset.tocScope==='set')setCount++;else localCount++;unnum=unnum&&!e.querySelector('.ip-toc-n');}
            if(e.textContent?.includes('文化自信')){const title=e.querySelector('.ip-toc-t')!;if(e.dataset.tocScope==='set')regular=regular&&Number(getComputedStyle(title).fontWeight)===400;else bold=bold&&Number(getComputedStyle(title).fontWeight)>=600;}
          }
        }
        options.push({local,set,localCount,setCount,unnum,bold,regular,mapped:vol.contents.every(e=>vol.pages[e.page]?.folio===e.folio),retained:vol.contents.some(e=>e.partIntro&&e.num==='')});
      }
      const masters=[];
      const entries=[{level:1 as const,part:true,num:'第三編',text:'文化',folio:'1'},{level:1 as const,inPart:true,num:'第七章',text:'章名',folio:'3'},{level:2 as const,inPart:true,num:'第一節',text:'節名',folio:'4'}];
      for(const c of CATALOG){
        const l={...layoutFor(c.id,'tc'),headingNumbers:true};configure(l);
        book.innerHTML='<div class="ip-page kind-toc"><div class="ip-frame">'+tocEntryAtoms(entries,false,'volume').map(e=>e.html).join('')+'</div></div>';
        const weight=(sel:string)=>Number(getComputedStyle(book.querySelector(sel)!).fontWeight);
        masters.push({id:c.id,chapter:weight('.is-chapter-bold .ip-toc-t'),section:weight('.l2 .ip-toc-t'),folio:weight('.is-chapter-bold .ip-toc-p')});
      }
      return {options,masters};
    }finally{m.destroy();book.remove();}
  },{engineURL:'/src/interior/engine.ts',coreURL:'/src/core/interior.ts',composeURL:'/src/interior/compose.ts',projectURL:'/src/core/project.ts',catalogURL:'/src/interior/masters/catalog.ts'});
  expect(result.masters).toHaveLength(13);
  for(const m of result.masters){expect(m.chapter,m.id).toBeGreaterThanOrEqual(600);expect(m.section,m.id).toBeLessThan(m.chapter);expect(m.folio,m.id).toBe(400);}
  for(const o of result.options){expect(o.localCount).toBe(o.local?1:0);expect(o.setCount).toBe(o.set?2:0);expect(o.unnum&&o.bold&&o.regular&&o.mapped&&o.retained).toBe(true);}
});
