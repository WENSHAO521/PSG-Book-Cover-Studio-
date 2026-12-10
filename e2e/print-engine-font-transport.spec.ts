import {expect,test,type Request} from '@playwright/test';
import {writeFileSync} from 'node:fs';

test('synthetic full-sheet font transport audit with strict failure preserved',async({page})=>{
  test.skip(process.env.PSG_PRINT_FONT_TRANSPORT!=='1','Dedicated font transport diagnostic');
  test.setTimeout(240_000);
  const report=process.env.PSG_PRINT_FONT_TRANSPORT_REPORT;
  if(!report)throw Error('Missing diagnostic report');
  const active=new Set<Request>();
  const failures:{path:string;reason:string}[]=[];
  const responses:Record<string,number>={};
  let started=0,peak=0,completed=0;
  // Capture only local font asset paths, never credentials, query strings or blobs.
  const pathOf=(r:Request)=>{
    try{
      const url=new URL(r.url());
      if(url.origin!=='http://localhost:5174')return null;
      return /\.(?:woff2?|ttf|otf)$/i.test(url.pathname)?url.pathname:null;
    }catch{return null;}
  };
  page.on('request',r=>{
    if(!pathOf(r))return;
    active.add(r);started++;peak=Math.max(peak,active.size);
  });
  page.on('response',r=>{
    const path=pathOf(r.request());if(!path)return;
    const key=String(r.status());responses[key]=(responses[key]??0)+1;
    if(r.status()>=400)failures.push({path,reason:'HTTP '+r.status()});
  });
  page.on('requestfinished',r=>{if(active.delete(r))completed++;});
  page.on('requestfailed',r=>{
    const path=pathOf(r);
    if(!path)return;
    active.delete(r);failures.push({path,reason:r.failure()?.errorText??'unknown'});
  });
  let result:unknown=null,error:string|null=null;
  try{
    await page.goto('/#/');
    result=await page.evaluate(async()=>{
      const projectUrl='/src/core/project.ts',geometryUrl='/src/core/geometry.ts',sheetUrl='/src/template/Sheet.tsx',snapshotUrl='/src/ui/snapshot.ts';
      const {createProject,bookOf}=await import(projectUrl) as typeof import('../src/core/project');
      const {geometry}=await import(geometryUrl) as typeof import('../src/core/geometry');
      const {Sheet}=await import(sheetUrl) as typeof import('../src/template/Sheet');
      const {renderToCanvas}=await import(snapshotUrl) as typeof import('../src/ui/snapshot');
      const book=bookOf(createProject('sample',undefined,undefined,'tc'),0);
      book.spec={...book.spec,binding:'flapped',trimWidth:148,trimHeight:240,spine:22.6,backFlap:97,frontFlap:97,bleed:3};
      const g=geometry(book.spec,'print');
      const canvas=await renderToCanvas(Sheet({book,mode:'print'}),{pixelRatio:300/96,physicalSizeMm:g.page,background:book.style.palette.paper,select:h=>h.querySelector('.psg-sheet')});
      const result={width:canvas.width,height:canvas.height};
      canvas.width=canvas.height=0;
      return result;
    });
  }catch(e){error=e instanceof Error?e.message:String(e);}
  finally{
    writeFileSync(report,JSON.stringify({schemaVersion:1,status:error?'failed':'rendered',fixture:'synthetic-default-tc-flapped',started,completed,peakConcurrentLocalFontRequests:peak,pending:active.size,responses,failureCount:failures.length,failures:failures.slice(0,100),result,error:error?.slice(0,1000)??null},null,2)+'\n');
  }
  expect(error).toBeNull();
  expect(result).toEqual({width:Math.round(518.6*300/25.4),height:Math.round(246*300/25.4)});
});
