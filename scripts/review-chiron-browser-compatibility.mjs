/** Loopback-only candidate font load and layout metric review. */
import {chromium} from '@playwright/test';
import {readFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
const base='http://127.0.0.1:4178';
const fixture=JSON.parse(readFileSync(process.argv[2],'utf8'));
const browser=await chromium.launch({headless:true});
const rows=[];
try{
 for(const f of fixture.rows){
  const page=await browser.newPage();
  const requests=[],failed=[],warnings=[];
  page.on('response',r=>{if(r.url().endsWith('.woff2'))requests.push({url:r.url(),status:r.status()});if(r.status()>=400)failed.push(r.url());});
  page.on('console',m=>{if(m.type()==='warning'||m.type()==='error')warnings.push(m.text());});
  await page.goto(base+'/'+f.kind+'/'+f.mode+'/index.html');
  const result=await page.evaluate(async({family})=>{
    const samples=['香港繁體中文出版研究','學術著作與公共行政','Panorama 2026','香港繁體中文出版研究。學術著作與公共行政。Panorama 2026'];
    const rows=[];
    for(const weight of [200,400,900])for(const text of samples){
      const descriptor=weight+' 24px "'+family+'"';
      let loaded=0,error=null;
      try{loaded=(await document.fonts.load(descriptor,text)).length;}catch(e){error=String(e);}
      const el=document.createElement('div');
      el.style.cssText='width:180px;font-size:24px;line-height:32px;overflow-wrap:anywhere;font-family:"'+family+'",serif;font-weight:'+weight;
      el.textContent=text;document.body.append(el);
      const c=document.createElement('canvas').getContext('2d');c.font=descriptor;
      const bounds=el.getBoundingClientRect();
      rows.push({weight,text,loaded,error,width:c.measureText(text).width,height:bounds.height});
    }
    return rows;
  },f);
  // CDP actual rendered fonts, not only FontFaceSet status.
  const cdp=await page.context().newCDPSession(page);
  await cdp.send('DOM.enable');await cdp.send('CSS.enable');
  const {root}=await cdp.send('DOM.getDocument');
  const {nodeIds}=await cdp.send('DOM.querySelectorAll',{nodeId:root.nodeId,selector:'body > div'});
  const actual=[];
  for(const nodeId of nodeIds){const r=await cdp.send('CSS.getPlatformFontsForNode',{nodeId});actual.push(r.fonts);}
  if(f.mode==='candidate'){
    if(result.some(x=>x.error||!x.loaded)||failed.length||!requests.length||requests.some(r=>r.status!==200)||actual.some(a=>!a.length||a.some(x=>!x.isCustomFont)))throw Error('Candidate failed actual font load: '+JSON.stringify({f,result,failed,actual,warnings}));
    const response=await page.request.get(base+'/'+f.kind+'/'+f.mode+'/OFL.txt');
    if(!response.ok()||createHash('sha256').update(await response.body()).digest('hex')!==f.noticeSha256)throw Error('Notice HTTP mismatch');
  }
  rows.push({...f,measurements:result,actualFonts:actual,requests,failed,warnings});
  await page.close();
 }
 const comparisons=[];
 for(const kind of ['hei','sung']){
  const old=rows.find(r=>r.kind===kind&&r.mode==='legacy'),next=rows.find(r=>r.kind===kind&&r.mode==='candidate');
  comparisons.push({kind,legacyFailedLoads:old.measurements.filter(r=>r.error||!r.loaded).length,
    candidateLoaded:next.measurements.length,metrics:next.measurements.map((r,i)=>({weight:r.weight,text:r.text,widthDelta:r.width-old.measurements[i].width,heightDelta:r.height-old.measurements[i].height}))});
 }
 console.log(JSON.stringify({status:'chiron-css-alias-loopback-review-only',releaseReady:false,distributionApproved:false,rows,comparisons,limitations:['Legacy reference uses actual stored CSS with paths rewritten to loopback. Candidate alias changes CSS only; no binary edits.','Finite specimen; comparison may include fallback in legacy. No full product build, saved-book pagination, PDF/EPUB or publication approval.']},null,2));
}finally{await browser.close();}
