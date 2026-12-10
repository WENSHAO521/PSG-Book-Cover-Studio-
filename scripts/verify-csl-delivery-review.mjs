#!/usr/bin/env node
// Check the actual emitted raw modules and local legal-center HTTP delivery.
import { readFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { createHash } from 'node:crypto';
import assert from 'node:assert/strict';

const [log]=process.argv.slice(2);
assert(log,'Provide runtime capture log');
const sha=b=>createHash('sha256').update(b).digest('hex');
const j=JSON.parse(await readFile('docs/third-party-notices/csl-provenance-review.json','utf8'));
assert.equal(j.releaseReady,false);
assert.equal(j.distributionApproved,false);
const events=(await readFile(log,'utf8')).trim().split('\n').map(JSON.parse);
const chunks=events.filter(e=>e.scope==='application').flatMap(e=>e.chunks);
const files=[];
async function served(path,bytes,mime){
  const response=await fetch('http://127.0.0.1:4173/'+path,{redirect:'error',signal:AbortSignal.timeout(20000)});
  assert.equal(response.status,200);
  assert.match(response.headers.get('content-type')??'',mime);
  const got=Buffer.from(await response.arrayBuffer());
  assert(got.equals(bytes),'HTTP mismatch: '+path);
}
for(const r of j.sourceFiles){
  const candidates=chunks.filter(c=>c.modules.some(m=>m.source.path===r.path&&m.source.query==='?raw'));
  assert.equal(candidates.length,1,'Expected one raw chunk: '+r.path);
  const c=candidates[0];
  assert.equal(c.modules.length,1);
  assert.equal(c.imports.length+c.dynamicImports.length,0);
  assert.match(c.fileName,/^assets\/[A-Za-z0-9_-]+\.js$/);
  const file=resolve('dist',c.fileName);
  const bytes=await readFile(file);
  assert.equal(sha(bytes),c.codeSha256);
  assert.equal(bytes.length,c.codeBytes);
  await served(c.fileName,bytes,/(?:java|ecma)script/i);
  const ns=await import(pathToFileURL(file).href);
  assert.equal(typeof ns.default,'string');
  const decoded=Buffer.from(ns.default,'utf8');
  assert.equal(decoded.length,r.bytes);
  assert.equal(sha(decoded),r.sha256);
  assert(decoded.equals(await readFile(r.path)),'Serialized CSL differs: '+r.path);
  files.push({source:r.path,chunk:c.fileName,chunkSha256:sha(bytes),decodedSha256:sha(decoded),decodedBytes:decoded.length});
}
assert.equal(files.length,17);
assert.equal(new Set(files.map(r=>r.chunk)).size,17);
const notice=await readFile('docs/third-party-notices/csl-attribution-review.txt');
const target='legal/csl-attribution-review.txt';
assert.equal(sha(notice),j.notice.sha256);
assert(notice.equals(await readFile('dist/'+target)));
await served(target,notice,/^text\/plain\b/i);
const index=await readFile('dist/legal/index.html');
await served('legal/index.html',index,/^text\/html\b/i);
const html=index.toString('utf8');
for(const href of ['https://citationstyles.org/','https://creativecommons.org/licenses/by-sa/3.0/','./csl-attribution-review.txt','./LICENSE.txt','./NOTICE.txt']) assert(html.includes('href="'+href+'"'),'Missing link '+href);
console.log(JSON.stringify({status:'isolated-csl-delivery-review-only',releaseReady:false,distributionApproved:false,
  exactDecodedModules:files.length,files,notice:{path:target,bytes:notice.length,sha256:sha(notice)},
  indexSha256:sha(index),httpBytesVerified:true,
  limitations:['Local preview of isolated candidate build only; no production legal-center change or public delivery.','Does not decide final CC BY-SA obligations, source availability or complete application distribution scope.']},null,2));
