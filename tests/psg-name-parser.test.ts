import { describe, expect, it } from 'vitest';
import { parse, format, type BibliographicName } from '../packages/psg-name-parser/src/psgNameParser';

describe('independent bibliographic name prototype',()=>{
  it('handles explicit Western name fields and particles',()=>{
    expect(parse('Elena Rivera')).toEqual({family:'Rivera',given:'Elena'});
    expect(parse('Rivera, Elena')).toEqual({family:'Rivera',given:'Elena'});
    expect(parse('Ana Maria de la Cruz')).toEqual({family:'Cruz',given:'Ana Maria','non-dropping-particle':'de la'});
    expect(parse('King, Jr., Martin')).toEqual({family:'King',given:'Martin',suffix:'Jr.'});
  });
  it('preserves ambiguous and institutional names without guessing',()=>{
    for(const literal of ['王明','김민서','山田太郎','Laozi','王 明'])expect(parse(literal)).toEqual({literal});
    expect(parse('{公共政策研究中心}')).toEqual({literal:'公共政策研究中心'});
    expect(parse('王, 明')).toEqual({family:'王',given:'明'});
    expect(parse('김, 민서')).toEqual({family:'김',given:'민서'});
  });
  it('formats structured and literal names',()=>{
    expect(format({family:'Rivera',given:'Elena'})).toBe('Elena Rivera');
    expect(format({family:'Rivera',given:'Elena'},true)).toBe('Rivera, Elena');
    expect(format({literal:'公共政策研究中心'})).toBe('公共政策研究中心');
    expect(format({family:'Cruz',given:'Ana','non-dropping-particle':'de la'})).toBe('Ana de la Cruz');
  });
  it('records upstream behavioral differences without treating them as parity',async()=>{
    // @ts-expect-error — existing upstream transitive package has no declarations.
    const old=await import('@citation-js/name');
    const baseline=(old.default??old) as {parse(input:string):unknown;format(name:BibliographicName,reversed?:boolean):unknown};
    const cases=['Elena Rivera','Rivera, Elena','John Q. Smith','Ana Maria de la Cruz','Ludwig van Beethoven','King, Jr., Martin','王明','王, 明','김민서','김, 민서','山田太郎','Laozi','{公共政策研究中心}','World Health Organization',''];
    const observed=(fn:()=>unknown)=>{try{return {value:fn()}}catch(e){return {error:e instanceof Error?e.name:String(e)}}};
    // Object property order is irrelevant; array order is retained.
    const canonical=(value:unknown):unknown=>Array.isArray(value)?value.map(canonical):value&&typeof value==='object'?Object.fromEntries(Object.entries(value).sort(([a],[b])=>a.localeCompare(b)).map(([k,v])=>[k,canonical(v)])):value;
    const compare=(a:()=>unknown,b:()=>unknown)=>{const previous=observed(a),candidate=observed(b);return {previous,candidate,equal:JSON.stringify(canonical(previous))===JSON.stringify(canonical(candidate))}};
    const parseCases=cases.map(input=>({input,...compare(()=>baseline.parse(input),()=>parse(input))}));
    const names:BibliographicName[]=[{family:'Rivera',given:'Elena'},{family:'Cruz',given:'Ana','non-dropping-particle':'de la'},{family:'King',given:'Martin',suffix:'Jr.'},{literal:'公共政策研究中心'},{family:'王',given:'明'}];
    const formatCases=names.flatMap(input=>[false,true].map(reversed=>({input,reversed,...compare(()=>baseline.format(input,reversed),()=>format(input,reversed))})));
    console.info('PSG_NAME_COMPATIBILITY',JSON.stringify({reviewOnly:true,parseCases,formatCases}));
    expect(parseCases).toHaveLength(15);
    expect(formatCases).toHaveLength(10);
    expect(parseCases.slice(0,2).every(c=>c.equal)).toBe(true);
  });
});
