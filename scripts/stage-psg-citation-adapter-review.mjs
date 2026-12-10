/**
 * Isolated dependency-resolution trial. No publication, no real release,
 * no source or binary artifact upload. Original names/versions are retained
 * only to exercise the unchanged transitive dependency resolution graph.
 */
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {createRequire} from 'node:module';
import {mkdirSync,readFileSync,writeFileSync,copyFileSync,renameSync} from 'node:fs';
import {join,resolve} from 'node:path';
import {spawnSync} from 'node:child_process';

const require=createRequire(import.meta.url);
assert.equal(process.env.GITHUB_ACTIONS,'true');
assert.equal(process.env.GITHUB_REF_NAME,'verify/psg-citation-adapter-v1');
const temp=process.env.RUNNER_TEMP;
assert(temp);
const root=process.cwd();
const compiled=join(temp,'psg-parser-compiled');
const lockPath=join(root,'package-lock.json');
const before=JSON.parse(readFileSync(lockPath,'utf8'));
const expected={
 date:{version:'0.5.1',integrity:'sha512-1iDKAZ4ie48PVhovsOXQ+C6o55dWJloXqtznnnKy6CltJBQLIuLLuUqa8zlIvma0ZigjVjgDUhnVaNU1MErtZw=='},
 name:{version:'0.4.2',integrity:'sha512-brSPsjs2fOVzSnARLKu0qncn6suWjHVQtrqSUrnqyaRH95r/Ad4wPF5EsoWr+Dx8HzkCGb/ogmoAzfCsqlTwTQ=='}
};
const hash=(bytes,alg='sha256')=>createHash(alg).update(bytes).digest('hex');
function run(cmd,args){
 const p=spawnSync(cmd,args,{cwd:root,encoding:'utf8',timeout:120000});
 assert.ifError(p.error);assert.equal(p.status,0,p.stderr||p.stdout);return p.stdout;
}
run('node',['node_modules/typescript/bin/tsc','--target','ES2022','--module','commonjs','--strict','--skipLibCheck','--outDir',compiled,
 'src/interior/review/psgDateAdapter.ts','src/interior/review/psgNameAdapter.ts']);
const mode=process.argv[2];
assert.equal(mode,'--stage');
const after=structuredClone(before);
const records=[];
for(const [short,identity] of Object.entries(expected)){
 const name='@citation-js/'+short;
 const key='node_modules/'+name;
 const old=before.packages[key];
 assert.equal(old.version,identity.version);assert.equal(old.integrity,identity.integrity);
 assert.equal(old.resolved,'https://registry.npmjs.org/'+name+'/-/'+short+'-'+identity.version+'.tgz');
 const oldExports=Object.keys(require(name)).sort();
 assert(oldExports.includes('parse')&&oldExports.includes('format'));
 const cap=short[0].toUpperCase()+short.slice(1);
 const stage=join(temp,'psg-candidate-'+short);
 mkdirSync(stage,{recursive:false});
 for(const file of ['psg'+cap+'Adapter.js','psg'+cap+'Parser.js'])copyFileSync(join(compiled,file),join(stage,file));
 const meta={name,version:identity.version,private:true,description:'PSG isolated API compatibility trial; not upstream package; NOT FOR PUBLICATION',
   main:'psg'+cap+'Adapter.js',type:'commonjs',license:'UNLICENSED',files:['psg'+cap+'Adapter.js','psg'+cap+'Parser.js','REVIEW-ONLY.txt'],
   psgReviewOnly:true};
 writeFileSync(join(stage,'package.json'),JSON.stringify(meta,null,2)+'\n');
 writeFileSync(join(stage,'REVIEW-ONLY.txt'),'Independent PSG prototype. Original name/version retained only in isolated npm resolution trial. Not approved for redistribution.\n');
 const newExports=Object.keys(require(join(stage,meta.main))).sort();
 assert.deepEqual(newExports,oldExports,'Public API export set differs: '+name);
 const packed=JSON.parse(run('npm',['pack',stage,'--ignore-scripts','--json','--pack-destination',join(root,'vendor')]));
 assert.equal(packed.length,1);
 const rel='vendor/psg-'+short+'-compatibility-review.tgz';
 renameSync(join(root,'vendor',packed[0].filename),join(root,rel));
 const bytes=readFileSync(join(root,rel));
 const integrity='sha512-'+createHash('sha512').update(bytes).digest('base64');
 after.packages[key]={...old,resolved:'file:'+rel,integrity,license:'UNLICENSED'};
 records.push({name,version:identity.version,archive:rel,integrity,archiveSha256:hash(bytes),oldExports,newExports,
   files:meta.files.filter(f=>f.endsWith('.js')).map(file=>({file,sha256:hash(readFileSync(join(stage,file)))}))});
}
for(const key of Object.keys(before.packages)){
 if(!records.some(r=>key==='node_modules/'+r.name))assert.deepEqual(after.packages[key],before.packages[key],key);
}
assert.deepEqual(Object.keys(after.packages).sort(),Object.keys(before.packages).sort());
writeFileSync(join(temp,'psg-original-lock.json'),JSON.stringify(before));
writeFileSync(lockPath,JSON.stringify(after,null,2)+'\n');
writeFileSync(join(temp,'psg-parser-install-plan.json'),JSON.stringify({releaseReady:false,distributionApproved:false,
 unchangedOtherLockRecords:true,records},null,2)+'\n');
console.log(JSON.stringify({status:'local-review-lock-staged',records:records.map(r=>({name:r.name,exports:r.newExports,integrity:r.integrity})),releaseReady:false}));
