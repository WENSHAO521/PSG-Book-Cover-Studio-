// Developer-only installed-package verification, no browser/network dependency.
import {createHash} from 'node:crypto';
import {readFile,lstat,realpath} from 'node:fs/promises';
import {resolve,relative,isAbsolute,sep} from 'node:path';
import {pathToFileURL} from 'node:url';
import {validatePlan,validateMetadata,validateCss,validateRegistry} from './font-registry-preflight.mjs';
const check=(ok,message)=>{if(!ok)throw new Error(message)};
export function gitBlobSha1(bytes){
  return createHash('sha1').update('blob '+bytes.length+'\0').update(bytes).digest('hex');
}
export function verifyBytes(entry,bytes){
  check(bytes.length===entry.bytes,entry.path+': size differs from pinned source');
  check(gitBlobSha1(bytes)===entry.gitBlobSha1,entry.path+': content differs from pinned source');
  if(entry.path.endsWith('.woff2'))check(bytes.subarray(0,4).toString()==='wOF2',entry.path+': invalid WOFF2 header');
  if(entry.path.endsWith('.woff'))check(bytes.subarray(0,4).toString()==='wOFF',entry.path+': invalid WOFF header');
}
export function validateAssetManifest(plan,manifest){
  validatePlan(plan);
  check(manifest?.schema===1&&manifest.upstream?.repository===plan.upstream.repository&&manifest.upstream?.commit===plan.upstream.commit,'asset manifest source mismatch');
  check(Array.isArray(manifest.candidates)&&manifest.candidates.length===plan.candidates.length,'candidate count mismatch');
  for(const f of plan.candidates){
    const e=manifest.candidates.filter(x=>x.id===f.id);
    check(e.length===1&&e[0].package===f.package&&e[0].version===f.version,f.id+': asset identity mismatch');
    const seen=new Set();
    for(const a of e[0].files){
      check(a.path==='LICENSE'||a.path==='metadata.json'||f.css.includes(a.path)||/^files\/[a-z0-9-]+\.woff2?$/.test(a.path),f.id+': invalid asset path');
      check(!seen.has(a.path)&&/^[a-f0-9]{40}$/.test(a.gitBlobSha1)&&Number.isSafeInteger(a.bytes)&&a.bytes>0&&a.bytes<=160*1024*1024,f.id+': invalid asset fingerprint');
      seen.add(a.path);
    }
    for(const name of ['LICENSE','metadata.json',...f.css])check(seen.has(name),f.id+': missing '+name);
    check([...seen].some(p=>p.endsWith('.woff2')),f.id+': no WOFF2 assets');
  }
  return manifest;
}
async function checkedRead(root,path){
  const full=resolve(root,path);
  const rel=relative(root,full);
  check(rel&&!isAbsolute(rel)&&rel!=='..'&&!rel.startsWith('..'+sep),'unsafe file path');
  const info=await lstat(full);
  check(info.isFile()&&!info.isSymbolicLink(),'not a regular file: '+path);
  check(await realpath(full)===full,'symlinked file: '+path);
  return readFile(full);
}
export async function verifyInstalled(plan,manifest,root,report,lock){
  validateAssetManifest(plan,manifest);
  check(report?.schema===1&&report.status==='archive-integrity-checked'&&Array.isArray(report.candidates)&&report.candidates.length===plan.candidates.length,'full archive preflight required');
  const results=[];
  for(const f of plan.candidates){
    const rows=report.candidates.filter(x=>x.id===f.id);
    check(rows.length===1,f.id+': missing or duplicate report entry');
    const row=rows[0];
    check(row.archiveVerified===true&&row.sourceCommit===plan.upstream.commit&&row.package===f.package&&row.version===f.version&&row.license===f.license,f.id+': report mismatch');
    const dist=validateRegistry(f,{name:row.package,version:row.version,license:row.license,dist:{integrity:row.integrity,tarball:row.tarball}});
    const locked=lock.packages?.['node_modules/'+f.package];
    check(locked?.version===f.version&&locked.integrity===dist.integrity&&locked.resolved===dist.tarball,f.id+': npm lock differs from preflight');
    const pkgRoot=resolve(root,'node_modules',f.package);
    check(await realpath(pkgRoot)===pkgRoot,f.id+': symlinked package directory');
    const assets=manifest.candidates.find(x=>x.id===f.id).files;
    const files=new Set(assets.map(x=>x.path));
    const pkg=JSON.parse(await checkedRead(pkgRoot,'package.json'));
    const meta=JSON.parse(await checkedRead(pkgRoot,'metadata.json'));
    const notice=(await checkedRead(pkgRoot,'LICENSE')).toString('utf8');
    validateMetadata(f,meta,pkg,{[f.variant]:f.version},notice);
    let bytes=0,fonts=0;
    const referenced=new Set();
    for(const a of assets){
      const data=await checkedRead(pkgRoot,a.path);verifyBytes(a,data);bytes+=data.length;
      if(a.path.startsWith('files/'))fonts++;
      if(f.css.includes(a.path)){
        const css=data.toString('utf8');
        validateCss(f,a.path,css);
        for(const m of css.matchAll(/url\(\s*['"]?\.\/(files\/[a-z0-9-]+\.woff2?)['"]?\s*\)/gi)){
          check(files.has(m[1]),f.id+': CSS asset absent from pinned manifest: '+m[1]);
          referenced.add(m[1]);
        }
      }
    }
    results.push({id:f.id,package:f.package,version:f.version,verifiedFontFiles:fonts,referencedFiles:referenced.size,verifiedBytes:bytes,status:'installed-assets-match-pinned-source'});
  }
  return {schema:1,status:'installed-assets-verified',sourceCommit:plan.upstream.commit,candidates:results};
}
async function main(){
  const [stage,reportPath,...extra]=process.argv.slice(2);
  check(stage&&reportPath&&!extra.length,'usage: node scripts/font-registry-installed.mjs STAGING_DIR PREFLIGHT_JSON');
  const root=await realpath(stage);
  const json=async p=>JSON.parse(await readFile(p,'utf8'));
  const plan=await json(new URL('../config/font-registry-candidates.json',import.meta.url));
  const manifest=await json(new URL('../config/font-registry-assets.json',import.meta.url));
  const report=await json(reportPath),lock=await json(resolve(root,'package-lock.json'));
  console.log(JSON.stringify(await verifyInstalled(plan,manifest,root,report,lock),null,2));
}
if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href)main().catch(e=>{console.error('Font Registry installed check failed: '+e.message);process.exitCode=1;});
