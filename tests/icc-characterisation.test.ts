import {characterize,parseCharacterisation} from '../src/icc/characterisation';
const sample='ISO28178\nDESCRIPTOR "FOGRA39L"\nNUMBER_OF_FIELDS 8\nBEGIN_DATA_FORMAT\nSAMPLE_ID CMYK_C CMYK_M CMYK_Y CMYK_K LAB_L LAB_A LAB_B\nEND_DATA_FORMAT\nNUMBER_OF_SETS 2\nBEGIN_DATA\n1 0 0 0 0 90 0 0\n2 100 0 0 0 50 -20 -30\nEND_DATA';
describe('Fogra reference comparison',()=>{
  it('parses declared fields and counts without assuming column offsets',()=>{
    const p=parseCharacterisation(sample,'FOGRA39L',2);
    expect(p[1]?.cmyk).toEqual([100,0,0,0]);
    expect(characterize(p,[90,0,0,50,-20,-30])).toMatchObject({count:2,mean:0,p95:0,max:0});
  });
  it('rejects mismatched datasets, truncated rows, duplicate IDs and non-finite results',()=>{
    expect(()=>parseCharacterisation(sample,'FOGRA47L',2)).toThrow();
    expect(()=>parseCharacterisation(sample,'FOGRA39L',1617)).toThrow();
    expect(()=>parseCharacterisation(sample.replace('2 100','1 100'),'FOGRA39L',2)).toThrow();
    expect(()=>parseCharacterisation(sample.replace('100 0 0 0','101 0 0 0'),'FOGRA39L',2)).toThrow();
    expect(()=>characterize(parseCharacterisation(sample,'FOGRA39L',2),[NaN,0,0,50,-20,-30])).toThrow();
  });
});
