/** Private parser source-set review, not a distribution or license grant. */
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFileSync, writeFileSync, mkdirSync, readdirSync, copyFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { execFileSync } from 'node:child_process';
import { createRequire } from 'node:module';
assert.equal(process.env.GITHUB_ACTIONS, 'true');
assert.equal(process.env.GITHUB_REF_NAME, 'verify/psg-parser-source-delivery-v1');
const temp = process.env.RUNNER_TEMP;
assert(temp);
const root = process.cwd();
const historical = resolve('historical-parser');
const sourceRevision = '934612ef9a28cdec90f5b59e7a4e21be0db91016';
const expectedSource = {
  'psgDateParser.ts': '9b3fd84383b3bb272b4ee6c9a46cb657e9cbc742',
  'psgDateAdapter.ts': '3297abee99b89ef8e75b68cfd2438ccfcea75239',
  'psgNameParser.ts': '55225881a081a40136bd2f70d45d5c5d272e707d',
  'psgNameAdapter.ts': '149ab299360e4545bb87e6cdcde9adb4fddab359'
};
const hash = (bytes, alg = 'sha256') => createHash(alg).update(bytes).digest('hex');
const blob = bytes => hash(Buffer.concat([Buffer.from('blob '+bytes.length+'\0'), bytes]),'sha1');
const reportPath='docs/third-party-notices/psg-joint-review-48448551533/named-parser-install-review.json';
const reportBytes=readFileSync(reportPath);
assert.equal(blob(reportBytes),'2f071f235ff074337cda9b4b8bcfee3e5b6929e7');
const archived=JSON.parse(reportBytes);
assert.equal(archived.releaseReady,false);
assert.equal(archived.distributionApproved,false);
assert.equal(archived.records.length,2);
const lock=JSON.parse(readFileSync('package-lock.json'));
const compiler=lock.packages['node_modules/typescript'];
assert.equal(compiler.version,'5.7.3');
assert.equal(compiler.integrity,'sha512-84MVSjMEHP+FQRPy3pX9sTVV/INIex71s9TL2Gm5FG/WG1SqXeKyZ0k7/blY/4FdOzI12CBy1vGc4og/eus0fw==');
const tsc=resolve('node_modules/typescript/bin/tsc');
assert.equal(execFileSync(process.execPath,[tsc,'--version'],{encoding:'utf8'}).trim(),'Version 5.7.3');
assert.equal(execFileSync('git',['-C',historical,'rev-parse','HEAD'],{encoding:'utf8'}).trim(),sourceRevision);
const work=join(temp,'psg-parser-source-set-review');
mkdirSync(work);
const require=createRequire(import.meta.url);
const results=[];
for (const kind of ['date','name']){
  const cap=kind[0].toUpperCase()+kind.slice(1);
  const srcNames=['psg'+cap+'Parser.ts','psg'+cap+'Adapter.ts'];
  const entry=srcNames[1];
  const packageRoot=join(work,kind);
  const src=join(packageRoot,'src');
  const dist=join(packageRoot,'dist');
  mkdirSync(src,{recursive:true});
  const inputs=[];
  for(const name of srcNames){
    const full=join(historical,'src/interior/review',name);
    const data=readFileSync(full);
    assert.equal(blob(data),expectedSource[name],name);
    copyFileSync(full,join(src,name));
    inputs.push({path:'src/'+name,gitBlob:blob(data),sha256:hash(data),bytes:data.length});
  }
  const args=['--target','ES2022','--module','commonjs','--strict','--skipLibCheck','--outDir','dist','src/'+entry];
  const recipe={compiler:'typescript@5.7.3',compilerIntegrity:compiler.integrity,node:process.version,args,sourceRevision,entry:'src/'+entry,releaseReady:false};
  writeFileSync(join(packageRoot,'build-recipe.json'),JSON.stringify(recipe,null,2)+'\n');
  writeFileSync(join(packageRoot,'REVIEW-ONLY.txt'),'Private source-set review. No new license or redistribution grant.\n');
  execFileSync(process.execPath,[tsc,...args],{cwd:packageRoot,stdio:'pipe'});
  const prior=archived.records.find(r=>r.name==='@psg/'+kind+'-parser');
  assert(prior);
  assert.deepEqual(readdirSync(dist).sort(),prior.files.map(f=>f.file).sort());
  const outputs=[];
  for(const f of prior.files){
    const bytes=readFileSync(join(dist,f.file));
    assert.equal(hash(bytes),f.sha256,f.file);
    outputs.push({file:f.file,sha256:hash(bytes),bytes:bytes.length,matchHistorical:true});
  }
  const cjs=require(join(dist,'psg'+cap+'Adapter.js'));
  assert.deepEqual(Object.keys(cjs).sort(),prior.oldExports);
  results.push({name:prior.name,version:prior.version,sourceFiles:inputs,buildRecipe:recipe,outputs,exportNames:Object.keys(cjs).sort(),historicalArchiveSha256:prior.archiveSha256,licenseElection:null,distributionApproved:false});
}
assert.equal(results.flatMap(r=>r.sourceFiles).length,4);
assert.equal(results.flatMap(r=>r.outputs).length,4);
const review={status:'parser-source-set-review-only',releaseReady:false,distributionApproved:false,sourceRevision,archivedReportGitBlob:blob(reportBytes),applicationLockGitBlob:blob(readFileSync('package-lock.json')),results,scope:'Exact four parser/adapter sources and compiler recipe reconstruct four historical JavaScript files. Not a complete application corresponding-source set, npm tarball identity proof, authorship certification or source availability proof.'};
writeFileSync(join(temp,'psg-parser-source-set-review.json'),JSON.stringify(review,null,2)+'\n');
console.log(JSON.stringify(review,null,2));
