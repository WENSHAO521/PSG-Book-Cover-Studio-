#!/usr/bin/env node
/** Review-only independent inventory of installed Fontsource WOFF2 and notices.
 * npm ci verifies archive integrity; this records installed bytes, not a publisher signature. */
import {readFileSync,readdirSync,lstatSync,realpathSync} from 'node:fs';
import {resolve,relative,sep} from 'node:path';
import {createHash} from 'node:crypto';
const root=realpathSync(process.cwd());
const sha=b=>createHash('sha256').update(b).digest('hex');
const need=(v,m)=>{if(!v)throw Error(m)};
const lockBytes=readFileSync(resolve(root,'package-lock.json'));
const lock=JSON.parse(lockBytes).packages;
const packages=[];
const rejectedFiles=[];
function checked(path){
  const p=resolve(root,path);
  need(realpathSync(p)===p&&relative(root,p).split(sep)[0]!=='..'&&lstatSync(p).isFile(),'Unsafe file: '+path);
  return readFileSync(p);
}
for(const [slot,record] of Object.entries(lock).sort(([a],[b])=>a.localeCompare(b,'en'))){
  if(!/^node_modules\/@fontsource(?:-variable)?\/[a-z0-9-]+$/.test(slot))continue;
  if(record.license!=='OFL-1.1')continue;
  const name=slot.slice('node_modules/'.length);
  const pkg=JSON.parse(checked(slot+'/package.json'));
  need(pkg.name===name&&pkg.version===record.version&&pkg.license===record.license&&/^sha512-[A-Za-z0-9+/]{86}==$/.test(record.integrity),'Lock mismatch: '+slot);
  const notice=checked(slot+'/LICENSE');
  need(notice.length>0&&notice.length<=64000&&/SIL OPEN FONT LICENSE/i.test(notice.toString('utf8')),'Notice missing: '+slot);
  const rejectedStart=rejectedFiles.length;
  const files=readdirSync(resolve(root,slot,'files')).filter(n=>n.endsWith('.woff2')).sort().map(n=>{
    need(/^[a-zA-Z0-9_.-]+\.woff2$/.test(n),'Unexpected filename');
    const path='files/'+n,b=checked(slot+'/'+path);
    if(b.length<4||b.subarray(0,4).toString()!=='wOF2'){
      rejectedFiles.push({packageName:name,version:record.version,path,bytes:b.length,sha256:sha(b),headerHex:b.subarray(0,4).toString('hex'),reason:'invalid-woff2-signature',deliveryApproved:false});
      return null;
    }
    return {path,bytes:b.length,sha256:sha(b)};
  }).filter(Boolean);
  // Identify literal references in the package's top-level CSS only.
  // This is not a claim that the application imports every such stylesheet.
  const rejected=rejectedFiles.slice(rejectedStart);
  if(rejected.length){
    const sheets=readdirSync(resolve(root,slot)).filter(n=>n.endsWith('.css')).sort();
    const refs=new Map(rejected.map(r=>[r.path,[]]));
    for(const sheet of sheets){
      const css=checked(slot+'/'+sheet).toString('utf8');
      const urls=new Set([...css.matchAll(/url\(\s*['"]?(?:\.\/)?(files\/[a-zA-Z0-9_.-]+\.woff2)['"]?\s*\)/gi)].map(m=>m[1]));
      for(const path of refs.keys())if(urls.has(path))refs.get(path).push(sheet);
    }
    for(const r of rejected)r.referencedByPackageCss=refs.get(r.path);
  }
  // A package with no eligible slices remains inventoried; it cannot bind any font.
  packages.push({name,version:record.version,integrity:record.integrity,license:'OFL-1.1',noticeSha256:sha(notice),noticeBytes:notice.length,files});
}
need(packages.length,'No Fontsource packages');
console.log(JSON.stringify({schemaVersion:1,status:'installed-fontsource-review-only',releaseReady:false,distributionApproved:false,lockfileSha256:sha(lockBytes),packages,rejectedFiles},null,2));
