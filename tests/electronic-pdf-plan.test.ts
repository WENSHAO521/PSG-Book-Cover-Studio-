import { describe, expect, it } from 'vitest';
import { electronicPdfPlan } from '../src/ui/electronicPdfPlan';

describe('formal fixed-layout electronic PDF page plan',()=>{
  it('includes front and back covers, but never a folded cover spread',()=>{
    expect(electronicPdfPlan(8,[{title:'第一章',page:2,level:1},{title:'第二節',page:5,level:2}])).toEqual({pages:10,outline:[{title:'封面',page:0,level:1},{title:'第一章',page:3,level:1},{title:'第二節',page:6,level:2},{title:'封底',page:9,level:1}]});
  });
  it('excludes invalid body destinations',()=>{
    expect(electronicPdfPlan(1,[{title:'bad',page:1,level:1}],).outline.map(x=>x.page)).toEqual([0,2]);
  });
});
