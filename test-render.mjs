import assert from 'node:assert/strict';
import {spawn} from 'node:child_process';
import {mkdtemp,readFile,writeFile,rm} from 'node:fs/promises';
import {pathToFileURL} from 'node:url';
import {resolve,join} from 'node:path';
import {setTimeout as wait} from 'node:timers/promises';
const browser=process.argv[2];
if(!browser)throw Error('Usage: node test-render.mjs browser');
const interaction="\nawait new Promise((resolve,reject)=>{\n  const timer=setTimeout(()=>reject(Error('Iframe did not initialize')),5000);\n  canvas.addEventListener('load',()=>{clearTimeout(timer);resolve();},{once:true});\n});\nconst check=(value,message)=>{if(!value)throw Error(message);};\ncheck(geo.trim.join(',')==='528,240','Original geometry');\ncheck(doc().querySelector('#ean13-svg rect')?.getAttribute('x')==='9','Original vector barcode');\nvolume('isbn','9791234567896');\ncheck(doc().querySelector('#ean13-svg').getAttribute('aria-label')==='EAN-13 9791234567896','Updated barcode');\nvolume('isbn','9791234567899');\ncheck(!doc().querySelector('#ean13-svg').children.length,'Invalid barcode');\ncheck((await checks()).some(x=>x.status==='error'&&x.message.includes('ISBN')),'ISBN blocking report');\nvolume('isbn','9791234567896');\ncommit(q=>q.authors.push({name:'Kim 李',role:'译',bio:'测试'}));\ncheck(doc().querySelector('.bio-list').children.length===6,'Add contributor');\ncommit(q=>q.authors.pop());\ncheck(doc().querySelector('.bio-list').children.length===5,'Delete contributor');\nvolume('width',148);volume('height',210);\ncheck(geo.page.join(',')==='490,216','Updated geometry');\ncommit(q=>q.volumes.push({...q.volumes[0],name:'下册',isbn:'',isbnState:'pending'}));\nindex=1;paint();\ncheck(doc().querySelector('.studio-volume').textContent==='下册','Volume switching');\nawait writeQueue;\ncheck((await listBooks(catalog)).find(x=>x.id===bookId).project.volumes.length===2,'Saved project recovery');\nconst previousBook=bookId;switchProject(blankProject(base));await writeQueue;\ncheck((await listBooks(catalog)).some(x=>x.id===previousBook && x.project.volumes.length===2 && x.versions.length>0),'New project and revision isolation');\nconst restored=(await listBooks(catalog)).find(x=>x.id===previousBook);bookId=restored.id;history=new History(restored.project);index=0;paint();\ncheck(blankProject(base).authors.length===0&&!blankProject(base).volumes[0].isbn,'New blank book');\ncommit(q=>q.styles['.face .subline']={font:'PSG Missing Font'});\ncheck((await checks()).some(x=>x.status==='error'&&x.message.includes('PSG Missing Font')),'Missing font');\ncommit(q=>{q.styles['.face .subline']={x:900};});\ncheck((await checks()).some(x=>x.message.includes('Overflow')),'Overflow');\nhistory.commit(base);index=0;paint();\nconst exports={};\nfor(const mode of ['print-bleed','marks','proof-bleed','digital-clean'])exports[mode]=await renderDocument(mode);\nconst output=document.createElement('textarea');output.id='fixture-output';output.textContent=JSON.stringify(exports);document.body.append(output);\n";
const dir=await mkdtemp(resolve('dist/smoke-'));
const sizes={'print-bleed':[534,246],marks:[550,262],'proof-bleed':[554,266],'digital-clean':[528,240]};
function run(exe,args,timeout=35000){
  return new Promise((resolve,reject)=>{
    const child=spawn(exe,args,{windowsHide:true});
    let stdout='',stderr='';
    child.stdout.on('data',b=>stdout+=b);child.stderr.on('data',b=>stderr+=b);
    const timer=setTimeout(()=>{child.kill();reject(Error('Process timed out: '+exe+' '+stderr.slice(-700)));},timeout);
    child.on('error',e=>{clearTimeout(timer);reject(e);});
    child.on('exit',code=>{clearTimeout(timer);if(code===0)resolve(stdout);else reject(Error(exe+' '+stderr));});
  });
}
function chromium(...args){
  return run(browser,['--headless=new','--disable-gpu','--user-data-dir='+join(dir,'profile'),...args]);
}
async function runInteraction(url){
  const profile=join(dir,'interaction-profile');
  const child=spawn(browser,['--headless=new','--disable-gpu','--remote-debugging-port=0','--user-data-dir='+profile,url],{windowsHide:true,stdio:'ignore'});
  let socket;
  try{
    let port;
    for(let i=0;i<100&&!port;i++){
      try{port=(await readFile(join(profile,'DevToolsActivePort'),'utf8')).trim().split(/\s+/)[0];}catch{await wait(100);}
    }
    if(!port)throw Error('Chromium DevTools unavailable');
    const tabs=await fetch('http://127.0.0.1:'+port+'/json/list').then(res=>res.json());
    socket=new WebSocket((tabs.find(tab=>tab.url===url)||tabs.find(tab=>tab.type==='page')).webSocketDebuggerUrl);
    await new Promise((resolve,reject)=>{socket.onopen=resolve;socket.onerror=reject;});
    socket.send(JSON.stringify({id:0,method:'Page.navigate',params:{url}}));
    let diagnostic;
    for(let i=1;i<=100;i++){
      const value=await Promise.race([wait(500).then(()=>undefined),new Promise(resolve=>{
        socket.onmessage=event=>{
          const message=JSON.parse(event.data);
          if(message.id===i)resolve(message.result?.result?.value);
        };
        socket.send(JSON.stringify({id:i,method:'Runtime.evaluate',params:{expression:`[document.querySelector('#fixture-output,#fixture-error')?.outerHTML, location.href, document.querySelector('footer')?.textContent, window.fixtureFailure]`,returnByValue:true}}));
      })]);
      if(value?.[0])return value[0];
      if(value)diagnostic=value;
      await wait(50);
    }
    throw Error('Browser interaction timed out: '+JSON.stringify(diagnostic));
  }finally{socket?.close();child.kill();}
}
try {
  const app=await readFile('dist/PSG-Book-Cover-Studio-offline.html','utf8');
  const closing=app.lastIndexOf('</script>'), test=join(dir,'test.html');
  const layerCheck=`
    await showCatalog();
    check(!$('library-page').hidden && $('workspace').hidden,'Dedicated project home');
    check($('library-page').querySelector('.library-proof iframe'),'Rendered cover preview');
    leaveLibrary();
    const migrationDb=await openCatalog({open:(_,version)=>indexedDB.open('psg-migration-test',version)});
    const legacy=new Map([['current',JSON.stringify({...base,title:'First'})],['backup',JSON.stringify({...base,title:'Backup'})]]);
    const keys=[['current','current-id'],['backup','backup-id']];
    await migrateBooks(migrationDb,legacyAdapter(legacy),parseProject,keys);
    await migrateBooks(migrationDb,legacyAdapter(legacy),parseProject,keys);
    check((await listBooks(migrationDb)).length===2 && await activeBook(migrationDb)==='current-id','Both legacy records migrate once');
    migrationDb.close();
    function legacyAdapter(entries){return {getItem:key=>entries.get(key)};}
    check(doc().querySelectorAll('#main-jacket [data-psg-logo] svg').length===2,'Default cover and spine marks');
    addArtwork('PSG'); const first=artworkId;
    addArtwork('Custom', 'data:image/svg+xml;base64,'+btoa('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1 1"><path d="M0 0h1v1H0z"/></svg>'));
    const second=artworkId;
    commit(q=>{q.layers.reverse();q.layers[0].x=140;});
    const rendered=[...doc().querySelectorAll('#main-jacket [data-artwork]')];
    check(rendered.map(x=>x.dataset.artwork).join(',')===[second,first].join(','),'Layer stacking');
    check(Math.abs(parseFloat(rendered[0].style.left)/(593/240)-140)<.01,'Layer geometry');
    check((await renderDocument('print-bleed')).includes('data-artwork="'+first+'"'),'Standalone export includes artwork');
    history.commit(base);index=0;paint();
  `;
  const instrument='\ntry{'+interaction.replace('const exports={};',layerCheck+'\nconst exports={};')+'\n}catch(error){const el=document.createElement("pre");el.id="fixture-error";el.textContent=error.stack;document.body.append(el);}\n';
  await writeFile(test,app.slice(0,closing)+instrument+app.slice(closing).replace('</script>','</script><script>addEventListener("error",e=>window.fixtureFailure=e.message);addEventListener("unhandledrejection",e=>window.fixtureFailure=String(e.reason));</script>'));
  const dom=await runInteraction(pathToFileURL(test).href+'?fonts=local&view=editor');
  const fixture=dom.match(/<textarea id="fixture-output">([\s\S]+?)<\/textarea>/)?.[1];
  assert.ok(fixture,dom.match(/<pre id="fixture-error">([\s\S]+?)<\/pre>/)?.[1]||'Browser interaction did not finish: '+dom.split('<footer>')[1]?.split('</footer>')[0]);
  const exports=JSON.parse(fixture.replaceAll('&lt;','<').replaceAll('&gt;','>').replaceAll('&amp;','&'));
  if(process.env.PSG_TEST_OUTPUT==='1'){
    const source=join(dir,'engine-fixtures.json');
    await writeFile(source,JSON.stringify(exports));
    console.log(await run('python',['test-output.py',browser,source],180000));
  }
  for(const [mode,html] of Object.entries(exports)){
    const cover=join(dir,mode+'.html'),pdf=join(dir,mode+'.pdf');
    await writeFile(cover,html);
    await chromium('--no-pdf-header-footer','--print-to-pdf='+pdf,pathToFileURL(cover).href);
    const settings=Object.fromEntries([...html.matchAll(/data-psg-(page|trim|offset|bleed|mode)="([^"]+)"/g)].map(([,key,val])=>['psg'+key[0].toUpperCase()+key.slice(1),val]));
    assert.deepEqual(settings.psgPage.split(',').map(Number),sizes[mode]);
    await writeFile(pdf+'.geometry.json',JSON.stringify(settings));
    const audit=JSON.parse(await run('python',['prepress.py',pdf,'--boxes',join(dir,mode+'-boxed.pdf')]));
    assert.equal(audit.pages,1);assert.ok(audit.searchable_characters>100);
    console.log(mode,JSON.stringify({media_mm:audit.media_mm,pages:audit.pages,
      boxes:audit.pdf_boxes_written,characters:audit.searchable_characters,
      embeddedFonts:audit.fonts.filter(font=>font.embedded).length,fonts:audit.fonts.length}));
  }
  console.log('Offline interaction checks passed');
} finally {
  await rm(dir,{recursive:true,force:true,maxRetries:2,retryDelay:200}).catch(()=>{});
}
