# Changelog

全景印務 PSG Book Cover Studio. Copyright © 2026 Panorama Scholarly Group Limited.
Versions follow [Semantic Versioning](https://semver.org/). Dates are UTC.

## Unreleased

### Fixed
- Reflowable EPUB images: SVG and WebP figures and chapter-opening images are now packaged as high-resolution PNG on a white background (SVG at least 1600 px wide, long edge at most 3200 px). Several reading systems, including web-based readers, showed SVG in `<img>` as a broken image because they serve archive entries without the `image/svg+xml` type; WebP is not a core media type before EPUB 3.3. PNG and JPEG images are packaged as before. A figure that cannot be converted now stops the export with its file name instead of producing a broken image.

### Removed
- Fixed-layout EPUB (固定版式 EPUB): the 預覽固定版式 and 下載固定版式 EPUB buttons, the page-by-page preview, the packager and its audit, math, CSS and rights modules (`src/interior/epubFixed*.ts`), and the fixed-page font role in the EPUB font collector. The reflowable EPUB, the electronic PDF, print and CMYK output are unchanged. Projects never stored a fixed-layout setting, so saved projects open as before. Use the electronic PDF where the printed page layout must be kept.

## 2.0.0 — 2026-12-10

First formal release under Panorama Scholarly Group Limited.

### Components and dependencies
- Four PSG components replace external binaries and unlicensed parser packages. Each one is installed from `vendor/psg-*-1.0.0.tgz` and rebuilt from pinned sources (`packages/`, `scripts/psg-packages/`):
  - `@psg/date-parser` 1.0.0 and `@psg/name-parser` 1.0.0 (AGPL-3.0-only) take the `@citation-js/date` / `@citation-js/name` slots through npm `overrides`; citation output is unchanged.
  - `@psg/brotli-wasm` 1.0.0, a PSG build of brotli-dec-wasm 2.3.2 (Rust 1.94.0, wasm-bindgen 0.2.114), replaces the npm `brotli-dec-wasm` binary for WOFF2 import. The upstream licences and crate notices are kept.
  - `@psg/lcms-wasm` 1.0.0, a PSG rebuild of lcms-wasm 1.0.5 / Little CMS (Emscripten 3.1.73), replaces `vendor/lcms-wasm-1.0.5-psg.tgz`. All 4,523,620 compared CMYK channel values match the previous engine.
- Rebuilt outputs match the accepted digests byte for byte. The packer refuses any other bytes (`packages/psg-release-manifest.json`).
- 昭源黑體／昭源宋體 now come from the authors' official web font packages (`chiron-*-webfont-truetype`) instead of the Fontsource repackage.

### Legal and licensing
- Copyright holder is **Panorama Scholarly Group Limited** for PSG's own original work. Third-party code and assets keep their own rights. The historical 全景印務 attribution and the NOTICE section 7 terms stay unchanged.
- New Legal Center at `/legal/`, generated from each production build. It lists every bundled npm component with its original licence files, fonts, ICC profiles, CSL styles, Met CC0 artwork, the PSG components and their upstream sources. It also serves the complete corresponding source archive for the deployed commit, plus source for the copyleft third-party components.
- citeproc 2.4.63 is used under its AGPL v3 option (`docs/licensing-decisions.md`).
- App header and library footer link to the Legal Center.

### Product features in this release
- G 文學書衣 6 cover masters (161–166) and the 宋韻圖文 interior template `psg-cn-songya` (PR #168).
- PSG Print Engine: bounded font embedding and physical-output regression (PR #166).
- PSG Open Color Profiles 1.1: isolated generation and integrated proof (PR #165).
- Resource compliance 1.0: provenance inventories, ICC/PDF/archive audits and notice collection (PR #164, #167).
- Retired the unused concept thumbnails `public/masters/concept/m01–m48.png`.

### Removed
- The temporary `npm run deploy` release hold and its verifier. Deployment is gated by review and merge to `main`.
- Review-only GitHub workflows (`verify-psg-lcms-*`) and review-only scripts and configs bound to the replaced dependencies. Acceptance evidence stays under `docs/`.
- Dependencies `brotli-dec-wasm`, `lcms-wasm` (local repack) and `@fontsource-variable/chiron-*`.

### Known issues (non-blocking, next release)
- `e2e/editorial-masters.spec.ts`: the 美式智庫 (`psg-us-chicago`) comparison sheet reports its completeness marker outside the last body page. This also fails on `main` before 2.0.0 (e68c72c). The template itself renders and paginates normally.

## 1.1.0 and earlier

Development releases before the PSG formal release. See Git history and merged pull requests #1–#160.
