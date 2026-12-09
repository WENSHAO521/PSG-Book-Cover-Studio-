import {describe,it,expect,vi} from 'vitest';
import {parseCatalog,parseOnlineFont,parseVersions,filterOnlineFonts,isCatalogFresh,onlineScripts,CATALOG_TTL,syncOnlineCatalog} from '../src/core/onlineFontCatalog';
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
