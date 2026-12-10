/** Named PSG package trial; temporary npm aliases only, no publication. */
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {createRequire} from 'node:module';
import {mkdirSync,readFileSync,writeFileSync,copyFileSync,renameSync} from 'node:fs';
import {join,resolve} from 'node:path';
import {spawnSync} from 'node:child_process';

const require=createRequire(import.meta.url);
assert.equal(process.env.GITHUB_ACTIONS,'true');
assert.equal(process.env.GITHUB_REF_NAME,'verify/psg-named-citation-adapter-v1');
const temp=process.env.RUNNER_TEMP;
assert(temp);
const root=process.cwd();
const compiled=join(temp,'psg-named-parser-compiled');
const lock=JSON.parse(readFileSync('package-lock.json','utf8'));
const manifest=JSON.parse(readFileSync('package.json','utf8'));
const expected={
 date:{version:'0.5.1',integrity:'sha512-1iDKAZ4ie48PVhovsOXQ+C6o55dWJloXqtznnnKy6CltJBQLIuLLuUqa8zlIvma0ZigjVjgDUhnVaNU1MErtZw=='},
 name:{version:'0.4.2',integrity:'sha512-brSPsjs2fOVzSnARLKu0qncn6suWjHVQtrqSUrnqyaRH95r/Ad4wPF5EsoWr+Dx8HzkCGb/ogmoAzfCsqlTwTQ=='}
};
const hash=bytes=>createHash('sha256').update(bytes).digest('hex');
function run(cmd,args){
 const p=spawnSync(cmd,args,{cwd:root,encoding:'utf8',timeout:120000});
 assert.ifError(p.error);assert.equal(p.status,0,p.stderr||p.stdout);return p.stdout;
}
run('node',['node_modules/typescript/bin/tsc','--target','ES2022','--module','commonjs','--strict','--skipLibCheck','--outDir',compiled,
 'src/interior/review/psgDateAdapter.ts','src/interior/review/psgNameAdapter.ts']);
const next=structuredClone(manifest);
next.overrides??={};
const records=[];
for(const [short,identity] of Object.entries(expected)){
 const slot='@citation-js/'+short;
 const old=lock.packages['node_modules/'+slot];
 assert.equal(old.version,identity.version);assert.equal(old.integrity,identity.integrity);
 assert(!Object.hasOwn(next.dependencies,slot)&&!Object.hasOwn(next.overrides,slot));
 const cap=short[0].toUpperCase()+short.slice(1);
 const stage=join(temp,'psg-named-candidate-'+short);
 mkdirSync(stage);
 const js=['psg'+cap+'Adapter.js','psg'+cap+'Parser.js'];
 for(const file of js)copyFileSync(join(compiled,file),join(stage,file));
 const name='@psg/'+short+'-parser';
 const version='1.0.0-review.1';
 const meta={name,version,private:true,description:'PSG independently authored bibliographic parser compatibility trial; NOT FOR PUBLICATION',
   main:js[0],type:'commonjs',license:'UNLICENSED',files:[...js,'REVIEW-ONLY.txt'],psgReviewOnly:true};
 writeFileSync(join(stage,'package.json'),JSON.stringify(meta,null,2)+'\n');
 writeFileSync(join(stage,'REVIEW-ONLY.txt'),'Private PSG review candidate, not an upstream Citation.js release. No redistribution approval.\n');
 const oldExports=Object.keys(require(slot)).sort();
 assert.deepEqual(Object.keys(require(join(stage,meta.main))).sort(),oldExports);
 const packed=JSON.parse(run('npm',['pack',stage,'--ignore-scripts','--json','--pack-destination',join(root,'vendor')]));
 assert.equal(packed.length,1);
 const archive='vendor/psg-'+short+'-parser-1.0.0-review.1.tgz';
 renameSync(join(root,'vendor',packed[0].filename),join(root,archive));
 const bytes=readFileSync(archive);
 const integrity='sha512-'+createHash('sha512').update(bytes).digest('base64');
 // Install at the consumer's historical resolution slot, but retain the real
 // PSG package metadata. A direct file dependency plus override pins transitive
 // consumers; npm itself must generate and validate the resulting lock.
 next.dependencies[slot]='file:'+archive;
 next.overrides[slot]='$'+slot;
 records.push({slot,name,version,archive,integrity,archiveSha256:hash(bytes),oldExports,
   files:js.map(file=>({file,sha256:hash(readFileSync(join(stage,file)))}))});
}
writeFileSync(join(temp,'psg-named-original-lock.json'),JSON.stringify(lock));
writeFileSync(join(temp,'psg-named-original-manifest.json'),JSON.stringify(manifest));
writeFileSync(join(temp,'psg-named-install-plan.json'),JSON.stringify({releaseReady:false,distributionApproved:false,records},null,2)+'\n');
writeFileSync('package.json',JSON.stringify(next,null,2)+'\n');
console.log(JSON.stringify({status:'named-local-candidate-manifest-staged',releaseReady:false,records:records.map(r=>({slot:r.slot,name:r.name,version:r.version}))}));
