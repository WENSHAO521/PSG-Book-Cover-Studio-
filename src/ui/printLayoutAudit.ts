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
  const walker=document.createTreeWalker(root,NodeFilter.SHOW_TEXT);
  const occurrences=new Map<string,number>();
  while(walker.nextNode()){
    const node=walker.currentNode,el=node.parentElement,text=node.textContent??'';
    if(!el||!text.trim()||!(el instanceof HTMLElement)||el.closest('style,script,svg'))continue;
    if(!el.checkVisibility({checkOpacity:true,checkVisibilityCSS:true}))continue;
    const range=document.createRange();
    range.selectNodeContents(node);
    const rects=[...range.getClientRects()].filter(r=>r.width>0&&r.height>0).map(rect);
    if(!rects.length)continue;
    const mid=rects[0]!.x+rects[0]!.w/2;
    const panel=panels.find(p=>mid>=offset+p.x&&mid<offset+p.x+p.width)?.key??'outside';
    const owner=el.closest('[data-el]')?.getAttribute('data-el')??el.closest('[data-panel]')?.getAttribute('data-panel')??el.tagName;
    const base=owner+'|'+text;
    const i=occurrences.get(base)??0;occurrences.set(base,i+1);
    const cs=getComputedStyle(el);
    const style=Object.fromEntries(['font-family','font-size','font-weight','font-style','line-height','letter-spacing','word-spacing','white-space','word-break','overflow-wrap','writing-mode','direction','text-align','text-orientation','font-feature-settings','font-kerning','font-synthesis'].map(k=>[k,cs.getPropertyValue(k)]));
    runs.push({key:base+'|'+i,text,panel,style,rects});
    if(runs.length>5000)throw Error('Too many diagnostic text runs');
  }
  return {width:round(origin.width*MM),height:round(origin.height*MM),runs};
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
  return {sheetDeltaMm:Math.max(Math.abs(a.width-b.width),Math.abs(a.height-b.height)),changes,added,
    missing:changes.filter(c=>c.status==='missing').length,fragmentCountMismatch:changes.filter(c=>c.status==='matched'&&!c.matchingFragments).length,
    styleMismatch:changes.filter(c=>c.status==='matched'&&c.styles.length>0).length,
    maxDeltaMm:Math.max(0,...changes.map(c=>c.status==='matched'?(c.maxMm??0):0))};
}
