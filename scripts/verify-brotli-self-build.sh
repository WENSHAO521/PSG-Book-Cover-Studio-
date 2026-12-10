#!/usr/bin/env bash
# Build recipe for @psg/brotli-wasm (Rust 1.94.0 + wasm-bindgen 0.2.114). Never touches node_modules.
set -euo pipefail
repo="$(pwd)"
: "${RUNNER_TEMP:?Use an isolated runner}"
out="$RUNNER_TEMP/psg-wasm-self-build"
test ! -e "$out"
mkdir -p "$out/toolchain" "$out/evidence"
rustup toolchain install 1.94.0 --profile minimal --target wasm32-unknown-unknown
export RUSTUP_TOOLCHAIN=1.94.0
export CARGO_INCREMENTAL=0
export SOURCE_DATE_EPOCH=1773496396
export TZ=UTC
export LC_ALL=C
rustc -vV > "$out/evidence/rustc.txt"
cargo -V > "$out/evidence/cargo.txt"
rustup target list --installed > "$out/evidence/targets.txt"
curl --fail --silent --show-error --location --retry 3 'https://github.com/wasm-bindgen/wasm-bindgen/releases/download/0.2.114/wasm-bindgen-0.2.114-x86_64-unknown-linux-musl.tar.gz' -o "$out/toolchain/bindgen.tar.gz"
echo "ce21be002bdbc22ede2a5cf250cb801d2106956fc3c529c75d9452729db3490c  $out/toolchain/bindgen.tar.gz" | sha256sum -c -
tar --extract --gzip --file "$out/toolchain/bindgen.tar.gz" --directory "$out/toolchain" --strip-components=1
bindgen="$out/toolchain/wasm-bindgen"
"$bindgen" --version | tee "$out/evidence/wasm-bindgen.txt"
grep -Fx 'wasm-bindgen 0.2.114' "$out/evidence/wasm-bindgen.txt"
git init "$out/source"
git -C "$out/source" fetch --depth=1 https://github.com/ustclug-dev/brotli-dec-wasm.git 04947d5b2cbcf0487435d26d6598ea624a6b191b
git -C "$out/source" checkout --detach FETCH_HEAD
test "$(git -C "$out/source" rev-parse HEAD)" = 04947d5b2cbcf0487435d26d6598ea624a6b191b
cmp "$out/source/Cargo.lock" "$repo/docs/third-party-notices/brotli-dec-wasm-2.3.2-Cargo.lock"
cmp "$out/source/Cargo.toml" "$repo/docs/third-party-notices/brotli-dec-wasm-2.3.2-Cargo.toml"
export RUSTFLAGS="--remap-path-prefix=$out/source=/psg/upstream --remap-path-prefix=$HOME/.cargo=/psg/cargo"
cd "$out/source"
cargo fetch --locked --target wasm32-unknown-unknown
for run in a b; do
  export CARGO_TARGET_DIR="$out/target-$run"
  cargo build --frozen --release --target wasm32-unknown-unknown --message-format=json > "$out/evidence/cargo-$run.jsonl"
  mkdir "$out/$run"
  "$bindgen" --target web --out-dir "$out/$run" --out-name brotli_dec_wasm "$CARGO_TARGET_DIR/wasm32-unknown-unknown/release/brotli_dec_wasm.wasm"
  printf '{"type":"module"}\n' > "$out/$run/package.json"
  git diff --exit-code
done
cd "$repo"
node --input-type=module - "$out" <<'JS'
import fs from 'node:fs';
import path from 'node:path';
import {pathToFileURL} from 'node:url';
import {createHash} from 'node:crypto';
import {brotliCompressSync} from 'node:zlib';
import assert from 'node:assert/strict';
const root=process.argv[2], name='brotli_dec_wasm_bg.wasm';
const hash=b=>createHash('sha256').update(b).digest('hex');
// The npm brotli-dec-wasm binary is no longer installed (replaced by @psg/brotli-wasm);
// its historical digest is kept for comparison only.
const official={length:null,sha256:'79b29cb1790560f0a0f32b4a31d935e2782875e4a367fde23c81d986b327ec3f'};
const accepted='b05d9cb2ad059042d3f371597732124a498a8523ffc18d26e8add249d0fe8c93';
const read=r=>fs.readFileSync(path.join(root,r,name));
const a=read('a'),b=read('b');
const expected=Buffer.from(Array.from({length:150000},(_,i)=>(i*13+i%17)&255));
const compressed=brotliCompressSync(expected);
const cases=[];
for(const run of ['a','b']){
 const api=await import(pathToFileURL(path.join(root,run,'brotli_dec_wasm.js')).href);
 await api.default({module_or_path:read(run)});
 const stream=new api.DecompressStream();
 let offset=0; const chunks=[];
 try {
  for(let i=0;i<100;i++){
   const result=stream.decompress(compressed.subarray(offset),65536);
   try{
    offset+=result.input_offset;
    chunks.push(Buffer.from(result.buf));
    if(result.code===api.BrotliStreamResultCode.ResultSuccess)break;
    assert.equal(result.code,api.BrotliStreamResultCode.NeedsMoreOutput);
   }finally{result.free()}
  }
 }finally{stream.free()}
 assert.equal(offset,compressed.length);
 assert(Buffer.concat(chunks).equals(expected));
 cases.push({run,bytes:read(run).length,sha256:hash(read(run)),streamDecode:true,jsSha256:hash(fs.readFileSync(path.join(root,run,'brotli_dec_wasm.js')))});
}
const units=[];
for(const line of fs.readFileSync(path.join(root,'evidence/cargo-a.jsonl'),'utf8').split('\n')){
 if(!line)continue;
 const j=JSON.parse(line);
 if(j.reason==='compiler-artifact')units.push({packageId:j.package_id,target:j.target.name,kinds:j.target.kind,features:j.features,hasWasmTargetOutput:j.filenames.some(f=>f.includes('/wasm32-unknown-unknown/'))});
}
const report={schemaVersion:1,status:'isolated-source-build-comparison',releaseReady:false,sourceCommit:'04947d5b2cbcf0487435d26d6598ea624a6b191b',rust:'1.94.0',bindgen:'0.2.114',bindgenArchiveSha256:'ce21be002bdbc22ede2a5cf250cb801d2106956fc3c529c75d9452729db3490c',optimization:'Cargo upstream release profile; no wasm-opt; no wasm-pack',official:{sha256:official.sha256},acceptedSha256:accepted,matchesAccepted:hash(a)===accepted,cases,sameRunnerRepeatWasm:a.equals(b),sameRunnerRepeatGlue:cases[0].jsSha256===cases[1].jsSha256,matchesOfficial:hash(a)===official.sha256,compilerArtifacts:units,limitations:['Same runner repeatability only, not independent environment reproducibility.','Cargo compiler artifacts do not prove final linked contents after LTO.','Node stream test only; no browser or distribution clearance.','No toolchain attribution completion or change to installed npm binary.']};
fs.writeFileSync(path.join(root,'evidence/report.json'),JSON.stringify(report,null,2)+'\n');
console.log(JSON.stringify(report,null,2));
JS
# Keep toolchain version and existing license files as evidence; do not upload binaries.
sysroot="$(rustc --print sysroot)"
find "$sysroot" -maxdepth 5 -type f \( -iname 'LICENSE*' -o -iname 'COPYRIGHT*' -o -iname 'NOTICE*' \) -print | sort > "$out/evidence/rust-notice-paths.txt"
