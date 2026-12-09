/** Strict in-memory reader for Fontsource npm tarballs. Never writes paths to
 * disk, evaluates scripts, or injects package CSS. Unsupported tar extensions
 * fail closed rather than guessing their meaning. */
import {archivePaths,type ArchiveIdentity} from './onlineFontArchive';
import {parseOnlineFont,type OnlineFont} from './onlineFontCatalog';
import {checkWoff2,parseRanges,validateOflNotice} from './onlineFontPreview';
import {sha256} from './onlineFontCache';
const LIMIT=128_000_000,MAX_ENTRIES=6000;
const check=(ok:unknown,msg:string)=>{if(!ok)throw Error(msg)};
const decoder=new TextDecoder('utf-8',{fatal:true});
const field=(b:Uint8Array)=>decoder.decode(b.subarray(0,b.indexOf(0)<0?b.length:b.indexOf(0))).trim();
function octal(b:Uint8Array):number{
  const s=field(b);check(/^[0-7]+$/.test(s),'不支援 tar 數值格式');
  const n=parseInt(s,8);check(Number.isSafeInteger(n),'tar 數值超限');return n;
}
export function unpackTar(bytes:Uint8Array):Map<string,Uint8Array>{
  check(bytes.length<=LIMIT&&bytes.length%512===0,'tar 長度不符合');
  const files=new Map<string,Uint8Array>(),seen=new Set<string>();
  let count=0,ended=false;
  for(let pos=0;pos+512<=bytes.length;){
    const h=bytes.subarray(pos,pos+512);
    if(h.every(v=>v===0)){
      check(pos+1024<=bytes.length&&bytes.subarray(pos).every(v=>v===0),'tar 結尾無效');
      ended=true;break;
    }
    check(++count<=MAX_ENTRIES,'tar 檔案數量超限');
    let sum=0;for(let i=0;i<512;i++)sum+=i>=148&&i<156?32:h[i]!;
    check(sum===octal(h.subarray(148,156)),'tar header checksum 不符');
    check(field(h.subarray(257,263))==='ustar','只支援標準 ustar 套件');
    const name=field(h.subarray(0,100)),prefix=field(h.subarray(345,500));
    const full=prefix?prefix+'/'+name:name;
    const type=h[156],size=octal(h.subarray(124,136));
    const dir=type===53,path=full.replace(/\/$/,'');
    check((path==='package'&&dir)||path.startsWith('package/'),'非 package 根路徑');
    check(path.split('/').every(s=>s!=='.'&&s!=='..'&&/^[A-Za-z0-9_.@+-]+$/.test(s))&&!seen.has(path),'tar 不安全或重複路徑');
    seen.add(path);
    check((type===0||type===48||dir)&&(!dir||size===0),'拒絕連結或特殊 tar 成員');
    const start=pos+512,end=start+size,next=start+Math.ceil(size/512)*512;
    check(end<=bytes.length&&next<=bytes.length,'tar 檔案截斷');
    if(!dir)files.set(path.slice('package/'.length),bytes.subarray(start,end));
    pos=next;
  }
  check(ended&&files.size>0,'tar 缺少正常結尾或檔案');
  return files;
}
export async function gunzipPackage(archive:ArrayBuffer):Promise<Uint8Array>{
  const stream=new Blob([archive]).stream().pipeThrough(new DecompressionStream('gzip'));
  const reader=stream.getReader(),chunks:Uint8Array[]=[];let total=0;
  try{
    while(true){const {done,value}=await reader.read();if(done)break;
      total+=value.byteLength;if(total>LIMIT){await reader.cancel();throw Error('解包容量超限');}chunks.push(value);
    }
  }finally{reader.releaseLock();}
  const out=new Uint8Array(total);let at=0;for(const b of chunks){out.set(b,at);at+=b.length;}return out;
}
export interface PackageFace {file:string;style:'normal'|'italic';weight:string;range:string}
export interface PackageAsset {file:string;bytes:number;sha256:string}
export interface PackageManifest {key:string;name:string;version:string;integrity:string;family:string;kind:'static'|'variable';weights:number[];styles:string[];subsets:string[];license:string;licenseSha256:string;faces:PackageFace[];assets:PackageAsset[];bytes:number}
const copy=(v:Uint8Array)=>{const b=new ArrayBuffer(v.byteLength);new Uint8Array(b).set(v);return b;};
function textFile(files:Map<string,Uint8Array>,name:string,max:number):string{
  const v=files.get(name);if(!v||!v.byteLength||v.byteLength>max)throw Error('缺少或超限：'+name);return decoder.decode(v);
}
export function parsePackageFaces(css:string,id:string,family:string,weight:string,style:'normal'|'italic',kind:'static'|'variable'):PackageFace[]{
  const clean=css.replace(/\/\*[\s\S]*?\*\//g,'').trim(),pattern=/@font-face\s*\{([^{}]*)\}/g;
  const blocks=[...clean.matchAll(pattern)];
  check(blocks.length>0&&blocks.length<=512&&!clean.replace(pattern,'').trim(),'不支援的字體 CSS');
  return blocks.map(([,body])=>{
    const get=(k:string)=>new RegExp('(?:^|;)\\s*'+k+'\\s*:\\s*([^;]+);?','i').exec(body!)?.[1]?.trim();
    check(get('font-family')?.replace(/^['"]|['"]$/g,'')===family&&get('font-style')===style&&get('font-weight')?.replace(/\s+/g,' ')===weight,'字族／字重／樣式不符');
    const urls=[...(get('src')??'').matchAll(/url\(\s*['"]?([^'")\s]+)['"]?\s*\)/gi)].map(m=>m[1]!);
    check(urls.length>0&&urls.every(u=>u.startsWith('./files/'+id+'-')&&/^\.\/files\/[a-z0-9-]+\.woff2?$/.test(u)),'非套件內字檔');
    const woff2=urls.filter(u=>u.endsWith('.woff2'));
    const suffix='-'+(kind==='variable'?'wght':weight)+'-'+style+'.woff2';
    check(woff2.length===1&&woff2[0]!.endsWith(suffix),'缺少符合描述的 WOFF2');
    const range=get('unicode-range');if(!range)throw Error('缺少 Unicode 範圍');
    parseRanges(range);
    return {file:woff2[0]!.slice(2),style,weight,range};
  });
}
/** A resource manifest, NOT a declaration of publication readiness.
 * Use metadata from the verified archive, not the mutable online catalog. */
export async function buildPackageManifest(identity:ArchiveIdentity,files:Map<string,Uint8Array>):Promise<PackageManifest>{
  const paths=archivePaths(identity);
  check(paths.key===identity.key&&paths.name===identity.name&&paths.tarball===identity.tarball,'套件身分不符');
  const pkg=JSON.parse(textFile(files,'package.json',256_000));
  check(pkg?.name===paths.name&&pkg?.version===identity.version&&pkg?.license==='OFL-1.1','套件內部身分或授權不符');
  const notice=textFile(files,'LICENSE',64_000);validateOflNotice(notice);
  const raw=JSON.parse(textFile(files,'metadata.json',256_000));
  const font:OnlineFont|null=parseOnlineFont({...raw,variable:!!raw?.variable});
  if(!font||font.id!==identity.id||raw?.license?.type!=='OFL-1.1')throw Error('套件字族元資料不符');
  const kind=identity.kind,family=font.family+(kind==='variable'?' Variable':'');
  const faces:PackageFace[]=[];
  if(kind==='variable'){
    const w=raw.variable?.wght;
    const lo=Number(w?.min),hi=Number(w?.max);
    check(Number.isInteger(lo)&&Number.isInteger(hi)&&lo>=1&&hi<=1000&&lo<hi,'不支援的可變字重軸');
    for(const s of font.styles){const style=s as 'normal'|'italic';
      faces.push(...parsePackageFaces(textFile(files,style==='italic'?'wght-italic.css':'wght.css',512_000),font.id,family,lo+' '+hi,style,kind));}
  }else{
    for(const weight of font.weights)for(const s of font.styles){const style=s as 'normal'|'italic';
      faces.push(...parsePackageFaces(textFile(files,weight+(style==='italic'?'-italic':'')+'.css',512_000),font.id,family,String(weight),style,kind));}
  }
  check(faces.length>0&&faces.length<=4096,'字體宣告數超限');
  const assets:PackageAsset[]=[];let bytes=0;
  for(const file of new Set(faces.map(x=>x.file))){
    const data=files.get(file);if(!data)throw Error('缺少引用資源：'+file);
    const buffer=copy(data);checkWoff2(buffer);
    bytes+=buffer.byteLength;check(bytes<=48_000_000,'有效字檔總量超限');
    assets.push({file,bytes:buffer.byteLength,sha256:await sha256(buffer)});
  }
  return {key:identity.key,name:identity.name,version:identity.version,integrity:identity.integrity,family,kind,weights:font.weights,styles:font.styles,subsets:font.subsets,license:notice,licenseSha256:await sha256(copy(files.get('LICENSE')!)),faces,assets,bytes};
}
