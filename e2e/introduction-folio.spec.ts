import { expect, test } from '@playwright/test';

test('legacy introduction starts main folios in both writing directions and contents agree', async ({ page }) => {
  test.setTimeout(120000);
  await page.goto('/masters/?master=psg-lixing');
  await expect(page.locator('#proof-output')).toHaveAttribute('data-master','psg-lixing',{timeout:60000});
  const results=await page.evaluate(async ({engineURL,coreURL,composeURL,projectURL})=>{
    const {Measurer,loadFonts,prepareChapter,paginateChapter,isVertical}=(await import(engineURL)) as typeof import('../src/interior/engine');
    const {layoutFor,parseInterior}=(await import(coreURL)) as typeof import('../src/core/interior');
    const {composeVolume,pageHTML}=(await import(composeURL)) as typeof import('../src/interior/compose');
    const {createProject}=(await import(projectURL)) as typeof import('../src/core/project');
    const rows=[];
    for(const direction of ['horizontal','vertical'] as const){
      const layout={...layoutFor('psg-lixing','tc'),direction,folioStyle:'arabic' as const,chapterRecto:true,columns:1 as const};
      const interior=parseInterior({layout,chapters:[
        {id:'preface',kind:'front',md:'# 前言\n\n書前文字。',volume:0},
        {id:'intro',kind:'front',md:'# 導言\n\n研究的問題與背景。',volume:0},
        {id:'chapter',kind:'body',md:'# 第一章 研究方法\n\n研究的正文。',volume:0}
      ]},'tc',1)!;
      const chapters=interior.chapters.map(c=>prepareChapter(c,c.id==='chapter'?1:0,interior.layout,[]));
      await loadFonts(interior.layout,chapters.map(c=>c.text).join(''));
      const m=new Measurer(interior.layout,{width:170,height:240});
      try{
        const layouts=new Map(chapters.map(c=>[c.id,paginateChapter(c,m,interior.layout,[])]));
        for(const startPage of [1,101]){
          const result=composeVolume({project:createProject('blank'),interior,volume:0,chapters,layouts,startPage,measurer:m,setToc:{groups:[{label:'本冊',entries:[]}]}});
          const intro=result.contents.find(e=>e.chapter==='intro')!;
          const preface=result.contents.find(e=>e.chapter==='preface')!;
          const chapter=result.contents.find(e=>e.chapter==='chapter')!;
          const tocPages=result.pages.filter(p=>p.kind==='toc'||p.kind==='toc-first').map((p,i)=>pageHTML(p,i)).join('');
          rows.push({direction:isVertical(interior.layout)?'vertical':'horizontal',startPage,intro:intro.folio,preface:preface.folio,chapter:Number(chapter.folio),bodyFirst:result.bodyFirst,bodyStart:result.frontCount===intro.page,introUnnumbered:intro.num==='',mapping:result.contents.every(e=>result.pages[e.page]?.folio===e.folio),tocIncludesIntro:tocPages.includes('導言'),recto:result.pages[intro.page]?.recto});
        }
      }finally{m.destroy();}
    }
    return rows;
  },{engineURL:'/src/interior/engine.ts',coreURL:'/src/core/interior.ts',composeURL:'/src/interior/compose.ts',projectURL:'/src/core/project.ts'});
  expect(results).toHaveLength(4);
  expect(new Set(results.map(r=>r.direction))).toEqual(new Set(['horizontal','vertical']));
  for(const r of results){
    expect(r.intro).toBe(String(r.startPage));
    expect(r.preface).toMatch(/^[ivxlcdm]+$/i);
    expect(r.chapter).toBeGreaterThan(r.startPage);
    expect(r.bodyFirst).toBe(r.startPage);
    expect(r.bodyStart&&r.introUnnumbered&&r.mapping&&r.tocIncludesIntro&&r.recto).toBe(true);
  }
});
