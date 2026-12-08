import { expect, test } from '@playwright/test';
import { PDFArray, PDFDict, PDFDocument, PDFName } from 'pdf-lib';
import { newBook, confirmIsbns } from './helpers';
import { finishPdf } from '../src/ui/pdfFinish';

test('電子版 PDF：正封面、書頁、封底同一列印工作', async ({ page }) => {
  test.setTimeout(240_000);
  const id=await newBook(page,true);
  await confirmIsbns(page,id);
  await page.goto('/#/p/'+id+'/deliver/all');
  await page.getByRole('button',{name:'開啟電子版輸出'}).click();
  const dialog=page.getByRole('dialog',{name:'輸出電子版 PDF'});
  await expect(dialog).toBeVisible({timeout:90_000});
  await expect(dialog.getByRole('checkbox',{name:/附完整封面展開面/})).toHaveCount(0);
  await page.evaluate(()=>{window.print=()=>{document.body.dataset.ebookPrint='ready';};});
  await dialog.getByRole('button',{name:'第一步：產生完整電子書 PDF',exact:true}).click();
  await expect(page.locator('body')).toHaveAttribute('data-ebook-print','ready',{timeout:120_000});
  const leaves=page.locator('#print-root .ip-book > .ip-sheet');
  const count=await leaves.count();
  expect(count).toBeGreaterThan(3);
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
  const out=await PDFDocument.load(finished.bytes);
  const outlines=out.catalog.lookup(PDFName.of('Outlines'),PDFDict);
  const front=outlines.lookup(PDFName.of('First'),PDFDict);
  expect(front.lookup(PDFName.of('Dest'),PDFArray).get(0).toString()).toBe(out.getPage(0).ref.toString());
  await page.evaluate(()=>window.dispatchEvent(new Event('afterprint')));
  await expect(dialog).toBeVisible();
  await expect(dialog.getByText('第二步：驗證並下載正式發行 PDF')).toBeVisible();
});
