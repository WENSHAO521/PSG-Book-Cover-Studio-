// Run manually in a trusted connected development environment:
// node --experimental-strip-types scripts/refresh-fontsource-catalog.mjs
import {mkdir,readFile,rename,writeFile,unlink} from 'node:fs/promises';
import {dirname,resolve} from 'node:path';
import {parseCatalog,parsePublishedCatalog} from '../src/core/onlineFontCatalog.ts';

const upstream='https://api.fontsource.org/v1/fonts';
const destination=resolve('public/fontsource/catalog-snapshot.json');
const max=8*1024*1024;
const controller=new AbortController();
const timer=setTimeout(()=>controller.abort(),20000);
let temporary;
try{
  const response=await fetch(upstream,{headers:{Accept:'application/json'},redirect:'error',signal:controller.signal});
  if(!response.ok||!/^application\/json(?:\s*;|$)/i.test(response.headers.get('content-type')??'')||
    Number(response.headers.get('content-length')??0)>max||!response.body)throw Error('Invalid Fontsource response: '+response.status);
  const reader=response.body.getReader();
  let length=0;
  const chunks=[];
  try{
    while(true){
      const {done,value}=await reader.read();
      if(done)break;
      length+=value.byteLength;
      if(length>max){controller.abort();throw Error('Catalog exceeds size limit');}
      chunks.push(value);
    }
  }finally{reader.releaseLock();}
  const raw=JSON.parse(Buffer.concat(chunks).toString('utf8'));
  const fonts=parseCatalog(raw);
  // A discovery catalog must not replace a known-good copy with an implausibly partial result.
  if(fonts.length<100)throw Error('Unexpectedly small catalog');
  try{
    const previous=parsePublishedCatalog(JSON.parse(await readFile(destination,'utf8')));
    if(fonts.length<previous.fonts.length*0.8)throw Error('Catalog shrank by more than 20%; review upstream before replacing snapshot');
  }catch(e){if(e?.code!=='ENOENT')throw e;}
  const snapshot={schema:1,upstream,fetchedAt:Date.now(),fonts};
  const output=JSON.stringify(snapshot)+'\n';
  if(Buffer.byteLength(output)>max)throw Error('Snapshot exceeds size limit');
  await mkdir(dirname(destination),{recursive:true});
  temporary=destination+'.'+process.pid+'.tmp';
  await writeFile(temporary,output,{flag:'wx'});
  await rename(temporary,destination);
  temporary=undefined;
  console.log('Saved '+fonts.length+' validated public metadata entries to '+destination);
}catch(e){
  console.error('Fontsource snapshot not replaced:',e);
  process.exitCode=1;
}finally{
  controller.abort();
  clearTimeout(timer);
  if(temporary)await unlink(temporary).catch(()=>{});
}
