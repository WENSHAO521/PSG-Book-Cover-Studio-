/** Review-only consistency checker. Never authorizes deployment. */
import assert from 'node:assert/strict';
import {readFileSync,existsSync,realpathSync} from 'node:fs';
import {resolve,sep} from 'node:path';
import {fileURLToPath} from 'node:url';
import {createHash} from 'node:crypto';
const root=fileURLToPath(new URL('../',import.meta.url));
const path=resolve(root,'config/psg-release-decision-review.json');
const ids=['date-parser','name-parser','brotli','citeproc','image-rights','runtime-notices','corresponding-source','deployment'];
const keys=(o,expected)=>assert.deepEqual(Object.keys(o).sort(),[...expected].sort());
const str=s=>typeof s==='string'&&s.trim().length>0;
function validate(d){
 keys(d,['schemaVersion','status','releaseReady','distributionApproved','declaredOwner','baselineRevision','approvedRelease','decisions','scope']);
 assert.equal(d.schemaVersion,1);
 assert.equal(d.status,'review-only');
 assert.equal(d.releaseReady,false);
 assert.equal(d.distributionApproved,false);
 assert.equal(d.approvedRelease,null);
 assert.equal(d.declaredOwner,'Panorama Scholarly Group Ltd.');
 assert.equal(d.baselineRevision,'6deda154e3476e884e34b4f2b6e86756c004f87c');
 assert(str(d.scope));
 assert(Array.isArray(d.decisions));
 assert.deepEqual(d.decisions.map(x=>x.id).sort(),[...ids].sort());
 for(const x of d.decisions){
  keys(x,['id','proposal','required','evidence','state','approval']);
  assert.equal(x.state,'pending');
  assert.equal(x.approval,null);
  assert(str(x.proposal));
  assert(Array.isArray(x.required)&&x.required.length>=3&&x.required.every(str));
  assert(Array.isArray(x.evidence)&&x.evidence.length>0);
  for(const p of x.evidence){
   assert(typeof p==='string'&&/^docs\/[a-zA-Z0-9_./-]+\.(md|json)$/.test(p)&&!p.split('/').includes('..'));
   const full=resolve(root,p);
   assert(existsSync(full));
   assert(realpathSync(full).startsWith(realpathSync(root)+sep));
  }
 }
 const manifest=JSON.parse(readFileSync(resolve(root,'package.json'),'utf8'));
 assert.equal(manifest.license,'AGPL-3.0-only');
 assert.equal(manifest.scripts.deploy,'node scripts/require-production-release.mjs && npm run build && wrangler deploy');
 return {status:'review-register-consistent',releaseReady:false,distributionApproved:false,pending:ids,scope:'Shape and evidence-path checks only; not legal approval or a deployment permit.'};
}
const bytes=readFileSync(path);
const d=JSON.parse(bytes);
const result=validate(d);
const cases=[
 ['release-ready',x=>x.releaseReady=true],
 ['distribution-approved',x=>x.distributionApproved=true],
 ['approved-revision',x=>x.approvedRelease=x.baselineRevision],
 ['self-approved-decision',x=>x.decisions[0].state='approved'],
 ['injected-approval',x=>x.decisions[0].approval={approved:true}],
 ['missing-decision',x=>x.decisions.pop()],
 ['duplicate-id',x=>x.decisions[1].id=x.decisions[0].id],
 ['missing-evidence',x=>x.decisions[0].evidence=['docs/not-present-psg-review.json']],
 ['traversal',x=>x.decisions[0].evidence=['docs/../package.json']],
 ['unrecognized-field',x=>x.decisions[0].authorized=true],
 ['changed-baseline',x=>x.baselineRevision='0'.repeat(40)],
 ['missing-required-items',x=>x.decisions[0].required=[]]
];
for(const [name,mutate] of cases){const copy=structuredClone(d);mutate(copy);assert.throws(()=>validate(copy),undefined,name);}
console.log(JSON.stringify({...result,registerSha256:createHash('sha256').update(bytes).digest('hex'),negativeCasesPassed:cases.map(x=>x[0])},null,2));
