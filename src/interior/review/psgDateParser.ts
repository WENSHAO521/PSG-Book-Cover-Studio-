/**
 * PSG date parser feasibility prototype, independently authored from CSL-JSON
 * date-parts and the documented public parse/format API.
 * Not a drop-in replacement; ambiguous or unsupported inputs are preserved as raw.
 * Review-only: do not use in production without the compatibility audit.
 */
export type DateParts = [number, number?, number?];
export type BibliographicDate = {
  'date-parts'?: DateParts[];
  raw?: string;
  literal?: string;
};

const monthNames = new Map<string, number>();
['January','February','March','April','May','June','July','August','September','October','November','December'].forEach((name,i)=>{
  monthNames.set(name.toLowerCase(),i+1);
  monthNames.set(name.slice(0,3).toLowerCase(),i+1);
});
const leap = (y:number) => y%4===0 && (y%100!==0 || y%400===0);
function parts(y:number,m?:number,d?:number): DateParts | undefined {
  if (!Number.isSafeInteger(y)) return;
  if (m===undefined) return d===undefined?[y]:undefined;
  if (!Number.isInteger(m)||m<1||m>12) return;
  if (d===undefined) return [y,m];
  const lengths=[31,leap(y)?29:28,31,30,31,30,31,31,30,31,30,31];
  if (!Number.isInteger(d)||d<1||d>lengths[m-1]!) return;
  return [y,m,d];
}
function one(input: string | number): DateParts | undefined {
  if(typeof input==='number'){
    if(!Number.isFinite(input)) return;
    const dt=new Date(input);
    return parts(dt.getUTCFullYear(),dt.getUTCMonth()+1,dt.getUTCDate());
  }
  let s=input.trim();
  // Accept a complete ISO datetime only; retain its stated calendar date,
  // not the date after converting the timezone offset to UTC.
  const timestamp=/^([+-]?\d{4,}-\d{2}-\d{2})T(?:[01]\d|2[0-3]):[0-5]\d(?::[0-5]\d(?:\.\d+)?)?(?:Z|[+-](?:[01]\d|2[0-3]):[0-5]\d)?$/i.exec(s);
  if(timestamp) s=timestamp[1]!;
  // ISO-style date and reduced precision; do not guess missing components.
  const iso=/^([+-]?\d{4,})(?:[-/](\d{1,2})(?:[-/](\d{1,2}))?)?$/.exec(s);
  if(iso) return parts(Number(iso[1]),iso[2]===undefined?undefined:Number(iso[2]),iso[3]===undefined?undefined:Number(iso[3]));
  const year=/^[+-]?\d{1,3}$/.exec(s);
  if(year) return parts(Number(s));
  // Explicit English month names, in either ordinary bibliographic order.
  const words=s.replace(/,/g,' ').trim().split(/\s+/);
  if(words.length===2||words.length===3){
    const idx=words.findIndex(w=>monthNames.has(w.toLowerCase().replace(/\.$/,'')));
    if(idx!==-1){
      const month=monthNames.get(words[idx]!.toLowerCase().replace(/\.$/,''))!;
      const nums=words.filter((_,i)=>i!==idx);
      if(nums.every(x=>/^[+-]?\d+$/.test(x))){
        const y=nums.findIndex(x=>/^[+-]?\d{4,}$/.test(x));
        if(y!==-1)return parts(Number(nums[y]),month,nums.length===2?Number(nums[1-y]):undefined);
      }
    }
  }
  return;
}
export function parse(input:string|number,end?:string|number): BibliographicDate {
  // A slash range is accepted only when both endpoints are explicitly ISO
  // precision dates (not an ambiguous numeric month/day string).
  if(end===undefined && typeof input==='string'){
    const range=/^([+-]?\d{4,}(?:-\d{1,2}(?:-\d{1,2})?)?)\/([+-]?\d{4,}(?:-\d{1,2}(?:-\d{1,2})?)?)$/.exec(input.trim());
    if(range) return parse(range[1]!,range[2]!);
  }
  const first=one(input);
  const last=end===undefined?undefined:one(end);
  if(!first||(end!==undefined&&!last))return {raw:end===undefined?String(input):String(input)+' / '+String(end)};
  return {'date-parts':last?[first,last]:[first]};
}
export function format(date:BibliographicDate,delimiter='-'): string {
  if(!date||typeof date!=='object')return '';
  if(!Array.isArray(date['date-parts'])||!date['date-parts'].length)return date.raw??date.literal??'';
  return date['date-parts'].map(p=>{
    const y=p[0];
    const validated=parts(y,p[1],p[2]);
    if(!validated)throw new RangeError('Invalid bibliographic date-parts');
    return validated.map((v,i)=>i===0?String(v):String(v).padStart(2,'0')).join(delimiter);
  }).join('/');
}
