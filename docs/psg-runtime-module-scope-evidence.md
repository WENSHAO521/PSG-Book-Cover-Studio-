# Runtime module attribution evidence — 2026-12-10

Review-only. No license election, migration, public delivery approval or deployment.

## Accepted baseline

[48461154652](https://github.com/WENSHAO521/PSG-Book-Cover-Studio-/actions/runs/48461154652), revision 447826f39a45638adce4271dd8dcadd626d7914a, lock SHA-256 21b59489f023a120c83b7609d7d240576aaba0562cb4c6f8dca1806c439e991c.

Artifact 16361313675 ZIP SHA-256 9f8cbe9cd39fc42156b9ab16f047860bb65cd8e7012ac7404fcb4780cf9ea997, verified locally.

| Original artifact member | Bytes | SHA-256 |
| --- | ---: | --- |
| runtime-modules.jsonl | 936065 | e11e5194d7748d09529037c6b996a9f033ff817bddb9e3d0974c3e2062448df7 |
| runtime-module-review.json | 940558 | af191868f90cae73cd97609cf27099c07e51cf53f12b79701e295d1c2ebcef6d |
| runtime-notice-catalog.json | 95107 | 4919efd71e35b48e548538cdc8df357f6a44dc61f1139599ad568dd1a7e5d989 |
| runtime-delivery-inventory.json | 2371525 | 9c9fb1a3e5b9770f76e9d034db40ee50262f2d3fc458678fe2bbcb7d7b7b6c07 |

One application and four browser Worker events; 196 chunk records and 188 distinct exact delivered JS paths; 111 locked package slots with positive renderedLength and catalog rows, including 75 OFL packages. Two of these slots have **no notice digest**: node_modules/@citation-js/date and node_modules/@citation-js/name. The original build used the baseline lock, not the joint replacement candidates.

## Sole unresolved module origin

assets/__vite-browser-external-BIHI7g3E.js, 33 bytes, SHA-256 82507b0bb9ac4affaeb17c40968d830cbd6d14a2ffa04d8994faf1a78e58e1b5. One module ID __vite-browser-external, originalLength 17, renderedLength 33, default export; dynamic entry, no imports or dynamic imports. Referenced by assets/lcms-Bdwa7DgT.js.

[Vite v6.4.6 resolver source](https://github.com/vitejs/vite/blob/v6.4.6/packages/vite/src/node/plugins/resolve.ts), Git blob c618e3331faa045d7b75412e4108e757f691b1d5, declares browserExternalId at line 62 and returns an empty default-export module for production at lines 477–479. This establishes a strong upstream source lead, not exact installed generator or minifier provenance. Preserve the original finding until the pinned package source and actual license are verified; do not remove it by broad virtual-module classification. Vite is a dev dependency, but generated runtime code requires separate review.

## Remaining delivery boundaries

Cloudflare Worker source entry worker/fontsource.mjs is a separate scope (2864 bytes, SHA-256 4ae202f3d6b2ae120bc4d87e89abcdbf7fbac822a7ae682149fd58b2b2203f6d). Browser module capture is not a Cloudflare bundle proof. The npm deployment hold does not prevent direct Wrangler or external deployment. No live Cloudflare action authorized.

Virtual module contents, generated code, WASM internals, font and copied asset rights, remote fonts and document embeddings, IPA first-release original replacement and corresponding source remain separate obligations. Raw reports are in the retained Actions artifact (time-limited); this document preserves their fingerprints and key findings, not the full raw bytes. A final release needs a fresh review against its actual lock and outputs.


## Follow-up evidence accepted — 2026-12-10

The original unresolved finding remains intact in the historical report. Its specific origin now has reproducible evidence: [48462184849](https://github.com/WENSHAO521/PSG-Book-Cover-Studio-/actions/runs/48462184849) reproduced the exact 33-byte stub and its historical SHA-256 using Vite 6.4.6. The installed generator and original combined LICENSE.md (115624 bytes) were fingerprinted. Original report archived at [vite-generated-stub-original-48462184849.json](third-party-notices/vite-generated-stub-original-48462184849.json), Git blob 4255a2819eea4fd310a73c68ffa223a26914d29a, SHA-256 da6e03b8bbdec302c39d1c8ce5d3e81c6ff4d051d86f1489db8710d2d1eea171. The exact stub origin question is resolved within the tested baseline; this does not clear all generated code or decide the scope of Vite's bundled license material.

[48462284922](https://github.com/WENSHAO521/PSG-Book-Cover-Studio-/actions/runs/48462284922) accepted Wrangler 4.172.1 dry-run: one Worker JS bundle of 3168 bytes, SHA-256 a7f632cc3ce7308ba23d3c6d823ed56302a299c03a756f7a9392eb6b24d0b8c3; one source-map record with exact 2864-byte project entry content; no unmatched source-map entries. Original report archived at [wrangler-worker-scope-original-48462284922.json](third-party-notices/wrangler-worker-scope-original-48462284922.json), Git blob f505fb8999ef9b0bb748495c3dd7ddf839805028, SHA-256 083e2beaae71c1c575e7a6882122b7d1c8095772d397274654ba3fe489cb5ef7. The Worker scope uses the same lock SHA-256 but placeholder static assets. It is not a live deployment or comprehensive generated-code attribution.

## Consolidated delivery boundary

The original instrumented browser build at 447826f contains 8175 files and 303488755 bytes, including 188 JS, 16 CSS, 15 HTML, 7847 fonts, 9 ICC, 2 WASM, 42 JPG, 51 PNG, 1 SVG, 1 JSON, 1 webmanifest and 2 TXT files. The browser and Worker evidence is baseline-specific, not the joint-candidate release.

| Scope | Accepted evidence | Outstanding release issue |
| --- | --- | --- |
| Browser JS | 188/188 distinct exact output paths; 111 mapped package slots; one generated stub reproduced | 2 actual missing notice digests; full generated/virtual/embedded content review |
| Browser Worker | Four Vite capture events | Verify final migrated runtime outputs |
| Cloudflare Worker | Local dry-run, one matching map source, zero unmatched map records | Actual final asset binding/configuration and deployment review |
| Static fonts | Historical 7847/7847 exact source matches, 75 OFL packages; KaTeX font-specific candidate notice | IPA first-release Original Program, applicable attribution, recipient access, remote and document embedding scope |
| WASM | Baseline Brotli 208439 bytes SHA-256 79b29cb1790560f0a0f32b4a31d935e2782875e4a367fde23c81d986b327ec3f; Little CMS 315910 bytes SHA-256 dbcbee3fb3a49459a60bb6b29d6ab25fe7c219b0cc0c2b9579c0cc78f7390ddd | Self-built Brotli candidate differs from baseline; final source/toolchain and notice scope |
| Other assets | Built file inventory | Applicable ICC/image/data and transformed CSS rights and attribution |
| Legal/source delivery | Root legal center and candidate notice collection | Authorized elections, selected notices, corresponding source availability and exact release revision |

Do not combine historical and candidate evidence into a claim of a single final distribution. The two first-party parser elections and rights authority remain unresolved; the candidate packages are not approved for production. No public source offer or actual third-party notice delivery is certified. ReleaseReady=false; distributionApproved=false. The npm hold is not a substitute for actual Cloudflare controls. Keep PR 167 draft and do not merge or deploy.

