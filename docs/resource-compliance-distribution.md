# Distribution review (stage 7)

Stage 6 verification run 48396223553, job 148633234957, passed the 36 dedicated tests, actual notice collection, exact-version npm identity check, build and distribution ICC audit. Registry gitHead values were retrieved for all five notice gaps. Exact upstream source evidence for isarray 1.0.0 and qrcode-generator 2.0.4 is preserved in docs/third-party-notices with original Git blob IDs. The two Citation.js exact-commit LICENSE and LICENSE.md paths returned 404; README files contained no full license. Brotli's upstream fetch failed; installed source header candidates still require review. Do not treat these observations as absence of license or a legal conclusion. The two located notices still require integration and distribution review; the automatic root-notice collector still reports five gaps.

After npm ci and npm run build:

```sh
python3 scripts/review-distribution.py
python3 scripts/review-distribution.py --require-release-ready
```

The first command runs existing scoped source, dist, inventory, historical and vendor checks plus fresh local notice collection. It verifies the collection's lockfile binding and each notice document's digest. Its JSON separates technical execution from distribution readiness. It does not rebuild dist, and must be run against the intended freshly built revision. The second command intentionally refuses release while the remaining manual obligations are not reviewed. It is not connected to the existing production deploy command.

No new runtime dependency, application UI, publication of notice bundle, history rewrite, artifact deletion or Cloudflare change is made. Actual release notice delivery, final legal review, archive contents, old deployments, runtime SBOM and source-offer obligations remain open. The next stage should finish a bounded remediation decision, rather than add indefinite review-only modules.
