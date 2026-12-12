import { expect, test } from '@playwright/test';

test('preliminary title leaves preserve recto order and body folios in seven master series',async({page})=>{
  test.setTimeout(120000);
  await page.goto('/masters/?master=psg-fr-gallimard&titles');
  await expect(page.locator('#proof-output')).toHaveAttribute('data-master','psg-fr-gallimard',{timeout:60000});
  const rows=await page.evaluate(async({engineURL,coreURL,composeURL,projectURL})=>{
    const {Measurer,bookClass,bookLang,bookVars,loadFonts,prepareChapter,paginateChapter}=(await import(engineURL)) as typeof import('../src/interior/engine');
    const {layoutFor,createChapter,defaultInterior,parseInterior}=(await import(coreURL)) as typeof import('../src/core/interior');
    const {composeVolume,pageHTML}=(await import(composeURL)) as typeof import('../src/interior/compose');
    const {createProject,createVolume}=(await import(projectURL)) as typeof import('../src/core/project');
    const project=createProject('blank');
    project.content.titleLine1='中國制度與公共治理研究';
    project.content.titleLine2='';
    project.content.subtitle='理論與實踐';
    project.volumes[0]!.label='上冊';
    project.volumes.push(createVolume(project.volumes[0]!.spec,'下冊'));
    const results=[];
    for(const [id,series] of [['psg-fr-gallimard','classic'],['psg-ch-swiss','modern'],['psg-fr-gallimard','humanities'],['psg-uk-penguin','international'],['psg-jp-bunko','eastasia'],['psg-cn-gb','applied'],['psg-kr-essay','signature']]){
      const layout=layoutFor(id!,'tc'),size={width:170,height:240};
      const raw=createChapter('# 正文校樣\n\n正文資料。',0,'body');
      const chapter=prepareChapter(raw,1,layout,[]);
      await loadFonts(layout,chapter.text+'中國制度與公共治理研究理論與實踐校樣叢書上冊');
      const m=new Measurer(layout,size),book=document.createElement('div');
      book.className=bookClass(layout);book.lang=bookLang(layout);book.style.cssText='position:absolute;left:-10000px;top:0';
      for(const [k,v] of Object.entries(bookVars(layout,size)))book.style.setProperty(k,v);
      document.body.append(book);
      try{
        const layouts=new Map([[raw.id,paginateChapter(chapter,m,layout,[])]]);
        const baseline={...defaultInterior('tc'),layout,chapters:[raw]};
        const interior={...baseline,front:{...baseline.front,halfTitle:true,seriesTitle:'校樣叢書',volumeTitlePage:true}};
        const args={project,volume:0,chapters:[chapter],layouts,startPage:7,measurer:m};
        const before=composeVolume({...args,interior:baseline});
        const after=composeVolume({...args,interior});
        const sequence:string[]=[];
        let correct=true;
        for(const [i,p] of after.pages.entries()){
          if(p.kind!=='title')continue;
          book.innerHTML=pageHTML(p,i);
          const title=book.querySelector<HTMLElement>('.ip-title')!,body=book.querySelector<HTMLElement>('.ip-body')!;
          const type=title.classList.contains('ip-title-half')?'half':title.classList.contains('ip-title-series')?'series':title.classList.contains('ip-title-volume')?'volume':'full';
          sequence.push(type);
          correct=correct&&p.recto&&!p.showHead&&!p.showFolio&&!p.overflow&&title.scrollHeight<=body.clientHeight+1;
          if(type!=='full')correct=correct&&after.pages[i+1]?.kind==='blank';
        }
        const parsed=parseInterior(interior,'tc',2);
        // 3.0 母版不掛舊的 title-series-* 樣式層
        results.push({id,sequence,correct,series:book.classList.contains('psg-v3')||book.classList.contains('title-series-'+series),frontDelta:after.frontCount-before.frontCount,bodyFirst:after.bodyFirst,bodyLast:after.bodyLast===before.bodyLast,mapped:after.contents.every(e=>after.pages[e.page]?.folio===e.folio),persisted:parsed?.front.halfTitle===true&&parsed.front.seriesTitle==='校樣叢書'&&parsed.front.volumeTitlePage===true});
      }finally{m.destroy();book.remove();}
    }
    return results;
  },{engineURL:'/src/interior/engine.ts',coreURL:'/src/core/interior.ts',composeURL:'/src/interior/compose.ts',projectURL:'/src/core/project.ts'});
  for(const row of rows){
    expect(row.sequence).toEqual(['half','series','volume','full']);
    expect(row.frontDelta).toBe(6);
    expect(row.bodyFirst).toBe(7);
    expect(row.correct&&row.series&&row.bodyLast&&row.mapped&&row.persisted,row.id).toBe(true);
  }
});

test('oversized title metadata is flagged, not silently cropped',async({page})=>{
  await page.goto('/masters/?master=psg-fr-gallimard');
  await expect(page.locator('#proof-output')).toHaveAttribute('data-master','psg-fr-gallimard',{timeout:60000});
  const result=await page.evaluate(async({engineURL,coreURL,composeURL,projectURL})=>{
    const {Measurer,loadFonts}=(await import(engineURL)) as typeof import('../src/interior/engine');
    const {layoutFor,defaultInterior}=(await import(coreURL)) as typeof import('../src/core/interior');
    const {composeVolume}=(await import(composeURL)) as typeof import('../src/interior/compose');
    const {createProject}=(await import(projectURL)) as typeof import('../src/core/project');
    const project=createProject('blank');
    project.content.titleLine1='超長書名校樣'.repeat(250);
    project.content.titleLine2='';
    const layout=layoutFor('psg-fr-gallimard','tc');
    await loadFonts(layout,project.content.titleLine1);
    const m=new Measurer(layout,{width:120,height:180});
    try{
      const base=defaultInterior('tc');
      const result=composeVolume({project,interior:{...base,layout,front:{...base.front,halfTitle:true}},volume:0,chapters:[],layouts:new Map(),startPage:1,measurer:m});
      return {titles:result.pages.filter(p=>p.kind==='title').map(p=>({overflow:p.overflow,full:p.html?.includes(project.content.titleLine1)})),warnings:result.warnings};
    }finally{m.destroy();}
  },{engineURL:'/src/interior/engine.ts',coreURL:'/src/core/interior.ts',composeURL:'/src/interior/compose.ts',projectURL:'/src/core/project.ts'});
  expect(result.titles).toHaveLength(2);
  for(const title of result.titles){expect(title.overflow).toBe(true);expect(title.full).toBe(true);}
  expect(result.warnings.some(w=>w.includes('扉頁文字超出版心'))).toBe(true);
});


test('short title-page role labels remain intact and grouped credits retain readable tracking',async({page})=>{
  await page.goto('/masters/?master=psg-uk-penguin');
  await expect(page.locator('#proof-output')).toHaveAttribute('data-master','psg-uk-penguin',{timeout:60000});
  const results=await page.evaluate(async()=>{
    const load=(path:string)=>import(/* @vite-ignore */ path);
    const [{layoutFor},{bookClass,bookVars},{titlePageHTML},{createProject}]=await Promise.all([
      load('/src/core/interior.ts'),load('/src/interior/engine.ts'),load('/src/interior/compose.ts'),load('/src/core/project.ts')
    ]);
    const p=createProject('blank');
    p.content.credits={titleLang:'zh-Hant',layout:'grouped',order:'nameFirst'};
    p.content.contributors=['王甲乙','李丙丁','張戊己','陳庚辛','周壬癸'].map((name,i)=>({id:'credit'+i,kind:'person',name,bio:'',roles:[{role:'author',labels:{'zh-Hant':'編著'}}]}));
    const result=[];
    for(const id of ['psg-uk-penguin','psg-fr-gallimard']) for(const direction of ['horizontal','vertical']) for(const order of ['nameFirst','roleFirst']){
      p.content.credits.order=order;
      const layout={...layoutFor(id,'tc'),direction};
      const book=document.createElement('div');
      book.className=bookClass(layout);
      book.style.cssText='position:absolute;left:-10000px;top:0';
      for(const [k,v] of Object.entries(bookVars(layout,{width:170,height:240})))book.style.setProperty(k,String(v));
      book.innerHTML='<div class="ip-page kind-title is-recto"><div class="ip-body ip-special">'+titlePageHTML(p,0,direction==='vertical')+'</div></div>';
      document.body.append(book);
      try{
        const credit=book.querySelector<HTMLElement>('.ip-t-authors.ip-t-multi')!;
        const role=credit.querySelector<HTMLElement>('.ip-t-role-short')!;
        credit.style.inlineSize='7em';
        const css=getComputedStyle(role),cs=getComputedStyle(credit);
        const rects=Array.from(role.getClientRects()).filter(r=>r.width&&r.height);
        result.push({id,direction,order,text:role.textContent,whiteSpace:css.whiteSpace,fragments:rects.length,prefix:role.classList.contains('is-prefix'),marginStart:parseFloat(css.marginInlineStart),marginEnd:parseFloat(css.marginInlineEnd),tracking:parseFloat(cs.letterSpacing)/parseFloat(cs.fontSize)});
      }finally{book.remove();}
    }
    return result;
  });
  for(const r of results){
    expect(r.text).toBe('編著');
    expect(r.whiteSpace).toBe('nowrap');
    expect(r.fragments).toBe(1);
    expect(r.prefix).toBe(r.order==='roleFirst');
    expect(r.order==='roleFirst'?r.marginStart:r.marginEnd).toBe(0);
    if(r.direction==='horizontal')expect(r.tracking).toBeCloseTo(.18,2);
  }
});
