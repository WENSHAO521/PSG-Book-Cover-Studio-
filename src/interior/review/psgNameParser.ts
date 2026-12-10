/**
 * Independently authored bibliographic name parser feasibility prototype.
 * Public CSL-JSON name fields; no external parser dependency.
 * Not a drop-in replacement. Ambiguous single-token and unspaced East Asian
 * names are preserved as literal rather than guessing family/given boundaries.
 */
export type BibliographicName = {
  family?: string;
  given?: string;
  literal?: string;
  suffix?: string;
  'dropping-particle'?: string;
  'non-dropping-particle'?: string;
};

const EAST_ASIAN=/[\p{Script=Han}\p{Script=Hangul}\p{Script=Hiragana}\p{Script=Katakana}]/u;
const PARTICLES=new Set(['al','ap','bin','da','dal','de','del','della','der','di','dos','du','la','le','ten','ter','van','von']);
function familyFields(value:string):BibliographicName{
  const tokens=value.split(/\s+/u);
  const prefix:string[]=[];
  while(tokens.length>1&&PARTICLES.has(tokens[0]!)&&tokens[0]===tokens[0]!.toLowerCase())prefix.push(tokens.shift()!);
  return prefix.length?{family:tokens.join(' '),'non-dropping-particle':prefix.join(' ')}:{family:value};
}
export function parse(input:string):BibliographicName{
  const s=input.trim().replace(/\s+/gu,' ');
  if(!s)return {literal:''};
  // Explicit braces are a product-level convention for institutional names.
  if(s.startsWith('{')&&s.endsWith('}'))return {literal:s.slice(1,-1).trim()};
  const comma=s.split(',').map(x=>x.trim());
  if(comma.length===2&&comma[0]&&comma[1])return {...familyFields(comma[0]),given:comma[1]};
  // Bibliographic comma form: family, suffix, given (BibTeX convention).
  if(comma.length===3&&comma.every(Boolean))return {...familyFields(comma[0]!),suffix:comma[1],given:comma[2]};
  if(comma.length>1)return {literal:s};
  if(EAST_ASIAN.test(s))return {literal:s};
  const words=s.split(' ');
  if(words.length===1)return {literal:s};
  const last=words.pop()!;
  const family=[last];
  while(words.length>1&&PARTICLES.has(words[words.length-1]!))family.unshift(words.pop()!);
  return {...familyFields(family.join(' ')),given:words.join(' ')};
}
export function format(name:BibliographicName,reversed=false):string{
  if(typeof name.literal==='string')return name.literal;
  const given=name.given?.trim()??'';
  const family=[name['non-dropping-particle'],name.family].filter(Boolean).join(' ').trim();
  const dropping=name['dropping-particle']?.trim()??'';
  const suffix=name.suffix?.trim()??'';
  if(reversed){
    return [family,[given,dropping].filter(Boolean).join(' '),suffix].filter(Boolean).join(', ');
  }
  const body=[given,dropping,family].filter(Boolean).join(' ');
  return [body,suffix].filter(Boolean).join(', ');
}
