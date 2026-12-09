import {describe,it,expect,vi} from 'vitest';
import {parseCatalog,parseOnlineFont,parseVersions,filterOnlineFonts,isCatalogFresh,onlineScripts,CATALOG_TTL,syncOnlineCatalog,parsePublishedCatalog,readPublishedCatalog,readCatalogCache,CATALOG_KEY} from '../src/core/onlineFontCatalog';
import {isFontId} from '../src/core/fontLibrary';
const base={id:'test-serif',family:'Test Serif',subsets:['chinese-hongkong','latin'],weights:[700,400,400],styles:['normal'],variable:false,category:'serif',version:'v12',type:'google'};
describe('online font discovery',()=>{
  it('sanitizes metadata, excludes icons and deduplicates IDs',()=>{
    const fonts=parseCatalog([base,base,{...base,id:'../../evil'},{...base,id:'icon-font',type:'icons'},{...base,id:'bad',weights:['400']}]);
    expect(fonts).toHaveLength(1);expect(fonts[0]?.weights).toEqual([400,700]);
    expect(onlineScripts(fonts[0]!)).toEqual(['hant','latin']);
    expect(parseOnlineFont({...base,family:'bad\nname'})).toBeNull();
    expect(()=>parseCatalog([])).toThrow();
    expect(isFontId(base.id)).toBe(false);
  });
  it('filters locally and excludes installed IDs and equivalent families',()=>{
    const fonts=parseCatalog([base,{...base,id:'other-serif',family:'Another',subsets:['latin']},{...base,id:'alias',family:'Existing'}]);
    expect(filterOnlineFonts(fonts,{text:'',script:'all',category:'serif',target:'hant',excluded:new Set(['other-serif']),excludedFamilies:new Set(['existing'])}).map(x=>x.id)).toEqual(['test-serif']);
    expect(filterOnlineFonts(fonts,{text:'test',script:'hant',category:'all',excluded:new Set()}).map(x=>x.id)).toEqual(['test-serif']);
  });
  it('distinguishes source versions from immutable npm package versions',()=>{
    expect(parseVersions({latest:'5.3.1',latestVariable:'5.3.2'})).toEqual({staticVersion:'5.3.1',variableVersion:'5.3.2'});
    expect(()=>parseVersions({latest:'latest',latestVariable:'v18'})).toThrow();
  });
  it('uses a 24 hour cache with no future timestamps',()=>{
    const s={fetchedAt:100,fonts:[]};
    expect(isCatalogFresh(s,100+CATALOG_TTL-1)).toBe(true);
    expect(isCatalogFresh(s,100+CATALOG_TTL)).toBe(false);
    expect(isCatalogFresh(s,99)).toBe(false);
  });
});

it('aborts the fetch immediately when response headers reject the catalog',async()=>{
  let requestSignal:AbortSignal|undefined;
  try{
    vi.stubGlobal('fetch',vi.fn(async(_url:string,init:RequestInit)=>{requestSignal=init.signal??undefined;return new Response('large',{headers:{'content-length':'9000000'}});}));
    await expect(syncOnlineCatalog()).rejects.toThrow(/過大/);
    expect(requestSignal?.aborted).toBe(true);
    vi.stubGlobal('fetch',vi.fn(async(_url:string,init:RequestInit)=>{requestSignal=init.signal??undefined;return new Response('error',{status:503});}));
    await expect(syncOnlineCatalog()).rejects.toThrow(/503/);
    expect(requestSignal?.aborted).toBe(true);
  }finally{vi.unstubAllGlobals();}
});

it('uses the same-origin gateway only after production transport failure',async()=>{
  try{
    vi.stubEnv('PROD',true);
    const request=vi.fn()
      .mockRejectedValueOnce(new TypeError('Failed to fetch'))
      .mockResolvedValueOnce(new Response(JSON.stringify([base]),{headers:{'content-type':'application/json'}}));
    vi.stubGlobal('fetch',request);
    expect((await syncOnlineCatalog()).fonts.map(f=>f.id)).toEqual([base.id]);
    expect(request.mock.calls.map(c=>c[0])).toEqual(['https://api.fontsource.org/v1/fonts','/api/fontsource/fonts']);
    expect(request.mock.calls[1]?.[1]).toMatchObject({credentials:'omit',referrerPolicy:'no-referrer',redirect:'error'});
  }finally{vi.unstubAllGlobals();vi.unstubAllEnvs();localStorage.removeItem('psg-fontsource-catalog-v1');}
});

it('never retries a cancelled catalog request through the gateway',async()=>{
  try{
    vi.stubEnv('PROD',true);
    const c=new AbortController();
    const request=vi.fn(async()=>{c.abort();throw new DOMException('Cancelled','AbortError');});
    vi.stubGlobal('fetch',request);
    await expect(syncOnlineCatalog(c.signal)).rejects.toThrow(/取消/);
    expect(request).toHaveBeenCalledTimes(1);
  }finally{vi.unstubAllGlobals();vi.unstubAllEnvs();}
});

it('does not accept an HTML fallback page as a font catalog',async()=>{
  try{
    vi.stubEnv('PROD',true);
    const request=vi.fn().mockRejectedValueOnce(new TypeError('Failed to fetch'))
      .mockResolvedValueOnce(new Response('<html>SPA</html>'));
    vi.stubGlobal('fetch',request);
    await expect(syncOnlineCatalog()).rejects.toThrow(/同源備援/);
    expect(request).toHaveBeenCalledTimes(2);
  }finally{vi.unstubAllGlobals();vi.unstubAllEnvs();}
});

it('recovers from upstream HTTP 503 but does not duplicate a rate-limited request',async()=>{
  try{
    vi.stubEnv('PROD',true);
    const request=vi.fn().mockResolvedValueOnce(new Response('unavailable',{status:503}))
      .mockResolvedValueOnce(new Response(JSON.stringify([base])));
    vi.stubGlobal('fetch',request);
    expect((await syncOnlineCatalog()).fonts).toHaveLength(1);
    expect(request).toHaveBeenCalledTimes(2);
    request.mockReset().mockResolvedValueOnce(new Response('rate limited',{status:429}));
    await expect(syncOnlineCatalog()).rejects.toThrow(/429/);
    expect(request).toHaveBeenCalledTimes(1);
  }finally{vi.unstubAllGlobals();vi.unstubAllEnvs();localStorage.removeItem('psg-fontsource-catalog-v1');}
});

describe('published catalog recovery',()=>{
  const fixture=(fetchedAt:number)=>({schema:1,upstream:'https://api.fontsource.org/v1/fonts',fetchedAt,fonts:[base]});
  it('preserves capture time and never treats a published snapshot as a live refresh',()=>{
    const s=parsePublishedCatalog(fixture(100),200);
    expect(s.source).toBe('published');
    expect(s.fetchedAt).toBe(100);
    expect(isCatalogFresh(s,200)).toBe(false);
    expect(()=>parsePublishedCatalog(fixture(201),200)).toThrow();
    expect(()=>parsePublishedCatalog({...fixture(100),upstream:'https://untrusted.example'},200)).toThrow();
    expect(()=>parsePublishedCatalog({...fixture(100),fonts:[]},200)).toThrow();
  });
  it('recovers on cold start, preserves source in storage and does not replace newer cache',async()=>{
    const now=Date.now();
    try{
      localStorage.removeItem(CATALOG_KEY);
      const request=vi.fn(async()=>new Response(JSON.stringify(fixture(now-2000))));
      vi.stubGlobal('fetch',request);
      const first=await readPublishedCatalog();
      expect(first.source).toBe('published');
      expect(readCatalogCache()?.fetchedAt).toBe(now-2000);
      expect(readCatalogCache()?.source).toBe('published');
      expect(request).toHaveBeenCalledWith('/fontsource/catalog-snapshot.json',expect.anything());
      localStorage.setItem(CATALOG_KEY,JSON.stringify({fetchedAt:now-1000,fonts:[base]}));
      const next=await readPublishedCatalog();
      expect(next.fetchedAt).toBe(now-1000);
      expect(next.source).toBeUndefined();
      expect(readCatalogCache()?.fetchedAt).toBe(now-1000);
    }finally{vi.unstubAllGlobals();localStorage.removeItem(CATALOG_KEY);}
  });
  it('rejects a missing snapshot served as SPA HTML without overwriting local cache',async()=>{
    const now=Date.now();
    try{
      localStorage.setItem(CATALOG_KEY,JSON.stringify({fetchedAt:now-1000,fonts:[base]}));
      vi.stubGlobal('fetch',vi.fn(async()=>new Response('<html>SPA</html>')));
      await expect(readPublishedCatalog()).rejects.toThrow(/JSON/);
      expect(readCatalogCache()?.fetchedAt).toBe(now-1000);
    }finally{vi.unstubAllGlobals();localStorage.removeItem(CATALOG_KEY);}
  });
});

it('accepts the actual upstream catalog contract captured in run 48369631127',()=>{
  const actual={id:'42dot-sans',family:'42dot Sans',subsets:['korean','latin'],weights:[300,400,500,600,700,800],styles:['normal'],defSubset:'latin',variable:true,lastModified:'2025-06-02',category:'sans-serif',license:'OFL-1.1',type:'google'};
  const [font]=parseCatalog([actual]);
  expect(font).toMatchObject({id:'42dot-sans',lastModified:'2025-06-02',license:'OFL-1.1'});
  expect(font?.version).toBeUndefined();
  expect(onlineScripts(font!)).toContain('ko');
  expect(parseOnlineFont({...actual,type:'icons'})).toBeNull();
  expect(parseOnlineFont({...actual,id:'../unsafe'})).toBeNull();
  expect(parseOnlineFont({...actual,weights:['400']})).toBeNull();
  expect(parseOnlineFont({...actual,lastModified:'invalid'})?.lastModified).toBeUndefined();
  expect(()=>parseVersions({lastModified:actual.lastModified,license:actual.license})).toThrow();
  const restored=parsePublishedCatalog({schema:1,upstream:'https://api.fontsource.org/v1/fonts',fetchedAt:100,fonts:[font]},200);
  expect(restored.fonts).toEqual([font]);
});
