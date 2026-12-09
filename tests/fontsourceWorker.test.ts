// @vitest-environment node
import {afterEach,describe,expect,it,vi} from 'vitest';
// @ts-expect-error Worker is a standalone deployment module without TypeScript declarations.
import worker from '../worker/fontsource.mjs';
const origin='https://studio.example';
const env={ASSETS:{fetch:vi.fn(async()=>new Response('asset'))}};
const call=(path:string,init?:RequestInit)=>worker.fetch(new Request(origin+path,init),env) as Promise<Response>;
afterEach(()=>{vi.unstubAllGlobals();vi.clearAllMocks();});
describe('Fontsource same-origin gateway',()=>{
  it('preserves asset routing and rejects non-public metadata requests',async()=>{
    const upstream=vi.fn();vi.stubGlobal('fetch',upstream);
    expect(await (await call('/')).text()).toBe('asset');
    expect((await call('/api/fontsource/fonts',{method:'POST'})).status).toBe(405);
    for(const path of ['/api/fontsource/fonts?q=secret','/api/fontsource/version/a%2Fb','/api/fontsource/other','/api/fontsource/version/UPPER']){
      expect((await call(path)).status).toBe(404);
    }
    expect(upstream).not.toHaveBeenCalled();
  });
  it('forwards only fixed public metadata paths and safe request headers',async()=>{
    const upstream=vi.fn(async()=>new Response(JSON.stringify([{id:'example'}]),{headers:{'content-type':'application/json'}}));
    vi.stubGlobal('fetch',upstream);
    const result=await call('/api/fontsource/fonts',{headers:{cookie:'private=1',authorization:'Bearer secret',referer:origin+'/book'}});
    expect(result.status).toBe(200);
    expect(result.headers.get('x-content-type-options')).toBe('nosniff');
    expect(upstream).toHaveBeenCalledWith('https://api.fontsource.org/v1/fonts',expect.objectContaining({method:'GET',headers:{Accept:'application/json'},redirect:'error'}));
    expect(await result.json()).toEqual([{id:'example'}]);
  });
  it('rejects invalid JSON, HTML, empty catalog and oversized metadata',async()=>{
    const upstream=vi.fn();vi.stubGlobal('fetch',upstream);
    for(const response of [
      new Response('not-json',{headers:{'content-type':'application/json'}}),
      new Response('<html/>',{headers:{'content-type':'text/html'}}),
      new Response('[]',{headers:{'content-type':'application/json'}}),
      new Response('[{}]',{headers:{'content-type':'application/json','content-length':'9000000'}})
    ]){
      upstream.mockResolvedValueOnce(response);
      const result=await call('/api/fontsource/fonts');
      expect(result.status).toBe(502);
      expect(result.headers.get('cache-control')).toBe('no-store');
    }
  });
  it('validates version responses and preserves upstream throttling',async()=>{
    const upstream=vi.fn().mockResolvedValueOnce(new Response('{"latest":"5.3.1"}',{headers:{'content-type':'application/json'}}))
      .mockResolvedValueOnce(new Response('{"latest":"latest"}',{headers:{'content-type':'application/json'}}))
      .mockResolvedValueOnce(new Response('limited',{status:429}));
    vi.stubGlobal('fetch',upstream);
    expect((await call('/api/fontsource/version/example')).status).toBe(200);
    expect((await call('/api/fontsource/version/example')).status).toBe(502);
    expect((await call('/api/fontsource/fonts')).status).toBe(429);
  });
});
