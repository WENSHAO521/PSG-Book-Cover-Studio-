import { chromium } from 'playwright';
const [url] = process.argv.slice(2);
const b = await chromium.launch();
const page = await b.newPage();
await page.goto('http://localhost:5174/cover-masters/' + url);
await page.waitForSelector('.cm-flat'); await page.evaluate(()=>document.fonts.ready); await page.waitForTimeout(2000);
console.log(await page.evaluate(()=>{
  const out=[];
  for (const k of ['front.subtitle','front.title1','front.title2','front.title']) {
    const e=document.querySelector(`[data-panel="front"] [data-el="${k}"]`); if(!e) continue;
    const fit=e.closest('.cm-fit')||e;
    const r=fit.getBoundingClientRect(), ri=e.getBoundingClientRect();
    out.push({k, fitCls:fit.className, fit:[r.top|0,r.bottom|0,r.height|0], el:[ri.top|0,ri.bottom|0], fitStyle:fit.getAttribute('style').slice(0,160), parent: fit.parentElement.className, pstyle: fit.parentElement.getAttribute('style')?.slice(0,200)});
  }
  return out;
}));
await b.close();
