import {expect,test} from '@playwright/test';

test('wide tables with long notes retain manuscript order and every row across double-column pages',async({page})=>{
  test.setTimeout(150000);
  await page.goto('/masters/?master=psg-ch-swiss');
  await expect(page.locator('#proof-output')).toHaveAttribute('data-master','psg-ch-swiss',{timeout:60000});
  const rows=await page.evaluate(async({engineURL,coreURL,composeURL,markdownURL})=>{
    const {Measurer,bookClass,bookLang,bookVars,loadFonts,prepareChapter,paginateChapter}=(await import(engineURL)) as typeof import('../src/interior/engine');
    const {layoutFor,createChapter}=(await import(coreURL)) as typeof import('../src/core/interior');
    const {pageHTML}=(await import(composeURL)) as typeof import('../src/interior/compose');
    const {runsText}=(await import(markdownURL)) as typeof import('../src/interior/markdown');
    const results=[];
    for(const id of ['psg-ch-swiss','psg-cn-gb']){
      const layout={...layoutFor(id,'tc'),columns:2 as const,direction:'horizontal' as const,chapterOpening:'dedicated' as const,noteNumbering:'chapter' as const};
      const size={width:185,height:240};
      // Maritime has a wider eight-track first column. Use a broader table
      // there, rather than assume a ten-column numeric fixture must span.
      const columnCount=id==='psg-kr-essay'?12:10;
      const headers=Array.from({length:columnCount},(_,i)=>'H'+(i+1));
      const data=Array.from({length:65},(_,i)=>['ROW'+String(i+1).padStart(3,'0')+(i===0?'[^a]':''),...Array.from({length:columnCount-1},(_,j)=>String((id==='psg-kr-essay'?1000:100)+j+i))]);
      const table=[headers,headers.map(()=> '---'),...data].map(r=>'| '+r.join(' | ')+' |').join('\n');
      const note='長注起始。'+'資料來源與政策證據必須完整保留。'.repeat(170)+'**長注結束。**';
      const raw=createChapter('# 跨欄表格校樣\n\n前置唯一標記。'+ '先讀正文再讀表格。'.repeat(20)+'\n\n'+table+'\n\n後置唯一標記。'+ '後續雙欄內容維持順序。'.repeat(50)+'\n\n[^a]: '+note,0,'body');
      const prepared=prepareChapter(raw,1,layout,[]);
      await loadFonts(layout,prepared.text);
      const m=new Measurer(layout,size),book=document.createElement('div');
      book.className=bookClass(layout);book.lang=bookLang(layout);
      book.style.cssText='position:absolute;left:-10000px;top:0';
      for(const [k,v] of Object.entries(bookVars(layout,size)))book.style.setProperty(k,v);
      document.body.append(book);
      try{
        const result=paginateChapter(prepared,m,layout,[]);
        const ids:string[]=[];
        let before=-1,after=-1,first=-1,last=-1,spans=0,header=true,fit=true,reference='',refs=0;
        let recovered='';const labels:string[]=[];
        for(const [i,p] of result.pages.entries()){
          book.innerHTML=pageHTML({...p,recto:i%2===0,head:'',folio:String(i+1),showHead:false,showFolio:false},i);
          const body=book.querySelector<HTMLElement>('.ip-body')!;
          if(!body)continue;
          const bounds=body.getBoundingClientRect();
          const span=body.querySelector<HTMLElement>('.ip-span');
          const table=span?.querySelector('table');
          const frameText=Array.from(body.querySelectorAll('.ip-frame')).map(f=>f.textContent??'').join('');
          if(frameText.includes('前置唯一標記'))before=i;
          if(frameText.includes('後置唯一標記'))after=i;
          if(table){
            spans++;if(first<0)first=i;last=i;
            header&&=table.querySelectorAll('thead th').length===columnCount;
            for(const tr of table.querySelectorAll('tbody tr')){
              const row=tr.textContent?.match(/ROW\d{3}/)?.[0];
              if(row)ids.push(row);
            }
            const rect=table.getBoundingClientRect();
            fit&&=rect.bottom<=bounds.bottom+1&&rect.right<=bounds.right+1&&rect.left>=bounds.left-1;
          }
          for(const ref of body.querySelectorAll('.ip-fnref')){refs++;reference=ref.textContent??'';}
          for(const note of body.querySelectorAll<HTMLElement>('.ip-note')){
            const clone=note.cloneNode(true) as HTMLElement;
            labels.push(clone.querySelector('.ip-nl')?.textContent??'');
            clone.querySelector('.ip-nl')?.remove();clone.querySelector('.ip-note-next')?.remove();
            recovered+=clone.textContent??'';
            fit&&=note.getBoundingClientRect().bottom<=bounds.bottom+1;
          }
          for(const frame of body.querySelectorAll<HTMLElement>('.ip-frame')){
            for(const el of Array.from(frame.children))fit&&=el.getBoundingClientRect().bottom<=frame.getBoundingClientRect().bottom+1;
          }
        }
        results.push({id,ids,spans,header,fit,before,after,first,last,refs,complete:recovered===runsText(prepared.notes.get('a')??[]),numbering:labels.length>1&&labels.every(n=>n===reference),overflow:result.pages.some(p=>p.overflow)});
      }finally{m.destroy();book.remove();}
    }
    return results;
  },{engineURL:'/src/interior/engine.ts',coreURL:'/src/core/interior.ts',composeURL:'/src/interior/compose.ts',markdownURL:'/src/interior/markdown.ts'});
  for(const r of rows){
    expect(r.spans,r.id).toBeGreaterThan(1);
    expect(r.ids,r.id).toEqual(Array.from({length:65},(_,i)=>'ROW'+String(i+1).padStart(3,'0')));
    expect(r.before,r.id).toBeGreaterThanOrEqual(0);
    expect(r.first,r.id).toBeGreaterThan(r.before);
    expect(r.after,r.id).toBeGreaterThanOrEqual(r.last);
    expect(r.header&&r.fit&&r.complete&&r.numbering,r.id).toBe(true);
    expect(r.refs,r.id).toBe(1);
    expect(r.overflow,r.id).toBe(false);
  }
});


test('dedicated figure leaf uses the full body of a two-column chapter',async({page})=>{
  await page.goto('/masters/?master=psg-cn-gb');
  await expect(page.locator('#proof-output')).toHaveAttribute('data-master','psg-cn-gb',{timeout:60000});
  const result=await page.evaluate(async({engineURL,coreURL,composeURL})=>{
    const {Measurer,bookClass,bookVars,prepareChapter,paginateChapter,loadFonts}=(await import(engineURL)) as typeof import('../src/interior/engine');
    const {layoutFor,createChapter}=(await import(coreURL)) as typeof import('../src/core/interior');
    const {pageHTML}=(await import(composeURL)) as typeof import('../src/interior/compose');
    const layout={...layoutFor('psg-cn-gb','tc'),columns:2 as const,direction:'horizontal' as const,chapterOpening:'inline' as const};
    const raw=createChapter('# 圖版校樣\n\n前置正文。\n\n![完整圖版](plate.png){place=page}\n\n後置正文。',0,'body');
    const images=[{id:'plate',name:'plate.png',src:'data:image/svg+xml,'+encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" width="600" height="400"><rect width="600" height="400" fill="gray"/></svg>'),width:600,height:400}];
    const prepared=prepareChapter(raw,1,layout,images);
    await loadFonts(layout,prepared.text);
    const size={width:185,height:240},m=new Measurer(layout,size),root=document.createElement('div');
    root.className=bookClass(layout);root.style.cssText='position:absolute;left:-10000px;top:0';
    Object.entries(bookVars(layout,size)).forEach(([k,v])=>root.style.setProperty(k,v));document.body.append(root);
    try{
      const r=paginateChapter(prepared,m,layout,images);
      const i=r.pages.findIndex(p=>p.frames.flat().some(h=>h.includes('ip-fig-page')));
      if(i<0)return null;
      const p=r.pages[i]!;
      root.innerHTML=pageHTML({...p,recto:true,head:'',folio:String(i+1),showHead:false,showFolio:false},i);
      const body=root.querySelector('.ip-body')!.getBoundingClientRect();
      const frame=root.querySelector('.ip-frame')!.getBoundingClientRect();
      return {frames:p.frames.length,width:frame.width/body.width,previous:r.pages.slice(0,i).some(p=>p.frames.flat().join('').includes('前置正文')),next:r.pages.slice(i+1).some(p=>p.frames.length===2&&p.frames.flat().join('').includes('後置正文')),overflow:!!p.overflow};
    }finally{m.destroy();root.remove();}
  },{engineURL:'/src/interior/engine.ts',coreURL:'/src/core/interior.ts',composeURL:'/src/interior/compose.ts'});
  expect(result).not.toBeNull();
  expect(result?.frames).toBe(1);
  expect(result?.width).toBeCloseTo(1,2);
  expect(result?.previous&&result?.next).toBe(true);
  expect(result?.overflow).toBe(false);
});
