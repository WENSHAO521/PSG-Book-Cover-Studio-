import { expect, test } from '@playwright/test';

test('chapter opening policy preserves manuscript, actual folios and independent part starts',async({page})=>{
  test.setTimeout(120000);
  await page.goto('/masters/?master=psg-fr-gallimard');
  await expect(page.locator('#proof-output')).toHaveAttribute('data-master','psg-fr-gallimard',{timeout:60000});
  const result=await page.evaluate(async({engineURL,coreURL,composeURL,projectURL})=>{
    const {Measurer,loadFonts,prepareChapter,paginateChapter}=(await import(engineURL)) as typeof import('../src/interior/engine');
    const {layoutFor,createChapter,defaultInterior,parseInterior}=(await import(coreURL)) as typeof import('../src/core/interior');
    const {composeVolume}=(await import(composeURL)) as typeof import('../src/interior/compose');
    const {createProject}=(await import(projectURL)) as typeof import('../src/core/project');
    const project=createProject('blank'),size={width:170,height:240};
    const raw=[createChapter('# 第一編 制度研究\n\n編首語唯一文字。',0,'body'),createChapter('# 第一章 理論研究\n\n正文唯一文字。\n\n## 研究小節\n\n小節內容。',0,'body')];
    const results=[];
    for(const mode of ['dedicated','inline'] as const){
      const layout={...layoutFor('psg-fr-gallimard','tc'),chapterOpening:mode,chapterRecto:false,partRecto:true,partIntro:'next' as const,chapterTextRecto:true};
      const chapters=raw.map((c,i)=>prepareChapter(c,i,layout,[]));
      await loadFonts(layout,chapters.map(c=>c.text).join(''));
      const m=new Measurer(layout,size);
      try{
        const layouts=new Map(chapters.map(c=>[c.id,paginateChapter(c,m,layout,[])]));
        const base=defaultInterior('tc'),interior={...base,layout,chapters:raw};
        const volume=composeVolume({project,interior,volume:0,chapters,layouts,startPage:1,measurer:m});
        const part=volume.pages[volume.chapterStart[raw[0]!.id]!]!,opening=volume.pages[volume.chapterStart[raw[1]!.id]!]!;
        const body=volume.pages.find(p=>p.chapter===raw[1]!.id&&p.frames.flat().join('').includes('正文唯一文字'));
        results.push({mode,partRecto:part.recto,partTitleOnly:!part.frames.flat().join('').includes('編首語唯一文字'),decorated:!!opening.deco,samePage:body===opening,textRecto:body?.recto,complete:volume.pages.flatMap(p=>p.frames.flat()).join('').includes('小節內容'),mapped:volume.contents.every(e=>volume.pages[e.page]?.folio===e.folio),persisted:parseInterior(interior,'tc',1)?.layout.chapterOpening===mode});
      }finally{m.destroy();}
    }
    return results;
  },{engineURL:'/src/interior/engine.ts',coreURL:'/src/core/interior.ts',composeURL:'/src/interior/compose.ts',projectURL:'/src/core/project.ts'});
  expect(result[0]?.decorated).toBe(true);
  expect(result[0]?.samePage).toBe(false);
  expect(result[0]?.textRecto).toBe(true);
  expect(result[1]?.decorated).toBe(false);
  expect(result[1]?.samePage).toBe(true);
  for(const row of result){expect(row.partRecto&&row.partTitleOnly&&row.complete&&row.mapped&&row.persisted,row.mode).toBe(true);}
});
