import { chromium } from 'playwright';
const b = await chromium.launch();
const page = await b.newPage();
await page.goto('http://localhost:5174/cover-masters/#/m/pcm-b-jingdian?v=front&t=105x148&sp=thin');
await page.waitForSelector('.cm-flat'); await page.evaluate(()=>document.fonts.ready); await page.waitForTimeout(2000);
console.log(await page.evaluate(()=>[...document.querySelectorAll('[data-el="front.publisher"]')].map(e=>({cls:e.className, fs:getComputedStyle(e).fontSize, style:e.getAttribute('style')?.slice(0,300), html:e.outerHTML.slice(0,200)}))));
await b.close();
