// Developer-only preflight; never called by the web application or normal build.
// Fail closed if pinned source, npm metadata, license or archive integrity differ.
import { createHash } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import { pathToFileURL } from 'node:url';

const fail=(message)=>{throw new Error(message);};
const check=(condition,message)=>{if(!condition)fail(message);};
const equalSet=(a,b)=>Array.isArray(a)&&Array.isArray(b)&&JSON.stringify([...a].sort())===JSON.stringify([...b].sort());
const sortedUnique=(a)=>Array.isArray(a)&&new Set(a).size===a.length;
const MAX_ARCHIVE=160*1024*1024;
const RAW='https://raw.githubusercontent.com/fontsource/font-files/';
const NPM='https://registry.npmjs.org/';

export function validatePlan(plan){
  check(plan?.schema===1&&plan.upstream?.repository==='fontsource/font-files'&&/^[a-f0-9]{40}$/.test(plan.upstream.commit),'invalid pinned upstream');
  check(Array.isArray(plan.candidates)&&plan.candidates.length>0,'empty candidates');
  const ids=new Set(),families=new Set();
  for(const f of plan.candidates){
    check(/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(f.id),'invalid font id');
    check(f.variant==='static'||f.variant==='variable',f.id+': invalid variant');
    const scope=f.variant==='variable'?'@fontsource-variable/':'@fontsource/';
    check(f.package===scope+f.id&&/^\d+\.\d+\.\d+$/.test(f.version),f.id+': invalid exact package');
    check(typeof f.family==='string'&&f.family.length>0&&!/['"\\\r\n]/.test(f.family),f.id+': invalid family');
    check(!ids.has(f.id)&&!families.has(f.family),f.id+': duplicate id or family');
    ids.add(f.id);families.add(f.family);
    check(f.license==='OFL-1.1',f.id+': unsupported license');
    check(sortedUnique(f.weights)&&f.weights.length>0&&f.weights.every(w=>Number.isInteger(w)&&w>=100&&w<=900),f.id+': invalid weights');
    check(sortedUnique(f.styles)&&f.styles.includes('normal')&&f.styles.every(s=>s==='normal'||s==='italic'),f.id+': invalid styles');
    check(sortedUnique(f.subsets)&&f.subsets.length>0&&f.subsets.every(s=>typeof s==='string'&&/^[a-z0-9-]+$/.test(s)),f.id+': invalid subsets');
    const expected=f.variant==='variable'?f.styles.map(s=>s==='normal'?'wght.css':'wght-italic.css'):f.weights.flatMap(w=>f.styles.map(s=>w+(s==='italic'?'-italic':'')+'.css'));
    check(equalSet(f.css,expected),f.id+': incomplete or unexpected CSS list');
  }
  return plan;
}

export function validateMetadata(f,meta,pkg,published,notice){
  check(meta.id===f.id&&meta.family+(f.variant==='variable'?' Variable':'')===f.family,f.id+': family mismatch');
  check(pkg.name===f.package&&pkg.version===f.version&&published?.[f.variant]===f.version,f.id+': unpublished or changed version');
  check(pkg.license===f.license&&meta.license?.type===f.license&&/SIL OPEN FONT LICENSE/i.test(notice)&&/Version 1\.1/i.test(notice),f.id+': license mismatch');
  check(equalSet(meta.weights,f.weights)&&equalSet(meta.styles,f.styles)&&equalSet(meta.subsets,f.subsets),f.id+': metadata mismatch');
  if(f.variant==='variable'){
    check(Number(meta.variable?.wght?.min)===Math.min(...f.weights)&&Number(meta.variable?.wght?.max)===Math.max(...f.weights),f.id+': variable weight range mismatch');
  }
}

export function validateCss(f,name,css){
  const faces=[...css.matchAll(/@font-face\s*\{([^}]*)\}/g)];
  check(faces.length>0,f.id+': no font faces in '+name);
  const italic=name.includes('-italic');
  const weight=f.variant==='variable'?Math.min(...f.weights)+' '+Math.max(...f.weights):name.split('.')[0].split('-')[0];
  const resources=new Set();
  for(const [,body] of faces){
    const family=/font-family:\s*['"]([^'"]+)['"]\s*;/.exec(body)?.[1];
    const style=/font-style:\s*([^;]+);/.exec(body)?.[1]?.trim();
    const actualWeight=/font-weight:\s*([^;]+);/.exec(body)?.[1]?.trim().replace(/\s+/g,' ');
    check(family===f.family&&style===(italic?'italic':'normal')&&actualWeight===weight,f.id+': face metadata mismatch in '+name);
    check(/unicode-range:\s*U\+/i.test(body),f.id+': missing unicode range in '+name);
    const urls=[...body.matchAll(/url\(\s*['"]?([^'")]+)['"]?\s*\)/g)].map(m=>m[1]);
    check(urls.length>0&&urls.every(u=>/^\.\/files\/[a-z0-9-]+\.woff2?$/i.test(u)),f.id+': nonlocal font asset in '+name);
    check(urls.some(u=>u.endsWith('.woff2')),f.id+': no WOFF2 asset in '+name);
    for(const u of urls)if(u.endsWith('.woff2'))resources.add(u);
  }
  return [...resources];
}

export function validateRegistry(f,registry){
  check(registry.name===f.package&&registry.version===f.version&&registry.license===f.license,f.id+': npm identity or license mismatch');
  const integrity=registry.dist?.integrity;
  check(typeof integrity==='string'&&/^sha512-[A-Za-z0-9+/]{86}==$/.test(integrity),f.id+': npm SHA-512 integrity missing');
  const url=new URL(registry.dist?.tarball);
  check(url.origin==='https://registry.npmjs.org'&&!url.username&&!url.password&&!url.search&&!url.hash&&url.pathname.endsWith('/'+f.id+'-'+f.version+'.tgz'),f.id+': unexpected npm tarball');
  return {integrity,tarball:url.href};
}

async function request(url){
  const response=await fetch(url,{redirect:'error',signal:AbortSignal.timeout(120_000)});
  check(response.ok,'HTTP '+response.status+' for '+url);
  return response;
}

async function verifyArchive(url,integrity){
  const response=await request(url);
  check(response.body,'missing archive body');
  const hash=createHash('sha512');
  let bytes=0;
  for await(const chunk of response.body){
    bytes+=chunk.length;
    check(bytes<=MAX_ARCHIVE,'font archive exceeds preflight limit');
    hash.update(chunk);
  }
  check('sha512-'+hash.digest('base64')===integrity,'font archive integrity mismatch');
  return bytes;
}

async function main(){
  const args=process.argv.slice(2);
  check(args.every(a=>a==='--metadata-only'),'usage: node scripts/font-registry-preflight.mjs [--metadata-only]');
  const metadataOnly=args.includes('--metadata-only');
  const plan=validatePlan(JSON.parse(await readFile(new URL('../config/font-registry-candidates.json',import.meta.url),'utf8')));
  const upstream=RAW+plan.upstream.commit+'/';
  const json=async(url)=>(await request(url)).json();
  const txt=async(url)=>(await request(url)).text();
  const published=await json(upstream+'metadata/published.json');
  const report=[];
  for(const f of plan.candidates){
    const dir=upstream+'fonts/'+(f.variant==='variable'?'variable':'google')+'/'+f.id+'/';
    const [meta,pkg,notice]=await Promise.all([json(dir+'metadata.json'),json(dir+'package.json'),txt(dir+'LICENSE')]);
    validateMetadata(f,meta,pkg,published[f.id],notice);
    const cssResources=new Set();
    for(const name of f.css)for(const resource of validateCss(f,name,await txt(dir+name)))cssResources.add(resource);
    const registry=await json(NPM+encodeURIComponent(f.package)+'/'+f.version);
    const dist=validateRegistry(f,registry);
    const bytes=metadataOnly?null:await verifyArchive(dist.tarball,dist.integrity);
    report.push({id:f.id,package:f.package,version:f.version,family:f.family,license:f.license,sourceCommit:plan.upstream.commit,subsets:f.subsets,weights:f.weights,styles:f.styles,woff2ResourceCount:cssResources.size,licenseSha256:createHash('sha256').update(notice).digest('hex'),...dist,archiveBytes:bytes,archiveVerified:!metadataOnly});
  }
  console.log(JSON.stringify({schema:1,status:metadataOnly?'metadata-checked':'archive-integrity-checked',candidates:report},null,2));
}

if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href){
  main().catch(error=>{console.error('Font Registry preflight failed: '+error.message);process.exitCode=1;});
}
