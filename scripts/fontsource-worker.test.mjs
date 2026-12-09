import test from 'node:test';
import assert from 'node:assert/strict';
import worker from '../worker/fontsource.mjs';

const origin = 'https://studio.example';
const env = {ASSETS:{fetch: async () => new Response('static asset')}};
const json = value => new Response(JSON.stringify(value), {headers:{'content-type':'application/json'}});
const call = (path, init) => worker.fetch(new Request(origin + path, init), env);

test('valid metadata paths forward only allowlisted upstream URL and safe headers', async t => {
  const requests = [];
  t.mock.method(globalThis, 'fetch', async (url, init) => {
    requests.push([url, init]);
    return json(url.endsWith('/fonts') ? [{id:'inter'}] : {latest:'5.3.0'});
  });
  const list = await call('/api/fontsource/fonts', {headers:{cookie:'secret', authorization:'Bearer secret'}});
  assert.equal(list.status, 200);
  assert.deepEqual(await list.json(), [{id:'inter'}]);
  assert.equal(list.headers.get('x-content-type-options'), 'nosniff');
  const version = await call('/api/fontsource/version/inter');
  assert.deepEqual(await version.json(), {latest:'5.3.0'});
  assert.deepEqual(requests.map(r => r[0]), ['https://api.fontsource.org/v1/fonts','https://api.fontsource.org/v1/version/inter']);
  for(const [, init] of requests){
    assert.deepEqual(init.headers, {Accept:'application/json'});
    assert.equal(init.redirect, 'error');
    assert.equal(init.body, undefined);
  }
});

test('rejects unsupported methods, parameters and paths without contacting upstream', async t => {
  const upstream = t.mock.method(globalThis, 'fetch', async () => {throw Error('unexpected upstream');});
  assert.equal((await call('/api/fontsource/fonts',{method:'POST'})).status,405);
  for(const path of ['/api/fontsource/fonts?x=1','/api/fontsource/version/a%2Fb','/api/fontsource/version/','/api/fontsource/other','/api/fontsource/version/'+ 'a'.repeat(101)]){
    assert.equal((await call(path)).status,404);
  }
  assert.equal(upstream.mock.callCount(),0);
  assert.equal(await (await call('/assets/main.js')).text(),'static asset');
});

test('invalid JSON, HTML, empty catalogs and invalid versions are never cacheable', async t => {
  const upstream=t.mock.method(globalThis,'fetch',async()=>new Response('{oops',{headers:{'content-type':'application/json'}}));
  for(const [path,response] of [
    ['/api/fontsource/fonts',new Response('{oops',{headers:{'content-type':'application/json'}})],
    ['/api/fontsource/fonts',new Response('<html/>',{headers:{'content-type':'text/html'}})],
    ['/api/fontsource/fonts',json([])],
    ['/api/fontsource/version/inter',json({latest:'latest'})],
  ]){
    upstream.mock.mockImplementation(async()=>response);
    const result=await call(path);
    assert.equal(result.status,502);
    assert.equal(result.headers.get('cache-control'),'no-store');
  }
});

test('rejects oversized headers and streamed bodies, preserves 429', async t => {
  const upstream=t.mock.method(globalThis,'fetch',async()=>new Response('large',{headers:{'content-type':'application/json','content-length':'9000000'}}));
  assert.equal((await call('/api/fontsource/fonts')).status,502);
  upstream.mock.mockImplementation(async()=>new Response(new Uint8Array(8*1024*1024+1),{headers:{'content-type':'application/json'}}));
  assert.equal((await call('/api/fontsource/fonts')).status,502);
  upstream.mock.mockImplementation(async()=>new Response('limited',{status:429}));
  assert.equal((await call('/api/fontsource/fonts')).status,429);
});
