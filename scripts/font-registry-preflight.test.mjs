import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { validatePlan,validateMetadata,validateCss,validateRegistry } from './font-registry-preflight.mjs';

const plan=JSON.parse(readFileSync(new URL('../config/font-registry-candidates.json',import.meta.url),'utf8'));
const f=plan.candidates.find(f=>f.id==='biz-udmincho');
test('candidate manifest is valid and prohibits mutable references or unpinned versions',()=>{
  assert.equal(validatePlan(plan).candidates.length,4);
  const bad=structuredClone(plan);bad.upstream.commit='main';
  assert.throws(()=>validatePlan(bad),/pinned/);
  const range=structuredClone(plan);range.candidates[0].version='^5.3.2';
  assert.throws(()=>validatePlan(range),/exact package/);
  const duplicate=structuredClone(plan);duplicate.candidates.push(duplicate.candidates[0]);
  assert.throws(()=>validatePlan(duplicate),/duplicate/);
});
test('metadata, package version and individual license must match',()=>{
  const meta={id:f.id,family:f.family,weights:f.weights,styles:f.styles,subsets:f.subsets,license:{type:'OFL-1.1'}};
  const pkg={name:f.package,version:f.version,license:f.license};
  const license='SIL OPEN FONT LICENSE Version 1.1';
  assert.doesNotThrow(()=>validateMetadata(f,meta,pkg,{static:f.version},license));
  assert.throws(()=>validateMetadata(f,meta,pkg,{static:'9.0.0'},license),/version/);
  assert.throws(()=>validateMetadata(f,meta,pkg,{static:f.version},'MIT'),/license/);
});
test('proof CSS must have the correct family, weight, range and local WOFF2',()=>{
  const css="@font-face {font-family: 'BIZ UDMincho';font-style:normal;font-weight:400;src:url(./files/test.woff2) format('woff2');unicode-range:U+0000-00FF;}";
  assert.deepEqual(validateCss(f,'400.css',css),['./files/test.woff2']);
  assert.throws(()=>validateCss(f,'700.css',css),/metadata mismatch/);
  assert.throws(()=>validateCss(f,'400.css',css.replace('./files/test.woff2','https://example.com/test.woff2')),/nonlocal/);
});
test('registry integrity metadata is required and third-party archives are rejected',()=>{
  const registry={name:f.package,version:f.version,license:f.license,dist:{integrity:'sha512-'+Buffer.alloc(64).toString('base64'),tarball:'https://registry.npmjs.org/@fontsource/biz-udmincho/-/biz-udmincho-5.3.1.tgz'}};
  assert.equal(validateRegistry(f,registry).integrity,registry.dist.integrity);
  assert.throws(()=>validateRegistry(f,{...registry,dist:{...registry.dist,integrity:'sha1-123'}}),/SHA-512/);
  assert.throws(()=>validateRegistry(f,{...registry,dist:{...registry.dist,tarball:'https://example.com/biz-udmincho-5.3.1.tgz'}}),/unexpected/);
});
