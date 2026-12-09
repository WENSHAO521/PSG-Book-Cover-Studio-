import type { FixedEpubAsset } from './epubFixed';

type License = {name:string;text:string};
export interface FixedMathResources {
  css:string;
  assets:FixedEpubAsset[];
  fontLicenses:License[];
}
const cssFiles = import.meta.glob<string>('/node_modules/katex/dist/katex.min.css',{query:'?raw',import:'default',exhaustive:true});
const fontFiles = import.meta.glob<string>('/node_modules/katex/dist/fonts/KaTeX_*.woff2',{query:'?url',import:'default',exhaustive:true});
const noticeFiles = import.meta.glob<string>([
  '/node_modules/katex/LICENSE',
  '/node_modules/katex/{OFL*,FONT_LICENSE*,FONT_NOTICE*}',
  '/node_modules/katex/dist/fonts/{OFL*,LICENSE*,FONT_NOTICE*}',
],{query:'?raw',import:'default',exhaustive:true});

/** Port KaTeX's own CSS and complete WOFF2 faces, retaining its visible HTML
 * and accessibility MathML. Do not substitute MathML-only geometry for print.
 * Both code and font license evidence must be available before embedding. */
export async function prepareFixedMath(css:string, load:(filename:string)=>Promise<Uint8Array>, notices:readonly License[]):Promise<FixedMathResources> {
  if (!notices.some(n=>/Permission is hereby granted/i.test(n.text)) ||
      !notices.some(n=>/SIL OPEN FONT LICENSE/i.test(n.text)&&/Version 1\.1/i.test(n.text)&&/Copyright/i.test(n.text))) {
    throw new Error('固定版式 EPUB 缺少 KaTeX 程式或字體完整授權檔');
  }
  const files = new Set<string>();
  let count=0;
  const packedCss=css.replace(/@font-face\s*\{[^{}]*\}/gi,face=>{
    const source=/\bsrc\s*:[^;}]+/i.exec(face);
    const woff2=source && /url\(\s*["']?fonts\/(KaTeX_[A-Za-z0-9-]+\.woff2)["']?\s*\)/i.exec(source[0]);
    if (!source || !woff2) throw new Error('KaTeX WOFF2 字體宣告無法辨識');
    const filename=woff2[1]!;
    files.add(filename);
    count++;
    return face.replace(source[0],'src:url("fonts/'+filename+'") format("woff2")');
  });
  if (!count || !/\.katex\b/.test(packedCss)) throw new Error('KaTeX 正式樣式不完整');
  const assets:FixedEpubAsset[]=[];
  for(const filename of files){
    const bytes=await load(filename);
    if(String.fromCharCode(...bytes.slice(0,4))!=='wOF2') throw new Error('KaTeX 字體格式不符：'+filename);
    assets.push({path:'fonts/'+filename,mediaType:'font/woff2',bytes});
  }
  return {css:packedCss,assets,fontLicenses:[...notices]};
}

export async function collectFixedMath(pages:readonly {html:string}[]):Promise<FixedMathResources>{
  if(pages.some(p=>/\bip-math-error\b/.test(p.html))) throw new Error('固定版式 EPUB 含無效公式，請修正原稿');
  if(!pages.some(p=>/class="[^"]*\bkatex(?:\s|-|")/.test(p.html))) return {css:'',assets:[],fontLicenses:[]};
  const read=cssFiles['/node_modules/katex/dist/katex.min.css'];
  if(!read) throw new Error('KaTeX 正式樣式資源遺失');
  const notices:License[]=[];
  for(const [path,get] of Object.entries(noticeFiles)){
    const name=path.split('/').pop()!.replace(/[^a-zA-Z0-9._-]/g,'-');
    notices.push({name:'katex-'+notices.length+'-'+name+'.txt',text:await get()});
  }
  return prepareFixedMath(await read(),async filename=>{
    const get=fontFiles['/node_modules/katex/dist/fonts/'+filename];
    if(!get) throw new Error('KaTeX 字體資源遺失：'+filename);
    const response=await fetch(await get());
    if(!response.ok) throw new Error('KaTeX 字體讀取失敗：'+filename);
    return new Uint8Array(await response.arrayBuffer());
  },notices);
}
