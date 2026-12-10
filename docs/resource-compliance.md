# PSG Resource Compliance 1.0 — first-stage ICC guard

Issue #163; based on main e68c72c581ab0cdd7988188c1b189cfe5ed4cd35.

The standalone ICC resource manifest is independently pinned from #157 evidence and the current Git tree: 14 source assets, nine trial-only distributable assets, five isolated assets and eight retired fingerprints. A manifest change requires explicit provenance and admission review; do not mechanically regenerate it from a changed registry. This is an engineering check, not legal certification.

## Local verification

```sh
python3 scripts/test-audit-icc-resources.py
python3 scripts/audit-icc-resources.py source
npm ci
npm run build
python3 scripts/audit-icc-resources.py dist
```

The command emits JSON; exit 0 means the scoped check passed, 1 means findings, 2 means the audit could not complete. Source audit requires exact registered paths and license document presence; distribution audit accepts hashed filenames but requires exactly one copy of each admitted fingerprint and rejects isolated, retired, unknown or duplicate standalone ICCs. Files with a recognized ICC header are checked regardless of extension; known retired file sizes also trigger hashing. No binary content is output. No network or deletion operations are performed.

## Limitations and next stages

- No embedded ICC, compressed/archive, encoded payload or historical Git reachability analysis in this stage.
- License document presence is not proof of permission; current CC0 records inherit pinned upstream declarations. Review font, image, WASM and dependency rights separately.
- Existing Cloudflare deployments, cache, PR refs, artifacts and external copies remain unverified. Do not claim historical cleanup.
- No automatic production or main CI change; verify on a separate branch before merging and consider production build integration separately.
- Trial status is unchanged; neither physical print proof nor independent PDF/X preflight is implied.
