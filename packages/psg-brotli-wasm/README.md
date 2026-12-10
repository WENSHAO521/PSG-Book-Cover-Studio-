# @psg/brotli-wasm

PSG Brotli WASM 1.0.0 — Brotli stream decoder (WebAssembly) used by 全景印務 to read WOFF2 fonts.

This is an independent PSG build of the upstream Rust crate **brotli-dec-wasm 2.3.2**
(https://github.com/ustclug-dev/brotli-dec-wasm, commit `04947d5b2cbcf0487435d26d6598ea624a6b191b`).
The code is not authored by PSG. It stays under its upstream terms (MIT OR Apache-2.0) and the
notices of every Rust crate, the Brotli dictionary and the toolchain listed in `THIRD-PARTY-NOTICES.md`.
PSG claims no copyright in the upstream code.

Build recipe: Rust 1.94.0, target `wasm32-unknown-unknown`, wasm-bindgen 0.2.114 (`--target web`),
`scripts/verify-brotli-self-build.sh`, then `scripts/assemble-brotli-review-package.py` (notice collection)
and `scripts/psg-packages/build-release-packages.py`. Accepted output digests are in
`packages/psg-release-manifest.json`.
