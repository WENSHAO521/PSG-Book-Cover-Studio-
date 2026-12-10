/** Read-only diagnostic for prepared print-sheet text geometry, in physical mm. */
const MM = 25.4 / 96;
const round = (x:number) => Math.round(x*10000)/10000;
type Rect = {x:number;y:number;w:number;h:number};
export type LayoutRun={key:string;text:string;panel:string;style:Record<string,string>;rects:Rect[]};
export function measurePrintLayout(root:HTMLElement,panels:readonly {key:string;x:number;width:number}[],offset:number){
  const origin=root.getBoundingClientRect();
  if(!(origin.width>0&&origin.height>0))throw Error('Empty print sheet');
  const rect=(r:DOMRect):Rect=>({x:round((r.left-origin.left)*MM),y:round((r.top-origin.top)*MM),w:round(r.width*MM),h:round(r.height*MM)});
  const runs:LayoutRun[]=[];
  const doc=root.ownerDocument,win=doc.defaultView;
  if(!win)throw Error('Print layout document has no window');
  const walker=doc.createTreeWalker(root,NodeFilter.SHOW_TEXT);
  const occurrences=new Map<string,number>();
  const ownerText=new Map<string,string>();
  while(walker.nextNode()){
    const node=walker.currentNode,el=node.parentElement,text=node.textContent??'';
    if(!el||!text.trim()||el.namespaceURI!=='http://www.w3.org/1999/xhtml'||el.closest('style,script'))continue;
    if(!el.checkVisibility({checkOpacity:true,checkVisibilityCSS:true}))continue;
    const range=doc.createRange();
    range.selectNodeContents(node);
    const rects=[...range.getClientRects()].filter(r=>r.width>0&&r.height>0).map(rect);
    if(!rects.length)continue;
    const mid=rects[0]!.x+rects[0]!.w/2;
    const panel=panels.find(p=>mid>=offset+p.x&&mid<offset+p.x+p.width)?.key??'outside';
    const owner=el.closest('[data-el]')?.getAttribute('data-el')??el.closest('[data-panel]')?.getAttribute('data-panel')??el.tagName;
    const ownerKey=panel+'|'+owner;
    ownerText.set(ownerKey,(ownerText.get(ownerKey)??'')+text);
    const base=owner+'|'+text;
    const i=occurrences.get(base)??0;occurrences.set(base,i+1);
    const cs=win.getComputedStyle(el);
    const style=Object.fromEntries(['font-family','font-size','font-weight','font-style','line-height','letter-spacing','word-spacing','white-space','word-break','overflow-wrap','writing-mode','direction','text-align','text-orientation','font-feature-settings','font-kerning','font-synthesis'].map(k=>[k,cs.getPropertyValue(k)]));
    runs.push({key:base+'|'+i,text,panel,style,rects});
    if(runs.length>5000)throw Error('Too many diagnostic text runs');
  }
  return {width:round(origin.width*MM),height:round(origin.height*MM),runs,ownerText:Object.fromEntries(ownerText)};
}

export function comparePrintLayouts(a:ReturnType<typeof measurePrintLayout>,b:ReturnType<typeof measurePrintLayout>){
  const after=new Map(b.runs.map(r=>[r.key,r]));
  const before=new Set(a.runs.map(r=>r.key));
  const changes=a.runs.map(r=>{
    const q=after.get(r.key);
    if(!q)return {key:r.key,panel:r.panel,status:'missing' as const};
    const styles=Object.keys(r.style).filter(k=>r.style[k]!==q.style[k]);
    const matchingFragments=r.rects.length===q.rects.length;
    const maxMm=matchingFragments?Math.max(0,...r.rects.flatMap((p,i)=>{
      const other=q.rects[i]!;
      return [Math.abs(p.x-other.x),Math.abs(p.y-other.y),Math.abs(p.w-other.w),Math.abs(p.h-other.h)];
    })):null;
    return {key:r.key,panel:r.panel,status:'matched' as const,styles,matchingFragments,maxMm};
  });
  const added=b.runs.filter(r=>!before.has(r.key)).map(r=>({key:r.key,panel:r.panel}));
  const ownerKeys=new Set([...Object.keys(a.ownerText),...Object.keys(b.ownerText)]);
  const contentDifferences=[...ownerKeys].filter(k=>a.ownerText[k]!==b.ownerText[k]).map(k=>({owner:k,before:a.ownerText[k]??'',after:b.ownerText[k]??''}));
  return {sheetDeltaMm:Math.max(Math.abs(a.width-b.width),Math.abs(a.height-b.height)),changes,added,contentDifferences,
    missing:changes.filter(c=>c.status==='missing').length,fragmentCountMismatch:changes.filter(c=>c.status==='matched'&&!c.matchingFragments).length,
    styleMismatch:changes.filter(c=>c.status==='matched'&&c.styles.length>0).length,
    maxDeltaMm:Math.max(0,...changes.map(c=>c.status==='matched'?(c.maxMm??0):0))};
}


/** Synthetic diagnostic: rehydrate the exact serialized SVG in an isolated
 * document, without the application's CSS or font cache. This is not the
 * browser's inaccessible image/foreignObject layout itself. */
export async function measureSerializedPrintLayout(uri:string,panels:readonly {key:string;x:number;width:number}[],offset:number){
  const prefix='data:image/svg+xml;charset=utf-8,';
  if(!uri.startsWith(prefix))throw Error('Unexpected snapshot format');
  const markup=decodeURIComponent(uri.slice(prefix.length));
  const parsed=new DOMParser().parseFromString(markup,'image/svg+xml');
  if(parsed.querySelector('parsererror')||parsed.documentElement.namespaceURI!=='http://www.w3.org/2000/svg')throw Error('Invalid serialized SVG');
  const iframe=document.createElement('iframe');
  iframe.setAttribute('sandbox','allow-same-origin');
  iframe.setAttribute('aria-hidden','true');
  iframe.style.cssText='position:fixed;left:-100000px;top:0;width:2400px;height:1800px;border:0;pointer-events:none;';
  // Explicitly prevent script execution and external resource requests.
  const csp="default-src 'none'; style-src 'unsafe-inline'; font-src data:; img-src data: blob:; base-uri 'none'; form-action 'none'";
  const loaded=new Promise<void>((resolve,reject)=>{
    iframe.onload=()=>resolve();
    iframe.onerror=()=>reject(Error('Cannot load serialized diagnostic'));
  });
  iframe.srcdoc='<!doctype html><html><head><meta charset="utf-8"><meta http-equiv="Content-Security-Policy" content="'+csp+'"><style>html,body{margin:0;padding:0}</style></head><body>'+markup+'</body></html>';
  document.body.appendChild(iframe);
  let timer:ReturnType<typeof setTimeout>|undefined;
  try{
    await Promise.race([loaded,new Promise<never>((_,reject)=>{timer=setTimeout(()=>reject(Error('Serialized diagnostic load timeout')),45000);})]);
    const doc=iframe.contentDocument,win=iframe.contentWindow;
    if(!doc||!win)throw Error('Missing diagnostic document');
    const root=doc.querySelector<HTMLElement>('foreignObject > .psg-sheet')??doc.querySelector<HTMLElement>('foreignObject > [data-mode]');
    if(!root)throw Error('Missing serialized print sheet');
    await doc.fonts.ready;
    await new Promise<void>(resolve=>win.requestAnimationFrame(()=>win.requestAnimationFrame(()=>resolve())));
    return {layout:measurePrintLayout(root,panels,offset),fontStatus:doc.fonts.status,faces:[...doc.fonts].map(f=>({family:f.family,weight:f.weight,style:f.style,status:f.status}))};
  }finally{if(timer!==undefined)clearTimeout(timer);iframe.remove();}
}
