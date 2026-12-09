/** Exact installed notice provenance and independent Brotli dictionary identity.
 * Does not execute third-party source, change dependencies, or grant clearance. */
import {createHash} from 'node:crypto';
import {readFileSync,realpathSync,statSync} from 'node:fs';
import {resolve,relative,isAbsolute} from 'node:path';
import {brotliDecompressSync} from 'node:zlib';
import assert from 'node:assert/strict';

const root=process.cwd();
const base=resolve(root,'node_modules/brotli');
const blob=bytes=>createHash('sha1').update('blob '+bytes.length+'\0').update(bytes).digest('hex');
const sha=bytes=>createHash('sha256').update(bytes).digest('hex');
const read=(dir,path)=>{
  const p=resolve(dir,path), rel=relative(dir,p);
  assert(!isAbsolute(rel)&&!rel.startsWith('..')&&realpathSync(p)===p,'Unsafe resource path');
  assert(statSync(p).isFile()&&statSync(p).size<=2*1024*1024,'Invalid source document size');
  return readFileSync(p);
};
const lock=JSON.parse(read(root,'package-lock.json'));
const local='docs/third-party-notices/';
const pinned=[
  ['@citation-js/date','0.5.1','citation-js-date-0.5.1-package.json','8d32665990029b24caa59defe80d30d84e90549d'],
  ['@citation-js/name','0.4.2','citation-js-name-0.4.2-package.json','a941acf8ca46d8c5b0425320ed6493383b60452b'],
  ['brotli','2.2.0','brotli-2.2.0-package.json','3423788a099a3fa4911303214d1c09be7f2ef13f'],
];
const declarations=pinned.map(([name,version,file,expectedBlob])=>{
  const upstream=read(root,local+file);
  const original=JSON.parse(upstream);
  assert.equal(blob(upstream),expectedBlob,'Upstream declaration bytes differ');
  const installed=JSON.parse(read(root,'node_modules/'+name+'/package.json'));
  const locked=lock.packages['node_modules/'+name];
  for(const record of [original,installed]) {
    assert.equal(record.name,name);assert.equal(record.version,version);assert.equal(record.license,'MIT');
  }
  assert.equal(locked.version,version);assert.equal(locked.license,'MIT');assert(locked.integrity);
  return {name,version,declaredLicense:'MIT',upstreamGitBlob:expectedBlob,lockIntegrity:locked.integrity,status:'declaration-verified-not-full-notice'};
});
const documents=[
 ['citation-js-project-LICENSE.md','21e6a3f453bd141d8e4f2bb96656bd07704ab2ad'],
 ['Apache-2.0.txt','137069b823873b8bcf42979bcf8e9371052d26a2'],
 ['brotli-2.2.0-readme.md','814cd3b47da338e7bcb9b90d5719782f80bdfc17'],
].map(([file,expectedBlob])=>{
  const bytes=read(root,local+file);assert.equal(blob(bytes),expectedBlob);
  return {file,gitBlob:expectedBlob,sha256:sha(bytes)};
});
const evidence=JSON.parse(read(root,local+'brotli-2.2.0-decoder-notice-evidence.json'));
// The npm tarball omits upstream's encoder C build source. Record that
// distinction explicitly; no missing decoder or dictionary is permitted.
const upstreamOnly=new Set(['compress.c']);
const sources=evidence.headers.map(row=>{
  let bytes;
  try { bytes=read(base,row.path); }
  catch(error) {
    if(error?.code==='ENOENT'&&upstreamOnly.has(row.path))
      return {path:row.path,gitBlob:row.gitBlob,licenseHeader:row.licenseHeader,status:'upstream-build-source-not-in-installed-package'};
    throw error;
  }
  assert.equal(blob(bytes),row.gitBlob,'Installed source differs: '+row.path);
  if(row.header)assert(bytes.toString('utf8').startsWith(row.header),'Notice mismatch: '+row.path);
  return {path:row.path,gitBlob:row.gitBlob,licenseHeader:row.licenseHeader,status:'installed-source-blob-verified'};
});
// Decode only the pinned static resource; no JS evaluation of the package.
const raw=read(base,evidence.dictionary.rawPath).toString('utf8');
const body=/export const dictionary = new Uint8Array\(\[([\s\S]*?)\]\);/.exec(raw)?.[1];
assert(body&&/^(?:\s*0x[0-9a-f]{2}\s*,)*\s*$/i.test(body),'Unexpected static dictionary format');
const expected=Buffer.from([...body.matchAll(/0x([0-9a-f]{2})/gi)].map(m=>parseInt(m[1],16)));
assert.equal(expected.length,122784,'Unexpected dictionary size');
const packed=read(base,evidence.dictionary.browserPath).toString('utf8');
const encoded=/^\s*export default "([A-Za-z0-9+/=]+)";?\s*$/.exec(packed)?.[1];
assert(encoded,'Unexpected compressed dictionary format');
const compressed=Buffer.from(encoded,'base64');
const decoded=brotliDecompressSync(compressed,{maxOutputLength:122784});
assert(decoded.equals(expected),'Browser dictionary differs from Apache-licensed original');
console.log(JSON.stringify({schemaVersion:1,status:'exact-source-and-dictionary-evidence-only',releaseReady:false,declarations,documents,sources,dictionary:{compressedBytes:compressed.length,decodedBytes:decoded.length,sha256:sha(decoded),identical:true,sourceLicense:'Apache-2.0',sourceCopyright:evidence.dictionary.sourceCopyright},limitations:['Not a runtime SBOM or full license clearance','Citation.js subpackage coverage and original Brotli MIT notice still require review']},null,2));
