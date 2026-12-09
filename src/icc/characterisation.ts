import {deltaE00,type Lab} from './quality';
export const FOGRA_DATASETS = {
  FOGRA51:'FOGRA51', FOGRA52:'FOGRA52', FOGRA39:'FOGRA39L', FOGRA47:'FOGRA47L',
} as const;
export type CharacterisationPatch={id:string;cmyk:[number,number,number,number];lab:Lab};
/** Strict subset of ISO28178/CGATS used by the four registered Fogra datasets. */
export function parseCharacterisation(text:string,descriptor:string,expectedCount=1617):CharacterisationPatch[]{
  const lines=text.replace(/^\uFEFF/,'').split(/\r?\n/).map(s=>s.trim()).filter(s=>s&&!s.startsWith('#'));
  const declared=lines.find(s=>/^(?:FILE_)?DESCRIPTOR\s/.test(s))?.replace(/^(?:FILE_)?DESCRIPTOR\s+/,'').replace(/^"|"$/g,'');
  if(declared!==descriptor)throw Error('Unexpected characterization descriptor: expected '+JSON.stringify(descriptor)+', received '+JSON.stringify(declared));
  const block=(name:string)=>{
    const a=lines.indexOf('BEGIN_'+name), b=lines.indexOf('END_'+name);
    if(a<0||b<=a||lines.lastIndexOf('BEGIN_'+name)!==a||lines.lastIndexOf('END_'+name)!==b)throw Error('Invalid '+name+' block');
    return lines.slice(a+1,b);
  };
  const columns=block('DATA_FORMAT').join(' ').split(/\s+/);
  const count=(key:string)=>Number(lines.find(s=>s.startsWith(key+' ')||s.startsWith(key+'\t'))?.split(/\s+/)[1]);
  if(count('NUMBER_OF_FIELDS')!==columns.length||new Set(columns).size!==columns.length)throw Error('Invalid fields');
  const required=['SAMPLE_ID','CMYK_C','CMYK_M','CMYK_Y','CMYK_K','LAB_L','LAB_A','LAB_B'].map(k=>columns.indexOf(k));
  if(required.some(i=>i<0))throw Error('Missing CMYK/Lab fields');
  const rows=block('DATA');
  if(count('NUMBER_OF_SETS')!==rows.length||rows.length!==expectedCount)throw Error('Unexpected patch count: expected '+expectedCount+', declared '+count('NUMBER_OF_SETS')+', actual '+rows.length);
  const ids=new Set<string>();
  return rows.map(line=>{
    const cells=line.split(/\s+/);
    if(cells.length!==columns.length)throw Error('Invalid patch width');
    const id=cells[required[0]!]!;
    if(ids.has(id))throw Error('Duplicate sample ID');
    ids.add(id);
    const v=required.slice(1).map(i=>Number(cells[i]));
    if(v.some(x=>!Number.isFinite(x))||v.slice(0,4).some(x=>x<0||x>100)||v[4]!<0||v[4]!>100)throw Error('Invalid patch values');
    return {id,cmyk:[v[0]!,v[1]!,v[2]!,v[3]!],lab:[v[4]!,v[5]!,v[6]!]};
  });
}
export function characterize(patches:readonly CharacterisationPatch[],predicted:ArrayLike<number>){
  if(!patches.length||predicted.length!==patches.length*3)throw Error('Invalid Lab result size');
  const errors=patches.map((p,i)=>{
    const lab:Lab=[predicted[i*3]!,predicted[i*3+1]!,predicted[i*3+2]!];
    if(lab.some(v=>!Number.isFinite(v)))throw Error('Non-finite Lab');
    return {id:p.id,deltaE00:deltaE00(p.lab,lab)};
  });
  const sorted=[...errors].sort((a,b)=>a.deltaE00-b.deltaE00);
  return {count:errors.length,mean:errors.reduce((a,b)=>a+b.deltaE00,0)/errors.length,
    p95:sorted[Math.ceil(errors.length*.95)-1]!.deltaE00,max:sorted[errors.length-1]!.deltaE00,
    worst:sorted.slice(-10).reverse()};
}
