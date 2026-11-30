import { expect, test } from '@playwright/test';

test('automatic part composition and independent recto placement preserve actual contents mapping',async({page})=>{
  test.setTimeout(120000);
  await page.goto('/masters/?master=psg-jingwei');
  await expect(page.locator('#proof-output')).toHaveAttribute('data-master','psg-jingwei',{timeout:60000});
  const result=await page.evaluate(async({engineURL,coreURL,composeURL,projectURL})=>{
    const {Measurer,bookClass,loadFonts,prepareChapter,paginateChapter,resolvedPartStyle}=(await import(engineURL)) as typeof import('../src/interior/engine');
    const {layoutFor,createChapter,defaultInterior,parseInterior}=(await import(coreURL)) as typeof import('../src/core/interior');
    const {composeVolume}=(await import(composeURL)) as typeof import('../src/interior/compose');
    const {createProject}=(await import(projectURL)) as typeof import('../src/core/project');
    const raw=[createChapter('# 第一編 制度研究\n\n編首語。',0,'body'),createChapter('# 研究方法\n\n正文開頭。\n\n## 第一節 研究資料\n\n正文內容。',0,'body'),createChapter('# 第二編 政策研究\n\n第二編首語。',0,'body')];
    const layout={...layoutFor('psg-jingwei','tc'),partStyle:'auto' as const,partRecto:true,chapterRecto:false,chapterTextRecto:true,partIntro:'next' as const};
    const chapters=raw.map((c,i)=>prepareChapter(c,i+1,layout,[]));
    await loadFonts(layout,chapters.map(c=>c.text).join(''));
    const m=new Measurer(layout,{width:170,height:240});
    try{
      const layouts=new Map(chapters.map(c=>[c.id,paginateChapter(c,m,layout,[])]));
      const interior={...defaultInterior('tc'),layout,chapters:raw};
      const args={project:createProject('blank'),interior,volume:0,chapters,layouts,startPage:1,measurer:m};
      const volume=composeVolume(args);
      const parts=chapters.filter(c=>c.part).map(c=>volume.pages[volume.chapterStart[c.id]!]);
      const chapter=chapters.find(c=>!c.part)!;
      const start=volume.chapterStart[chapter.id]!;
      const firstBody=volume.pages.findIndex((p,i)=>i>start&&p.chapter===chapter.id&&p.kind==='body');
      const parsed=parseInterior(interior,'tc',1);
      return {styles:['psg-wenheng','psg-jingwei','psg-qingxu','psg-collegiate','psg-hexu','psg-yanxiu','psg-dunhuang'].map(template=>resolvedPartStyle({...layout,template})),cls:bookClass(layout),legacy:resolvedPartStyle({...layout,partStyle:undefined}),manual:resolvedPartStyle({...layout,partStyle:'left'}),parts:parts.length,partRecto:parts.every(p=>p?.recto&&!p.showFolio&&!p.showHead),opening:volume.pages[start]?.kind==='opening',bodyRecto:firstBody>=0&&volume.pages[firstBody]?.recto,bodyAfterOpening:firstBody>start,mapped:volume.contents.every(e=>volume.pages[e.page]?.folio===e.folio),saved:parsed?.layout.partStyle==='auto'&&parsed.layout.partRecto===true&&parsed.layout.chapterTextRecto===true};
    }finally{m.destroy();}
  },{engineURL:'/src/interior/engine.ts',coreURL:'/src/core/interior.ts',composeURL:'/src/interior/compose.ts',projectURL:'/src/core/project.ts'});
  expect(result.styles).toEqual(['center','number','center','left','top','half','center']);
  expect(result.cls).toContain('part-number part-auto');
  expect(result.legacy).toBe('center');
  expect(result.manual).toBe('left');
  expect(result.parts).toBe(2);
  expect(result.partRecto).toBe(true);
  expect(result.opening).toBe(true);
  expect(result.bodyRecto&&result.bodyAfterOpening&&result.mapped&&result.saved).toBe(true);
});
