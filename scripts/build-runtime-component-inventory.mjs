/** Build-derived component inventory for browser chunks, worker chunks and output assets.
 * Review only: not an SPDX/CycloneDX certification or a license grant. */
import {build} from 'vite';
import {readFileSync,readdirSync,statSync,writeFileSync,realpathSync} from 'node:fs';
import {resolve,relative,isAbsolute,sep} from 'node:path';
import {createHash} from 'node:crypto';
import {execFileSync} from 'node:child_process';
import assert from 'node:assert/strict';
const root=realpathSync(process.cwd());
const outArg=process.argv[2];
assert(outArg,'Usage: node scripts/build-runtime-component-inventory.mjs /outside/repo/report.json');
const output=resolve(outArg);
const rel=relative(root,output);
assert(isAbsolute(rel)||rel==='..'||rel.startsWith('..'+sep),'Report must remain outside checkout');
const lockBytes=readFileSync(resolve(root,'package-lock.json'));
const lock=JSON.parse(lockBytes);
const packages=Object.entries(lock.packages).filter(([p])=>p).sort((a,b)=>b[0].length-a[0].length);
const sha=b=>createHash('sha256').update(b).digest('hex');
const observations=[];
const unresolved=new Set();
const clean=id=>id.replace(/^\0/,'').split('?')[0].replaceAll('\\','/');
function origin(id){
  const cleanId=clean(id);
  if(!isAbsolute(cleanId))return {kind:'virtual-or-generated',id:cleanId};
  const path=relative(root,cleanId).replaceAll('\\','/');
  if(path.startsWith('../')||isAbsolute(path))return {kind:'external-path',id:path};
  if(path.startsWith('node_modules/')){
    const hit=packages.find(([p])=>path===p||path.startsWith(p+'/'));
    if(!hit){unresolved.add(path);return {kind:'unresolved-package',id:path}}
    return {kind:'npm',path:hit[0],module:path};
  }
  return {kind:'project',id:path};
}
function capture(phase){
  return {name:'psg-review-inventory-'+phase,enforce:'post',generateBundle(_options,bundle){
    for(const [file,item] of Object.entries(bundle)){
      if(item.type==='chunk'){
        observations.push({phase,file,type:'chunk',modules:Object.entries(item.modules).map(([id,m])=>({origin:origin(id),renderedLength:m.renderedLength,originalLength:m.originalLength})),imports:item.imports,dynamicImports:item.dynamicImports});
      }else{
        observations.push({phase,file,type:'asset',origins:(item.originalFileNames??[]).map(n=>origin(isAbsolute(n)?n:resolve(root,n)))});
      }
    }
  }};
}
// Same configured build, additional non-emitting observation plugins only.
await build({root,plugins:[capture('browser')],worker:{plugins:()=>[capture('worker')]}});
const dist=resolve(root,'dist');
function walk(dir){
  return readdirSync(dir,{withFileTypes:true}).flatMap(e=>{
    const p=resolve(dir,e.name);
    if(e.isSymbolicLink())throw Error('Unexpected output symlink');
    return e.isDirectory()?walk(p):e.isFile()?[p]:[];
  });
}
const emitted=walk(dist).map(p=>({file:relative(dist,p).replaceAll('\\','/'),bytes:statSync(p).size,sha256:sha(readFileSync(p))})).sort((a,b)=>a.file.localeCompare(b.file));
const observedFiles=new Map();
for(const o of observations){
  const rows=observedFiles.get(o.file)??[];
  rows.push(o);observedFiles.set(o.file,rows);
}
// Asset copies may bypass Rollup (e.g. public/), so compare actual hashes.
// This pass intentionally scopes candidate files to resource extensions and
// public files. Unmatched outputs remain review items, not silently cleared.
const actualByDigest=new Map();
for(const f of emitted){const list=actualByDigest.get(f.sha256)??[];list.push(f.file);actualByDigest.set(f.sha256,list)}
const assetMatches=new Map();
const consider=(p)=>{
  const bytes=readFileSync(p);
  const digest=sha(bytes);
  if(!actualByDigest.has(digest))return;
  const o=origin(p);
  for(const file of actualByDigest.get(digest)){
    const a=assetMatches.get(file)??[];
    a.push(o);assetMatches.set(file,a);
  }
};
const tracked=execFileSync('git',['ls-files','-z'],{cwd:root}).toString().split('\0').filter(Boolean);
const resource=/\.(woff2?|ttf|otf|png|jpe?g|webp|svg|wasm|icc|icm|csl|xml|gif|avif|ico|bin|json|txt)$/i;
for(const p of tracked)if(p.startsWith('public/')||resource.test(p))consider(resolve(root,p));
for(const [pkg] of packages){
  const base=resolve(root,pkg);
  try{
    if(!statSync(base).isDirectory())continue;
    // Only exact locked package roots; nested dependencies are handled separately.
    const files=(dir)=>readdirSync(dir,{withFileTypes:true}).flatMap(e=>{
      const p=resolve(dir,e.name);
      if(e.name==='node_modules'||e.isSymbolicLink())return [];
      return e.isDirectory()?files(p):e.isFile()&&resource.test(p)?[p]:[];
    });
    for(const p of files(base))consider(p);
  }catch(e){if(e.code!=='ENOENT')throw e;}
}
const componentMap=new Map();
function register(o,file,kind){
  if(o.kind!=='npm')return;
  const row=componentMap.get(o.path)??{path:o.path,files:new Set(),kinds:new Set()};
  row.files.add(file);row.kinds.add(kind);componentMap.set(o.path,row);
}
const files=emitted.map(f=>{
  const obs=observedFiles.get(f.file)??[];
  const matches=assetMatches.get(f.file)??[];
  for(const o of obs){for(const m of o.modules??[])register(m.origin,f.file,'chunk-module');for(const a of o.origins??[])register(a,f.file,'asset-origin')}
  for(const a of matches)register(a,f.file,'identical-asset');
  return {...f,observations:obs,identicalSources:matches,classification:obs.length||matches.length?'observed-or-matched':'unmapped-output'};
});
// Some worker sub-build file names are rebased by Vite. Retain their package
// evidence even when a direct output-name association is not established.
const unlinked=observations.filter(o=>!emitted.some(f=>f.file===o.file));
for(const o of unlinked){for(const m of o.modules??[])register(m.origin,o.file,'unlinked-'+o.phase+'-module');for(const a of o.origins??[])register(a,o.file,'unlinked-'+o.phase+'-asset')}
const components=[...componentMap.values()].map(c=>{const p=lock.packages[c.path];return {path:c.path,version:p.version,declaredLicense:p.license??null,integrity:p.integrity??null,lockDev:!!p.dev,kinds:[...c.kinds].sort(),files:[...c.files].sort()}}).sort((a,b)=>a.path.localeCompare(b.path));
const report={schemaVersion:1,status:'build-derived-review-inventory',releaseReady:false,revision:execFileSync('git',['rev-parse','HEAD'],{cwd:root}).toString().trim(),lockfileSha256:sha(lockBytes),components,unresolvedPackageModules:[...unresolved].sort(),files,unlinkedObservations:unlinked,limitations:['Module presence is a conservative observation, including zero-rendered CSS modules; not a proof all code ships.','Unlinked worker observations and unmapped output files require review.','Inlined and generated assets, external runtime fetches, user imports, transitive embedded code and license obligations require separate review.','No production integration, legal clearance, deployment or distribution approval.']};
assert(components.length>0&&files.length>0&&observations.some(o=>o.phase==='worker'&&o.type==='chunk'),'Missing expected browser/worker evidence');
writeFileSync(output,JSON.stringify(report,null,2)+'\n',{flag:'wx'});
console.log(JSON.stringify({status:report.status,releaseReady:false,revision:report.revision,lockfileSha256:report.lockfileSha256,components:components.map(c=>({path:c.path,version:c.version,declaredLicense:c.declaredLicense,lockDev:c.lockDev,kinds:c.kinds,fileCount:c.files.length})),outputFiles:files.length,outputBytes:files.reduce((n,f)=>n+f.bytes,0),unmappedOutputs:files.filter(f=>f.classification==='unmapped-output').map(f=>f.file),unlinkedObservations:unlinked.map(o=>({phase:o.phase,file:o.file,type:o.type})),unresolvedPackageModules:report.unresolvedPackageModules},null,2));
