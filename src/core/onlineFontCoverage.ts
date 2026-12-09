/** Exact cmap and descriptor audit for the requested book code points.
 * This is not a shaping, line-breaking or reading-system certification. */
import {readTables,sniffFormat} from './fontParse';
import {cmapGlyphLookup} from './onlineFontCmap';
import {checkFaceDescriptors} from './onlineFontAdmission';
import {parseRanges} from './onlineFontPreview';
import type {MaterializedFont} from './onlineFontMaterialized';

export interface CoverageRequest {codes:number[];required:number[];weights:[number,number[]][]}
type TableReader=(bytes:ArrayBuffer)=>Promise<Map<string,Uint8Array>>;
const check=(ok:unknown,message:string)=>{if(!ok)throw Error(message)};
export async function auditOnlineCoverage(source:MaterializedFont,request:CoverageRequest,read:TableReader=bytes=>readTables(bytes,undefined,8_000_000)):Promise<number[]>{
  const codeSet=new Set(request.codes),codes=[...codeSet],required=new Set(request.required);
  const valid=(cp:number)=>Number.isInteger(cp)&&cp>=0&&cp<=0x10ffff;
  check(codes.length<=50000&&codes.every(valid)&&request.required.every(cp=>valid(cp)&&codeSet.has(cp)),'無效 EPUB 字形查詢');
  check(request.weights.length<=32&&request.weights.every(([w,cps])=>Number.isInteger(w)&&w>=1&&w<=1000&&cps.every(cp=>required.has(cp))),'無效 EPUB 字重查詢');
  const weights=new Map(request.weights.map(([w,cps])=>[w,new Set(cps)]));
  const normal=new Set<number>(),mapped=new Set<number>();
  const assets=new Map(source.assets.map(a=>[a.file,a.data]));
  const facesByFile=new Map<string,typeof source.manifest.faces>();
  for(const face of source.manifest.faces){const list=facesByFile.get(face.file)??[];list.push(face);facesByFile.set(face.file,list);}
  let budget=20_000_000;
  for(const [file,faces] of facesByFile){
    const selected=faces.flatMap(face=>{
      const ranges=parseRanges(face.range);
      budget-=codes.length*ranges.length;
      check(budget>=0,'EPUB 字形驗證工作量超限');
      const candidates=codes.filter(cp=>ranges.some(([a,b])=>cp>=a&&cp<=b));
      return candidates.length?[{face,candidates}]:[];
    });
    if(!selected.length)continue;
    const bytes=assets.get(file);
    if(!bytes||sniffFormat(bytes)!=='woff2')throw Error('缺少有效 EPUB 字檔：'+file);
    const tables=await read(bytes);
    const cmap=tables.get('cmap'),maxp=tables.get('maxp');
    if(!cmap||!maxp)throw Error('EPUB 字檔缺少 cmap/maxp：'+file);
    const lookup=cmapGlyphLookup(cmap,maxp);
    for(const {face,candidates} of selected){
      checkFaceDescriptors(tables,face.weight,face.style);
      const [lo,hi=lo]=face.weight.split(' ').map(Number);
      for(const cp of candidates){
        if(!lookup(cp))continue;
        mapped.add(cp);
        if(face.style!=='normal')continue;
        normal.add(cp);
        for(const [weight,missing] of weights)if(weight>=lo!&&weight<=hi!)missing.delete(cp);
      }
    }
  }
  const missing=[...required].filter(cp=>!normal.has(cp));
  if(missing.length)throw Error('EPUB 實際 cmap 缺字（正常字型）：U+'+missing[0]!.toString(16).toUpperCase()+'，共 '+missing.length+' 項');
  for(const [weight,remaining] of weights)if(remaining.size)throw Error('EPUB 指定字重 '+weight+' 缺少實際字形：U+'+[...remaining][0]!.toString(16).toUpperCase());
  return codes.filter(cp=>mapped.has(cp));
}
