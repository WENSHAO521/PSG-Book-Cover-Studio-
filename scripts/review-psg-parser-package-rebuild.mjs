/** Private, exact historical package reconstruction. No distribution or grant. */
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {readFileSync,writeFileSync,mkdirSync,copyFileSync,readdirSync} from 'node:fs';
import {join,resolve} from 'node:path';
import {execFileSync} from 'node:child_process';
assert.equal(process.env.GITHUB_ACTIONS,'true');
assert.equal(process.env.GITHUB_REF_NAME,'verify/psg-parser-package-rebuild-v1');
const temp=process.env.RUNNER_TEMP;
assert(temp);
const hash=(b,a='sha256')=>createHash(a).update(b).digest('hex');
const blob=b=>hash(Buffer.concat([Buffer.from('blob '+b.length+'\0'),b]),'sha1');
const sourceRevision='934612ef9a28cdec90f5b59e7a4e21be0db91016';
const historical=resolve('historical-parser');
assert.equal(execFileSync('git',['-C',historical,'rev-parse','HEAD'],{encoding:'utf8'}).trim(),sourceRevision);
const priorBytes=readFileSync('docs/third-party-notices/psg-joint-review-48448551533/named-parser-install-review.json');
assert.equal(blob(priorBytes),'2f071f235ff074337cda9b4b8bcfee3e5b6929e7');
const prior=JSON.parse(priorBytes);
const sourceBytes=readFileSync('docs/third-party-notices/psg-parser-source-set-review-48518497749.json');
assert.equal(blob(sourceBytes),'db3ac6d1ce2c570fc96a6d0e5d193b8e66a76f38');
const source=JSON.parse(sourceBytes);
assert.equal(source.releaseReady,false);assert.equal(prior.distributionApproved,false);
const tsc=resolve('node_modules/typescript/bin/tsc');
assert.equal(execFileSync(process.execPath,[tsc,'--version'],{encoding:'utf8'}).trim(),'Version 5.7.3');
const npm=execFileSync('npm',['--version'],{encoding:'utf8'}).trim();
const work=join(temp,'psg-package-reconstruction');mkdirSync(work);
const results=[];
for(const short of ['date','name']){
 const old=prior.records.find(r=>r.name==='@psg/'+short+'-parser');
 const proof=source.results.find(r=>r.name===old.name);
 assert.equal(old.version,'1.0.0-review.1');
 const cap=short[0].toUpperCase()+short.slice(1);
 const stage=join(work,short);
 const src=join(stage,'src'),compiled=join(stage,'compiled'),pkg=join(stage,'package'),out=join(stage,'out');
 for(const dir of [src,compiled,pkg,out])mkdirSync(dir,{recursive:true});
 for(const f of proof.sourceFiles){
   const b=readFileSync(join(historical,'src/interior/review',f.path.split('/').pop()));
   assert.equal(blob(b),f.gitBlob);assert.equal(hash(b),f.sha256);
   writeFileSync(join(stage,f.path),b);
 }
 execFileSync(process.execPath,[tsc,'--target','ES2022','--module','commonjs','--strict','--skipLibCheck','--outDir',compiled,join(src,'psg'+cap+'Adapter.ts')]);
 const js=['psg'+cap+'Adapter.js','psg'+cap+'Parser.js'];
 for(const f of old.files){
   const b=readFileSync(join(compiled,f.file));assert.equal(hash(b),f.sha256);copyFileSync(join(compiled,f.file),join(pkg,f.file));
 }
 const meta={name:old.name,version:old.version,private:true,description:'PSG independently authored bibliographic parser compatibility trial; NOT FOR PUBLICATION',main:js[0],type:'commonjs',license:'UNLICENSED',files:[...js,'REVIEW-ONLY.txt'],psgReviewOnly:true};
 // Preserve historical metadata bytes, not a new authorship or license assertion.
 writeFileSync(join(pkg,'package.json'),JSON.stringify(meta,null,2)+'\n');
 writeFileSync(join(pkg,'REVIEW-ONLY.txt'),'Private PSG review candidate, not an upstream Citation.js release. No redistribution approval.\n');
 const pack=()=>JSON.parse(execFileSync('npm',['pack',pkg,'--ignore-scripts','--json','--pack-destination',out],{encoding:'utf8'}))[0];
 const one=pack();const a=readFileSync(join(out,one.filename));
 const two=pack();const b=readFileSync(join(out,two.filename));
 assert(a.equals(b),'same-environment pack mismatch');
 assert.deepEqual(one.files.map(f=>f.path).sort(),['package.json','REVIEW-ONLY.txt',...js].sort());
 const integrity='sha512-'+createHash('sha512').update(a).digest('base64');
 assert.equal(integrity,one.integrity);
 const actual=hash(a);
 results.push({name:old.name,version:old.version,bytes:a.length,sha256:actual,integrity,expectedSha256:old.archiveSha256,expectedIntegrity:old.integrity,exactHistoricalMatch:actual===old.archiveSha256&&integrity===old.integrity,sameEnvironmentRepeat:true,files:one.files.map(f=>({path:f.path,size:f.size})),license:'UNLICENSED',distributionApproved:false});
}
const report={status:'private-package-reconstruction-review-only',releaseReady:false,distributionApproved:false,node:process.version,npm,sourceRevision,priorReportBlob:blob(priorBytes),sourceReportBlob:blob(sourceBytes),results,allHistoricalArchivesMatch:results.every(r=>r.exactHistoricalMatch),scope:'Exact historical metadata and source, npm pack twice, comparison to historical archives. No package archive uploaded or committed; no authorship or new license assertion.'};
writeFileSync(join(temp,'psg-parser-package-rebuild.json'),JSON.stringify(report,null,2)+'\n');
console.log(JSON.stringify(report,null,2));
assert(report.allHistoricalArchivesMatch,'historical archive byte mismatch; inspect report, do not relax assertion');
