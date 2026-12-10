# PSG Brotli WASM — production integration exit criteria

Status: review only. Release approval: false. This document is not a legal determination or permission to distribute.

## Verified local installation

Actions [48434935221](https://github.com/WENSHAO521/PSG-Book-Cover-Studio-/actions/runs/48434935221) passed the isolated local tarball trial (commit `a5ab308b966ba7a875ddf56c06991de082dac974`). The archived install and Worker reports match the downloaded original blobs `013f090092487abdf9f924b1371ff8542ab293f2` and `68db59aeecee09a65064649b3c5fcbc38999ecc6`. The trial used private `@psg/brotli-wasm@2.3.2-review.1`, not a published package. This is historical test evidence, not the present installed dependency identity.

## Blocking exit criteria

| Gate | Required evidence | Current status |
| --- | --- | --- |
| Attribution | Review applicable MIT/Apache alternatives, BSD notices, historical Google dictionary attribution, Unicode cumulative terms, generated templates, Rust runtime and applicable exceptions. Retain original text conservatively. | Open |
| Production package | Approve actual package identity/version, exact four runtime bytes, tarball SHA-512, all included notice files, source references and provenance. Do not reuse the review-only metadata as a license determination. | Open |
| Runtime identity migration | Update both imports in `src/core/fontParse.ts`, package.json, package-lock.json and local tarball together. Verify unrelated lock entries unchanged and old packages absent. | Isolated trial passed; production migration open |
| Resource inventory | Replace the existing `node_modules/brotli-dec-wasm` entry in `config/resource-license-inventory.json` with exact local package identity, version, archive integrity and evidence. Retain historical source records separately. | Open |
| Notice collector | Extend `scripts/collect-resource-notices.py` to verify nested retained notice files by manifest hash; current root-only collection does not establish nested notice coverage. | Open |
| Exact verifier | Check installed local tarball identity, four runtime hashes and final notice manifest. Current verifier still checks official npm candidate identity as well as archived self-build evidence. | Open |
| Browser distribution | Inspect actual Vite dist and Cloudflare serving path. Verify applicable notices are included or accessible with the distributed product, not merely in node_modules or a repository. Do not expose internal linkage-map paths unnecessarily. | Open |
| Final inventory | Distinguish actual delivered files, confirmed embedded dictionary, observed names, source candidates and build-only tools. Keep incomplete SBOM scope explicit unless completeness is substantiated. | Open |
| Project-wide approval | Resolve existing Citation.js notice scope, ICC, other resources and distribution blockers in `scripts/review-distribution.py`. Record authorized approval for exact release revision. | Open |
| Final acceptance | Clean install, build, tests, Chromium and production Worker on exact intended revision, with final notice verification; no deployment while blocked. | Open |

## Execution boundary

`npm run deploy` in this PR now begins with a temporary unconditional release hold (`scripts/require-production-release.mjs`), before build or Wrangler. The hold is not a release approval mechanism, cannot be overridden via environment flags, and must be replaced through a separately reviewed policy change. Direct Wrangler invocations, Cloudflare dashboard or external automatic deployments are not covered; their actual commands and permissions must be checked separately. The review script's false releaseReady value is not by itself an enforcement mechanism. Before any actual production dependency migration is merged, ensure the actual Cloudflare deployment entry point enforces an approved release decision, not merely a passing technical review. No changes to main CI or Cloudflare deployment configuration are authorized by this document. No merge, publication or deployment is implied by the isolated test.
