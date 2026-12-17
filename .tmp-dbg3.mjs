import { chromium } from 'playwright';
const [url] = process.argv.slice(2);
const b = await chromium.launch();
const page = await b.newPage();
await page.goto('http://localhost:5174/cover-masters/' + url);
await page.waitForSelector('.cm-flat'); await page.evaluate(()=>document.fonts.ready); await page.waitForTimeout(2000);
console.log(await page.evaluate(()=>[...document.querySelectorAll('[data-panel="back"] .cm-flow-in')].map(e=>({fs:parseFloat(getComputedStyle(e).fontSize)*0.75, max:e.dataset.fitMax, box:e.parentElement.getAttribute('style').slice(0,80), sh:e.scrollHeight, ch:e.parentElement.clientHeight}))));
await b.close();
