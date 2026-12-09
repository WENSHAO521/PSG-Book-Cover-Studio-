import {colorCatalog} from '../src/icc/catalog';
import {INTERNATIONAL_TRIAL_PROFILES} from '../src/icc/trial-admission';
import {OPEN_ICC_PROFILES} from '../src/icc/registry';
describe('ICC color management catalog',()=>{
  it('separates trial availability from diagnostic evidence',()=>{
    const p=colorCatalog();
    expect(p).toHaveLength(14);
    expect(new Set(p.map(x=>x.condition)).size).toBe(14);
    expect(p.filter(x=>x.availableForTrial).map(x=>x.condition)).toEqual([...OPEN_ICC_PROFILES,...INTERNATIONAL_TRIAL_PROFILES].map(x=>x.condition));
    expect(INTERNATIONAL_TRIAL_PROFILES).toHaveLength(5);
    expect(p.filter(x=>x.outputRun)).toHaveLength(5);
    expect(p.filter(x=>x.status==='fit-recorded')).toHaveLength(9);
    expect(p.filter(x=>x.status==='digital-only').map(x=>x.condition).sort()).toEqual(['TR003','TR006']);
    expect(p.filter(x=>x.status==='ink-limit-failed').map(x=>x.condition).sort()).toEqual(['CRPC1','CRPC3','CRPC5']);
    expect(p.filter(x=>x.fit).reduce((n,x)=>n+(x.fit?.count??0),0)).toBe(14157);
    expect(p.every(x=>/^[a-f0-9]{64}$/.test(x.sha256))).toBe(true);
  });
});
