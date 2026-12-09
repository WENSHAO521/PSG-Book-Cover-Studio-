/** Exact candidate identity and source-notice evidence, not release clearance. */
import assert from 'node:assert/strict';
import {readFileSync,existsSync} from 'node:fs';
import {createHash} from 'node:crypto';
const read=p=>readFileSync(p);
const json=p=>JSON.parse(read(p));
const sha=b=>createHash('sha256').update(b).digest('hex');
const blob=b=>createHash('sha1').update('blob '+b.length+'\0').update(b).digest('hex');
const base='docs/third-party-notices/';
const lock=json('package-lock.json').packages;
assert(!lock['node_modules/brotli']&&!existsSync('node_modules/brotli'),'Old Brotli still present');
const name='brotli-dec-wasm',version='2.3.2',pkg='node_modules/'+name+'/';
const installed=json(pkg+'package.json');
assert.equal(installed.name,name);assert.equal(installed.version,version);assert.equal(installed.license,'MIT OR Apache-2.0');
assert.equal(lock['node_modules/'+name].version,version);assert.equal(lock['node_modules/'+name].license,installed.license);
assert.equal(lock['node_modules/'+name].integrity,'sha512-5H+k8eVLIJY6B4olN2HP9QzJAxcplf0jV7mWnkpxvOSeUE9Npg3dQ2pgLn30a9MUFHNro1iSmtdu6VNdlb+TIw==');
const documents=[
 ['brotli-dec-wasm-2.3.2-LICENSE-MIT.txt','f0f7ac16fdd2eb3f77865d8bb2b5f54285e503c6','LICENSE-MIT.txt'],
 ['brotli-dec-wasm-2.3.2-LICENSE-Apache.txt','261eeb9e9f8b2b4b0d119366dda99c6fd7d35c64','LICENSE-Apache.txt'],
 ['brotli-dec-wasm-2.3.2-Cargo.toml','615503a862650c436ea35891647afa281393a2b8'],
 ['brotli-dec-wasm-2.3.2-Cargo.lock','4abaf03f76acb2b75040c07105a390abfad9c625'],
 ['alloc-stdlib-0.2.2-LICENSE','cd496ba72eb37e83a44958358d1f89a8a28cbc15'],
 ['alloc-stdlib-0.2.2-Cargo.toml','d08da1c949e27e34d60d6c5f8013e7a8e3ae4882'],
 ['citation-js-project-LICENSE.md','21e6a3f453bd141d8e4f2bb96656bd07704ab2ad'],
].map(([file,gitBlob,installedPath])=>{const bytes=read(base+file);assert.equal(blob(bytes),gitBlob,file);if(installedPath)assert(bytes.equals(read(pkg+installedPath)),installedPath);return {file,gitBlob,sha256:sha(bytes)}});
const declarations=[
 ['@citation-js/date','0.5.1','citation-js-date-0.5.1-package.json','8d32665990029b24caa59defe80d30d84e90549d'],
 ['@citation-js/name','0.4.2','citation-js-name-0.4.2-package.json','a941acf8ca46d8c5b0425320ed6493383b60452b']
].map(([name,version,file,gitBlob])=>{
 const data=read(base+file);assert.equal(blob(data),gitBlob);
 for(const x of [JSON.parse(data),json('node_modules/'+name+'/package.json')]){assert.equal(x.name,name);assert.equal(x.version,version);assert.equal(x.license,'MIT')}
 const l=lock['node_modules/'+name];assert.equal(l.version,version);assert.equal(l.license,'MIT');assert(l.integrity);
 return {name,version,gitBlob,status:'declaration-verified-not-full-notice'};
});
const wasmSha256=sha(read(pkg+'pkg/brotli_dec_wasm_bg.wasm'));
assert.equal(wasmSha256,'79b29cb1790560f0a0f32b4a31d935e2782875e4a367fde23c81d986b327ec3f');
console.log(JSON.stringify({schemaVersion:1,status:'exact-wasm-candidate-evidence-only',releaseReady:false,oldBrotliAbsent:true,version,wasmSha256,documents,declarations,limitations:['No claim of exact binary-linked Rust or toolchain SBOM, full attribution or legal clearance.','Citation.js notice coverage remains open.']},null,2));
