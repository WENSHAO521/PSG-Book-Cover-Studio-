import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {buildCandidateCss,buildRegistryModule} from './font-registry-integrate.mjs';
const plan=JSON.parse(readFileSync(new URL('../config/font-registry-candidates.json',import.meta.url),'utf8'));
const font=plan.candidates.find(f=>f.id==='stix-two-text');
const make=(name,style)=>"@font-face {font-family: 'STIX Two Text Variable';font-style:"+style+";font-weight:400 700;src:url(./files/"+name+") format('woff2-variations');unicode-range:U+0000-00FF,U+0131;}";
test('integration preserves every source face, uses only verified WOFF2 and narrows Latin aliases',()=>{
  const normal='stix-two-text-latin-wght-normal.woff2',italic='stix-two-text-latin-wght-italic.woff2';
  const css={'wght.css':make(normal,'normal'),'wght-italic.css':make(italic,'italic')};
  const assets=[normal,italic].map(n=>({path:'files/'+n,bytes:123}));
  const output=buildCandidateCss(font,css,assets);
  assert.equal([...output.matchAll(/@font-face/g)].length,4);
  assert.match(output,/font-family: 'QJ Latin STIX Two Text Variable'/);
  assert.match(output,/unicode-range: U\+20-7E, U\+A0-B6, U\+B8-FF, U\+131;/);
  assert.match(output,/unicode-range: U\+0000-00FF,U\+0131;/);
  assert.throws(()=>buildCandidateCss(font,css,assets.slice(0,1)),/missing or oversized/);
  assert.throws(()=>buildCandidateCss(font,css,[{...assets[0],bytes:1_000_001},assets[1]]),/oversized/);
});
test('registry uses stable IDs, lazy imports and pinned sources',()=>{
  const output=buildRegistryModule(plan);
  for(const f of plan.candidates){
    assert.ok(output.includes(JSON.stringify(f.id)));
    assert.ok(output.includes("import('../fonts/library/"+f.id+".css')"));
    assert.ok(output.includes(plan.upstream.commit));
  }
  assert.match(output,/REGISTRY_LATIN_ONLY: string\[\] = \["STIX Two Text Variable"\]/);
});
