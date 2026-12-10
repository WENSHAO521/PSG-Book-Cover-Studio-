import { describe, expect, it } from 'vitest';
import { parse, format, type BibliographicDate } from '../packages/psg-date-parser/src/psgDateParser';

describe('independent date parser prototype', () => {
  it('preserves precision, explicit ranges and leap days', () => {
    expect(parse('2024')).toEqual({'date-parts':[[2024]]});
    expect(parse('2024-02')).toEqual({'date-parts':[[2024,2]]});
    expect(parse('2024-02-29')).toEqual({'date-parts':[[2024,2,29]]});
    expect(parse('29 February 2024')).toEqual({'date-parts':[[2024,2,29]]});
    expect(parse('2024','2025')).toEqual({'date-parts':[[2024],[2025]]});
    expect(parse(0)).toEqual({'date-parts':[[1970,1,1]]});
    expect(parse('2024-02-29T23:55:00-08:00')).toEqual({'date-parts':[[2024,2,29]]});
    expect(parse('2024-03-01/2024-04-01')).toEqual({'date-parts':[[2024,3,1],[2024,4,1]]});
    expect(parse('2024/2025')).toEqual({'date-parts':[[2024],[2025]]});
  });
  it('does not guess impossible dates or ambiguous month/day order', () => {
    for(const raw of ['1900-02-29','2024-13-01','2024-04-31','03/04/2024','forthcoming','']) {
      expect(parse(raw)).toEqual({raw});
    }
  });
  it('formats validated CSL date parts', () => {
    expect(format({'date-parts':[[2024,2,29]]})).toBe('2024-02-29');
    expect(format({'date-parts':[[2024,2]]},'/')).toBe('2024/02');
    expect(format({'date-parts':[[2024],[2025]]})).toBe('2024/2025');
    expect(format({raw:'forthcoming'})).toBe('forthcoming');
    expect(()=>format({'date-parts':[[2024,2,30]]})).toThrow(RangeError);
  });
  it('records black-box differences without hiding incompatibility', async () => {
    // @ts-expect-error — existing transitive npm package has no declarations.
    const old=await import('@citation-js/date');
    const baseline=(old.default??old) as {parse(input:string|number,end?:string|number):unknown;format(date:BibliographicDate,delimiter?:string):unknown};
    const inputs: (string|number)[]=['2024','2024-02','2024-02-29','29 February 2024','Feb 2024','2024/02/29','2024-2-9',0,'1900-02-29','2024-13-01','03/04/2024','forthcoming','2024-02-29T12:00:00Z','2024-02-29 extra','2024-03-01/2024-04-01','2024年2月29日',''];
    const result=(fn:()=>unknown)=>{try{return {value:fn()}}catch(e){return {error:e instanceof Error?e.name:String(e)}}};
    const cases=inputs.map(input=>{
      const previous=result(()=>baseline.parse(input));
      const candidate=result(()=>parse(input));
      return {input,previous,candidate,equal:JSON.stringify(previous)===JSON.stringify(candidate)};
    });
    const formatted=[{'date-parts':[[2024,2,29]]},{'date-parts':[[2024,2]]},{'date-parts':[[2024],[2025]]},{raw:'forthcoming'}] as BibliographicDate[];
    const formatCases=formatted.map(input=>{
      const previous=result(()=>baseline.format(input));
      const candidate=result(()=>format(input));
      return {input,previous,candidate,equal:JSON.stringify(previous)===JSON.stringify(candidate)};
    });
    console.info('PSG_DATE_COMPATIBILITY',JSON.stringify({reviewOnly:true,cases,formatCases}));
    expect(cases).toHaveLength(inputs.length);
    expect(cases.slice(0,3).every(c=>c.equal)).toBe(true);
  });
});
