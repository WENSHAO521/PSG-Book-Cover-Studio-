# @psg/lcms-wasm

PSG Little CMS WASM 1.0.0 — colour-management engine used by 全景印務 for CMYK conversion and PDF/X output.

This is an independent PSG rebuild of **lcms-wasm 1.0.5** by Matt DesLauriers
(https://github.com/mattdesl/lcms-wasm, commit `762214c66e907674c8a5538223c624291f5039dd`), which wraps
**Little CMS** by Marti Maria Saguer (submodule commit `c2a54017d73080f97c5cd34a78ff2fb51564aade`).
Both are MIT licensed; the original `LICENSE.md` and `Little-CMS/LICENSE` are kept unchanged in this package.
PSG claims no copyright in the upstream code.

Build recipe: emsdk `6abe5123c34a7751a2d5b679e856b2591ba04145`, Emscripten 3.1.73, esbuild 0.20.0,
upstream `build.sh` + `npm run minify` (`scripts/psg-packages/rebuild-lcms.sh`), then
`scripts/psg-packages/build-release-packages.py`. Accepted output digests are in `packages/psg-release-manifest.json`.
Acceptance: 4,523,620 CMYK channel values identical to the previous engine; identical outputs on Ubuntu 22.04 and 24.04.
