import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {gitBlobSha1,verifyBytes,validateAssetManifest} from './font-registry-installed.mjs';
const json=p=>JSON.parse(readFileSync(new URL(p,import.meta.url),'utf8'));
const plan=json('../config/font-registry-candidates.json'),assets=json('../config/font-registry-assets.json');
test('pinned asset manifest matches the candidate plan',()=>{
  assert.equal(validateAssetManifest(plan,assets).candidates.length,4);
  const bad=structuredClone(assets);bad.upstream.commit='main';
  assert.throws(()=>validateAssetManifest(plan,bad),/source mismatch/);
  const traversal=structuredClone(assets);traversal.candidates[0].files[0].path='../escape';
  assert.throws(()=>validateAssetManifest(plan,traversal),/invalid asset path/);
  const dup=structuredClone(assets);dup.candidates[0].files.push(dup.candidates[0].files[0]);
  assert.throws(()=>validateAssetManifest(plan,dup),/fingerprint/);
});
test('Git blob identity and font header guard detect changed binaries',()=>{
  assert.equal(gitBlobSha1(Buffer.from('hello\n')),'ce013625030ba8dba906f756967f9e9ca394464a');
  const bytes=Buffer.from('wOF2mock'),a={path:'files/test.woff2',bytes:bytes.length,gitBlobSha1:gitBlobSha1(bytes)};
  assert.doesNotThrow(()=>verifyBytes(a,bytes));
  assert.throws(()=>verifyBytes(a,Buffer.from('wOF2fake')),/content differs/);
  assert.throws(()=>verifyBytes(a,Buffer.from('short')),/size differs/);
  const invalid=Buffer.from('HTMLmock');
  assert.throws(()=>verifyBytes({...a,gitBlobSha1:gitBlobSha1(invalid)},invalid),/header/);
});
