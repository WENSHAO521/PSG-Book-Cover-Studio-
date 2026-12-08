import { expect,test } from '@playwright/test';
import { newBook } from './helpers';

test('publication ISBN and price fields share one location, and type selectors keep equal height',async ({page})=>{
  await page.setViewportSize({width:1440,height:960});
  const id=await newBook(page);
  await page.goto('/#/p/'+id+'/info/book');
  const fields=page.locator('.publication-product');
  await expect(fields).toHaveCount(3);
  await page.locator('input[name="pdfIsbn"]').fill('978-7-01-026817-0');
  await page.locator('input[name="epubIsbn"]').fill('978-7-01-026816-3');
  await page.locator('input[name="price"]').fill('168');
  await page.locator('input[name="currency"]').fill('HKD');
  await page.locator('input[name="pdfPrice"]').fill('88');
  await page.locator('input[name="pdfCurrency"]').fill('HKD');
  await page.locator('input[name="epubPrice"]').fill('12.50');
  await page.locator('input[name="epubCurrency"]').fill('USD');
  await page.locator('input[name="epubPrice"]').focus();
  await expect(page.locator('.bib-card-meta')).toContainText('HKD 88');
  await expect(page.locator('.bib-card-meta')).toContainText('USD 12.50');
  await page.goto('/#/p/'+id+'/info/colophon');
  await expect(page.locator('input[name="volumes.pdfIsbn"],input[name="volumes.epubIsbn"],input[name="pdfIsbn"],input[name="epubIsbn"]')).toHaveCount(0);
  const pair=page.locator('.publication-type-pair');
  await pair.locator('select[name="colophon.rights.publicationType"]').selectOption('critical-edition');
  await pair.locator('select[name="colophon.layout.typeTemplate"]').selectOption('classic-reprint');
  for(const width of [1440,1024]) {
    await page.setViewportSize({width,height:960});
    const selects=pair.locator('select');
    await expect(selects.first()).toHaveCSS('white-space','nowrap');
    const heights=await selects.evaluateAll(nodes=>nodes.map(n=>n.getBoundingClientRect().height));
    expect(Math.abs(heights[0]!-heights[1]!)).toBeLessThanOrEqual(1);
  }
  await page.goto('/#/p/'+id+'/info/book');
  await expect(page.locator('input[name="pdfIsbn"]')).toHaveValue('978-7-01-026817-0');
  await expect(page.locator('input[name="epubIsbn"]')).toHaveValue('978-7-01-026816-3');
  await expect(page.locator('input[name="price"]')).toHaveValue('168');
  await expect(page.locator('input[name="pdfPrice"]')).toHaveValue('88');
  await expect(page.locator('input[name="epubPrice"]')).toHaveValue('12.50');
  await expect(page.locator('input[name="epubCurrency"]')).toHaveValue('USD');
  await page.locator('input[name="epubIsbn"]').fill('978-7-01-026817-0');
  await expect(page.locator('input[name="pdfIsbn"]')).toHaveAttribute('aria-invalid','true');
  await expect(page.locator('input[name="epubIsbn"]')).toHaveAttribute('aria-invalid','true');
});
