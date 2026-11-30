import { writeFile } from 'node:fs/promises';
import {expect,test} from '@playwright/test';
import {PDFDocument} from 'pdf-lib';

test('all 48 masters retain double-column text and mirrored physical geometry',async({page},info)=>{
  test.setTimeout(360000);
  await page.goto('/masters/?master=psg-wenheng');
  await expect(page.locator('#proof-output')).toHaveAttribute('data-master','psg-wenheng',{timeout:60000});
  const rows=await page.evaluate(async({engineURL,coreURL,composeURL,catalogURL,markdownURL})=>{
    const {Measurer,bookClass,bookLang,bookVars,loadFonts,prepareChapter,paginateChapter}=(await import(engineURL)) as typeof import('../src/interior/engine');
    const {layoutFor,createChapter}=(await import(coreURL)) as typeof import('../src/core/interior');
    const {pageHTML}=(await import(composeURL)) as typeof import('../src/interior/compose');
    const {CATALOG}=(await import(catalogURL)) as typeof import('../src/interior/masters/catalog');
    const {runsText}=(await import(markdownURL)) as typeof import('../src/interior/markdown');
    const rows=[];
    const norm=(s:string)=>s.replace(/\s+/g,'');
    const manuscript='# 雙欄版心驗收\n\n'+Array.from({length:12},(_,i)=>'段落'+(i+1)+'。'+'制度研究與治理能力（原文保留）。 governance 12,345.67 행정관리와 제도。 '.repeat(4)).join('\n\n')+'\n\n終段唯一識別。';
    for(const master of CATALOG){
      const layout={...layoutFor(master.id,'tc'),columns:2 as const,direction:'horizontal' as const,chapterOpening:'dedicated' as const,autospace:false,columnRule:false};
      const size={width:170,height:240};
      const prepared=prepareChapter(createChapter(manuscript,0,'body'),1,layout,[]);
      await loadFonts(layout,prepared.text);
      const m=new Measurer(layout,size),book=document.createElement('div');
      book.className=bookClass(layout);book.lang=bookLang(layout);
      book.style.cssText='position:absolute;left:-10000px;top:0';
      for(const [k,v] of Object.entries(bookVars(layout,size)))book.style.setProperty(k,v);
      document.body.append(book);
      try{
        const result=paginateChapter(prepared,m,layout,[]);
        const source=prepared.blocks.map(b=>b.type==='para'?runsText(b.runs):'').join('');
        let recovered='',fit=true,mirror=true,rule=true,full=false;
        const close=(a:number,b:number)=>Math.abs(a-b)<=1.5;
        for(const [i,p] of result.pages.entries()){
          if(p.kind!=='body')continue;
          let rightWidths:number[]=[];
          for(const recto of [true,false]){
            book.innerHTML=pageHTML({...p,recto,head:'',folio:String(i+1),showHead:false,showFolio:false},i);
            const paper=book.querySelector<HTMLElement>('.ip-page')!.getBoundingClientRect();
            const body=book.querySelector<HTMLElement>('.ip-body')!;
            const bounds=body.getBoundingClientRect();
            const frames=Array.from(body.querySelectorAll<HTMLElement>('.ip-cols > .ip-frame'));
            const cols=body.querySelector<HTMLElement>('.ip-cols')!;
            const px=(mm:number)=>mm*96/25.4;
            mirror&&=close(bounds.left-paper.left,px(recto?layout.marginInner:layout.marginOuter))&&close(paper.right-bounds.right,px(recto?layout.marginOuter:layout.marginInner));
            const widths=frames.map(f=>f.getBoundingClientRect().width);
            if(recto)rightWidths=widths;
            else mirror&&=rightWidths.length===widths.length&&widths.every((w,j)=>close(w,rightWidths[j]!));
            for(const f of frames){
              const rect=f.getBoundingClientRect();
              fit&&=rect.left>=bounds.left-1.5&&rect.right<=bounds.right+1.5;
              for(const child of Array.from(f.children)){
                const box=child.getBoundingClientRect();
                fit&&=box.bottom<=rect.bottom+1.5&&box.left>=rect.left-1.5&&box.right<=rect.right+1.5;
                if(recto)recovered+=child.textContent??'';
              }
            }
            full ||= frames.length===2&&frames.every(f=>f.childElementCount>0);
            rule&&=getComputedStyle(cols).backgroundImage==='none';
            book.classList.add('has-column-rule');
            rule&&=(getComputedStyle(cols).backgroundImage!=='none')===(frames.length===2&&frames.every(f=>f.childElementCount>0));
            book.classList.remove('has-column-rule');
          }
        }
        rows.push({id:master.id,complete:norm(source)===norm(recovered),fit,mirror,rule,full,overflow:result.pages.some(p=>p.overflow),pages:result.pages.length});
      }finally{m.destroy();book.remove();}
    }
    return rows;
  },{engineURL:'/src/interior/engine.ts',coreURL:'/src/core/interior.ts',composeURL:'/src/interior/compose.ts',catalogURL:'/src/interior/masters/catalog.ts',markdownURL:'/src/interior/markdown.ts'});
  await writeFile(info.outputPath('editorial-proof-double-column-48.json'),JSON.stringify(rows,null,2));
  expect(rows).toHaveLength(48);
  expect(new Set(rows.map(r=>r.id)).size).toBe(48);
  for(const row of rows){
    expect(row.complete,row.id+' text').toBe(true);
    expect(row.fit,row.id+' frame bounds').toBe(true);
    expect(row.mirror,row.id+' recto/verso geometry').toBe(true);
    expect(row.rule,row.id+' column rule').toBe(true);
    expect(row.full,row.id+' occupied columns').toBe(true);
    expect(row.overflow,row.id+' overflow').toBe(false);
  }
});

test('Chromium PDF uses the same composed double-column leaves and physical trim',async({page},info)=>{
  test.setTimeout(150000);
  await page.goto('/masters/?master=psg-shuju&uniform&audit');
  const output=page.locator('#proof-output');
  await expect(output).toHaveAttribute('data-master','psg-shuju',{timeout:60000});
  // Use the production composed page markup and book variables, not screenshot
  // thumbnails. The print wrapper matches InteriorPrint's uncropped output.
  const expected=await page.evaluate(()=>{
    const book=document.querySelector<HTMLElement>('#proof-output .proof-book')!;
    const pages=Array.from(book.querySelectorAll<HTMLElement>('.ip-page'));
    const print=document.createElement('div');print.id='print-root';
    const clone=book.cloneNode(false) as HTMLElement;
    clone.classList.remove('proof-book');
    clone.style.removeProperty('zoom');
    for(const leaf of pages)clone.append(leaf.cloneNode(true));
    print.append(clone);
    document.body.replaceChildren(print);
    const style=document.createElement('style');
    style.textContent='@page{size:170mm 240mm;margin:0} html,body{margin:0!important;padding:0!important;background:white!important;display:block!important} #print-root{display:block!important} #print-root .ip-book{display:block!important} #print-root .ip-page{zoom:1!important;transform:none!important;margin:0!important;box-shadow:none!important}';
    document.head.append(style);
    const bounds=(el:HTMLElement)=>{const r=el.getBoundingClientRect();return [r.width,r.height];};
    return {count:pages.length,geometry:Array.from(clone.querySelectorAll<HTMLElement>('.ip-page')).map(bounds),text:clone.textContent};
  });
  await page.emulateMedia({media:'print'});
  await page.evaluate(()=>document.fonts.ready);
  const actual=await page.locator('#print-root .ip-page').evaluateAll(els=>els.map(el=>{const r=el.getBoundingClientRect();return [r.width,r.height];}));
  expect(actual).toEqual(expected.geometry);
  expect(await page.locator('#print-root .ip-book').textContent()).toBe(expected.text);
  const bytes=await page.pdf({preferCSSPageSize:true,printBackground:true,scale:1});
  const pdf=await PDFDocument.load(bytes);
  expect(pdf.getPageCount()).toBe(expected.count);
  for(const leaf of pdf.getPages()){
    expect(Math.abs(leaf.getWidth()-170*72/25.4)).toBeLessThan(1.5);
    expect(Math.abs(leaf.getHeight()-240*72/25.4)).toBeLessThan(1.5);
  }
  await writeFile(info.outputPath('editorial-proof-double-column.pdf'),bytes);
});
