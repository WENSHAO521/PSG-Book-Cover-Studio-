/** Validate every referenced font asset, not just the preview sample.
 * Admission here means a pinned local resource, NOT publication readiness. */
import {readTables} from './fontParse';
import {parseRanges} from './onlineFontPreview';
import {cmapGlyphLookup} from './onlineFontCmap';
import type {PackageManifest} from './onlineFontUnpack';
import {sha256} from './onlineFontCache';
const check=(ok:unknown,msg:string)=>{if(!ok)throw Error(msg)};
export interface AdmissionRecord {id:string;integrity:string;manifestSha256:string;assetCount:number;verifiedAt:number}
export function installedFontId(key:string):string{
  const m=/^@(fontsource|fontsource-variable)\/([a-z0-9]+(?:-[a-z0-9]+)*)@(\d+\.\d+\.\d+)$/.exec(key);
  if(!m||m[2]!.length>100||m[3]!.length>24)throw Error('無效固定版本字體 ID');
  return 'online:'+(m[1]==='fontsource-variable'?'v':'s')+':'+m[2]+':'+m[3];
}
export function checkFaceDescriptors(tables:Map<string,Uint8Array>,weight:string,style:string):void{
  const os2=tables.get('OS/2');
  if(!os2||os2.byteLength<64)throw Error('缺少 OS/2 權限及字重資料');
  const v=new DataView(os2.buffer,os2.byteOffset,os2.byteLength);
  check(v.getUint16(8)===0,'內嵌或子集化權限不是無限制');
  check(!!(v.getUint16(62)&1)===(style==='italic'),'字檔斜體標記不一致');
  const [lo,hi]=weight.split(' ').map(Number);
  const fvar=tables.get('fvar');
  if(hi===undefined){
    check(!fvar&&v.getUint16(4)===lo,'靜態字重不一致');
    return;
  }
  if(!fvar||fvar.byteLength<16)throw Error('缺少可變字重軸');
  const d=new DataView(fvar.buffer,fvar.byteOffset,fvar.byteLength),start=d.getUint16(4),count=d.getUint16(8),size=d.getUint16(10);
  check(start>=16&&count>0&&count<=64&&size>=20&&start+count*size<=d.byteLength,'可變軸格式不正確');
  let matches=0;
  for(let i=0;i<count;i++){
    const p=start+i*size;if(d.getUint32(p)!==0x77676874)continue;
    const min=d.getInt32(p+4)/65536,def=d.getInt32(p+8)/65536,max=d.getInt32(p+12)/65536;
    check(min===lo&&max===hi&&def>=min&&def<=max,'可變字重軸範圍不一致');matches++;
  }
  check(matches===1,'缺少唯一 wght 軸');
}
/** Bound work by checking at most 128 selected declared codepoints per face.
 * Some declared ranges legitimately include holes; require an actual glyph,
 * record neither complete coverage nor a regional shaping certification. */
export function hasMappedGlyph(ranges:[number,number][],lookup:(cp:number)=>number):boolean{
  let budget=128;
  for(const [a,b] of ranges){
    for(const cp of new Set([a,Math.floor((a+b)/2),b])){
      if(budget--<=0)return false;
      if(lookup(cp)>0)return true;
    }
  }
  return false;
}
export async function admitPackage(manifest:PackageManifest,files:Map<string,Uint8Array>):Promise<AdmissionRecord>{
  for(const asset of manifest.assets){
    const raw=files.get(asset.file);
    if(!raw||raw.byteLength!==asset.bytes)throw Error('資源遺失：'+asset.file);
    const bytes=new ArrayBuffer(raw.byteLength);new Uint8Array(bytes).set(raw);
    check(await sha256(bytes)===asset.sha256,'字檔指紋不一致：'+asset.file);
    const tables=await readTables(bytes,undefined,8_000_000);
    const cmap=tables.get('cmap'),maxp=tables.get('maxp');
    if(!cmap||!maxp||!tables.get('name'))throw Error('字檔缺少必要表：'+asset.file);
    const lookup=cmapGlyphLookup(cmap,maxp);
    const faces=manifest.faces.filter(f=>f.file===asset.file);
    check(faces.length>0,'未引用字檔');
    for(const face of faces){
      checkFaceDescriptors(tables,face.weight,face.style);
      check(hasMappedGlyph(parseRanges(face.range),lookup),'字檔未找到宣告範圍內的有效字形：'+asset.file);
    }
  }
  const payload=new TextEncoder().encode(JSON.stringify(manifest));
  const buffer=new ArrayBuffer(payload.length);new Uint8Array(buffer).set(payload);
  return {id:installedFontId(manifest.key),integrity:manifest.integrity,manifestSha256:await sha256(buffer),assetCount:manifest.assets.length,verifiedAt:Date.now()};
}
