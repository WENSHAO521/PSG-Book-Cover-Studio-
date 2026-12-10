import { fixedPageLinks, type FixedEpubOptions } from './epubFixed';
import { svgText } from '../core/imageAssets';

type Expected = Pick<FixedEpubOptions,'pages'|'toc'|'width'|'height'|'title'|'direction'|'textDirection'|'cover'|'assets'|'fontLicenses'|'css'|'language'|'identifier'>;
const pathOf = (i:number) => 'OEBPS/text/p'+String(i+1).padStart(5,'0')+'.xhtml';
const same = (a:unknown,b:unknown) => JSON.stringify(a)===JSON.stringify(b);
const NS = 'http://www.w3.org/2000/xmlns/';

/** Compare parsed DOM, not serialization. Attribute order, namespace declarations,
 * comments and empty-element spelling are immaterial. Text/whitespace, nesting,
 * MathML/SVG, style attributes, cell spans, notes and anchors are significant.
 * Image sources are compared separately against the original binary content. */
function signature(root:Element): unknown {
  const children:unknown[]=[];
  let pending='';
  const flush=()=>{if(pending){children.push(pending);pending='';}};
  for(const node of Array.from(root.childNodes)){
    if(node.nodeType===3 || node.nodeType===4) pending+=node.textContent ?? '';
    else if(node.nodeType===1){flush();children.push(signature(node as Element));}
  }
  flush();
  const attrs=Array.from(root.attributes).filter(a=>a.namespaceURI!==NS && !(root.localName==='img' && a.localName==='src'))
    .map(a=>[a.namespaceURI ?? '',a.localName,a.value]).sort((a,b)=>JSON.stringify(a).localeCompare(JSON.stringify(b)));
  return [root.namespaceURI,root.localName,attrs,children];
}
const equalBytes=(a:Uint8Array,b:Uint8Array)=>a.length===b.length&&a.every((n,i)=>n===b[i]);

/** Audit original composed pages before image extraction, not just the output
 * of the packer. Link normalization uses the shared explicit-link resolver.
 * This checks package fidelity, not visual geometry or Markdown-to-page losses. */
export async function auditFixedEpub(bytes:Uint8Array, expected:Expected):Promise<string[]> {
  const errors:string[]=[];
  const {default:JSZip}=await import('jszip');
  const zip=await JSZip.loadAsync(bytes,{checkCRC32:true});
  const read=async(path:string)=>{
    const data=await zip.file(path)?.async('string');
    if(data===undefined){errors.push('固定版式檔案遺失：'+path);return null;}
    const doc=new DOMParser().parseFromString(data,'application/xml');
    if(doc.getElementsByTagName('parsererror').length){errors.push('固定版式 XHTML/XML 錯誤：'+path);return null;}
    return doc;
  };
  const opf=await read('OEBPS/content.opf');
  const pagePaths=expected.pages.map((_,i)=>pathOf(i));
  if(opf){
    const manifest=new Map(Array.from(opf.getElementsByTagNameNS('*','item'),el=>[el.getAttribute('id'),'OEBPS/'+el.getAttribute('href')]));
    const spine=Array.from(opf.getElementsByTagNameNS('*','itemref'),el=>manifest.get(el.getAttribute('idref')));
    const wanted=[...(expected.cover?['OEBPS/text/cover.xhtml']:[]),...pagePaths];
    if(!same(spine,wanted)) errors.push('固定版式頁面數量或閱讀順序不一致');
    if(opf.querySelector('meta[property="rendition:layout"]')?.textContent!=='pre-paginated') errors.push('固定版式出版模式不一致');
    if(opf.querySelector('spine')?.getAttribute('page-progression-direction')!==expected.direction) errors.push('固定版式翻頁方向不一致');
  }
  const stylesheet=await zip.file('OEBPS/fixed.css')?.async('string');
  const geometry='html,body{margin:0;padding:0;width:'+expected.width+'px;height:'+expected.height+'px;}\n';
  if(stylesheet===undefined||!stylesheet.startsWith(geometry+expected.css+'\n')) errors.push('固定版式正文樣式或頁面幾何不一致');
  if(opf){
    const metadata=(name:string)=>opf.getElementsByTagNameNS('http://purl.org/dc/elements/1.1/',name)[0]?.textContent;
    if(metadata('identifier')!==expected.identifier||metadata('title')!==expected.title||metadata('language')!==expected.language) errors.push('固定版式書目資料不一致');
  }
  const normalized=fixedPageLinks(expected.pages);
  const imageCache=new Map<string,Uint8Array>();
  for(let i=0;i<normalized.length;i++){
    const path=pagePaths[i]!;
    const actual=await read(path);
    if(!actual)continue;
    const wanted=new DOMParser().parseFromString(normalized[i]!.html,'text/html');
    const prefix='固定版式第 '+(i+1)+' 頁：';
    if(actual.querySelector('meta[name="viewport"]')?.getAttribute('content')!=='width='+expected.width+',height='+expected.height) errors.push(prefix+'頁面尺寸不一致');
    if(actual.documentElement.getAttribute('dir')!==(expected.textDirection ?? 'ltr')) errors.push(prefix+'文字方向不一致');
    if(actual.documentElement.getAttribute('lang')!==expected.language) errors.push(prefix+'語言標記不一致');
    if(actual.querySelector('link[rel="stylesheet"]')?.getAttribute('href')!=='../fixed.css') errors.push(prefix+'正文樣式連結不一致');
    if(actual.querySelector('title')?.textContent!==(expected.pages[i]!.folio||String(i+1))) errors.push(prefix+'頁碼不一致');
    const body=actual.getElementsByTagNameNS('http://www.w3.org/1999/xhtml','body')[0];
    if(!body){errors.push(prefix+'正文遺失');continue;}
    if(!same(signature(wanted.body),signature(body))) errors.push(prefix+'正文文字、空白或結構不一致');
    const srcImages=Array.from(wanted.body.querySelectorAll('img'));
    const outImages=Array.from(body.querySelectorAll('img'));
    if(srcImages.length!==outImages.length) errors.push(prefix+'圖片數量不一致');
    for(let j=0;j<srcImages.length;j++){
      const source=srcImages[j]!.getAttribute('src') ?? '';
      const output=outImages[j]?.getAttribute('src') ?? '';
      const match=/^data:image\/(?:png|jpeg|jpg|gif|webp);base64,([A-Za-z0-9+/=\s]+)$/i.exec(source);
      const svg=match?null:svgText(source);
      if((!match&&svg===null) || !/^\.\.\/images\/[a-zA-Z0-9._-]+$/.test(output)){
        errors.push(prefix+'第 '+(j+1)+' 張圖片資源未能核對');continue;
      }
      const imagePath='OEBPS/'+output.slice(3);
      let data=imageCache.get(imagePath);
      if(!data){data=await zip.file(imagePath)?.async('uint8array');if(data) imageCache.set(imagePath,data);}
      const original=match?Uint8Array.from(atob(match[1]!),ch=>ch.charCodeAt(0)):new TextEncoder().encode(svg!);
      if(!data||!equalBytes(original,data)) errors.push(prefix+'第 '+(j+1)+' 張圖片內容不一致');
    }
  }
  const nav=await read('OEBPS/nav.xhtml');
  if(nav){
    const links=(id:string)=>Array.from(nav.querySelectorAll('#'+id+' a'),el=>[el.getAttribute('href'),el.textContent]);
    const wanted=(entries:readonly {page:number;label:string}[])=>entries.map(e=>[pathOf(e.page).slice(6),e.label]);
    const toc=expected.toc.length?expected.toc:[{page:0,label:expected.title}];
    const folios=expected.pages.flatMap((p,i)=>p.folio.trim()?[{page:i,label:p.folio}]:[]);
    if(!same(links('toc'),wanted(toc))) errors.push('固定版式章節目錄不一致');
    if(!same(links('pages'),wanted(folios))) errors.push('固定版式頁碼導航不一致');
  }
  for(const asset of expected.assets ?? []){
    const actual=await zip.file('OEBPS/'+asset.path)?.async('uint8array');
    if(!actual||!equalBytes(asset.bytes,actual)) errors.push('固定版式打包資源不一致：'+asset.path);
  }
  for(const license of expected.fontLicenses ?? []){
    if(await zip.file('META-INF/psg-font-licenses/'+license.name)?.async('string')!==license.text) errors.push('固定版式字體授權檔不一致：'+license.name);
  }
  if(expected.cover){
    const actual=await zip.file('OEBPS/images/cover.jpg')?.async('uint8array');
    if(!actual||!equalBytes(expected.cover,actual)) errors.push('固定版式封面內容不一致');
  }
  return errors;
}
