import { expect, test } from '@playwright/test';

// 章首頁印頁碼：沒設時沿用舊規則（頁碼在上方不印、在下方照印）；設了印／不印就照設定，
// 不論橫直排；不印時照樣計頁，目錄頁碼不變。
test('chapter opening folio switch keeps pagination and legacy default',async({page})=>{
  test.setTimeout(180000);
  await page.goto('/masters/?master=psg-cn-gb');
  await expect(page.locator('#proof-output')).toHaveAttribute('data-master','psg-cn-gb',{timeout:60000});
  const rows=await page.evaluate(async({engineURL,coreURL,composeURL,projectURL})=>{
    const {Measurer,loadFonts,prepareChapter,paginateChapter,bookClass}=(await import(engineURL)) as typeof import('../src/interior/engine');
    const {layoutFor,createChapter,defaultInterior,parseInterior}=(await import(coreURL)) as typeof import('../src/core/interior');
    const {composeVolume,pageHTML}=(await import(composeURL)) as typeof import('../src/interior/compose');
    const {createProject}=(await import(projectURL)) as typeof import('../src/core/project');
    const raw=[createChapter('# 第一編 理論研究\n\n編首語。',0,'body'),createChapter('# 第一章 制度文本\n\n正文。\n\n## 第一節 研究資料\n\n文字內容。',0,'body'),createChapter('# 第二章 政策文本\n\n正文。',0,'body')];
    const base=layoutFor('psg-cn-gb','tc');
    const out=[];
    for(const direction of ['horizontal','vertical'] as const)for(const folio of ['top-outer','bottom-outer'] as const)for(const chapterFolio of [undefined,true,false]){
      const layout={...base,direction,folio,...(chapterFolio===undefined?{}:{chapterFolio})};
      const chapters=raw.map((c,i)=>prepareChapter(c,i+1,layout,[]));
      await loadFonts(layout,chapters.map(c=>c.text).join(''));
      const m=new Measurer(layout,{width:148,height:210});
      try{
        const layouts=new Map(chapters.map(c=>[c.id,paginateChapter(c,m,layout,[])]));
        const interior={...defaultInterior('tc'),layout,chapters:raw};
        const vol=composeVolume({project:createProject('blank'),interior,volume:0,chapters,layouts,startPage:1,measurer:m});
        const openings=chapters.filter(c=>!c.part).map(c=>vol.chapterStart[c.id]!);
        const part=vol.pages[vol.chapterStart[chapters[0]!.id]!];
        // 實際樣式：印的時候頁碼不能被「頁碼在上方時章首不印」的樣式藏掉
        const host=document.createElement('div');host.className=bookClass(layout);
        host.innerHTML=pageHTML(vol.pages[openings[0]!]!,openings[0]!);document.body.appendChild(host);
        const el=host.querySelector('.ip-folio');const visible=!!el&&getComputedStyle(el).display!=='none';host.remove();
        out.push({direction,folio,chapterFolio:chapterFolio??null,
          shown:openings.map(i=>vol.pages[i]!.showFolio),
          kept:openings.every(i=>!vol.pages[i]!.showFolio||pageHTML(vol.pages[i]!,i).includes('ip-folio is-kept')),
          part:part?.showFolio,visible,
          folios:vol.pages.map(p=>p.folio).join(','),
          contents:vol.contents.every(e=>vol.pages[e.page]?.folio===e.folio),
          saved:parseInterior(interior,'tc',1)?.layout.chapterFolio??null});
      }finally{m.destroy();}
    }
    return out;
  },{engineURL:'/src/interior/engine.ts',coreURL:'/src/core/interior.ts',composeURL:'/src/interior/compose.ts',projectURL:'/src/core/project.ts'});
  expect(rows).toHaveLength(12);
  for(const r of rows){
    const want=r.chapterFolio===null?r.folio==='bottom-outer':r.chapterFolio;
    expect(r.shown,JSON.stringify(r)).toEqual([want,want]);
    expect(r.kept).toBe(true);
    expect(r.visible,JSON.stringify(r)).toBe(want);
    expect(r.part).toBe(false);
    expect(r.contents).toBe(true);
    expect(r.saved).toBe(r.chapterFolio);
  }
  // 印或不印都不改頁碼順序
  for(const d of ['horizontal','vertical'])for(const f of ['top-outer','bottom-outer']){
    const same=rows.filter(r=>r.direction===d&&r.folio===f).map(r=>r.folios);
    expect(new Set(same).size).toBe(1);
  }
});
