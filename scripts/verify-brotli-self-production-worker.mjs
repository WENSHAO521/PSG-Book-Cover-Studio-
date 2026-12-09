import {chromium} from '@playwright/test';
import {readFileSync,readdirSync} from 'node:fs';
import {createHash} from 'node:crypto';
import assert from 'node:assert/strict';
const root='dist/assets';
const worker=readdirSync(root).filter(x=>/^onlineFontInspect\.worker-.*\.js$/.test(x));
assert.equal(worker.length,1);
const expected='b05d9cb2ad059042d3f371597732124a498a8523ffc18d26e8add249d0fe8c93';
const wasm=readdirSync(root).filter(x=>/^brotli_dec_wasm_bg-.*\.wasm$/.test(x));
assert.equal(wasm.length,1);
assert.equal(createHash('sha256').update(readFileSync(root+'/'+wasm[0])).digest('hex'),expected);
const font=Array.from(readFileSync('node_modules/@fontsource-variable/literata/files/literata-latin-opsz-normal.woff2'));
const browser=await chromium.launch({headless:true});
try{
  const page=await browser.newPage();
  const wasmResponses=[];
  const pending=[];
  page.on('response',r=>{
    if(r.url().endsWith('.wasm'))pending.push((async()=>{const b=await r.body();wasmResponses.push({url:r.url(),status:r.status(),sha256:createHash('sha256').update(b).digest('hex'),mime:r.headers()['content-type']})})());
  });
  await page.goto('http://127.0.0.1:4173/');
  const result=await page.evaluate(async({url,font})=>{
    const w=new Worker(url,{type:'module'});
    try{
      async function ask(bytes,codes){
        return new Promise((resolve,reject)=>{
          const timer=setTimeout(()=>reject(Error('Worker timeout')),30000);
          w.onmessage=e=>{clearTimeout(timer);resolve(e.data)};
          w.onerror=e=>{clearTimeout(timer);reject(Error(e.message))};
          w.postMessage({bytes,codes},[bytes]);
        });
      }
      const first=await ask(new Uint8Array(font).buffer,[65,66,97]);
      const repeat=await ask(new Uint8Array(font).buffer,[65,66,97]);
      const missing=await ask(new Uint8Array(font).buffer,[0x10ffff]);
      const invalid=await ask(new Uint8Array([0,0,0,0]).buffer,[65]);
      return {first,repeat,missing,invalid};
    }finally{w.terminate()}
  },{url:'/assets/'+worker[0],font});
  await Promise.all(pending);
  console.log(JSON.stringify({status:'self-built-production-worker-proof',result,wasmResponses,worker:worker[0],releaseReady:false},null,2));
  assert.equal(result.first.ok,true);
  assert.equal(result.repeat.ok,true);
  assert.equal(result.missing.ok,false);
  assert.equal(result.invalid.ok,false);
  assert(wasmResponses.some(r=>r.url.endsWith('/'+wasm[0])&&r.status===200&&r.sha256===expected&&r.mime?.includes('application/wasm')),'Missing verified served WASM');
}finally{await browser.close()}
