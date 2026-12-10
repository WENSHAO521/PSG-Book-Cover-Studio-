# Resource compliance: all-refs history scan and build gate (2026-12-10)

Refs #163. Engineering record, not legal advice.

## 1. All-refs history scan

A fresh `git clone --mirror` (all branches, tags and every `refs/pull/*`) was scanned with
`scripts/audit-legacy-icc-history.py --root <mirror>`. Summary in
`src/icc/evidence/retired-eci-refs-2026-12-10.json`.

- 410 refs, full (non-shallow) history.
- All 8 retired ECI ICC blobs are still reachable. None is in the current `main` tree.
- They entered in 718c4b4 (2026-11-27) and left the tree in #157. 390 of 410 refs contain them,
  including `main`, 169 of 179 pull-request refs and all `verify/*` evidence branches.
- **The repository is now public** (GitHub API, 2026-12-10). Five of the retired files carry an
  embedded ECI notice saying the profile "may not be distributed, sold or altered without written
  permission of ECI". A public history that serves these blobs is distribution.

Removing them from Git needs a decision by the owner, because every option is outward-facing or
destructive:

1. Make the repository private again. This is immediate and reversible, and it stops public
   access to the history. Copies that already exist (forks, clones) are not recalled.
2. Rewrite history (for example `git filter-repo --strip-blobs-with-ids`) on every branch, then
   force-push. GitHub keeps `refs/pull/*` and cached views, so GitHub Support must also be asked
   to purge them. Every open branch and PR has to be rebuilt.
3. Ask ECI for written permission to keep the historical copies.

None of these was done here.

## 2. Inventory brought up to date

`config/resource-license-inventory.json` had drifted since e68c72c and no check enforced it. It
now records:

- Five Met images added in #168, plus their thumbnails: 40004, 40063, 40433, 55417 and 749407.
  Each was re-checked against the Met Collection API on 2026-12-10 (`isPublicDomain: true`, and
  the accession number matches `provenance.json`). The preview SHA-256 matches `provenance.json`.
- The four 2.0.0 vendor archives (`vendor/psg-*.tgz`), with the license field from each
  archive's own `package.json`. The retired `vendor/lcms-wasm-1.0.5-psg.tgz` row is removed.
- Lockfile package metadata as of 2.0.0. The only differences are the four @psg replacements:
  brotli-dec-wasm and lcms-wasm became @psg/*, and @citation-js/date and @citation-js/name became
  1.0.0, AGPL-3.0-only.

## 3. Fail-closed gate

`npm run audit:resources` runs after `npm run build`. It fails when any of these is true:

- a tracked image, font, WASM, archive or CSL file is unregistered, missing or changed;
- the lockfile package metadata drifts from the inventory;
- the source ICC set differs from `src/icc/resource-manifest.json`;
- the built `dist/` holds any retired, isolated, unknown or duplicate ICC, including renamed copies
  found by their ICC header.

The gate is in `ci.yml` (studio job) and in the README's list of local checks. It is not part of
`npm run build`, so a Cloudflare deploy does not depend on Python.

## Still open (needs the owner or outside parties)

- Cloudflare: listing old deployments and versions, old asset URLs and cache. The site is behind
  Cloudflare Access and this session has no Cloudflare credentials.
- Actions artifacts: on 2026-12-10 there were 615 unexpired artifacts. 202 of them are
  `PSG-Book-Cover-Studio-build` artifacts created before #157 was merged (2026-12-09 19:08 UTC).
  Two of those were sampled in #164 and held the eight retired ICC files. The last of them expires
  on 2027-02-25.
  **Done 2026-12-10 (owner decision):** all 202 were deleted through the Actions API (202 of 202
  succeeded). No `PSG-Book-Cover-Studio-build` artifact from before #157 remains. The
  repository stays public, and the history in section 1 is unchanged.
- Legal review of the per-asset rights listed as `review-required` or `conditional-review`.
