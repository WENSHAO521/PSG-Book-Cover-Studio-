# Licensing decisions — 全景印務 PSG Book Cover Studio

Copyright © 2026 Panorama Scholarly Group Limited.

This file records PSG's licensing decisions for the formal release (2.0.0). The review drafts it replaces
(`psg-component-release-decision-draft.md`, `citeproc-license-decision-draft.md`,
`config/psg-release-decision-review.json`) are kept as history.

| # | Subject | Decision | Approved by / date |
|---|---|---|---|
| 1 | Rights holder | Panorama Scholarly Group Limited owns PSG's own original software, website design and brand resources. 全景印務 is a PSG product, not a separate legal entity. | Owner declaration 2026-12-10 |
| 2 | Application licence | Remains AGPL-3.0-only with the NOTICE section 7 terms. Rights already granted under earlier versions are not revoked. | Unchanged (since 2026-12-01) |
| 3 | `@psg/date-parser` 1.0.0 | AGPL-3.0-only | Approved by PSG owner, 2026-12-10 |
| 4 | `@psg/name-parser` 1.0.0 | AGPL-3.0-only | Approved by PSG owner, 2026-12-10 |
| 5 | citeproc 2.4.63 | Use under the "GNU AGPL version 3 or later" option of its original dual grant (the alternative is CPAL 1.0 or later). The original LICENSE, header and npm metadata are kept unchanged. Source is delivered with each build (`/legal/source/third-party/`). | Approved by PSG owner, 2026-12-10 |
| 6 | `@psg/brotli-wasm` 1.0.0 | PSG build of brotli-dec-wasm 2.3.2. Distributed under its upstream terms (MIT OR Apache-2.0) with every crate, dictionary and toolchain notice collected for the build. PSG claims no copyright in the upstream code. | Approved by PSG owner, 2026-12-10 |
| 7 | `@psg/lcms-wasm` 1.0.0 | PSG rebuild of lcms-wasm 1.0.5 and Little CMS, both MIT, with the original licences unchanged. PSG claims no copyright in the upstream code. | Follows upstream MIT |
| 8 | Third-party fonts, ICC, CSL, images | Keep their own licences: OFL 1.1, IPA, CC0, CC BY-SA 3.0 and others as listed per build in `/legal/`. | — |
| 9 | Corresponding source | Every deployment serves the complete source archive of its exact Git commit at `/legal/source/`. This includes component sources, build recipes and `vendor/` archives, and it needs no login and costs nothing. A private GitHub repository does not change this. | Approved by PSG owner, 2026-12-10 |
| 10 | PSG Open Color Profiles 2.0 | All bundled CMYK profiles are PSG's own builds (ArgyllCMS, `scripts/icc-build/`), released under CC0 1.0. Measured input is limited to Fogra characterisation data (terms allow unmodified redistribution with attribution); North American and Japanese conditions are PSG conditions aligned to published aim values. ISO 15339-2 data files, Japan Color data and JCS2011 data are not used or redistributed. Names are PSG's own; no standards-body name is used as a product name. Earlier Amethyst profiles and their evidence were removed on the owner's direction (「原先的可以清理了，不保留舊的文件」); a browser that had picked one is asked to choose again, never silently switched. | Owner direction in the project thread, 2026-12-10 (「全都用我們自己的」「全球主流參考，然後設計我們自己的」) |

All decisions above were confirmed by the owner in the project thread on 2026-12-10 before the 2.0.0 release.
