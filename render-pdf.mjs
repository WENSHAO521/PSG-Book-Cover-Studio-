import {spawn} from 'node:child_process';
import {readFile,writeFile} from 'node:fs/promises';
import {join} from 'node:path';
import {pathToFileURL} from 'node:url';
import {setTimeout as wait} from 'node:timers/promises';

const [browser,source,output,profile]=process.argv.slice(2);
const child=spawn(browser,['--headless=new','--disable-gpu','--remote-debugging-port=0',
  '--user-data-dir='+profile,'about:blank'],{windowsHide:true,stdio:'ignore'});
let socket, seq=0, launchError;
child.on('error',error=>{launchError=error;});
try{
  let port;
  for(let tries=0;tries<100&&!port;tries++){
    if(launchError)throw launchError;
    try{port=(await readFile(join(profile,'DevToolsActivePort'),'utf8')).split(/\s+/)[0];}catch{await wait(100);}
  }
  if(!port)throw Error('Chromium DevTools unavailable');
  const tabs=await fetch('http://127.0.0.1:'+port+'/json/list').then(res=>res.json());
  socket=new WebSocket(tabs.find(tab=>tab.type==='page').webSocketDebuggerUrl);
  const pending=new Map();
  socket.addEventListener('message',event=>{
    const message=JSON.parse(event.data), request=pending.get(message.id);
    if(!request)return;
    clearTimeout(request.timeout);pending.delete(message.id);
    if(message.error)request.reject(Error(message.error.message));else request.resolve(message.result);
  });
  await new Promise((resolve,reject)=>{socket.onopen=resolve;socket.onerror=reject;});
  const call=(method,params={})=>new Promise((resolve,reject)=>{
    const id=++seq,timeout=setTimeout(()=>{pending.delete(id);reject(Error(method+' timed out'));},15000);
    pending.set(id,{timeout,resolve,reject});
    socket.send(JSON.stringify({id,method,params}));
  });
  const evaluate=async expression=>(await call('Runtime.evaluate',{expression,awaitPromise:true,returnByValue:true})).result.value;
  const url=pathToFileURL(source).href;
  const result=await call('Page.navigate',{url});
  if(result.errorText)throw Error(result.errorText);
  for(let tries=0;tries<100;tries++){
    if(await evaluate('location.href===' + JSON.stringify(url) + ' && document.readyState==="complete"'))break;
    if(tries===99)throw Error('Cover document did not load');
    await wait(100);
  }
  await evaluate('Promise.all([document.fonts.ready,...Array.from(document.images,image=>image.decode().catch(()=>{}))]).then(()=>true)');
  const pdf=await call('Page.printToPDF',{printBackground:true,preferCSSPageSize:true,displayHeaderFooter:false,
    marginTop:0,marginBottom:0,marginLeft:0,marginRight:0});
  await writeFile(output,Buffer.from(pdf.data,'base64'));
}finally{
  socket?.close();
  if(child.pid&&child.exitCode===null){
    const stopped=new Promise(resolve=>child.once('exit',resolve));
    child.kill();
    await Promise.race([stopped,wait(1500)]);
  }
}
