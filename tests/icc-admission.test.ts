import {readFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {digitalAdmission,type CandidateIdentity,type CandidateProof} from '../src/icc/admission';
import {OPEN_ICC_PROFILES} from '../src/icc/registry';
type Candidate=CandidateIdentity&{status:string;size:number};
const catalog=JSON.parse(readFileSync('src/icc/international-candidates.json','utf8')) as {candidates:Candidate[]};
const evidence=JSON.parse(readFileSync('src/icc/evidence/international-proof-48365041643.json','utf8')) as {results:CandidateProof[]};
describe('international ICC candidate admission',()=>{
  it('pins every staged binary and classifies recorded digital evidence',()=>{
    expect(catalog.candidates).toHaveLength(10);
    expect(evidence.results).toHaveLength(10);
    for(const p of catalog.candidates){
      const bytes=readFileSync('src/icc/candidates/'+p.file);
      expect(bytes.length).toBe(p.size);
      expect(createHash('sha256').update(bytes).digest('hex')).toBe(p.sha256);
      const record=evidence.results.find(r=>r.condition===p.condition);
      expect(digitalAdmission(p,record)).toBe(p.status==='digital-pass');
      expect(OPEN_ICC_PROFILES.some(b=>b.condition===p.condition)).toBe(false);
    }
    expect(catalog.candidates.filter(p=>p.status==='digital-fail').map(p=>p.condition).sort()).toEqual(['CRPC1','CRPC3','CRPC5']);
    expect(catalog.candidates.filter(p=>p.status==='digital-pass')).toHaveLength(7);
  });
  it('fails closed on missing, mismatched or incomplete evidence',()=>{
    const p=catalog.candidates[0]!,r=evidence.results.find(x=>x.condition===p.condition)!;
    expect(digitalAdmission(p,r)).toBe(true);
    expect(digitalAdmission(p,undefined)).toBe(false);
    expect(digitalAdmission({...p,sha256:null},r)).toBe(false);
    expect(digitalAdmission(p,{...r,sha256:'0'.repeat(64)})).toBe(false);
    expect(digitalAdmission(p,{...r,intents:[r.intents[0]!,r.intents[0]!]})).toBe(false);
    expect(digitalAdmission(p,{...r,intents:r.intents.map(i=>({...i,tac:{...i.tac,peak:p.tac+10}}))})).toBe(false);
  });
});
