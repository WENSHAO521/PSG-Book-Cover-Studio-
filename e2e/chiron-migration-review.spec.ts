import {expect,test} from '@playwright/test';
import {readFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {bindLocalFontSources,type InstalledFontCatalog} from '../src/interior/epubLocalFontBinding';

test('isolated official Chiron migration preserves aliases and packages exact resources',async({page})=>{
  test.setTimeout(180_000);
  const path=process.env.PSG_CHIRON_MIGRATION_CATALOG;
  test.skip(!path,'Dedicated isolated migration fixture only');
  if(!path)throw Error('Independent candidate catalog required');
  const catalog:InstalledFontCatalog=JSON.parse(readFileSync(path,'utf8'));
  const lock=createHash('sha256').update(readFileSync('package-lock.json')).digest('hex');
  await page.goto('/#/');
  const result=await page.evaluate(async(urls)=>{
    const [{collectEpubFonts},{prepareEpubFontReview,auditEpubFontReview},{buildFixedEpub,fixedFontResources},{libraryFont},{buildEpub},{createProject},{defaultInterior,createChapter}]=await Promise.all([
      import(urls.fonts) as Promise<typeof import('../src/interior/epubFonts')>,
      import(urls.review) as Promise<typeof import('../src/interior/epubFontProvenance')>,
      import(urls.fixed) as Promise<typeof import('../src/interior/epubFixed')>,
      import(urls.library) as Promise<typeof import('../src/core/fontLibrary')>,
      import(urls.epub) as Promise<typeof import('../src/interior/epub')>,
      import(urls.project) as Promise<typeof import('../src/core/project')>,
      import(urls.interior) as Promise<typeof import('../src/core/interior')>
    ]);
    const body='Chiron Sung HK Variable',heading='Chiron Hei HK Variable';
    const registry=['chiron-sung-hk','chiron-hei-hk'].map(id=>({id,family:libraryFont(id)?.family,pkg:libraryFont(id)?.pkg}));
    const html='<div class="ip-book"><h1>香港繁體中文 ABC</h1><p>學術著作與公共行政 Panorama 2026</p></div>';
    const options={rules:[],css:'',body:[body,'serif'],heading:[heading,'sans-serif']};
    const project=createProject('blank');
    project.content.titleLine1='Chiron flow review';
    const interior=defaultInterior('tc');
    Object.assign(interior.layout,{language:'zh-Hant',direction:'horizontal',bodyFont:'serif',headFont:'sans',latinFont:'cjk',fontFaces:{serif:body,sans:heading}});
    interior.chapters=[createChapter('# 香港繁體中文 ABC\n\n學術著作與公共行政 Panorama 2026')];
    project.interior=interior;
    let flow:Awaited<ReturnType<typeof collectEpubFonts>>|undefined;
    const packed=await buildEpub({project,interior,volume:0,collectFonts:async(chapters,opts)=>{
      flow=await collectEpubFonts(chapters,opts);return flow;
    }});
    if(!flow)throw Error('Missing real reflow collector output');
    const fixed=await collectEpubFonts([html],{...options,fixed:true});
    const flowReview=await prepareEpubFontReview(flow),fixedReview=await prepareEpubFontReview(fixed);
    const bytes=await buildFixedEpub({title:'Chiron migration review',identifier:'urn:uuid:00000000-0000-4000-8000-000000000000',language:'zh-Hant',direction:'ltr',width:600,height:800,pages:[{folio:'1',html}],toc:[],...fixedFontResources(fixed)});
    return {registry,flowReview,fixedReview,flowWarnings:flow.warnings,flowErrors:await auditEpubFontReview(packed.bytes,flowReview),fixedWarnings:fixed.warnings,errors:await auditEpubFontReview(bytes,fixedReview)};
  },{fonts:'/src/interior/epubFonts.ts',review:'/src/interior/epubFontProvenance.ts',fixed:'/src/interior/epubFixed.ts',library:'/src/core/fontLibrary.ts',epub:'/src/interior/epub.ts',project:'/src/core/project.ts',interior:'/src/core/interior.ts'});
  expect(result.registry).toEqual([
    {id:'chiron-sung-hk',family:'Chiron Sung HK Variable',pkg:'chiron-sung-hk-webfont-truetype'},
    {id:'chiron-hei-hk',family:'Chiron Hei HK Variable',pkg:'chiron-hei-hk-webfont-truetype'}
  ]);
  expect(result.flowWarnings).toEqual([]);expect(result.flowErrors).toEqual([]);expect(result.fixedWarnings).toEqual([]);expect(result.errors).toEqual([]);
  for(const [mode,review] of [['flow-package',result.flowReview],['fixed-package',result.fixedReview]] as const){
    const binding=bindLocalFontSources(review,catalog,lock);
    expect(binding.rows.length).toBeGreaterThan(0);
    expect(binding.rows.length).toBe(review.assets.reduce((n,a)=>n+a.sources.length,0));
    expect([...new Set(binding.rows.map(r=>r.packageName))]).toEqual(expect.arrayContaining(['chiron-hei-hk-webfont-truetype','chiron-sung-hk-webfont-truetype']));
    expect(binding.rows.every(r=>r.exactByteMatch&&!r.deliveryApproved)).toBe(true);
    console.log(JSON.stringify({mode,assets:review.assets.length,notices:review.notices.length,bound:binding.rows.length,releaseReady:false}));
  }
});
