import { describe, expect, it } from 'vitest';
import { electronicPdfPlan } from '../src/ui/electronicPdfPlan';

describe('fixed layout electronic PDF page plan',()=>{
  const outline=[{title:'第一章',page:2,level:1},{title:'第二節',page:5,level:2}];
  it('places the front and back covers around original pages, with a complete spread before the back',()=>{
    expect(electronicPdfPlan(8,outline,true)).toEqual({pages:11,outline:[{title:'封面',page:0,level:1},{title:'第一章',page:3,level:1},{title:'第二節',page:6,level:2},{title:'完整封面展開面',page:9,level:1},{title:'封底',page:10,level:1}]});
  });
  it('keeps correct bookmarks without the unfolded spread',()=>{
    expect(electronicPdfPlan(8,outline,false)).toEqual({pages:10,outline:[{title:'封面',page:0,level:1},{title:'第一章',page:3,level:1},{title:'第二節',page:6,level:2},{title:'封底',page:9,level:1}]});
  });
  it('excludes invalid body destinations',()=>{
    expect(electronicPdfPlan(1,[{title:'bad',page:1,level:1}],false).outline.map(x=>x.page)).toEqual([0,2]);
  });
});
