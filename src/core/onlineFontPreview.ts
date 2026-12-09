/** A temporary, version-pinned browser proof. Never a publishing-font registration.
 * Only public package metadata and font asset paths leave the browser. */
import type { OnlineFont } from './onlineFontCatalog';
import { readPreviewCache, savePreviewCache, sha256, type CachedResource } from './onlineFontCache';
import { inspectOnlineSlice } from './onlineFontInspect';
const CDN='https://cdn.jsdelivr.net/npm/';
const ID=/^[a-z0-9]+(?:-[a-z0-9]+)*$/;
const VERSION=/^\d+\.\d+\.\d+$/;
const MAX_FILE=1_000_000;
const MAX_FACES=8;
const MAX_TOTAL=4_000_000;
type Range=[number,number];
export interface PreviewSlice {file:string;range:string;ranges:Range[]}
export interface PreviewLicense {notice:string;sha256:string;packageName:string;version:string}
export interface PreviewProof {family:string;sample:string;weight:number;version:string;bytes:number;files:number;license:PreviewLicense;fromCache:boolean;verifiedCharacters:number;dispose:()=>void}
const check=(ok:unknown,message:string)=>{if(!ok)throw Error(message)};
const SAMPLES:Record<string,string>={
  'chinese-hongkong':'香港書籍出版','chinese-traditional':'書籍出版與閱讀','chinese-simplified':'书籍出版与阅读',
  japanese:'日本語の書物',korean:'한국의 책과 출판',arabic:'فن الكتاب',hebrew:'אמנות הספר',
  devanagari:'पुस्तक कला',bengali:'বইয়ের শিল্প',tamil:'நூல் கலை',malayalam:'പുസ്തക കല',
  thai:'ศิลปะหนังสือ',khmer:'សៀវភៅ',myanmar:'စာအုပ်',tibetan:'དཔེ་དེབ།',
  cyrillic:'Искусство книги',greek:'Η τέχνη του βιβλίου',latin:'The Art of the Book',
};
export function previewSample(font:OnlineFont):string {
  const subset=font.subsets.find(s=>s!=='latin'&&s!=='latin-ext'&&Object.hasOwn(SAMPLES,s));
  return (subset?SAMPLES[subset]:undefined)??(font.subsets.includes('latin')?SAMPLES.latin!:font.family);
}
export function previewWeight(font:OnlineFont):number{
  return font.weights.reduce((a,b)=>Math.abs(b-400)<Math.abs(a-400)?b:a, font.weights[0]??400);
}
export function packageBase(id:string,version:string):string{
  check(id.length<=100&&ID.test(id)&&VERSION.test(version)&&version.length<=24,'無效字體 ID 或固定版本');
  return CDN+'@fontsource/'+id+'@'+version+'/';
}
export function validatePreviewLicense(id:string,version:string,raw:unknown,notice:string):void{
  packageBase(id,version);
  const pkg=raw as {name?:unknown;version?:unknown;license?:unknown}|null;
  check(pkg&&pkg.name==='@fontsource/'+id&&pkg.version===version&&pkg.license==='OFL-1.1','套件身分或授權不符合 OFL 1.1 試看條件');
  validateOflNotice(notice);
}
export function validateOflNotice(notice:string):void{
  check(notice.length<=64_000&&/SIL OPEN FONT LICENSE/i.test(notice)&&/Version\s+1\.1/i.test(notice)&&/PREAMBLE/i.test(notice)&&/PERMISSION\s*&\s*CONDITIONS/i.test(notice)&&/TERMINATION/i.test(notice)&&/DISCLAIMER/i.test(notice)&&/copyright/i.test(notice),'缺少完整 OFL 1.1 授權原文');
}
export function parseRanges(value:string):Range[]{
  check(value.length<=32_000,'Unicode 範圍過長');
  return value.split(',').map(t=>{
    const m=/^U\+([0-9A-F]{1,6})(?:-([0-9A-F]{1,6}))?$/i.exec(t.trim());
    if(!m)throw Error('不支援的 Unicode 範圍');
    const a=parseInt(m[1]!,16),b=parseInt(m[2]??m[1]!,16);
    check(a<=b&&b<=0x10ffff,'無效 Unicode 範圍');return [a,b];
  });
}
const covered=(slice:PreviewSlice,cp:number)=>slice.ranges.some(([a,b])=>a<=cp&&cp<=b);
export function parsePreviewCss(css:string,font:OnlineFont,weight:number):PreviewSlice[]{
  const clean=css.replace(/\/\*[\s\S]*?\*\//g,'').trim();
  const blocks=[...clean.matchAll(/@font-face\s*\{([^{}]*)\}/g)];
  check(blocks.length>0&&blocks.length<=512&&!clean.replace(/@font-face\s*\{[^{}]*\}/g,'').trim(),'不支援的遠端字體樣式表');
  return blocks.map(([,body])=>{
    const get=(k:string)=>new RegExp('(?:^|;)\\s*'+k+'\\s*:\\s*([^;]+);?','i').exec(body!)?.[1]?.trim();
    const family=get('font-family')?.replace(/^['"]|['"]$/g,'');
    check(family===font.family&&get('font-style')==='normal'&&get('font-weight')===String(weight),'字族、字重或樣式不一致');
    const src=get('src')??'';
    const urls=[...src.matchAll(/url\(\s*['"]?([^'")\s]+)['"]?\s*\)/gi)].map(m=>m[1]!);
    const prefix='./files/'+font.id+'-';
    check(urls.length>0&&urls.every(u=>u.startsWith(prefix)&&/^\.\/files\/[a-z0-9-]+\.woff2?$/.test(u)),'拒絕外部或不合法的字檔路徑');
    const files=urls.filter(u=>u.endsWith('.woff2'));
    check(files.length===1&&files[0]!.endsWith('-'+weight+'-normal.woff2'),'缺少唯一的固定字重 WOFF2');
    const range=get('unicode-range');
    if(!range)throw Error('缺少 Unicode 範圍');
    return {file:files[0]!.slice(2),range,ranges:parseRanges(range)};
  });
}
/** Keep stylesheet precedence: the last matching declaration wins.
 * Selection is local and never transmits the sample text. */
export function choosePreviewSlices(slices:PreviewSlice[],sample:string):PreviewSlice[]{
  const selected=new Set<PreviewSlice>();
  for(const ch of sample){
    if(/\s/u.test(ch))continue;
    const cp=ch.codePointAt(0)!;
    const hit=[...slices].reverse().find(s=>covered(s,cp));
    if(!hit)throw Error('上游 Unicode 範圍未涵蓋試看文字');
    selected.add(hit);
  }
  check(selected.size>0&&selected.size<=MAX_FACES,'試看需要過多字體切片');
  return slices.filter(s=>selected.has(s));
}
async function getBytes(url:string,max:number,signal:AbortSignal):Promise<ArrayBuffer>{
  const c=new AbortController(),abort=()=>c.abort();
  if(signal.aborted)abort();
  signal.addEventListener('abort',abort,{once:true});
  const timer=setTimeout(abort,20_000);
  try{
    const res=await fetch(url,{signal:c.signal,credentials:'omit',referrerPolicy:'no-referrer',redirect:'error'});
    check(res.ok,'字體資源 HTTP '+res.status);
    check(Number(res.headers.get('content-length')??0)<=max,'字體資源超過大小限制');
    const reader=res.body?.getReader();
    if(!reader)throw Error('無法讀取字體資源');
    const chunks:Uint8Array[]=[];let total=0;
    try{
      while(true){const {done,value}=await reader.read();if(done)break;total+=value.byteLength;if(total>max){c.abort();throw Error('字體資源超過大小限制');}chunks.push(value);}
    }finally{reader.releaseLock();}
    const bytes=new ArrayBuffer(total),out=new Uint8Array(bytes);let pos=0;
    for(const chunk of chunks){out.set(chunk,pos);pos+=chunk.length;}
    return bytes;
  }catch(e){c.abort();throw e;}
  finally{clearTimeout(timer);signal.removeEventListener('abort',abort);}
}
const asText=(b:ArrayBuffer)=>new TextDecoder('utf-8',{fatal:true}).decode(b);
export function checkWoff2(bytes:ArrayBuffer):void{
  const v=new DataView(bytes);
  check(bytes.byteLength>=48&&bytes.byteLength<=MAX_FILE&&v.getUint32(0)===0x774f4632&&v.getUint32(8)===bytes.byteLength&&v.getUint16(12)>0&&v.getUint16(12)<=256&&v.getUint32(16)>0&&v.getUint32(16)<=8_000_000,'WOFF2 檔頭或大小不符合試看限制');
}
let serial=0;
export async function loadOnlinePreview(font:OnlineFont,version:string,signal:AbortSignal):Promise<PreviewProof>{
  const base=packageBase(font.id,version),weight=previewWeight(font),sample=previewSample(font);
  const alive=()=>{if(signal.aborted)throw Error('已取消試看')};
  const cacheKey=font.id+'@'+version+'/'+weight;
  const cached=await readPreviewCache(cacheKey);
  const resources:Record<string,CachedResource>=Object.create(null);
  let networkUsed=false;
  const obtain=async(path:string,max:number)=>{
    alive();
    const old=cached?.resources[path];
    if(old&&old.bytes.byteLength<=max&&await sha256(old.bytes)===old.sha256){
      alive();resources[path]=old;return old.bytes;
    }
    networkUsed=true;
    const bytes=await getBytes(base+path,max,signal);
    resources[path]={bytes,sha256:await sha256(bytes)};
    alive();return bytes;
  };
  const [pkg,licenseBytes]=await Promise.all([obtain('package.json',64_000),obtain('LICENSE',64_000)]);
  const notice=asText(licenseBytes);
  validatePreviewLicense(font.id,version,JSON.parse(asText(pkg)),notice);
  const license={notice,sha256:await sha256(licenseBytes),packageName:'@fontsource/'+font.id,version};
  alive();
  const css=asText(await obtain(weight+'.css',512_000));
  const declarations=parsePreviewCss(css,font,weight);
  const slices=choosePreviewSlices(declarations,sample);
  const codes=[...new Set([...sample].filter(ch=>!/\s/u.test(ch)).map(ch=>ch.codePointAt(0)!))];
  const family='PSG Online Preview '+(++serial);
  const faces:FontFace[]=[];let total=0;
  const dispose=()=>{for(const face of faces)document.fonts.delete(face);};
  try{
    for(const slice of slices){
      alive();
      const remaining=Math.min(MAX_FILE,MAX_TOTAL-total);
      check(remaining>0,'試看資源總量超限');
      const bytes=await obtain(slice.file,remaining);
      checkWoff2(bytes);total+=bytes.byteLength;
      // Use browser font sanitation; never inject downloaded CSS or use a remote URL in FontFace.
      const face=new FontFace(family,bytes,{weight:String(weight),style:'normal',unicodeRange:slice.range});
      await face.load();alive();
      const assigned=codes.filter(cp=>[...declarations].reverse().find(s=>covered(s,cp))===slice);
      await inspectOnlineSlice(bytes,assigned,signal);
      alive();faces.push(face);
    }
    alive();
    await savePreviewCache(cacheKey,resources);
    alive();for(const face of faces)document.fonts.add(face);
    return {family,sample,weight,version,bytes:total,files:faces.length,license,fromCache:!networkUsed,verifiedCharacters:codes.length,dispose};
  }catch(e){dispose();throw e;}
}
