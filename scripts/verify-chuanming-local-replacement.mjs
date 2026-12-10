#!/usr/bin/env node
// Browser proof of the local replacement CSS only; not a full product/export test.
import { chromium } from '@playwright/test';
import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { createHash } from 'node:crypto';
import { resolve } from 'node:path';
import assert from 'node:assert/strict';

const [originalPath, replacementPath] = process.argv.slice(2);
assert(originalPath && replacementPath, 'Provide original TTF and generated CSS');
const root=resolve('src/fonts/chuanming');
const original=await readFile(originalPath);
const replacement=await readFile(replacementPath);
const hash=b=>createHash('sha256').update(b).digest('hex');
assert.equal(hash(original),'cba13b75b050d671b611d0063147262e421e14359ad4530948b070f56111f0f3');
assert.equal(hash(replacement),'5510cbd79c2f9fab869b1a77da89bdbb11aee306f9824824c6e49d4184e55bec');
const derivative=await readFile(resolve(root,'chuanming.css'));
let mode='derivative';
const requests=[];
const server=createServer(async(req,res)=>{
  try{
    const path=new URL(req.url,'http://localhost').pathname;
    let bytes,type;
    if(path==='/'){
      bytes=Buffer.from('<!doctype html><meta charset="utf-8"><link rel="stylesheet" href="/chuanming.css"><p id="sample" style="font-family:QJ Chuanming;font-size:32px">傳承明體</p>');
      type='text/html; charset=utf-8';
    }else if(path==='/chuanming.css'){
      bytes=mode==='original'?replacement:derivative;type='text/css';
    }else if(path==='/source/I.Ming-8.10.ttf'){
      bytes=original;type='font/ttf';
    }else if(/^\/qj-chuanming\/qj-chuanming-\d{3}\.woff2$/.test(path)){
      bytes=await readFile(resolve(root,path.slice(1)));type='font/woff2';
    }else{res.writeHead(404);res.end();return;}
    requests.push({path,bytes:bytes.length,sha256:hash(bytes),type});
    res.writeHead(200,{'Content-Type':type,'Content-Length':bytes.length,'Cache-Control':'no-store'});
    res.end(bytes);
  }catch(e){res.writeHead(500);res.end();}
});
await new Promise((yes,no)=>{server.once('error',no);server.listen(0,'127.0.0.1',yes);});
let browser;
try{
  browser=await chromium.launch({headless:true});
  const proof=[];
  for(const phase of ['derivative','original','restored']){
    mode=phase==='original'?'original':'derivative';
    requests.length=0;
    const context=await browser.newContext();
    try{
      const page=await context.newPage();
      await page.goto('http://127.0.0.1:'+server.address().port+'/');
      const loaded=await page.evaluate(async()=>{
        const el=document.getElementById('sample');
        const faces=await document.fonts.load('32px "QJ Chuanming"',el.textContent);
        await document.fonts.ready;
        return {loaded:faces.length,allLoaded:faces.every(f=>f.status==='loaded'),family:getComputedStyle(el).fontFamily};
      });
      assert(loaded.loaded>0&&loaded.allLoaded,'FontFace did not load');
      const fonts=requests.filter(r=>r.type.startsWith('font/'));
      if(mode==='original'){
        assert.equal(fonts.length,1);
        assert.equal(fonts[0].path,'/source/I.Ming-8.10.ttf');
        assert.equal(fonts[0].sha256,hash(original));
      }else{
        assert(fonts.length>0);
        assert(fonts.every(r=>r.type==='font/woff2'));
      }
      proof.push({phase,loaded,fonts});
    }finally{await context.close();}
  }
  console.log(JSON.stringify({status:'local-css-browser-replacement-review-only',releaseReady:false,distributionApproved:false,proof,
    limitations:['Isolated loopback browser harness, not full Vite application or exported PDF/EPUB.','Direct upstream I.Ming replacement only; first-release IPA Original Program still unresolved.','No font bytes uploaded or published.']},null,2));
}finally{if(browser)await browser.close();await new Promise(yes=>server.close(yes));}
