import {initialVolume, themes, dimensions, checkProject, parseProject, History, imageData, volumeMarkStyles} from './model.js';
import {regions, defaults, blankProject, prepareSource, render, inspect, standalone} from './renderer.js';
import {labels} from './labels.js';
import {zip} from './archive.js';
import {openCatalog,listBooks,activeBook,setActiveBook,storeBook,migrateBooks} from './catalog.js';
import {mountLibrary} from './library-view.js';
import {exportModes,localOutputAvailable,requestOutput} from './export-center.js';
const $=id=>document.getElementById(id);
const canvas=$('canvas'), viewport=$('viewport'), properties=$('properties');
const key='psg-cover-project-v1';
const backupKey=key+'-previous';
const sampleTitle='中国发展战略与政策实践';
const source=await fetch('./original.html').then(r=>{if(!r.ok)throw Error('Template unavailable');return r.text();});
const original=new DOMParser().parseFromString(source,'text/html');
const googleFonts=navigator.onLine && new URLSearchParams(location.search).get('fonts')!=='local';
if(googleFonts){
  const stylesheet=document.createElement('link');
  stylesheet.rel='stylesheet';
  stylesheet.href='https://fonts.googleapis.com/css2?family=IBM+Plex+Mono:wght@400;500&family=Noto+Sans+SC:wght@400;500;600;700&family=Noto+Sans+TC:wght@400;500;600;700&display=swap';
  document.head.append(stylesheet);
}
const coverSource=prepareSource(source,{googleFonts});
const previewSource=prepareSource(source);
const base=defaults(original);base.volumes=[initialVolume];
const locale=navigator.language||'';
let history=new History(base), index=0, section='book', selected='', zoom='fit', guides=false,
  language=/^zh-(Hant|TW|HK|MO)/i.test(locale)?1:/^zh/i.test(locale)?0:2, geo;
let saved='ready';
let artworkId;
let catalog,bookId,writeQueue=Promise.resolve();
try {
  const preference=localStorage.getItem('psg-cover-language');
  if(preference!==null&&['0','1','2'].includes(preference))language=Number(preference);
  const cached=localStorage.getItem(key);
  if(cached){history=new History(parseProject(cached));saved='recovered';}
} catch { saved='saveFail'; }
try{
  catalog=await openCatalog();
  await migrateBooks(catalog,localStorage,parseProject,[[key,'legacy-current'],[backupKey,'legacy-previous']]);
  const active=await activeBook(catalog);
  const record=(await listBooks(catalog)).find(book=>book.id===active&&book.status==='active');
  if(record){bookId=record.id;history=new History(parseProject(JSON.stringify(record.project)));saved='recovered';}
  else{history=new History(base);saved='ready';}
}catch{catalog=undefined;saved='catalogUnavailable';}
const t=k=>labels[k]?.[language]||k;
const p=()=>history.present;
const v=()=>p().volumes[index];
const doc=()=>canvas.contentDocument;
function node(tag,text){const el=document.createElement(tag);if(text!==undefined)el.textContent=text;return el;}
function button(label,fn){const el=node('button',t(label));el.type='button';el.onclick=()=>Promise.resolve().then(fn).catch(e=>report([{status:'error',message:e.message}]));return el;}
function field(label,value,fn,opts={}){
  const wrapper=node('label',t(label));
  const input=node(opts.options?'select':opts.area?'textarea':'input');
  if(opts.options){for(const entry of opts.options){const [val,name]=Array.isArray(entry)?entry:[entry,t(entry)];const opt=node('option',name);opt.value=val;input.append(opt);}}
  else if(opts.type)input.type=opts.type;
  if(opts.type==='checkbox')input.checked=!!value;else input.value=value??'';
  if(opts.type==='number'){input.min=opts.min??'-1000';input.max=opts.max??'1000';input.step='any';}
  if(opts.placeholder)input.placeholder=opts.placeholder;
  input.disabled=!!opts.disabled;
  input.onchange=()=>{if(opts.type==='number'&&input.value!==''&&!input.reportValidity())return;fn(opts.type==='checkbox'?input.checked:opts.type==='number'&&input.value!==''?Number(input.value):input.value);};
  wrapper.append(input);return wrapper;
}
function row(...buttons){const el=node('div');el.className='row';el.append(...buttons);return el;}
function commit(update){
  const next=structuredClone(p());update(next);
  try { history.commit(parseProject(JSON.stringify(next))); } catch(e){report([{status:'error',message:e.message}]);return;}
  refresh();
}
function persist(){
  if(!catalog){try{localStorage.setItem(key,JSON.stringify(p()));saved='autosave';}catch{saved='saveFail';}return;}
  bookId??=crypto.randomUUID();
  const record={id:bookId,project:structuredClone(p()),status:'active'};
  saved='saving';
  writeQueue=writeQueue.catch(()=>{}).then(async()=>{
    await storeBook(catalog,record);
    await setActiveBook(catalog,record.id);
  });
  const pending=writeQueue;
  pending.then(()=>{if(writeQueue===pending){saved='autosave';$('save').textContent=t(saved);}},
    ()=>{if(writeQueue===pending){saved='saveFail';$('save').textContent=t(saved);}});
}
function refresh(){index=Math.min(index,p().volumes.length-1);persist();paint();controls();}
function volume(key,val){commit(q=>q.volumes[index][key]=val);}
function shared(key,val){commit(q=>q[key]=val);}
function textFor(sel){return p().fields[sel]??original.querySelector(sel)?.innerText??original.querySelector(sel)?.textContent.trim()??'';}
function textField(label,sel,area=false){return field(label,textFor(sel),s=>commit(q=>q.fields[sel]=s),{area});}
function paint(){
  if(!canvas.contentWindow.studioCover)return;
  geo=render(doc(),canvas.contentWindow.studioCover,p(),original,index,guides?'proof-bleed':'print-bleed');
  const stage=doc().querySelector('#print-stage');
  const sheet=doc().querySelector('#print-sheet');
  stage.style.cssText='position:absolute;left:0;top:0;margin:0';
  const j=doc().querySelector('#main-jacket');
  j.querySelectorAll('[style]').forEach(el=>{el.style.outline='';el.style.outlineOffset='';});
  const target=selected&&doc().querySelector(selected);
  if(target){target.style.outline='1px dashed #267bdb';target.style.outlineOffset='1px';}
  if(section==='layers'){
    const artwork=[...j.querySelectorAll('[data-artwork]')].find(el=>el.dataset.artwork===artworkId);
    if(artwork)artwork.style.outline='2px solid #447fff';
  }
  const trim=doc().querySelector('#trim-area');
  sheet.style.cssText=`width:${geo.page[0]*593/240}px;height:${geo.page[1]*593/240}px;background:#fff;position:relative;overflow:hidden`;
  trim.style.cssText=`position:absolute;left:${geo.offset*593/240}px;top:${geo.offset*593/240}px`;
  const overlay=doc().querySelector('#proof-overlay');
  overlay.style.display=guides?'block':'none';
  resize();
  $('geometry').textContent=geo.trim.join(' × ')+' mm  ·  '+ dimensions(v()).page.join(' × ')+' mm (+ bleed)';
  $('save').textContent=t(saved);
  const errs=checkProject(p(),index).filter(x=>x.status==='error').length;
  $('status').textContent=errs?t('errors')+' '+errs:t('check')+' · '+t('ready');
}
function resize(){
  if(!geo)return;
  const w=geo.page[0]*593/240,h=geo.page[1]*593/240;
  const z=zoom==='fit'?Math.max(.05,Math.min((viewport.clientWidth-48)/w,(viewport.clientHeight-48)/h,1.53)):zoom;
  canvas.style.width=w+'px';canvas.style.height=h+'px';canvas.style.transform='scale('+z+')';
  $('sheet').style.width=(w*z)+'px';$('sheet').style.height=(h*z)+'px';
  $('zoom').textContent=Math.round(z/(96/25.4/(593/240))*100)+'%';
}
function optionMenu(key,items){
  const d=node('details'), s=node('summary',t(key)), menu=node('div');
  menu.append(...items.map(([label,fn])=>button(label,()=>{d.open=false;return fn();})));d.append(s,menu);return d;
}
function download(contents,name,type){
  const anchor=node('a');anchor.href=URL.createObjectURL(contents instanceof Blob?contents:new Blob([contents],{type}));anchor.download=name;anchor.click();setTimeout(()=>URL.revokeObjectURL(anchor.href),30000);
}
function filename(){return ((p().title||'PSG-cover')+(v().name?' '+v().name:'')).replace(/[<>:"/\\|?*\x00-\x1f]/g,'_').slice(0,110);}
function readFile(accept,handler){
  const input=$('file');input.accept=accept;input.value='';input.onchange=async()=>{try{if(input.files[0])await handler(input.files[0]);}catch(e){report([{status:'error',message:e.message}]);}};input.click();
}
const save=()=>download(JSON.stringify(p(),null,2),filename()+'.psg.json','application/json');
function report(results){
  $('report-title').textContent=t('check');
  $('report-list').replaceChildren(...results.map(x=>{const el=node('li',x.status.toUpperCase()+' · '+x.message);el.className=x.status;return el;}));
  if(!$('report').open)$('report').showModal();
}
async function waitForCoverAssets(document){
  await Promise.all([document.fonts.ready,...[...document.querySelectorAll('#main-jacket img')].map(img=>img.decode().catch(()=>{}))]);
}
async function checks(){const d=doc();await waitForCoverAssets(d);return [...checkProject(p(),index),...inspect(d,p())];}
async function output(mode, type){
  const results=await checks();
  if((mode==='print-bleed'||mode==='marks')&&results.some(x=>x.status==='error')){
    report(results);return;
  }
  const html=await renderDocument(mode);
  if(type==='html'){download(html,filename()+'.html','text/html');return;}
  printFallback(html);
}
function printFallback(html){
  const printFrame=node('iframe');
  printFrame.style.cssText='position:fixed;left:-10000px;top:0;width:1600px;height:900px';
  printFrame.onload=async()=>{await printFrame.contentDocument.fonts.ready;printFrame.contentWindow.focus();printFrame.contentWindow.print();setTimeout(()=>printFrame.remove(),120000);};
  printFrame.srcdoc=html;document.body.append(printFrame);
}
function showExportCenter(){
  const snapshot=p(), current=index, available=localOutputAvailable(location);
  const settings={mode:exportModes[0],format:'pdf',dpi:300,quality:90,transparent:false,all:false,bundle:false,name:filename()};
  const summary=node('p'), progress=node('p');
  progress.setAttribute('role','status');
  const update=(key,value)=>{settings[key]=value;drawSummary();};
  const drawSummary=()=>{
    const selected=settings.all?snapshot.volumes:[snapshot.volumes[current]];
    summary.textContent=selected.map(item=>dimensions(item,settings.mode).page.join(' × ')+' mm').join(' / ');
  };
  let controller;
  const submit=button('generate',async()=>{
    controller=new AbortController();const signal=controller.signal;
    submit.disabled=true;progress.textContent=t('generating');
    try{
      const options={...settings};
      const indexes=options.all?snapshot.volumes.map((_,i)=>i):[current];
      const documents=[];
      for(const i of indexes){
        const validation=[];
        const html=await renderDocument(options.mode,i,snapshot,validation);
        const results=[...checkProject(snapshot,i),...validation];
        if(['print-bleed','marks'].includes(options.mode)&&results.some(item=>item.status==='error')){
          progress.textContent=results.filter(item=>item.status==='error').map(item=>item.message).join(' / ');
          return;
        }
        signal.throwIfAborted();
        documents.push({name:options.name+(options.all?' '+(snapshot.volumes[i].name||i+1):''),html});
      }
      const blob=await requestOutput({...options,documents},signal);
      download(blob,options.name+(options.bundle||documents.length>1?'.zip':'.'+options.format),blob.type);
      progress.textContent=t('exportReady');
    }catch(error){progress.textContent=signal.aborted?t('cancelled'):error.message;}
    finally{submit.disabled=false;controller=undefined;}
  });
  submit.disabled=!available;
  const close=$('report');
  close.addEventListener('close',()=>controller?.abort(),{once:true});
  $('report-title').textContent=t('outputCenter');
  $('report-list').replaceChildren(
    field('format','pdf',value=>update('format',value),{options:['pdf','svg','png','tiff','jpeg']}),
    field('outputMode',settings.mode,value=>update('mode',value),{options:exportModes.map((mode,i)=>[mode,t(['print','marks','proof','digital'][i])])}),
    field('outputDpi',300,value=>update('dpi',value),{options:[150,300,600]}),
    field('jpegQuality',90,value=>update('quality',value||90),{type:'number',min:1,max:100}),
    field('transparentPNG',false,value=>update('transparent',value),{type:'checkbox'}),
    field('name',settings.name,value=>update('name',value.trim()||filename())),
    field('allVolumes',false,value=>update('all',value),{type:'checkbox'}),
    field('reportBundle',true,value=>update('bundle',value),{type:'checkbox'}),
    summary,progress,row(submit,button('cancelExport',()=>controller?.abort()),button('printBackup',()=>{close.close();return output(settings.mode,'print');})));
  drawSummary();
  if(!available)progress.textContent=t('helperRequired');
  if(!close.open)close.showModal();
}
async function renderDocument(mode, volumeIndex=index, project=p(), validation){
  const printFrame=node('iframe');
  printFrame.style.cssText='position:fixed;left:-10000px;top:0;width:1600px;height:900px';
  const mounted=new Promise(resolve=>printFrame.onload=resolve);
  printFrame.srcdoc=coverSource;document.body.append(printFrame);
  try {
    await mounted;
    const d=printFrame.contentDocument;
    const g=render(d,printFrame.contentWindow.studioCover,project,original,volumeIndex,mode,false);
    await waitForCoverAssets(d);
    if(validation)validation.push(...inspect(d,project));
    return standalone(d,g,mode);
  } finally {printFrame.remove();}
}
function barcode(){
  const svg=doc().querySelector('#ean13-svg');
  if(!svg.children.length){report([{status:'warning',message:'No visible valid barcode / 无可见有效条形码'}]);return;}
  const copy=svg.cloneNode(true);copy.setAttribute('xmlns','http://www.w3.org/2000/svg');copy.removeAttribute('class');
  download(copy.outerHTML,filename()+'-EAN13.svg','image/svg+xml');
}
function goto(key){section=key;selected=regions[key]?.[0]||'';$('workspace').dataset.drawer='properties';controls();paint();}
function controls(){
  $('language').value=language;document.documentElement.lang=['zh-Hans','zh-Hant','en'][language];
  $('menus').replaceChildren(
    optionMenu('file',[['newBlank',()=>startProject(blankProject(base))],['newSample',()=>startProject(base)],['open',openProject],['recoverPrevious',recoverPrevious],['save',save]]),
    optionMenu('edit',[['undo',()=>{history.undo();refresh();}],['redo',()=>{history.redo();refresh();}]]),
    optionMenu('template',[...Object.keys(themes).map(k=>[k,()=>shared('theme',k)]),['saveDesign',()=>download(JSON.stringify({version:1,theme:p().theme,styles:p().styles,brush:p().brush,paper:p().paper,accent:p().accent,logo:p().logo,fonts:p().fonts},null,2),'psg-design.json','application/json')],['importDesign',()=>readFile('.json',async f=>{const q=JSON.parse(await f.text());if(q.version!==1||!Object.hasOwn(themes,q.theme))throw Error('Unsupported template');commit(n=>Object.assign(n,Object.fromEntries(['theme','styles','brush','paper','accent','logo','fonts'].filter(k=>Object.hasOwn(q,k)).map(k=>[k,q[k]]))));})]]),
    optionMenu('view',[['fit',()=>{zoom='fit';resize();}],['100%',()=>{zoom=96/25.4/(593/240);resize();}],['full',()=>viewport.requestFullscreen()],['guides',()=>{guides=!guides;paint();}],['appearance',showAppearance]]),
    optionMenu('tools',[['isbn',()=>goto('isbn')],['estimate',()=>goto('format')],['barcode',barcode]]),
    optionMenu('export',[['outputCenter',showExportCenter],['check',async()=>report(await checks())],['html',()=>output('print-bleed','html')],['batch',batch],['barcode',barcode]])
  );
  $('active-project').textContent=(p().title??sampleTitle).trim()||t('untitledProject');
  $('active-volume').textContent=v().name;
  $('project-actions').replaceChildren(button('viewSample',()=>reportSample()),button('open',openProject),button('save',save));
  $('project-actions').prepend(button('catalog',showCatalog));
  const exportButton=button('outputCenter',showExportCenter);exportButton.className='studio-export';
  $('project-actions').append(exportButton);
  const back=button('editor',leaveLibrary);back.id='library-back';back.hidden=$('library-page').hidden;
  $('library-back')?.remove();$('language').before(back);
  $('toolbar').replaceChildren(button('−',()=>{zoom=Math.max(.05,currentZoom()/1.25);resize();}),button('+',()=>{zoom=Math.min(8,currentZoom()*1.25);resize();}),button('fit',()=>{zoom='fit';resize();}),button('guides',()=>{guides=!guides;paint();}),button('full',()=>viewport.requestFullscreen()));
  const action=button('addImage',addImage);action.className='primary';
  $('toolbar').append(action,button('officialLogo',()=>addArtwork(t('officialLogo'))),button('save',save));
  $('toolbar').append(button('watermark',()=>goto('watermark')),button('font',()=>goto('fonts')));
  for(const [label,panel] of [['projectPanels','sections'],['propertyPanel','properties']]){
    const toggle=button(label,()=>{
      const shown=$('workspace').dataset.drawer===panel?'':panel;
      $('workspace').dataset.drawer=shown;
      $('toolbar').querySelectorAll('[aria-controls]').forEach(control=>control.setAttribute('aria-expanded',String(control.getAttribute('aria-controls')===shown)));
      if(shown)$(shown).querySelector('button,input,select')?.focus();
    });
    toggle.className='drawer-toggle';toggle.setAttribute('aria-controls',panel);
    toggle.setAttribute('aria-expanded',String($('workspace').dataset.drawer===panel));$('toolbar').append(toggle);
  }
  $('sections').replaceChildren(...[
    ['bookGroup','book','authors','publisher','isbn','project'],
    ['coverGroup','front','spine','back','frontFlap','backFlap'],
    ['designGroup','layers','format','visual','watermark','fonts']
  ].map(([title,...keys])=>{
    const group=node('section');group.append(node('h2',t(title)));
    keys.forEach(k=>{const el=button(k,()=>goto(k));el.setAttribute('aria-current',section===k);group.append(el);});
    return group;
  }));
  properties.replaceChildren(node('h2',t(section)));
  if(regions[section]){elementPanel();return;}
  ({book,authors,publisher,isbn:codes,format,visual,project,layers,watermark,fonts})[section]();
}
function currentZoom(){return zoom==='fit'?parseFloat(canvas.style.transform.slice(6)):zoom;}
function switchProject(project){
  leaveLibrary();
  if(catalog){
    bookId=crypto.randomUUID();history=new History(project);index=0;goto('book');refresh();return;
  }
  try{localStorage.setItem(backupKey,JSON.stringify(p()));}
  catch{throw Error(t('backupFailed'));}
  history.commit(project);index=0;goto('book');refresh();
}
function startProject(project){if(confirm(t('new')+'?'))switchProject(project);}
function openProject(){readFile('.json',async f=>switchProject(parseProject(await f.text())));}
function recoverPrevious(){
  if(catalog)return showCatalog();
  const backup=localStorage.getItem(backupKey);
  if(!backup){report([{status:'warning',message:t('noBackup')}]);return;}
  if(confirm(t('recoverPrevious')+'?'))switchProject(parseProject(backup));
}
function leaveLibrary(){
  $('library-page').hidden=true;
  $('library-page').replaceChildren();
  $('workspace').hidden=false;
  document.querySelector('footer').hidden=false;
  $('library-back').hidden=true;
  resize();
}
function libraryPreview(container,project,title){
  const frame=node('iframe');
  frame.title=title;frame.loading='lazy';frame.tabIndex=-1;
  frame.onload=()=>{
    if(!frame.isConnected)return;
    const d=frame.contentDocument,api=frame.contentWindow.studioCover;
    if(!api)return;
    render(d,api,project,original,0,'digital-clean');
    d.body.replaceChildren(d.querySelector('#main-jacket'));
    d.body.style.cssText='margin:0;overflow:hidden;display:block;background:white';
    const jacket=d.querySelector('#main-jacket'),face=jacket.querySelector('.face');
    const width=face.offsetWidth,height=face.offsetHeight;
    if(!width||!height)return;
    const scale=Math.min(container.clientWidth/width,container.clientHeight/height);
    const x=(container.clientWidth-width*scale)/2-face.offsetLeft*scale;
    const y=(container.clientHeight-height*scale)/2;
    Object.assign(jacket.style,{margin:'0',transformOrigin:'0 0',transform:'translate('+x+'px,'+y+'px) scale('+scale+')'});
    jacket.querySelectorAll('[data-panel]').forEach(panel=>{if(panel!==face)panel.style.visibility='hidden';});
    const clip='inset(0 '+Math.max(0,jacket.offsetWidth-face.offsetLeft-width)+'px 0 '+face.offsetLeft+'px)';
    jacket.style.clipPath=clip;
  };
  frame.srcdoc=previewSource;
  container.append(frame);
}
async function showCatalog(){
  await writeQueue.catch(()=>{});
  const books=catalog?await listBooks(catalog):[];
  const page=$('library-page');
  page.hidden=false;$('workspace').hidden=true;document.querySelector('footer').hidden=true;$('library-back').hidden=false;
  mountLibrary(page,{books,t,sample:{status:'active',sample:true,updated:0,project:{...base,title:sampleTitle}},preview:libraryPreview,
    actions:{
      create:()=>startProject(blankProject(base)),
      import:openProject,
      sample:reportSample,
      error:error=>report([{status:'error',message:error.message}]),
      open:async book=>{
        await setActiveBook(catalog,book.id);bookId=book.id;
        history=new History(parseProject(JSON.stringify(book.project)));index=0;saved='recovered';
        leaveLibrary();goto('book');
      },
      duplicate:book=>switchProject(book.project),
      restore:prior=>switchProject(prior.project),
      rename:async book=>{
        const title=prompt(t('renameBook'),book.project.title??sampleTitle)?.trim();
        if(!title)return;
        await storeBook(catalog,{...book,project:{...book.project,title}});
        if(bookId===book.id){history=new History({...p(),title});controls();}
        await showCatalog();
      },
      status:async(book,status)=>{
        await storeBook(catalog,{...book,status},{checkpoint:false});
        if(bookId===book.id){bookId=undefined;history=new History(base);index=0;await setActiveBook(catalog,null);goto('book');}
        await showCatalog();
      }
    }
  });
}
function applyAppearance(settings){
  document.documentElement.dataset.theme=settings.theme==='dark'?'dark':'light';
  for(const side of ['left','right']){
    const width=settings[side];
    if(Number.isFinite(width)&&width>=120&&width<=420)document.documentElement.style.setProperty('--'+side+'-panel',width+'px');
  }
}
let appearance={theme:'light',left:172,right:280};
try{Object.assign(appearance,JSON.parse(localStorage.getItem('psg-cover-appearance')));}catch{}
applyAppearance(appearance);
function showAppearance(){
  const update=(key,value)=>{
    appearance[key]=value;applyAppearance(appearance);
    try{localStorage.setItem('psg-cover-appearance',JSON.stringify(appearance));}catch{}
  };
  $('report-title').textContent=t('appearance');
  $('report-list').replaceChildren(
    field('appearance',appearance.theme,value=>update('theme',value),{options:['light','dark']}),
    ...['left','right'].map(key=>field(key+' px',appearance[key],value=>update(key,value),{type:'number',min:120,max:420})));
  if(!$('report').open)$('report').showModal();
}
function reportSample(){
  $('report-title').textContent=t('viewSample');
  $('report-list').replaceChildren(node('li',sampleTitle),node('li',t('sampleHint')));
  const actions=row(button('downloadOriginal',()=>download(source,'PSG-original-cover.html','text/html')),
    button('newSample',()=>{if(confirm(t('newSample')+'?')){switchProject(base);$('report').close();}}));
  const entry=node('li');entry.append(actions);$('report-list').append(entry);
  if(!$('report').open)$('report').showModal();
}
function book(){
  properties.append(field('title',p().title??'中国发展战略与政策实践',s=>commit(q=>{q.title=s;q.fields['.s-title']=s;const lines=s.split('\n');q.fields['.face .line1']=lines[0];q.fields['.face .line2']=lines.slice(1).join(' ');}),{area:true}),
    textField('subtitle','.face .subline'),textField('pinyin','.face .pinyin',true),
    ...['en','series','seriesNo','language','subject'].map(k=>field(k,p()[k],s=>shared(k,s))),
    textField('shelf','.meta > div:nth-child(3)'));
}
function authors(){
  properties.append(field('credit',p().credit??'编著',s=>shared('credit',s)),button('add',()=>commit(q=>q.authors.push({name:'',role:'',bio:''}))));
  p().authors.forEach((a,i)=>{
    const panel=node('fieldset');panel.append(node('legend',a.name||String(i+1)));
    panel.draggable=true;panel.ondragstart=e=>e.dataTransfer.setData('text/plain',String(i));panel.ondragover=e=>e.preventDefault();
    panel.ondrop=e=>{e.preventDefault();const n=e.dataTransfer.getData('text/plain');if(/^\d+$/.test(n)&&Number(n)<p().authors.length)reorder(Number(n),i);};
    const move=(offset)=>{if(i+offset>=0&&i+offset<p().authors.length)reorder(i,i+offset);};
    for(const k of ['name','role','bio'])panel.append(field(k,a[k],s=>commit(q=>q.authors[i][k]=s),{area:k==='bio'}));
    panel.append(row(button('↑',()=>move(-1)),button('↓',()=>move(1)),button('remove',()=>commit(q=>q.authors.splice(i,1)))));
    properties.append(panel);
  });
}
function reorder(from,to){if(from!==to)commit(q=>q.authors.splice(to,0,...q.authors.splice(from,1)));}
function asset(accept,cb){readFile(accept,async f=>{
  if(f.size>8*1024*1024)throw Error('Maximum asset size: 8 MiB');
  const reader=new FileReader();
  const data=await new Promise((resolve,reject)=>{reader.onload=()=>resolve(reader.result);reader.onerror=reject;reader.readAsDataURL(f);});
  await cb(f,data);
});}
function addImage(){
  asset('.svg,.png,.jpg,.jpeg,.webp',async(f,data)=>{
    if(!imageData(data))throw Error('Unsupported image format');
    const image=new Image();image.src=data;await image.decode();
    const aspect=image.naturalWidth/image.naturalHeight;
    addArtwork(f.name,data,Number.isFinite(aspect)&&aspect>0?aspect:1);
  });
}
function addArtwork(name,data,aspect=1){
  const geometry=dimensions(v());
  const width=Math.min(34,34*aspect),height=width/aspect;
  artworkId=crypto.randomUUID();section='layers';selected='';
  commit(q=>q.layers.push({id:artworkId,name,data,official:!data,
    x:geometry.back+v().width+v().spine+(v().width-width)/2,
    y:(v().height-height)/2,width,height}));
}
function layers(){
  const list=p().layers??[];
  const toolbar=row(button('addImage',addImage),button('officialLogo',()=>addArtwork(t('officialLogo'))));
  properties.append(toolbar,node('p',t('layerHint')));
  const stack=node('div');stack.className='layer-list';
  for(const layer of [...list].reverse()){
    const item=button((layer.hidden?'◌  ':'▧  ')+layer.name,()=>{artworkId=layer.id;paint();controls();});
    item.setAttribute('aria-current',layer.id===artworkId);
    item.draggable=true;
    item.ondragstart=e=>e.dataTransfer.setData('application/x-psg-artwork',layer.id);
    item.ondragover=e=>{if(e.dataTransfer.types.includes('application/x-psg-artwork'))e.preventDefault();};
    item.ondrop=e=>{
      e.preventDefault();
      const id=e.dataTransfer.getData('application/x-psg-artwork'), from=list.findIndex(l=>l.id===id);
      if(from<0||id===layer.id)return;
      artworkId=id;
      commit(q=>q.layers.splice(list.indexOf(layer),0,...q.layers.splice(from,1)));
    };
    stack.append(item);
  }
  properties.append(stack);
  const index=list.findIndex(x=>x.id===artworkId), layer=list[index];
  if(!layer)return;
  const edit=(key,value)=>commit(q=>{q.layers[index][key]=value;});
  const shift=delta=>commit(q=>q.layers.splice(index+delta,0,...q.layers.splice(index,1)));
  const up=button('layerUp',()=>shift(1)),down=button('layerDown',()=>shift(-1));
  up.disabled=index===list.length-1;down.disabled=index===0;
  properties.append(row(up,down,button('remove',()=>commit(q=>q.layers.splice(index,1)))),
    field('name',layer.name,s=>edit('name',s)),field('hidden',layer.hidden,s=>edit('hidden',s),{type:'checkbox'}),
    field('lock',layer.locked,s=>edit('locked',s),{type:'checkbox'}));
  for(const key of ['x','y','width','height']){
    const size=key==='width'||key==='height';
    properties.append(field(t(key)+' · mm',layer[key],s=>{if(typeof s==='number')edit(key,s);},
      {type:'number',min:size?.1:-1000,max:10000,disabled:layer.locked}));
  }
}
function publisher(){
  properties.append(field('pressZh',p().pressZh??'全景學術集團有限公司',s=>commit(q=>{q.pressZh=s;q.fields['.name-zh']=s;q.fields['.sp-zh']=s;})),
    field('pressEn',textFor('.name-en'),s=>commit(q=>{q.fields['.name-en']=s;q.fields['.sp-en']=s;})),
    textField('distribution','.meta > div:nth-child(1)'),textField('design','.meta > div:nth-child(2)'),textField('url','.press-url'),
    ...['brand','date','edition','impression','copyright'].map(k=>field(k,p()[k],s=>shared(k,s))),
    field('price',v().price,s=>volume('price',s)),field('currency',v().currency,s=>volume('currency',s),{placeholder:'CNY, HKD, EUR, USD, KRW, JPY, GBP'}),
    field('priceMode',v().priceMode,s=>volume('priceMode',s),{options:['single','set','none','hidden']}),
    field(t('set')+' · '+t('price'),p().setPrice,s=>shared('setPrice',s)),
    row(button('logo',()=>asset('.svg,.png,.jpg,.jpeg',(_f,d)=>shared('logo',d))),button('reset',()=>shared('logo',null))));
}
function codes(){
  properties.append(field('ISBN-13',v().isbn,s=>volume('isbn',s)),field('ISBN',v().isbnState,s=>volume('isbnState',s),{options:['visible','hidden',['pending',t('blank')]]}),field('ISBN · '+t('set'),p().setISBN,s=>shared('setISBN',s)));
  for(const [k,label,min,max] of [['barcodeWidth','Barcode width (mm)',25,70],['quietLeft','Left quiet zone (modules)',11,30],['quietRight','Right quiet zone (modules)',7,30]])
    properties.append(field(label,v()[k],s=>volume(k,s),{type:'number',min,max}));
  for(const item of checkProject(p(),index).filter(x=>x.message.includes('ISBN'))){const el=node('p',item.message);el.className=item.status;properties.append(el);}
  properties.append(button('barcode',barcode));
}
const formats={A4:[210,297],A5:[148,210],B5:[176,250],'16开':[185,260],'大16开':[210,285],'32开':[130,185],'大32开':[140,203],'170 × 240':[170,240]};
function format(){
  properties.append(field('format',Object.keys(formats).find(k=>formats[k][0]===v().width&&formats[k][1]===v().height)||'',k=>{if(formats[k])commit(q=>{[q.volumes[index].width,q.volumes[index].height]=formats[k];});},{options:[['','—'],...Object.keys(formats)]}),
    field('binding',v().binding,s=>volume('binding',s),{options:['flapped','paperback','jacket']}));
  for(const [k,label,min] of [['width','width',40],['height','height',60],['spine','spineWidth',4],['front','frontWidth',0],['back','backWidth',0],['bleed','bleed',0],['pages','pages',0]])
    properties.append(field(t(label)+(k==='pages'?'':' · mm'),v()[k],s=>volume(k,Number(s)),{type:'number',min,max:k==='pages'?100000:1000}));
  properties.append(field('caliper',v().caliper,s=>volume('caliper',s),{type:'number',min:0,max:5}),field('allowance',v().allowance,s=>volume('allowance',s),{type:'number',min:0,max:100}),
    button('estimate',()=>{const n=(v().pages/2)*Number(v().caliper)+Number(v().allowance||0);if(v().pages&&Number(v().caliper)>0&&n>=4&&n<=1000){volume('spine',+n.toFixed(2));report([{status:'warning',message:'Estimate only. Confirm with printer / 估算结果须经印刷厂确认'}]);}else throw Error('Enter page count and sheet caliper / 请输入页数及纸张厚度');}));
}
function visual(){
  properties.append(field('template',p().theme,s=>shared('theme',s),{options:Object.keys(themes)}),
    field('paper',p().paper,s=>shared('paper',s),{placeholder:'#ffffff'}),field('accent',p().accent,s=>shared('accent',s),{placeholder:'#781620'}));
}
const coverFonts=['Noto Sans SC','Noto Serif SC','Noto Serif TC','Noto Serif','LXGW WenKai TC','Liu Jian Mao Cao','Long Cang','Zhi Mang Xing','IBM Plex Mono'];
function fontOptions(value){
  return [['',t('default')],...new Set([...coverFonts,...p().fonts.map(x=>x.name),...(value?[value]:[])])];
}
function watermark(){
  const selector='.face .wm', style=p().styles[selector]||{};
  const apply=(key,value)=>commit(q=>{q.styles[selector]={...q.styles[selector],[key]:value};});
  properties.append(
    field('brush',p().brush??'',s=>shared('brush',s===''?null:Number(s)),{options:[['',t('default')],...Array.from(original.querySelectorAll('.wm-btn'),(b,i)=>[i,b.textContent])]}),
    textField('content',selector,true),
    field('font',style.font,s=>apply('font',s),{options:fontOptions(style.font)}),
    field('hidden',style.hidden,s=>apply('hidden',s),{type:'checkbox'}));
  const opacity=field('opacity',style.opacity??'',s=>apply('opacity',s),{type:'number',min:0,max:1});
  opacity.querySelector('input').step='0.01';properties.append(opacity);
}
function fonts(){
  properties.append(
    button('localFont',()=>asset('.ttf,.otf,.woff,.woff2',(f,data)=>{
      const name=f.name.replace(/\.[^.]+$/,'').replace(/[^\p{L}\p{N} _-]/gu,'').slice(0,60);
      if(!name)throw Error('Font filename required');const encoded=data.slice(data.indexOf(',')+1);
      commit(q=>{q.fonts=q.fonts.filter(font=>font.name!==name);q.fonts.push({name,data:'data:application/octet-stream;base64,'+encoded});});
    })),
    node('p',t('fontHint')),
    node('p',[...new Set([...coverFonts,...p().fonts.map(x=>x.name)])].join(' · ')));
}
function project(){
  properties.append(field('volume',index,s=>{index=Number(s);paint();controls();},{options:p().volumes.map((x,i)=>[i,x.name||String(i+1)])}),
    field('name',v().name,s=>volume('name',s)),
    field('volumeMark',v().markStyle??'plain',s=>volume('markStyle',s),{options:volumeMarkStyles.map(value=>[value,t('volumeMark_'+value)])}),
    field('volumeMarkSpine',v().markOnSpine!==false,s=>volume('markOnSpine',s),{type:'checkbox'}),
    row(button('newVolume',()=>{const n=p().volumes.length;commit(q=>q.volumes.push({...v(),name:'',isbn:'',isbnState:'pending'}));index=n;paint();controls();}),
      ...(p().volumes.length>1?[button('remove',()=>commit(q=>q.volumes.splice(index,1)))]:[])),
    row(button('save',save),button('open',openProject),button('recoverPrevious',recoverPrevious)));
}
async function batch(){
  const snapshot=p();
  const blockers=snapshot.volumes.flatMap((volume,i)=>checkProject(snapshot,i)
    .filter(item=>item.status==='error')
    .map(item=>({...item,message:(volume.name||String(i+1))+' — '+item.message})));
  if(blockers.length){report(blockers);return;}
  const files=[];
  for(let i=0;i<snapshot.volumes.length;i++){
    const label=snapshot.volumes[i].name.replace(/[<>:"/\\|?*]/g,'_').slice(0,65);
    files.push(['cover-'+String(i+1).padStart(2,'0')+(label?' '+label:'')+'.html',await renderDocument('print-bleed',i,snapshot)]);
  }
  files.push(['project.psg.json',JSON.stringify(snapshot,null,2)]);
  download(zip(files),'PSG-volume-covers.zip','application/zip');
}
function elementPanel(){
  properties.append(field('element',selected,s=>{selected=s;paint();controls();},{options:regions[section].map(s=>[s,(textFor(s)||s).slice(0,32)])}));
  const style=p().styles[selected]||{}, edit=(k,s)=>commit(q=>{q.styles[selected]={...q.styles[selected],[k]:s};});
  properties.append(field('lock',style.locked,s=>edit('locked',s),{type:'checkbox'}));
  if(style.locked)return;
  if(!['#isbn-block','.price','.press-logo','.sp-logo','.spine .band'].includes(selected))properties.append(textField('content',selected,true));
  properties.append(field('hidden',style.hidden,s=>edit('hidden',s),{type:'checkbox'}),field('color',style.color,s=>edit('color',s),{placeholder:'#222222'}),
    field('font',style.font,s=>edit('font',s),{options:fontOptions(style.font)}));
  for(const [k,min,max] of [['fontSize',8,200],['fontWeight',100,900],['letterSpacing',-5,45],['lineHeight',.7,4],['opacity',0,1],['rotation',-360,360],['x',-1000,1000],['y',-1000,1000],['textIndent',-20,100],['marginBottom',0,200]])
    properties.append(field(k,style[k],s=>edit(k,s),{type:'number',min,max}));
  for(const [k,options] of [['align',['left','right','center','justify']],['writing',['horizontal-tb','vertical-rl']]])properties.append(field(k,style[k]||'',s=>edit(k,s),{options:[['',t('default')],...options]}));
  properties.append(button('reset',()=>commit(q=>{delete q.styles[selected];delete q.fields[selected];})));
}
$('language').onchange=e=>{language=Number(e.target.value);try{localStorage.setItem('psg-cover-language',language);}catch{}controls();if(!$('library-page').hidden)showCatalog().catch(error=>report([{status:'error',message:error.message}]));};
canvas.onload=()=>{
  const d=doc();
  d.addEventListener('click',e=>{
    if(e.target.closest?.('[data-artwork]'))return;
    for(const [key,els] of Object.entries(regions)){
      const target=els.find(sel=>e.target.closest?.(sel));
      if(target){section=key;selected=target;paint();controls();break;}
    }
  });
  let pan,drag;
  d.addEventListener('pointerdown',e=>{
    if(e.button===1){e.preventDefault();pan=[e.screenX,e.screenY,viewport.scrollLeft,viewport.scrollTop];return;}
    if(e.button!==0)return;
    const el=e.target.closest?.('[data-artwork], .press-logo, .sp-logo');
    if(!el)return;
    const id=el.dataset.artwork, layer=p().layers.find(l=>l.id===id);
    const selector=el.classList.contains('press-logo')?'.press-logo':'.sp-logo';
    if(layer){artworkId=id;section='layers';selected='';}
    else{section=selector==='.press-logo'?'front':'spine';selected=selector;}
    controls();
    if(layer?.locked||!layer&&p().styles[selector]?.locked)return;
    el.setPointerCapture(e.pointerId);
    drag={el,layer,selector,startX:e.clientX,startY:e.clientY,dx:0,dy:0,transform:el.style.transform};
  });
  d.addEventListener('pointermove',e=>{
    if(drag){
      drag.dx=e.clientX-drag.startX;drag.dy=e.clientY-drag.startY;
      drag.el.style.transform=`translate(${drag.dx}px,${drag.dy}px) ${drag.transform}`;
    }
    if(!pan)return;if(!(e.buttons&4)){pan=null;return;}viewport.scrollLeft=pan[2]+pan[0]-e.screenX;viewport.scrollTop=pan[3]+pan[1]-e.screenY;
  });
  d.addEventListener('pointerup',()=>{
    pan=null;
    if(!drag)return;
    const {layer,selector,dx,dy}=drag;drag=null;
    if(Math.hypot(dx,dy)<2){paint();return;}
    commit(q=>{
      if(layer){
        const model=q.layers.find(l=>l.id===layer.id);
        model.x=+(model.x+dx/(593/240)).toFixed(2);model.y=+(model.y+dy/(593/240)).toFixed(2);
      }else{
        const style=q.styles[selector]??={};
        style.x=(style.x||0)+dx;style.y=(style.y||0)+dy;
      }
    });
  });
  d.addEventListener('pointercancel',()=>{drag=null;pan=null;paint();});
  paint();
};
document.addEventListener('keydown',e=>{
  if(!(e.ctrlKey||e.metaKey))return;
  if(e.key.toLowerCase()==='s'){e.preventDefault();save();}
  if(['INPUT','TEXTAREA'].includes(e.target.tagName))return;
  if(e.key.toLowerCase()==='z'){e.preventDefault();if(e.shiftKey)history.redo();else history.undo();refresh();}
});
new ResizeObserver(resize).observe(viewport);
controls();
canvas.srcdoc=coverSource;
if(new URLSearchParams(location.search).get('view')!=='editor')showCatalog().catch(error=>report([{status:'error',message:error.message}]));
