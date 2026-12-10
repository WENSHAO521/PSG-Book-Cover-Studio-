import { expect, test } from '@playwright/test';
import { PDFArray, PDFDict, PDFDocument, PDFName } from 'pdf-lib';
import { newBook, confirmIsbns } from './helpers';
import { finishPdf } from '../src/ui/pdfFinish';
import {execFileSync} from 'node:child_process';
import {writeFileSync} from 'node:fs';

test('電子版 PDF：正封面、書頁、封底同一列印工作', async ({ page },testInfo) => {
  test.setTimeout(240_000);
  const id=await newBook(page,true);
  await confirmIsbns(page,id);
  await page.goto('/#/');
  await page.reload();
  const chironReview=process.env.PSG_CHIRON_PDF_PROOF==='1';
  const identifiers=await page.evaluate(async ({id,chironReview})=>{
    const storageURL='/src/core/storage.ts', rulesURL='/src/core/publishingRules.ts', isbnURL='/src/core/isbn.ts';
    const {loadProject,saveProject}=await import(storageURL) as typeof import('../src/core/storage');
    const {emptySupplementalRight}=await import(rulesURL) as typeof import('../src/core/publishingRules');
    const {emptyIsbnAssignment,checkDigit}=await import(isbnURL) as typeof import('../src/core/isbn');
    const p=await loadProject(id);
    if(!p || !p.interior) throw new Error('missing fixture');
    const v=p.volumes[0]!;
    const pdf='978962123456'+checkDigit('978962123456');
    v.pdfIsbn=pdf;
    p.content.colophon.isbnRecords=[...(p.content.colophon.isbnRecords??[]),{...emptyIsbnAssignment(pdf,'pdf',v.id),agency:'Test agency',registrant:'Test publisher',date:'2026-12-08',confirmed:true}];
    const chapter=p.interior.chapters.find(ch=>ch.kind==='body');
    if(!chapter) throw new Error('missing body');
    if(chironReview){
      Object.assign(p.interior.layout,{language:'zh-Hant',direction:'horizontal',bodyFont:'serif',headFont:'sans',latinFont:'cjk',fontFaces:{serif:'Chiron Sung HK Variable',sans:'Chiron Hei HK Variable'}});
      chapter.md+='\n\n## 香港繁體中文出版研究\n\n學術著作與公共行政 Panorama Chiron 2026。';
    }
    const rights=p.content.colophon.rights;
    rights.supplemental=[...(rights.supplemental??[]),{...emptySupplementalRight('pdf-digital-credit'),medium:'epub',subject:'Electronic attribution',holder:'Test holder',basis:'Test permission',publicText:'Digital-only chapter attribution XYZ',target:{kind:'chapter',id:chapter.id},confirmed:true}];
    p.interior.front.colophon=false; // PDF must still provide its own publication page.
    await saveProject(p);
    return {pdf,print:v.isbn};
  },{id,chironReview});
  await page.goto('/#/p/'+id+'/deliver/all');
  await page.getByRole('button',{name:'開啟電子版輸出'}).click();
  const dialog=page.getByRole('dialog',{name:'輸出電子版 PDF'});
  await expect(dialog).toBeVisible({timeout:90_000});
  await expect(dialog.getByRole('checkbox',{name:/附完整封面展開面/})).toHaveCount(0);
  await page.evaluate(()=>{window.print=()=>{document.body.dataset.ebookPrint='ready';};});
  await dialog.getByRole('button',{name:'第一步：產生完整電子書 PDF',exact:true}).click();
  try {
    const outcome=await Promise.race([
      page.locator('body[data-ebook-print="ready"]').waitFor({state:'attached',timeout:120_000}).then(()=>({ok:true,message:''})),
      dialog.locator('.dialog-alert').first().waitFor({state:'visible',timeout:120_000}).then(async()=>({ok:false,message:await dialog.locator('.dialog-alert').first().innerText()})),
    ]);
    expect(outcome.ok,outcome.message||'電子 PDF 未能進入列印階段').toBe(true);
    await expect(page.locator('body')).toHaveAttribute('data-ebook-print','ready');
  } catch(error) {
    // Preserve evidence instead of merely waiting for an opaque print timeout.
    const diagnostic=await page.evaluate(()=>{
      const d=document.querySelector<HTMLDialogElement>('dialog[aria-labelledby="ebook-pdf-title"]');
      return {dialogOpen:d?.open??false,dialogText:d?.innerText??'',fontStatus:document.fonts?.status??'unsupported',
        loadingFamilies:[...document.fonts].filter(f=>f.status==='loading').map(f=>f.family),
        errorFamilies:[...document.fonts].filter(f=>f.status==='error').map(f=>f.family),
        snapshotHosts:document.querySelectorAll('.snapshot-host').length,
        printSheets:document.querySelectorAll('#print-root .ip-sheet').length};
    }).catch(()=>({error:'page unavailable'}));
    writeFileSync(testInfo.outputPath('print-readiness.json'),JSON.stringify(diagnostic,null,2));
    throw error;
  }
  const leaves=page.locator('#print-root .ip-book > .ip-sheet');
  const count=await leaves.count();
  expect(count).toBeGreaterThan(3);
  const colophon=page.locator('#print-root .ip-page.kind-colophon');
  expect(await colophon.count()).toBeGreaterThan(0);
  expect((await colophon.allTextContents()).join(' ')).toContain(identifiers.pdf);
  expect((await colophon.allTextContents()).join(' ')).not.toContain(identifiers.print);
  expect(await page.locator('#print-root').textContent()).toContain('Digital-only chapter attribution XYZ');
  await expect(leaves.first()).toHaveAttribute('data-ebook-cover','front');
  await expect(page.locator('#print-root [data-ebook-cover="spread"]')).toHaveCount(0);
  await expect(page.locator('#print-root [data-ebook-cover]')).toHaveCount(2);
  await expect(leaves.last()).toHaveAttribute('data-ebook-cover','back');
  const images=await page.locator('#print-root .ip-electronic-cover img').evaluateAll(nodes=>nodes.every(n=>n instanceof HTMLImageElement&&n.complete&&n.naturalWidth>0));
  expect(images).toBe(true);
  const targets=await page.locator('#print-root .ip-toc-link').evaluateAll(nodes=>nodes.map(a=>document.getElementById(a.getAttribute('href')!.slice(1))?.closest('.ip-sheet')?.classList.contains('ip-electronic-cover')));
  expect(targets.length).toBeGreaterThan(0);
  expect(targets.every(x=>x===false)).toBe(true);
  const raw=await page.pdf({printBackground:true,preferCSSPageSize:true});
  const doc=await PDFDocument.load(raw);
  expect(doc.getPageCount()).toBe(count);
  const {width,height}=doc.getPage(0).getSize();
  for(const p of doc.getPages()) {
    expect(Math.abs(p.getWidth()-width)).toBeLessThan(1);
    expect(Math.abs(p.getHeight()-height)).toBeLessThan(1);
  }
  const finished=await finishPdf(raw.buffer.slice(raw.byteOffset,raw.byteOffset+raw.byteLength) as ArrayBuffer,{title:'電子書',author:'測試',targets:[{trimWidth:width*25.4/72,trimHeight:height*25.4/72,bleed:0,insets:[0],label:'電子版'}],expectedPages:count,electronic:{language:'zh-Hant',expectedLinks:targets.length},outline:[{title:'封面',page:0,level:1},{title:'正文',page:1,level:1},{title:'封底',page:count-1,level:1}]});
  expect(finished.total).toBe(count);
  expect(finished.fonts.resources.length).toBeGreaterThan(0);
  expect(finished.fonts.unembedded).toBe(0);
  // Explicit opt-in: real Chromium PDF plus an independent Poppler reader.
  if(process.env.PSG_PDF_TEXT_PROOF==='1'||chironReview){
    const path=testInfo.outputPath('electronic-font-proof.pdf');writeFileSync(path,finished.bytes);
    const text=execFileSync('pdftotext',['-enc','UTF-8',path,'-'],{encoding:'utf8',timeout:60000}).replace(/\s+/g,' ');
    expect(text.replace(/\s/g,'')).toContain(identifiers.pdf);
    expect(text).toContain('Digital-only chapter attribution XYZ');
    const report=execFileSync('pdffonts',[path],{encoding:'utf8',timeout:60000});
    writeFileSync(testInfo.outputPath('electronic-font-proof.txt'),report);
    const rows=report.split(/\r?\n/).slice(2).filter(line=>line.trim());
    expect(rows.length).toBeGreaterThan(0);
    for(const line of rows)expect(line).toMatch(/\s+yes\s+(?:yes|no)\s+(?:yes|no)\s+\d+\s+\d+\s*$/);
    if(chironReview){
      const compact=text.replace(/\s/g,'');
      expect(compact).toContain('香港繁體中文出版研究');
      expect(compact).toContain('學術著作與公共行政');
      expect(compact).toContain('PanoramaChiron2026');
      const chiron=rows.filter(line=>/chiron(?:hei|sung)hk/i.test(line.replace(/[^a-z0-9]/gi,'')));
      for(const kind of ['hei','sung']){
        expect(chiron.some(line=>new RegExp('chiron'+kind+'hk','i').test(line.replace(/[^a-z0-9]/gi,''))&&/\s+yes\s+(?:yes|no)\s+yes\s+\d+\s+\d+\s*$/.test(line))).toBe(true);
      }
      console.log(JSON.stringify({status:'chiron-electronic-pdf-review-only',releaseReady:false,distributionApproved:false,pages:count,embeddedChironRows:chiron,expectedTextExtracted:true,fontResources:finished.fonts.resources.length,unembedded:finished.fonts.unembedded}));
    }
  }
  const out=await PDFDocument.load(finished.bytes);
  const outlines=out.catalog.lookup(PDFName.of('Outlines'),PDFDict);
  const front=outlines.lookup(PDFName.of('First'),PDFDict);
  expect(front.lookup(PDFName.of('Dest'),PDFArray).get(0).toString()).toBe(out.getPage(0).ref.toString());
  await page.evaluate(()=>window.dispatchEvent(new Event('afterprint')));
  await expect(dialog).toBeVisible();
  await expect(dialog.getByText('第二步：驗證並下載正式發行 PDF')).toBeVisible();
});
