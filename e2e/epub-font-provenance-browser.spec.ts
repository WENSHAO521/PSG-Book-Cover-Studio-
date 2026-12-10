import {expect,test} from '@playwright/test';
import {readFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {bindLocalFontSources,type InstalledFontCatalog} from '../src/interior/epubLocalFontBinding';

test('actual browser collector matches locked source bytes and both EPUB packages',async({page})=>{
  test.setTimeout(180_000);
  const path=process.env.PSG_INSTALLED_FONT_CATALOG;
  test.skip(!path,'Dedicated installed-catalog fixture only (PSG_INSTALLED_FONT_CATALOG)');
  if(!path)return;
  const catalog:InstalledFontCatalog=JSON.parse(readFileSync(path,'utf8'));
  const lock=createHash('sha256').update(readFileSync('package-lock.json')).digest('hex');
  await page.goto('/#/');
  const result=await page.evaluate(async(urls)=>{
    const [{collectEpubFonts},{prepareEpubFontReview,auditEpubFontReview},{buildEpub},{createProject},{defaultInterior,createChapter},{buildFixedEpub,fixedFontResources}]=await Promise.all([
      import(urls.fonts) as Promise<typeof import('../src/interior/epubFonts')>,
      import(urls.review) as Promise<typeof import('../src/interior/epubFontProvenance')>,
      import(urls.epub) as Promise<typeof import('../src/interior/epub')>,
      import(urls.project) as Promise<typeof import('../src/core/project')>,
      import(urls.interior) as Promise<typeof import('../src/core/interior')>,
      import(urls.fixed) as Promise<typeof import('../src/interior/epubFixed')>
    ]);
    const project=createProject('blank');project.content.titleLine1='Font provenance review';
    const interior=defaultInterior('tc');
    Object.assign(interior.layout,{language:'zh-Hant',direction:'horizontal',bodyFont:'sans',headFont:'serif'});
    interior.chapters=[createChapter('# 標題\n\n正文 中文 ABC。')];
    project.interior=interior;
    let review:Awaited<ReturnType<typeof prepareEpubFontReview>>|undefined;
    let warnings:string[]=[];
    const reflow=await buildEpub({project,interior,volume:0,collectFonts:async(chapters,options)=>{
      const b=await collectEpubFonts(chapters,options);warnings=b.warnings;review=await prepareEpubFontReview(b);return b;
    }});
    if(!review)throw Error('Missing independent collector evidence');
    const reflowErrors=await auditEpubFontReview(reflow.bytes,review);
    const pages=[{folio:'1',html:'<div class="ip-book"><h1>標題</h1><p>正文 中文 ABC。</p></div>'}];
    const b=await collectEpubFonts(pages.map(p=>p.html),{rules:[],css:'',body:['Noto Sans TC','sans-serif'],heading:['Noto Serif TC','serif'],fixed:true});
    const fixedReview=await prepareEpubFontReview(b);
    const fixed=await buildFixedEpub({title:'Fixed review',identifier:'urn:uuid:00000000-0000-4000-8000-000000000000',language:'zh-Hant',direction:'ltr',width:600,height:800,pages,toc:[],...fixedFontResources(b)});
    return {reflow:review,fixed:fixedReview,reflowErrors,fixedErrors:await auditEpubFontReview(fixed,fixedReview),warnings,fixedWarnings:b.warnings};
  },{fonts:'/src/interior/epubFonts.ts',review:'/src/interior/epubFontProvenance.ts',epub:'/src/interior/epub.ts',project:'/src/core/project.ts',interior:'/src/core/interior.ts',fixed:'/src/interior/epubFixed.ts'});
  expect(result.reflowErrors).toEqual([]);expect(result.fixedErrors).toEqual([]);
  for(const [mode,review] of [['reflow',result.reflow],['fixed',result.fixed]] as const){
    expect(review.assets.length).toBeGreaterThan(0);
    const bound=bindLocalFontSources(review,catalog,lock);
    expect(bound.rows.length).toBe(review.assets.reduce((n,a)=>n+a.sources.length,0));
    expect(bound.rows.length).toBeGreaterThan(0);
    expect(bound.rows.every(r=>r.exactByteMatch&&!r.deliveryApproved)).toBe(true);
    console.log(JSON.stringify({mode,assets:review.assets.length,notices:review.notices.length,sourceAssociations:bound.rows.length,packages:[...new Set(bound.rows.map(r=>r.packageName+'@'+r.version))],releaseReady:false}));
  }
  console.log(JSON.stringify({warnings:result.warnings,fixedWarnings:result.fixedWarnings,scope:'Vite development server only',distributionApproved:false}));
});
