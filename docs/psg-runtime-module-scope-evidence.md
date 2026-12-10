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
