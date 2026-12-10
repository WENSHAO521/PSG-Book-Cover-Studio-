/** Verify the actual installed candidate bytes and lockfile identities. */
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {createRequire} from 'node:module';
import {readFileSync,readdirSync} from 'node:fs';
import {join,resolve,dirname} from 'node:path';

assert.equal(process.env.GITHUB_ACTIONS,'true');
assert.equal(process.env.GITHUB_REF_NAME,'verify/psg-citation-adapter-v1');
const temp=process.env.RUNNER_TEMP;
assert(temp);
const plan=JSON.parse(readFileSync(join(temp,'psg-parser-install-plan.json'),'utf8'));
const original=JSON.parse(readFileSync(join(temp,'psg-original-lock.json'),'utf8'));
const installed=JSON.parse(readFileSync('package-lock.json','utf8'));
const require=createRequire(import.meta.url);
const hash=bytes=>createHash('sha256').update(bytes).digest('hex');
assert.equal(plan.releaseReady,false);
assert.equal(plan.distributionApproved,false);
for(const r of plan.records){
 const key='node_modules/'+r.name;
 const root=resolve(key);
 const meta=JSON.parse(readFileSync(join(root,'package.json'),'utf8'));
 assert.equal(meta.psgReviewOnly,true);
 assert.equal(meta.private,true);
 assert.equal(meta.name,r.name);
 assert.equal(meta.version,r.version);
 assert.equal(meta.license,'UNLICENSED');
 assert.equal(installed.packages[key].resolved,'file:'+r.archive);
 assert.equal(installed.packages[key].integrity,r.integrity);
 assert.notEqual(original.packages[key].integrity,r.integrity);
 assert.equal(hash(readFileSync(r.archive)),r.archiveSha256);
 for(const f of r.files)assert.equal(hash(readFileSync(join(root,f.file))),f.sha256);
 assert.deepEqual(readdirSync(root).sort(),['package.json','REVIEW-ONLY.txt',...r.files.map(f=>f.file)].sort());
 assert.deepEqual(Object.keys(require(r.name)).sort(),r.oldExports);
 const consumers=Object.entries(installed.packages).filter(([,v])=>Object.hasOwn(v.dependencies??{},r.name));
 for(const [path] of consumers){
   const from=createRequire(resolve(path||'.','package.json'));
   assert.equal(dirname(from.resolve(r.name)),root,'Unexpected nested package resolution: '+path);
 }
 r.consumers=consumers.map(([path])=>path);
}
for(const key of Object.keys(original.packages)){
 if(!plan.records.some(r=>key==='node_modules/'+r.name))assert.deepEqual(installed.packages[key],original.packages[key],key);
}
assert.deepEqual(Object.keys(installed.packages).sort(),Object.keys(original.packages).sort());
console.log(JSON.stringify({status:'installed-local-parser-bytes-verified',releaseReady:false,distributionApproved:false,
 unchangedOtherLockRecords:true,records:plan.records},null,2));
