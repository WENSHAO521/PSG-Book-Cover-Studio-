import {expect,test} from '@playwright/test';
import {mkdirSync,writeFileSync} from 'node:fs';
import {join} from 'node:path';
import {PDFDocument} from 'pdf-lib';
import {newBook} from './helpers';

test('actual native PDF, pre-conversion RGB and CMYK PDF from the same synthetic sheet',async({page})=>{
  test.skip(process.env.PSG_PRINT_PDF_COMPARE!=='1','Dedicated synthetic output comparison');
  test.setTimeout(300_000);
  const dir=process.env.PSG_PRINT_PDF_COMPARE_DIR;
  if(!dir)throw Error('Missing temporary output directory');
  mkdirSync(dir,{recursive:true});
  const id=await newBook(page);
  await page.goto('/#/p/'+id+'/cover/cover');
  await expect(page.locator('#print-root > .psg-sheet')).toHaveCount(1);
  await page.evaluate(async()=>{
    const url='/src/ui/store.ts';
    const {useEditor}=await import(url) as typeof import('../src/ui/store');
    const store=useEditor.getState();
    store.setPrintKind('jacket');store.setPrintPart('jacket');store.setPrintPlate(null);store.setOutputMode('print');
    store.edit('diagnostic',p=>{
      const v=p.volumes[0]!;
      v.spec={...v.spec,binding:'flapped',trimWidth:148,trimHeight:240,spine:22.6,backFlap:97,frontFlap:97,bleed:3};
      p.style.template='classic';
      p.content.titleLine1='中國制度研究';
      p.content.titleLine2='Governance and Institutions';
      p.content.spineTitle='中國制度研究';
      p.content.abstract=['以制度分析與公共治理為主題，探討組織運作、行政流程與政策實踐。 Public governance and institutional change.'];
      p.content.intro=['本書採用比較研究方法，探討行政組織與制度變遷。 Comparative institutional analysis.'];
      p.content.readers='研究人員、教師及公共部門管理者。 Researchers and practitioners.';
      p.content.publisherIntro='學術出版與知識傳播。 Scholarly publishing.';
    });
  });

  const sheet=page.locator('#print-root > .psg-sheet');
  await expect(sheet).toHaveCount(1);
  await sheet.evaluate(async el=>{
    const url='/src/ui/snapshot.ts';
    const {prepareCoverPrintFonts}=await import(url) as typeof import('../src/ui/snapshot');
    await prepareCoverPrintFonts(el as HTMLElement);
  });
  await page.emulateMedia({media:'print'});
  await page.evaluate(()=>new Promise<void>(r=>requestAnimationFrame(()=>requestAnimationFrame(()=>r()))));
  const native=await page.pdf({preferCSSPageSize:true,printBackground:true,margin:{top:0,right:0,bottom:0,left:0}});
  await page.emulateMedia({media:'screen'});
  const output=await page.evaluate(async()=>{
    const storeUrl='/src/ui/store.ts',projectUrl='/src/core/project.ts',geometryUrl='/src/core/geometry.ts',snapUrl='/src/ui/snapshot.ts',sheetUrl='/src/template/Sheet.tsx',iccUrl='/src/ui/icc.ts',pdfUrl='/src/core/pdfx.ts',prepareUrl='/src/icc/output-profile.ts';
    const {useEditor}=await import(storeUrl) as typeof import('../src/ui/store');
    const {bookOf}=await import(projectUrl) as typeof import('../src/core/project');
    const {geometry}=await import(geometryUrl) as typeof import('../src/core/geometry');
    const {renderToCanvas}=await import(snapUrl) as typeof import('../src/ui/snapshot');
    const {Sheet}=await import(sheetUrl) as typeof import('../src/template/Sheet');
    const {loadProfile,rgbaToCmyk}=await import(iccUrl) as typeof import('../src/ui/icc');
    const {buildRasterPdf,deflate,neutralToK,inkCoverage}=await import(pdfUrl) as typeof import('../src/core/pdfx');
    const {prepareOpenOutputProfile}=await import(prepareUrl) as typeof import('../src/icc/output-profile');
    const p=useEditor.getState().project;
    if(!p)throw Error('Missing fixture');
    const book=bookOf(p,0,'jacket'),g=geometry(book.spec,'print'),dpi=300;
    const canvas=await renderToCanvas(Sheet({book,mode:'print'}),{pixelRatio:dpi/96,physicalSizeMm:g.page,background:book.style.palette.paper,select:h=>h.querySelector('.psg-sheet')});
    const {width,height}=canvas;
    const rgbPng=canvas.toDataURL('image/png').split(',')[1]!;
    const ctx=canvas.getContext('2d',{willReadFrequently:true});
    if(!ctx)throw Error('Missing raster context');
    const rgba=ctx.getImageData(0,0,width,height).data;
    canvas.width=canvas.height=0;
    const loaded=await loadProfile('psg-open-v1-fogra51');
    if(!loaded)throw Error('Missing baseline profile');
    const profile=await prepareOpenOutputProfile('FOGRA51',loaded.bytes);
    const {rgb,cmyk}=await rgbaToCmyk(rgba,profile.bytes,'relative');
    neutralToK(rgb,cmyk);
    const ink=inkCoverage(cmyk,300);
    const pdf=await buildRasterPdf({pages:[{widthMm:g.page.width,heightMm:g.page.height,trim:{x:g.bleed,y:g.bleed,width:g.trim.width,height:g.trim.height},bleed:{x:0,y:0,width:g.page.width,height:g.page.height},image:{width,height,components:4,deflated:await deflate(cmyk)}}],profile,title:'Synthetic print layout diagnostic',author:'PSG'});
    let binary='';
    for(let i=0;i<pdf.length;i+=16384)binary+=String.fromCharCode(...pdf.subarray(i,i+16384));
    return {rgbPng,cmykPdf:btoa(binary),geometry:g.page,panels:g.panels,offset:g.offset,width,height,dpi,ink};
  });
  const cmyk=Buffer.from(output.cmykPdf,'base64');
  for(const bytes of [native,cmyk]){
    const doc=await PDFDocument.load(bytes);
    expect(doc.getPageCount()).toBe(1);
    expect(Math.abs(doc.getPage(0).getWidth()-518.6*72/25.4)).toBeLessThan(1.5);
    expect(Math.abs(doc.getPage(0).getHeight()-246*72/25.4)).toBeLessThan(1.5);
  }
  expect(output.geometry).toEqual({width:518.6,height:246});
  expect(output.width).toBe(Math.round(518.6*300/25.4));
  expect(output.height).toBe(Math.round(246*300/25.4));
  expect(output.ink.over).toBe(0);
  const {rgbPng,cmykPdf,...meta}=output;
  writeFileSync(join(dir,'native.pdf'),native);
  writeFileSync(join(dir,'rgb.png'),Buffer.from(rgbPng,'base64'));
  writeFileSync(join(dir,'cmyk.pdf'),cmyk);
  writeFileSync(join(dir,'geometry.json'),JSON.stringify(meta,null,2)+'\n');
});
