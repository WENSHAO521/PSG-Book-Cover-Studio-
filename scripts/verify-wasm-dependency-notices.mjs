/** Exact candidate identity and source-notice evidence, not release clearance. */
import assert from 'node:assert/strict';
import {readFileSync,existsSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {spawnSync} from 'node:child_process';
const read=p=>readFileSync(p);
const json=p=>JSON.parse(read(p));
const sha=b=>createHash('sha256').update(b).digest('hex');
const blob=b=>createHash('sha1').update('blob '+b.length+'\0').update(b).digest('hex');
const base='docs/third-party-notices/';
const lock=json('package-lock.json').packages;
assert(!lock['node_modules/brotli']&&!existsSync('node_modules/brotli'),'Old Brotli still present');
const args=process.argv.slice(2);
assert(args.length===0||(args.length===1&&['--local-review','--joint-review'].includes(args[0])),'Unknown verifier mode');
const jointReview=args[0]==='--joint-review';
const localReview=args.length===1;
let parserReview=null;
if(jointReview){
 assert.equal(process.env.GITHUB_ACTIONS,'true');
 assert.equal(process.env.GITHUB_REF_NAME,'verify/psg-joint-dependency-v1');
 const checked=spawnSync(process.execPath,['scripts/verify-psg-named-citation-review.mjs'],{encoding:'utf8',timeout:120000});
 assert.ifError(checked.error);assert.equal(checked.status,0,checked.stderr);
 parserReview=JSON.parse(checked.stdout);
 assert.equal(parserReview.status,'named-psg-local-parser-identity-verified');
 assert.equal(parserReview.releaseReady,false);assert.equal(parserReview.distributionApproved,false);
 assert.equal(parserReview.unchangedOtherLockRecords,true);
 assert.deepEqual(Object.fromEntries(parserReview.records.map(r=>[r.slot,r.name])),{'@citation-js/date':'@psg/date-parser','@citation-js/name':'@psg/name-parser'});
}
const name=localReview?'@psg/brotli-wasm':'brotli-dec-wasm';
const version=localReview?'2.3.2-review.1':'2.3.2',pkg='node_modules/'+name+'/';
const other=localReview?'brotli-dec-wasm':'@psg/brotli-wasm';
assert(!lock['node_modules/'+other]&&!existsSync('node_modules/'+other),'Unexpected alternate Brotli dependency');
const installed=json(pkg+'package.json');
assert.equal(installed.name,name);assert.equal(installed.version,version);
assert.equal(installed.license,localReview?'SEE LICENSE IN THIRD-PARTY-NOTICES.md':'MIT OR Apache-2.0');
assert.equal(lock['node_modules/'+name].version,version);assert.equal(lock['node_modules/'+name].license,installed.license);
if(!localReview)assert.equal(lock['node_modules/'+name].integrity,'sha512-5H+k8eVLIJY6B4olN2HP9QzJAxcplf0jV7mWnkpxvOSeUE9Npg3dQ2pgLn30a9MUFHNro1iSmtdu6VNdlb+TIw==');
else assert.equal(installed.private,true);
const documents=[
 ['brotli-dec-wasm-2.3.2-LICENSE-MIT.txt','f0f7ac16fdd2eb3f77865d8bb2b5f54285e503c6','LICENSE-MIT.txt'],
 ['brotli-dec-wasm-2.3.2-LICENSE-Apache.txt','261eeb9e9f8b2b4b0d119366dda99c6fd7d35c64','LICENSE-Apache.txt'],
 ['brotli-dec-wasm-2.3.2-Cargo.toml','615503a862650c436ea35891647afa281393a2b8'],
 ['brotli-dec-wasm-2.3.2-Cargo.lock','4abaf03f76acb2b75040c07105a390abfad9c625'],
 ['alloc-stdlib-0.2.2-LICENSE','cd496ba72eb37e83a44958358d1f89a8a28cbc15'],
 ['alloc-stdlib-0.2.2-Cargo.toml','d08da1c949e27e34d60d6c5f8013e7a8e3ae4882'],
 ['citation-js-project-LICENSE.md','21e6a3f453bd141d8e4f2bb96656bd07704ab2ad'],
].map(([file,gitBlob,installedPath])=>{const bytes=read(base+file);assert.equal(blob(bytes),gitBlob,file);if(installedPath&&!localReview)assert(bytes.equals(read(pkg+installedPath)),installedPath);return {file,gitBlob,sha256:sha(bytes)}});
const declarations=[
 ['@citation-js/date','0.5.1','citation-js-date-0.5.1-package.json','8d32665990029b24caa59defe80d30d84e90549d'],
 ['@citation-js/name','0.4.2','citation-js-name-0.4.2-package.json','a941acf8ca46d8c5b0425320ed6493383b60452b']
].map(([name,version,file,gitBlob])=>{
 const data=read(base+file);assert.equal(blob(data),gitBlob);
 const archived=JSON.parse(data);
 assert.equal(archived.name,name);assert.equal(archived.version,version);assert.equal(archived.license,'MIT');
 const l=lock['node_modules/'+name],current=json('node_modules/'+name+'/package.json');
 if(jointReview){
  const r=parserReview.records.find(r=>r.slot===name);assert(r);
  assert.equal(current.name,r.name);assert.equal(current.version,r.version);assert.equal(current.license,'UNLICENSED');
  assert.equal(l.name,r.name);assert.equal(l.version,r.version);assert.equal(l.integrity,r.integrity);
  return {name,version,gitBlob,status:'historical-declaration-only-replaced-in-isolated-trial',installed:{name:r.name,version:r.version,integrity:r.integrity,license:'UNLICENSED'}};
 }
 assert.equal(current.name,name);assert.equal(current.version,version);assert.equal(current.license,'MIT');
 assert.equal(l.version,version);assert.equal(l.license,'MIT');assert(l.integrity);
 return {name,version,gitBlob,status:'declaration-verified-not-full-notice'};
});
// Exact release-wide notice archive; this is not an assertion of binary linkage.
const releaseRoot=base+'brotli-self-build-toolchain/rust-1.94.0/release-notices/';
const rustReleaseNotices=[
 ['COPYRIGHT-library.html',425661,'af70aaabed1b73e872f14f9130db37e09f3f4d73a5f7c598b9173697a5d2729f','dc7700da442de7427b5cee17425c5bee2654397e'],
 ['COPYRIGHT.html',13854550,'339573987987fb12edfd4ad47fe65976af4ccf6a0c54b379eb42fccc6dceb2a5','942ed71d5c74fdf1293cd7604246d6458c3d6745'],
 ['index.json',1005,'c117dab0fcd38016be477338bd10ae1405952273980abd176f44660cf3852243','612430df4a02e92b426fb779f5ba707613da92ba'],
 ['rustc.txt',196,'b75985398e5509a90a7d5d68f8ec6690675f703c5cfa11893b04fc9c3fceca69','0962dec114a9ab48c04f5d8c94228640161d669b'],
].map(([file,bytes,sha256,gitBlob])=>{const data=read(releaseRoot+file);assert.equal(data.length,bytes,file+' byte length');assert.equal(sha(data),sha256,file+' SHA-256');assert.equal(blob(data),gitBlob,file+' Git blob');return {file,bytes,sha256,gitBlob}});
// Bind the candidate packaging review to immutable source and build evidence.
// This check does not validate installed self-built bytes or grant release approval.
const pinnedJson=(file,expected)=>{const data=read(file);assert.equal(blob(data),expected,file+' Git blob');return JSON.parse(data)};
const manifest=pinnedJson('docs/brotli-controlled-package-review-manifest.json','e9ef9eb6fa7d1a865ef5da13569bdb0cbbd1a355');
const sourceRoot=base+'brotli-dec-wasm-2.3.2-rust/';
const source=pinnedJson(sourceRoot+'index.json','9d53ff949c7bc78179b93fb172f4c4ab117de322');
const build=pinnedJson('docs/brotli-self-build-evidence-48427486140.json','7b1d9bb5107d12c818848142ab0803ef93ecfc13');
const browser=pinnedJson('docs/brotli-self-browser-evidence-48428177462.json','c1b30da4c370636019fac0b66c3af27c6b670d01');
const archive=pinnedJson('docs/brotli-rust-release-notices-evidence-48428788195.json','b3a5d975c011de467a5dc9382fda5dc232de6a51');
const toolRoot=base+'brotli-self-build-toolchain/';
const toolchain=pinnedJson(toolRoot+'index.json','ffa849e12cc8d48a03cf3e8ced0f540e240469eb');
const scope=pinnedJson(toolRoot+'rust-1.94.0/standard-library-scope-index.json','67e3cd15e6b277c69ba6b5f87832686b1b0a5510');
for(const evidence of [manifest,source,build,browser,archive,toolchain,scope])assert.equal(evidence.releaseReady,false);
assert.equal(manifest.distributionApproved,false);
assert.equal(manifest.package.upstreamCommit,source.upstreamCommit);
assert.equal(manifest.package.upstreamCommit,build.sourceCommit);
assert.equal(manifest.package.rust,build.rust);
assert.equal(manifest.package.wasmBindgen,build.bindgen);
assert.equal(sha(read(base+'brotli-dec-wasm-2.3.2-Cargo.lock')),source.cargoLockSha256);
assert.equal(browser.overlay.matchedPrevious,true);
assert.equal(browser.buildPassed,true);
assert.equal(browser.devBrowserPassed,true);
assert.equal(manifest.candidateFiles.length,4);
assert.equal(new Set(manifest.candidateFiles.map(f=>f.name)).size,4);
assert.deepEqual(Object.fromEntries(manifest.candidateFiles.map(f=>[f.name,f.sha256])),browser.overlay.hashes);
for(const f of manifest.candidateFiles)assert.equal(f.distributionStatus,'not-approved');
const candidateWasm=manifest.candidateFiles.find(f=>f.name==='brotli_dec_wasm_bg.wasm');
for(const c of build.cases){assert.equal(c.sha256,candidateWasm.sha256);assert.equal(c.bytes,candidateWasm.bytes);assert.equal(c.jsSha256,browser.overlay.hashes['brotli_dec_wasm.js'])}
assert(browser.worker.wasmResponses.length>0);
for(const response of browser.worker.wasmResponses)assert.equal(response.sha256,candidateWasm.sha256);
const target=new Set(build.classification.targetCompiledCandidates.map(p=>p.split('#').pop()));
const host=new Set(build.classification.hostOnlyCandidates.map(p=>p.split('#').pop()));
assert.equal(target.size,10);assert.equal(host.size,7);
assert.equal(manifest.components.length,17);assert.equal(source.crates.length,17);
const verifiedNoticeFiles=new Set();
let noticeReferences=0;
for(const c of source.crates){
 const matches=manifest.components.filter(m=>m.name===c.name&&m.version===c.version);assert.equal(matches.length,1);
 const m=matches[0],id=c.name+'@'+c.version;
 assert.equal(m.declaredLicense,c.declaredLicense);
 assert(target.has(id)!==host.has(id),id+' compiler classification');
 assert.equal(m.observedCompilation,target.has(id)?'target-compiled-candidate':'host-only-observed');
 assert.equal(m.finalBinaryLinkage,'not-determined');assert.equal(m.attributionReview,'pending');
 assert(c.notices.length>0);
 assert.deepEqual(m.noticeReferences,c.notices.map(n=>({path:sourceRoot+n.file,sha256:n.sha256,bytes:n.bytes,sourcePath:n.sourcePath,origin:n.origin})));
 for(const n of c.notices){
  assert.match(n.sha256,/^[a-f0-9]{64}$/);
  assert.equal(n.file,'documents/'+n.sha256);
  const data=read(sourceRoot+n.file);assert.equal(data.length,n.bytes,n.file);assert.equal(sha(data),n.sha256,n.file);
  verifiedNoticeFiles.add(n.file);noticeReferences++;
 }
}
assert.equal(noticeReferences,32);assert.equal(verifiedNoticeFiles.size,11);
assert.deepEqual(manifest.toolchainSourceNotices,toolchain.documents.map(d=>({...d,archivedPath:toolRoot+d.archivedPath})));
assert.equal(toolchain.documents.length,5);
for(const d of manifest.toolchainSourceNotices)assert.equal(blob(read(d.archivedPath)),d.gitBlob,d.archivedPath);
assert.equal(manifest.standardLibrary.scopeIndex,toolRoot+'rust-1.94.0/standard-library-scope-index.json');
assert.equal(manifest.standardLibrary.releaseWideExternalEntryCount,scope.externalReleaseEntries.length);
assert.equal(scope.externalReleaseEntries.length,35);
assert(scope.externalReleaseEntries.every(e=>e.linkedStatus==='not-determined'));
assert.deepEqual(manifest.standardLibrary.sourceExceptions,scope.sourceExceptions);
assert.equal(manifest.standardLibrary.linkedScope,'not-determined');
assert.deepEqual(manifest.standardLibrary.archive,archive.files.map(f=>({...f,path:archive.archivePath+'/'+f.path})));
for(const f of manifest.standardLibrary.archive){const data=read(f.path);assert.equal(data.length,f.bytes);assert.equal(sha(data),f.sha256);assert.equal(blob(data),f.gitBlob)}
const controlledPackageReview={status:'review-evidence-verified-not-release-approved',releaseReady:false,candidateFiles:manifest.candidateFiles.length,components:manifest.components.length,targetCompiledCandidates:target.size,hostOnlyObservations:host.size,noticeReferences,uniqueSourceNoticeFiles:verifiedNoticeFiles.size,toolchainSourceNotices:toolchain.documents.length,standardLibraryReleaseEntries:scope.externalReleaseEntries.length,limitations:['Candidate hashes are linked to historical build and browser evidence, not to a newly assembled package.','No final linked SBOM or distribution clearance.']};
// The permanent reports preserve the observed retained bytes, not a complete link map.
const originalAttribution=pinnedJson(sourceRoot+'source-attribution-original.json','7a87dd1f90a18fa6963b82b666eac27a0bb55e6b');
const retained=pinnedJson(sourceRoot+'retained-byte-original.json','d0aae165472008ce610602e71ec6ee58c3b94848');
const retainedBom=pinnedJson(sourceRoot+'retained-files.cdx.json','068582079a82ec0157b8041df1a52aded8367a9c');
const sourceBom=pinnedJson(sourceRoot+'source-candidates.cdx.json','93f830fdc248777e902d4eeac11056a803cef46b');
assert.equal(originalAttribution.releaseReady,false);assert.equal(originalAttribution.cargoLockSha256,source.cargoLockSha256);
assert.equal(originalAttribution.packages.length,16);
assert.equal(retained.releaseReady,false);assert.equal(retained.distributionApproved,false);
assert.equal(retained.files.length,25);
const retainedFiles=new Map(retained.files.map(f=>[f.path,f]));assert.equal(retainedFiles.size,25);
for(const f of manifest.candidateFiles){const observed=retainedFiles.get('pkg/'+f.name);assert.equal(observed.sha256,f.sha256);if('bytes' in f)assert.equal(observed.bytes,f.bytes)}
assert.equal(retained.dictionary.contiguousMatch,true);assert.equal(retained.dictionary.bytes,122784);
assert.equal(retained.dictionary.sha256,'20e42eb1b511c21806d4d227d07e5dd06877d8ce7b3a817f378f313653f35c70');
assert.deepEqual(retained.dictionary.containingSections,[11]);assert.equal(retained.dictionary.offset,85163);
assert.equal(retained.generatedGlue.sha256,browser.overlay.hashes['brotli_dec_wasm.js']);
assert.equal(retained.targetLibraryArchives.length,27);
for(const bom of [retainedBom,sourceBom]){
 assert.equal(bom.bomFormat,'CycloneDX');assert.equal(bom.specVersion,'1.6');assert.equal(bom.compositions[0].aggregate,'incomplete');
 assert(!('dependencies' in bom),'No verified final dependency graph');
}
assert.equal(retainedBom.components.length,26);assert.equal(sourceBom.components.length,17);
for(const f of retained.files){const c=retainedBom.components.filter(c=>c['bom-ref']==='file:'+f.path);assert.equal(c.length,1);assert.equal(c[0].type,'file');assert(c[0].hashes.some(h=>h.alg==='SHA-256'&&h.content===f.sha256))}
const dictionaryComponent=retainedBom.components.find(c=>c['bom-ref']==='embedded:brotli-dictionary');assert.equal(dictionaryComponent.type,'data');assert(dictionaryComponent.hashes.some(h=>h.alg==='SHA-256'&&h.content===retained.dictionary.sha256));
for(const c of manifest.components){const entry=sourceBom.components.filter(e=>e['bom-ref']==='source:'+c.name+'@'+c.version);assert.equal(entry.length,1);assert.equal(entry[0].version,c.version);assert(entry[0].properties.some(p=>p.name==='psg:review:finalBinaryLinkage'&&p.value==='not-determined'))}
const retainedPackageEvidence={status:'archived-review-evidence-verified',releaseReady:false,retainedFiles:retained.files.length,embeddedDictionaryBytes:retained.dictionary.bytes,observedTargetLibraries:retained.targetLibraryArchives.length,retainedBomComponents:retainedBom.components.length,sourceBomComponents:sourceBom.components.length,composition:'incomplete'};
// Historical local installation evidence is not a claim about the current npm tree.
const linkage=pinnedJson(sourceRoot+'linkage-review.json','4ff3612a4133999a1c937d32c2b8941ec0f0a528');
const map=read(sourceRoot+'pre-bindgen.map');
assert.equal(blob(map),'5951e023db7b65196790938666c6c427355e710a');
assert.equal(sha(map),linkage.preBindgenMapSha256);
assert.equal(map.length,linkage.preBindgenMapBytes);
assert.equal(linkage.finalWasmSha256,manifest.candidateFiles.find(f=>f.role==='runtime-wasm').sha256);
assert.equal(linkage.releaseReady,false);assert.equal(linkage.distributionApproved,false);
assert.equal(linkage.functionNames.length,284);
const localInstall=pinnedJson(sourceRoot+'local-install-review.json','013f090092487abdf9f924b1371ff8542ab293f2');
const localWorker=pinnedJson(sourceRoot+'local-worker-review.json','68db59aeecee09a65064649b3c5fcbc38999ecc6');
assert.equal(localInstall.releaseReady,false);assert.equal(localInstall.distributionApproved,false);
assert.equal(localInstall.package,'@psg/brotli-wasm');assert.equal(localInstall.version,'2.3.2-review.1');
assert.equal(localInstall.retainedFiles,retained.files.length);
assert.equal(localInstall.unrelatedLockEntriesUnchanged,true);assert.equal(localInstall.oldPackagesAbsent,true);
assert.deepEqual(localInstall.generatedFiles,manifest.candidateFiles);
assert.match(localInstall.lockIntegrity,/^sha512-[A-Za-z0-9+/]{86}==$/);
assert.equal(localWorker.releaseReady,false);
assert.equal(localWorker.result.first.ok,true);assert.equal(localWorker.result.repeat.ok,true);
assert.equal(localWorker.result.missing.ok,false);assert.equal(localWorker.result.invalid.ok,false);
assert(localWorker.wasmResponses.length>0);
for(const response of localWorker.wasmResponses){assert.equal(response.status,200);assert.equal(response.mime,'application/wasm');assert.equal(response.sha256,linkage.finalWasmSha256)}
const localDependencyEvidence={status:'historical-isolated-local-install-review',releaseReady:false,package:localInstall.package,version:localInstall.version,retainedFiles:localInstall.retainedFiles,finalWasmSha256:linkage.finalWasmSha256,functionNameCount:linkage.functionNameCount,limitations:['The current installed package remains separately checked below.','No distribution approval, complete linked SBOM or production deployment claim.']};
const generatedGlue=pinnedJson(sourceRoot+'generated-glue-original.json','809b4125bc292df8359be286f7437c042bba0bf8');
assert.equal(generatedGlue.releaseReady,false);assert.equal(generatedGlue.distributionApproved,false);
assert.equal(generatedGlue.generatorCommit,'22cfd556870fa897d0b2db4c84603c1a9643298c');
assert.equal(generatedGlue.generatedJsSha256,manifest.candidateFiles.find(f=>f.role==='generated-js-glue').sha256);
assert.equal(generatedGlue.staticLinesCompared,26);assert.equal(generatedGlue.matchedStaticLines,26);
assert.equal(generatedGlue.comparisons.length,26);
assert(generatedGlue.comparisons.every(c=>c.emittedLines.length>0));
for(const n of generatedGlue.noticeIdentities)assert.equal(blob(read(n.path)),n.gitBlob);
const delivery=pinnedJson(sourceRoot+'notice-delivery-review.json','d84f738232e5cfb0c4179119b9694df3a544b798');
assert.equal(delivery.releaseReady,false);assert.equal(delivery.distributionApproved,false);
assert.equal(delivery.noticeReferences,19);assert.equal(delivery.uniqueDeliveredDocuments,16);assert.equal(delivery.httpBytesVerified,true);
const additionalReviewEvidence={status:'historical-generated-glue-and-http-delivery-verified',releaseReady:false,staticTemplateLinesMatched:26,noticeReferences:19,uniqueDeliveredDocuments:16,limitations:['Static template subset only, not complete generator attribution.','HTTP evidence is local Vite preview only.']};
const wasmSha256=sha(read(pkg+'pkg/brotli_dec_wasm_bg.wasm'));
if(localReview){
 const archivePath='vendor/psg-brotli-wasm-2.3.2-review.1.tgz';
 const locked=lock['node_modules/'+name];
 assert.equal(locked.resolved,'file:'+archivePath);
 assert.equal(locked.integrity,localInstall.lockIntegrity);
 assert.equal(locked.integrity,'sha512-'+createHash('sha512').update(read(archivePath)).digest('base64'));
 for(const f of retained.files){
  const data=read(pkg+f.path);assert.equal(data.length,f.bytes,f.path);assert.equal(sha(data),f.sha256,f.path);
 }
 assert.equal(wasmSha256,linkage.finalWasmSha256);
}else assert.equal(wasmSha256,'79b29cb1790560f0a0f32b4a31d935e2782875e4a367fde23c81d986b327ec3f');
console.log(JSON.stringify({schemaVersion:1,status:localReview?'exact-local-wasm-review-only':'exact-wasm-candidate-evidence-only',releaseReady:false,oldBrotliAbsent:true,name,version,wasmSha256,documents,declarations,jointReview,parserReview,rustReleaseNotices,controlledPackageReview,retainedPackageEvidence,localDependencyEvidence,additionalReviewEvidence,limitations:['No claim of exact binary-linked Rust or toolchain SBOM, full attribution or legal clearance.','Citation.js notice coverage remains open.']},null,2));
