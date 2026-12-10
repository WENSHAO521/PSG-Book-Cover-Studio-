import {expect,test} from '@playwright/test';
import {PDFDocument,PDFArray,PDFDict,PDFName,PDFRawStream} from 'pdf-lib';
import {writeFileSync,readFileSync} from 'node:fs';
import {execFileSync} from 'node:child_process';
import {finishPdf} from '../src/ui/pdfFinish';

function grayscale(path:string){
  const stem=path.replace(/\.pdf$/,'');
  execFileSync('pdftoppm',['-gray','-singlefile','-scale-to-x','1500','-scale-to-y','712',path,stem],{timeout:60000});
  const raw=readFileSync(stem+'.pgm');
  const header=/^P5\s+(\d+)\s+(\d+)\s+255\r?\n/.exec(raw.subarray(0,100).toString('ascii'));
  if(!header)throw Error('Unexpected Poppler PGM header');
  return {w:Number(header[1]),h:Number(header[2]),pixels:raw.subarray(header[0].length)};
}
test('full-size synthetic cover: native PDF and real CMYK outputs at 300, 400 and 600 DPI',async({page},testInfo)=>{
  test.skip(process.env.PSG_FULL_SIZE_PRINT_PROOF!=='1','Dedicated Poppler and full-size raster proof');
  test.setTimeout(480000);
  await page.goto('/#/');
  const fixture=await page.evaluate(async()=>{
    const pu='/src/core/project.ts',su='/src/core/storage.ts',gu='/src/core/geometry.ts';
    const {createProject,bookOf}=await import(pu) as typeof import('../src/core/project');
    const {saveProject}=await import(su) as typeof import('../src/core/storage');
    const {geometry}=await import(gu) as typeof import('../src/core/geometry');
    const p=createProject('sample',undefined,'Synthetic print QA','tc');
    Object.assign(p.volumes[0]!.spec,{trimWidth:170,trimHeight:240,spine:12.6,frontFlap:80,backFlap:80,bleed:3,autoSpine:false});
    p.content.titleLine1='印刷版面測試';
    p.content.titleLine2='學術圖書排版';
    p.content.subtitle='合成文字、English typography、數字 123456789';
    p.content.contributors=p.content.contributors.map((c,i)=>({...c,name:'測試作者 '+(i+1),bio:('合成測試段落，確認繁體中文與 English typography 在不同解析度的斷行和位置。').repeat(3)}));
    p.content.abstract=['此為合成印刷測試文字，不含使用者書稿。'.repeat(6)];
    p.content.intro=['前後勒口排版與書脊位置一致性測試。'.repeat(5)];
    p.style.palette={paper:'#ffffff',ink:'#000000',text:'#000000',accent:'#000000',band:'#000000',price:'#000000'};
    p.style.wm.show=false;
    await saveProject(p);
    return {id:p.id,geometry:geometry(bookOf(p,0).spec,'print')};
  });
  await page.goto('/#/p/'+fixture.id+'/cover/cover');
  const sheet=page.locator('#print-root > .psg-sheet').first();
  await expect(sheet).toBeAttached();
  await page.evaluate(async()=>{
    const u='/src/ui/store.ts',f='/src/core/fontLoader.ts';
    const {useEditor}=await import(u) as typeof import('../src/ui/store');
    useEditor.getState().setOutputMode('print');
    const {settleFontLoads}=await import(f) as typeof import('../src/core/fontLoader');
    await settleFontLoads();await document.fonts.ready;
    await new Promise<void>(r=>requestAnimationFrame(()=>requestAnimationFrame(()=>r())));
  });
  await expect(sheet).toHaveAttribute('data-mode','print');
  await sheet.evaluate(async node=>{
    const url='/src/ui/snapshot.ts';
    const {prepareCoverPrintFonts}=await import(url) as typeof import('../src/ui/snapshot');
    await prepareCoverPrintFonts(node as HTMLElement);
  });
  await expect(page.locator('#print-root > .psg-sheet')).toHaveCount(1);
  const g=fixture.geometry;
  expect(g.page.width).toBeCloseTo(518.6,4);
  expect(g.page.height).toBe(246);
  const raw=await page.pdf({preferCSSPageSize:true,printBackground:true});
  const native=await finishPdf(raw.buffer.slice(raw.byteOffset,raw.byteOffset+raw.byteLength) as ArrayBuffer,{title:'Synthetic QA',author:'PSG test',expectedPages:1,targets:[{trimWidth:g.trim.width,trimHeight:g.trim.height,bleed:g.bleed,insets:[g.offset],label:'cover'}]});
  const nativePath=testInfo.outputPath('native.pdf');writeFileSync(nativePath,native.bytes);
  const nativeDoc=await PDFDocument.load(native.bytes);
  expect(nativeDoc.getPageCount()).toBe(1);
  const pt=72/25.4;
  expect(Math.abs(nativeDoc.getPage(0).getWidth()-g.page.width*pt)).toBeLessThan(1.5);
  expect(Math.abs(nativeDoc.getPage(0).getHeight()-g.page.height*pt)).toBeLessThan(1.5);
  const extracted=execFileSync('pdftotext',['-enc','UTF-8',nativePath,'-'],{encoding:'utf8',timeout:60000});
  expect(extracted.replace(/\s+/g,'')).toContain('印刷版面測試');
  const baseline=grayscale(nativePath);
  const report=[];
  let coldImage:Buffer|undefined;
  for(const [iteration,dpi] of [300,400,600,300].entries()){
    const [download,rgbDiagnostic]=await Promise.all([
      page.waitForEvent('download',{timeout:180000}),
      page.evaluate(async({id,dpi,reportWidth,reportHeight})=>{
        const pu='/src/core/project.ts',su='/src/core/storage.ts',gu='/src/core/geometry.ts',ss='/src/ui/snapshot.ts',sh='/src/template/Sheet.tsx',ic='/src/ui/icc.ts',px='/src/core/pdfx.ts';
        const {bookOf}=await import(pu) as typeof import('../src/core/project');
        const {loadProject}=await import(su) as typeof import('../src/core/storage');
        const {geometry}=await import(gu) as typeof import('../src/core/geometry');
        const {renderToCanvas}=await import(ss) as typeof import('../src/ui/snapshot');
        const {Sheet}=await import(sh) as typeof import('../src/template/Sheet');
        const {loadProfile,rgbaToCmyk}=await import(ic) as typeof import('../src/ui/icc');
        const {buildRasterPdf,deflate,neutralToK}=await import(px) as typeof import('../src/core/pdfx');
        const p=await loadProject(id);if(!p)throw Error('missing fixture');
        const book=bookOf(p,0),g=geometry(book.spec,'print');
        const loaded=await loadProfile('psg-v2-eu-coated');if(!loaded)throw Error('missing trial ICC');
        const op='/src/icc/output-profile.ts';
        const {preparePsgOutputProfile}=await import(op) as typeof import('../src/icc/output-profile');
        const profile=await preparePsgOutputProfile('psg-v2-eu-coated',loaded.bytes);
        const canvas=await renderToCanvas(Sheet({book,mode:'print'}),{pixelRatio:dpi/96,physicalSizeMm:g.page,background:book.style.palette.paper,select:h=>h.querySelector('.psg-sheet')});
        const {width,height}=canvas;
        const ctx=canvas.getContext('2d');if(!ctx)throw Error('canvas');
        // Capture the RGB stage before color management, at the same comparison size.
        const diagnostic=document.createElement('canvas');
        diagnostic.width=reportWidth;diagnostic.height=reportHeight;
        const dctx=diagnostic.getContext('2d');if(!dctx)throw Error('diagnostic canvas');
        dctx.drawImage(canvas,0,0,reportWidth,reportHeight);
        const rgbPng=diagnostic.toDataURL('image/png').split(',')[1]!;
        const rgba=ctx.getImageData(0,0,width,height).data;
        canvas.width=canvas.height=0;
        diagnostic.width=diagnostic.height=0;
        const {cmyk,rgb}=await rgbaToCmyk(rgba,profile.bytes,'relative');
        neutralToK(rgb,cmyk);
        const bytes=await buildRasterPdf({pages:[{widthMm:g.page.width,heightMm:g.page.height,trim:{x:g.bleed,y:g.bleed,width:g.trim.width,height:g.trim.height},bleed:{x:0,y:0,width:g.page.width,height:g.page.height},image:{width,height,components:4,deflated:await deflate(cmyk)}}],profile,title:'Synthetic QA',author:'PSG test'});
        const url=URL.createObjectURL(new Blob([bytes as BlobPart],{type:'application/pdf'}));
        const a=document.createElement('a');a.href=url;a.download='qa-'+dpi+'.pdf';document.body.append(a);a.click();a.remove();
        setTimeout(()=>URL.revokeObjectURL(url),10000);
        return rgbPng;
      },{id:fixture.id,dpi,reportWidth:baseline.w,reportHeight:baseline.h}),
    ]);
    const stem='sample-'+iteration+'-'+dpi;
    const path=testInfo.outputPath(stem+'-cmyk.pdf');await download.saveAs(path);
    const rgbPath=testInfo.outputPath(stem+'-rgb.png');
    const png=Buffer.from(rgbDiagnostic,'base64');
    writeFileSync(rgbPath,png);
    if(iteration===0)coldImage=png;
    if(iteration===3)expect.soft(png.equals(coldImage!),'cold/warm RGB image bytes').toBe(true);
    const rgbDoc=await PDFDocument.create();
    const embedded=await rgbDoc.embedPng(readFileSync(rgbPath));
    rgbDoc.addPage([g.page.width*pt,g.page.height*pt]).drawImage(embedded,{x:0,y:0,width:g.page.width*pt,height:g.page.height*pt});
    const rgbPdf=testInfo.outputPath(stem+'-rgb.pdf');writeFileSync(rgbPdf,await rgbDoc.save());
    const rgb=grayscale(rgbPdf);
    expect([rgb.w,rgb.h]).toEqual([baseline.w,baseline.h]);
    const bytes=readFileSync(path);
    expect(bytes.subarray(0,8).toString()).toBe('%PDF-1.3');
    const doc=await PDFDocument.load(bytes,{updateMetadata:false});
    expect(doc.getPageCount()).toBe(1);
    const pg=doc.getPage(0);
    expect(pg.getWidth()).toBeCloseTo(g.page.width*pt,3);
    expect(pg.getHeight()).toBeCloseTo(g.page.height*pt,3);
    expect(pg.getTrimBox().width).toBeCloseTo(g.trim.width*pt,3);
    expect(pg.getBleedBox().width).toBeCloseTo(g.page.width*pt,3);
    const objects=pg.node.lookup(PDFName.of('Resources'),PDFDict).lookup(PDFName.of('XObject'),PDFDict);
    expect(objects.values()).toHaveLength(1);
    const im=doc.context.lookup(objects.values()[0]!);
    if(!(im instanceof PDFRawStream))throw Error('missing image');
    expect(String(im.dict.get(PDFName.of('ColorSpace')))).toBe('/DeviceCMYK');
    expect(Number(String(im.dict.get(PDFName.of('Width'))))).toBe(Math.round(g.page.width*dpi/25.4));
    expect(Number(String(im.dict.get(PDFName.of('Height'))))).toBe(Math.round(g.page.height*dpi/25.4));
    const intent=doc.catalog.lookup(PDFName.of('OutputIntents'),PDFArray).lookup(0,PDFDict);
    expect(String(intent.get(PDFName.of('OutputConditionIdentifier')))).toBe('(FOGRA51)');
    const actual=grayscale(path);
    expect([actual.w,actual.h]).toEqual([baseline.w,baseline.h]);
    const panels=g.panels.map(panel=>{
      const x0=Math.round((g.offset+panel.x)/g.page.width*baseline.w);
      const x1=Math.round((g.offset+panel.x+panel.width)/g.page.width*baseline.w);
      let intersection=0,union=0,nativeInk=0,cmykInk=0,rgbInk=0,nativeRgbIntersection=0,nativeRgbUnion=0,rgbCmykIntersection=0,rgbCmykUnion=0;
      for(let y=0;y<baseline.h;y++)for(let x=x0;x<x1;x++){
        const i=y*baseline.w+x;
        const a=baseline.pixels[i]!<128,b=actual.pixels[i]!<128;
        const c=rgb.pixels[i]!<128;
        if(a)nativeInk++;if(b)cmykInk++;if(c)rgbInk++;if(a&&b)intersection++;if(a||b)union++;
        if(a&&c)nativeRgbIntersection++;if(a||c)nativeRgbUnion++;
        if(b&&c)rgbCmykIntersection++;if(b||c)rgbCmykUnion++;
      }
      return {panel:panel.key,nativeInk,rgbInk,cmykInk,foregroundIoU:union?intersection/union:null,nativeRgbIoU:nativeRgbUnion?nativeRgbIntersection/nativeRgbUnion:null,rgbCmykIoU:rgbCmykUnion?rgbCmykIntersection/rgbCmykUnion:null};
    });
    report.push({iteration,dpi,pixels:[Math.round(g.page.width*dpi/25.4),Math.round(g.page.height*dpi/25.4)],panels});
    writeFileSync(testInfo.outputPath('parity-report.json'),JSON.stringify({geometry:g.page,renderer:'Poppler grayscale, threshold 128, diagnostic only',report},null,2));
  }
  // Targeted missing-text gate, not a claim of exact layout parity.
  // Compare identical cold/warm DPI rather than treating higher DPI as a fix.
  const cold=report[0]!, warm=report[3]!;
  for(const [i,panel] of cold.panels.entries()){
    const after=warm.panels[i]!;
    expect.soft(panel.rgbInk, 'cold RGB foreground coverage: '+panel.panel).toBeGreaterThanOrEqual(panel.nativeInk*0.6);
    expect.soft(panel.rgbInk, 'cold/warm RGB foreground coverage: '+panel.panel).toBeGreaterThanOrEqual(after.rgbInk*0.9);
    expect.soft(panel.rgbInk, 'cold/warm RGB foreground coverage: '+panel.panel).toBeLessThanOrEqual(after.rgbInk*1.1);
  }
});
