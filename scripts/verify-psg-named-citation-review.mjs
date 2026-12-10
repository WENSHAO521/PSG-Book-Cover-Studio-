/** Verify named local package identity, dependency slots and lock isolation. */
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {createRequire} from 'node:module';
import {readFileSync,readdirSync} from 'node:fs';
import {join,resolve,dirname} from 'node:path';

assert.equal(process.env.GITHUB_ACTIONS,'true');
assert.equal(process.env.GITHUB_REF_NAME,'verify/psg-named-citation-adapter-v1');
const temp=process.env.RUNNER_TEMP;
assert(temp);
const plan=JSON.parse(readFileSync(join(temp,'psg-named-install-plan.json'),'utf8'));
const original=JSON.parse(readFileSync(join(temp,'psg-named-original-lock.json'),'utf8'));
const oldManifest=JSON.parse(readFileSync(join(temp,'psg-named-original-manifest.json'),'utf8'));
const installed=JSON.parse(readFileSync('package-lock.json','utf8'));
const manifest=JSON.parse(readFileSync('package.json','utf8'));
const require=createRequire(import.meta.url);
const hash=bytes=>createHash('sha256').update(bytes).digest('hex');
assert.equal(plan.releaseReady,false);
assert.equal(plan.distributionApproved,false);
const rootExpected=structuredClone(original.packages['']);
const expectedManifest=structuredClone(oldManifest);
expectedManifest.overrides??={};
const slots=plan.records.map(r=>'node_modules/'+r.slot);
for(const r of plan.records){
 const key='node_modules/'+r.slot;
 const root=resolve(key);
 const meta=JSON.parse(readFileSync(join(root,'package.json'),'utf8'));
 assert.equal(meta.psgReviewOnly,true);
 assert.equal(meta.private,true);
 assert.equal(meta.name,r.name);
 assert.equal(meta.version,r.version);
 assert.notEqual(meta.name,r.slot);
 assert.equal(meta.license,'UNLICENSED');
 assert.equal(installed.packages[key].name,r.name);
 assert.equal(installed.packages[key].version,r.version);
 assert.equal(installed.packages[key].resolved,'file:'+r.archive);
 assert.equal(installed.packages[key].integrity,r.integrity);
 assert.notEqual(original.packages[key].integrity,r.integrity);
 assert.equal(hash(readFileSync(r.archive)),r.archiveSha256);
 for(const f of r.files)assert.equal(hash(readFileSync(join(root,f.file))),f.sha256);
 assert.deepEqual(readdirSync(root).sort(),['package.json','REVIEW-ONLY.txt',...r.files.map(f=>f.file)].sort());
 assert.deepEqual(Object.keys(require(r.slot)).sort(),r.oldExports);
 const consumers=Object.entries(original.packages).filter(([,v])=>Object.hasOwn(v.dependencies??{},r.slot));
 for(const [path] of consumers){
   const from=createRequire(resolve(path||'.','package.json'));
   assert.equal(dirname(from.resolve(r.slot)),root,'Unexpected nested package resolution: '+path);
 }
 r.consumers=consumers.map(([path])=>path);
 rootExpected.dependencies[r.slot]='file:'+r.archive;
 expectedManifest.dependencies[r.slot]='file:'+r.archive;
 expectedManifest.overrides[r.slot]='$'+r.slot;
}
assert.deepEqual(manifest,expectedManifest);
assert.deepEqual(installed.packages[''],rootExpected);
for(const key of Object.keys(original.packages)){
 if(key&&!slots.includes(key))assert.deepEqual(installed.packages[key],original.packages[key],key);
}
assert.deepEqual(Object.keys(installed.packages).sort(),Object.keys(original.packages).sort());
console.log(JSON.stringify({status:'named-psg-local-parser-identity-verified',releaseReady:false,distributionApproved:false,
 unchangedOtherLockRecords:true,records:plan.records},null,2));
