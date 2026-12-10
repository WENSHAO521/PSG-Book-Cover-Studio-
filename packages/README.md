# PSG product components

| Package | Version | Licence | Replaces |
| --- | --- | --- | --- |
| `@psg/date-parser` | 1.0.0 | AGPL-3.0-only, © 2026 Panorama Scholarly Group Limited | `@citation-js/date` 0.5.1 |
| `@psg/name-parser` | 1.0.0 | AGPL-3.0-only, © 2026 Panorama Scholarly Group Limited | `@citation-js/name` 0.4.2 |
| `@psg/brotli-wasm` | 1.0.0 | upstream MIT OR Apache-2.0 + crate notices (not PSG-owned code) | `brotli-dec-wasm` 2.3.2 (npm binary) |
| `@psg/lcms-wasm` | 1.0.0 | upstream MIT (lcms-wasm, Little CMS) (not PSG-owned code) | `lcms-wasm` 1.0.5 (npm binary) |

The installed archives live in `vendor/psg-*-1.0.0.tgz` and are referenced from `package.json` as `file:` dependencies,
so `npm ci` needs no registry access for them. `vendor/psg-packages.json` records each archive's SHA-256 and npm integrity.

## Rebuilding

```sh
# 1. parsers (TypeScript 5.7.3)
npx -y -p typescript@5.7.3 tsc --target ES2022 --module commonjs --strict --skipLibCheck --outDir /tmp/psg-parsers \
  packages/psg-date-parser/src/psgDateAdapter.ts packages/psg-name-parser/src/psgNameAdapter.ts
# 2. Brotli (Rust 1.94.0 + wasm-bindgen 0.2.114)
RUNNER_TEMP=/tmp/psg-rt bash scripts/verify-brotli-self-build.sh
RUSTUP_TOOLCHAIN=1.94.0 python3 scripts/assemble-brotli-review-package.py /tmp/psg-rt/psg-wasm-self-build/a /tmp/psg-brotli \
  "$(find ~/.cargo/registry/src -path '*/brotli-decompressor-5.0.0/src/dictionary/mod.rs' -print -quit)"
# 3. Little CMS (Emscripten 3.1.73)
bash scripts/psg-packages/rebuild-lcms.sh /tmp/psg-lcms
# 4. pack (checks every digest in psg-release-manifest.json; byte-reproducible archives)
python3 scripts/psg-packages/build-release-packages.py /tmp/psg-parsers /tmp/psg-brotli /tmp/psg-lcms/upstream-lcms
npm install --ignore-scripts && npm ci
```

Only if the code, toolchain or a dependency changes do the outputs differ; then repeat the acceptance listed for that
component in `psg-release-manifest.json` before changing its digests.
