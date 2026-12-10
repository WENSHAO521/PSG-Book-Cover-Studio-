# Resource inventory and historical audit

Stage 2 of #163. The prior independent run 48393341433 passed all stage 1 tests, the source ICC scan and the production-build ICC scan against application commit 0304a0e051aad640f0bfe87a10b8a3a8bf28233d.

## Scope

config/resource-license-inventory.json records 248 selected tracked non-ICC files and 541 npm lockfile package entries at main e68c72c581ab0cdd7988188c1b189cfe5ed4cd35. Asset categories: 52 brush-font files, 76 Chuanming subsets, 42 Met image/thumbnail files, 53 publication images/icons, seven documentation images, 17 CSL files and one vendor archive. SHA-1 Git blob identity is pinned for every selected path, and existing SHA-256 provenance is retained for original Met previews and the vendor archive. Package license declarations are metadata, not legal clearance. Unknown publication art rights, derivative font obligations, thumbnail identity, installed package notices, generated CNS data and the actual deployed distribution require further review.

Run from a full local Git clone:

```sh
python3 scripts/audit-resource-inventory.py
python3 scripts/test-audit-legacy-icc-history.py
python3 scripts/audit-legacy-icc-history.py
```

The inventory check rejects changed, missing or newly tracked selected assets and lockfile metadata drift. A passing check does not certify rights. The historical audit uses Git object identity, not filenames, and separately reports current HEAD and reachable history. It is read-only and may report expected legacy hits; optionally use --require-clean for a scoped cleanup gate (shallow history also fails). Fetching remote refs, reviewing PR refs and external deployments are separate operations. Never infer deletion of historical files from a clean HEAD.

No Cloudflare action, history rewrite, artifact deletion, main workflow change or resource admission is performed.
