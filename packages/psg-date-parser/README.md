# @psg/date-parser

PSG Date Parser 1.0.0 — product component of 全景印務 (PSG Book Cover Studio).

- Installed into the `@citation-js/date` dependency slot through npm `overrides`, so Citation.js plugins use it without code changes.
- Build: `npx -y typescript@5.7.3 tsc --target ES2022 --module commonjs --strict --skipLibCheck --outDir dist src/psgDateAdapter.ts`, then `python3 scripts/psg-packages/build-release-packages.py` from the repository root. The packer checks every source and output digest in `packages/psg-release-manifest.json`.
- License: AGPL-3.0-only. Copyright © 2026 Panorama Scholarly Group Limited.
