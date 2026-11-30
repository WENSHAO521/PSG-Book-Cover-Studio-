import { expect, test } from '@playwright/test';

test('whole-set composition converges for independent and continuous folios',async({page})=>{
  test.setTimeout(120000);
  await page.goto('/masters/?master=psg-wenheng');
  await expect(page.locator('#proof-output')).toHaveAttribute('data-master','psg-wenheng',{timeout:60000});
  const result=await page.evaluate(async({engineURL,coreURL,projectURL,typesetURL})=>{
    const {Measurer,loadFonts,prepareChapter,paginateChapter}=(await import(engineURL)) as typeof import('../src/interior/engine');
    const {layoutFor,createChapter,defaultInterior,defaultIndex}=(await import(coreURL)) as typeof import('../src/core/interior');
    const {createProject}=(await import(projectURL)) as typeof import('../src/core/project');
    const {composePreparedVolumes,chapterNumbers,volumeChapters}=(await import(typesetURL)) as typeof import('../src/interior/useTypeset');
    const project=createProject('blank');
    project.volumes.push({...project.volumes[0]!,id:'proof-v2'});
    const raw=[createChapter('# 前言：上冊\n\n[[制度]] 校樣。',0),createChapter('# 上冊研究\n\n[[制度]] 原稿。\n\n'+Array.from({length:25},(_,i)=>'## 上冊節'+(i+1)+'\n\n原稿資料。').join('\n\n'),0),createChapter('# 前言：下冊\n\n[[制度]] 校樣。',1),createChapter('# 下冊研究\n\n[[制度]] 原稿。\n\n## 下冊節\n\n補充內容。',1)];
    const layout={...layoutFor('psg-wenheng','tc'),chapterOpening:'inline' as const};
    const base=defaultInterior('tc'),results=[];
    for(const continuous of [false,true]){
      const interior={...base,layout,chapters:raw,front:{...base.front,setToc:'every' as const,setTocDepth:2 as const,tocDepth:2 as const},index:{...defaultIndex('tc'),scope:'book' as const},paging:{[project.volumes[0]!.id]:{startPage:7},[project.volumes[1]!.id]:{startPage:continuous?null:1}}};
      const numbers=chapterNumbers(interior,2);
      const laid=[];
      try{
        for(let v=0;v<2;v++){
          const prepared=volumeChapters(interior,v).map(c=>prepareChapter(c,numbers.get(c.id)??0,layout,[]));
          await loadFonts(layout,prepared.map(c=>c.text).join(''));
          const m=new Measurer(layout,{width:170,height:240});
          laid.push({m,prepared,layouts:new Map(prepared.map(c=>[c.id,paginateChapter(c,m,layout,[])]))});
        }
        const volumes=composePreparedVolumes(project,interior,laid,0,1,[],true);
        const parser=new DOMParser();
        const expected=volumes.flatMap(v=>v.contents.filter(e=>e.level<=2).map(e=>[e.text,e.folio]));
        let matching=true;
        for(const v of volumes){
          const html=v.pages.flatMap(p=>p.frames.flat()).join('');
          const doc=parser.parseFromString(html,'text/html');
          const rows=Array.from(doc.querySelectorAll('.ip-toc[data-toc-scope="set"]:not(.ip-toc-vol)')).map(el=>[el.querySelector('.ip-toc-t')?.textContent,el.querySelector('.ip-toc-p')?.textContent]);
          matching=matching&&JSON.stringify(rows)===JSON.stringify(expected);
        }
        results.push({continuous,matching,starts:volumes.map(v=>v.bodyFirst),previousLast:volumes[0]!.bodyLast,parity:volumes.every(v=>v.pages.every((p,i)=>p.recto===(i%2===0))),mapped:volumes.every(v=>v.contents.every(e=>v.pages[e.page]?.folio===e.folio)),settled:volumes.every(v=>!v.warnings.some(w=>w.includes('未達穩定'))),indexLast:volumes[0]!.indexStart<0&&volumes[1]!.indexStart>=0});
      }finally{for(const l of laid)l.m.destroy();}
    }
    return results;
  },{engineURL:'/src/interior/engine.ts',coreURL:'/src/core/interior.ts',projectURL:'/src/core/project.ts',typesetURL:'/src/interior/useTypeset.ts'});
  expect(result[0]?.starts).toEqual([7,1]);
  expect(result[1]?.starts[1]).toBe(result[1]!.previousLast+1);
  for(const row of result){expect(row.matching&&row.parity&&row.mapped&&row.settled&&row.indexLast,JSON.stringify(row)).toBe(true);}
});
