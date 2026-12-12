import { expect, test } from '@playwright/test';
import { PDFDocument } from 'pdf-lib';
import { writeFile } from 'node:fs/promises';
import { newBook, confirmIsbns } from './helpers';

const masters = ['psg-cn-gb','psg-tw-wenku','psg-jp-bunko','psg-kr-essay','psg-uk-penguin','psg-us-chicago','psg-de-bauhaus','psg-fr-gallimard','psg-ch-swiss','psg-se-nordic','psg-cn-songya'];

for (const master of masters) test('native interior PDF proof: '+master, async ({page},info)=>{
  test.skip(process.env.PSG_INTERIOR_MASTER_PDF !== '1','Dedicated publication proof matrix');
  test.setTimeout(240_000);
  const id=await newBook(page,true);
  await confirmIsbns(page,id);
  await page.goto('/#/');
  await page.reload();
  await page.evaluate(async ({id,master})=>{
    const storageURL='/src/core/storage.ts',coreURL='/src/core/interior.ts';
    const {loadProject,saveProject}=await import(storageURL) as typeof import('../src/core/storage');
    const {layoutFor}=await import(coreURL) as typeof import('../src/core/interior');
    const project=await loadProject(id);
    if(!project?.interior)throw Error('Missing sample manuscript');
    project.interior.layout=layoutFor(master,'tc');
    // Use the same source book and trim for all masters, retaining each
    // master's default writing direction, column count, fonts and palette.
    await saveProject(project);
    window.print=()=>{document.body.dataset.masterPdf='ready';};
  },{id,master});
  await page.goto('/#/p/'+id+'/layout/design');
  const preview=page.locator('.ip-preview .ip-page');
  await expect(preview.first()).toBeVisible({timeout:120_000});
  await expect(page.locator('.ip-preview .ip-book').first()).toHaveClass(new RegExp('tpl-'+master+'(?:\\s|$)'));
  // The first preview is provisional: the workbench writes the composed
  // page count back to the volume, then regenerates the colophon. Do not
  // compare that earlier result with the final print tree.
  const exportButton=page.getByRole('button',{name:'輸出正文',exact:true});
  await expect.poll(async()=>{
    const ready=await preview.evaluateAll(async nodes=>{
      const url='/src/ui/pageSync.ts';
      const {printPages}=await import(url) as typeof import('../src/ui/pageSync');
      const rows=nodes.flatMap(el=>Array.from(el.querySelectorAll('.kind-colophon .cp-rows > div')));
      const field=(label:RegExp)=>rows.find(row=>label.test(row.querySelector('dt')?.textContent?.trim()??''))?.querySelector('dd')?.textContent?.trim()??'';
      // The colophon records physical printing pages, rounded up to an
      // even count. The native PDF may contain an odd number of leaves.
      return nodes.length>3&&field(/^(頁數|页数)$/)===String(printPages(nodes.length))&&!!field(/^(印張|印张)$/);
    });
    return ready&&await exportButton.isEnabled();
  },{timeout:120_000,message:master+' settled colophon page count and print readiness'}).toBe(true);
  const sample=await preview.evaluateAll(nodes=>nodes.map(el=>{
    const rect=el.getBoundingClientRect();
    return {index:el.getAttribute('data-index'),text:el.querySelector('.ip-body')?.textContent??'',width:rect.width,height:rect.height};
  }).filter(x=>x.index!==null&&x.width>0&&x.height>0));
  expect(sample.length).toBeGreaterThan(0);
  await exportButton.click();
  const dialog=page.getByRole('dialog',{name:'輸出正文',exact:true});
  await expect(dialog.getByRole('button',{name:'列印為 PDF',exact:true})).toBeEnabled({timeout:120_000});
  await dialog.getByRole('button',{name:'列印為 PDF',exact:true}).click();
  await expect(page.locator('body')).toHaveAttribute('data-master-pdf','ready',{timeout:120_000});
  await page.emulateMedia({media:'print'});
  const pages=page.locator('#print-root .ip-page');
  await expect(pages.first()).toBeVisible();
  const print=await pages.evaluateAll(nodes=>nodes.map(el=>{
    const sheet=(el.closest('.ip-sheet')??el).getBoundingClientRect();
    const body=el.querySelector('.ip-body');
    const table=body?.querySelector('table');
    return {index:el.getAttribute('data-index'),text:body?.textContent??'',width:sheet.width,height:sheet.height,overflow:el.classList.contains('is-overflow'),table:!!table,note:!!body?.querySelector('.ip-note'),figure:!!body?.querySelector('figure img'),kind:[...el.classList].find(c=>c.startsWith('kind-'))??''};
  }));
  expect(print.length).toBeGreaterThan(3);
  expect(print.every(p=>p.width>0&&p.height>0)).toBe(true);
  expect(print.filter(p=>p.overflow),master+' marked overflow').toEqual([]);
  for(const s of sample){
    const target=print.find(p=>p.index===s.index);
    expect(target,master+' print index '+s.index).toBeDefined();
    expect(target?.text,master+' preview/print text parity '+s.index).toBe(s.text);
  }
  // Chromium's PDF export may dispatch afterprint and unmount the
  // production print DOM. Capture the two representative leaves first.
  // Actual PDF is the visual evidence; these screenshots are convenience
  // views of the same production print DOM, not separate recreated samples.
  const firstOpening=pages.filter({has:page.locator('.ip-ctitle')}).first();
  if(await firstOpening.count())await firstOpening.screenshot({path:info.outputPath(master+'-opening.png')});
  const firstBody=pages.filter({has:page.locator('.ip-frame .ip-p')}).first();
  if(await firstBody.count())await firstBody.screenshot({path:info.outputPath(master+'-body.png')});
  const bytes=await page.pdf({path:info.outputPath(master+'.pdf'),printBackground:true,preferCSSPageSize:true,margin:{top:0,right:0,bottom:0,left:0}});
  const pdf=await PDFDocument.load(bytes);
  expect(pdf.getPageCount(),master+' physical page count').toBe(print.length);
  for(const [i,p] of pdf.getPages().entries()){
    const expected=print[i]!;
    // Chromium rounds CSS page dimensions to physical points.
    expect(Math.abs(p.getWidth()-expected.width*72/96),master+' PDF width '+i).toBeLessThan(2);
    expect(Math.abs(p.getHeight()-expected.height*72/96),master+' PDF height '+i).toBeLessThan(2);
  }
  await writeFile(info.outputPath(master+'.json'),JSON.stringify({master,previewCompared:sample.length,pdfPages:pdf.getPageCount(),pages:print.map(({text,...p})=>({...p,textLength:text.length}))},null,2));
  await page.emulateMedia({media:'screen'});
  await page.evaluate(()=>window.dispatchEvent(new Event('afterprint')));
});
