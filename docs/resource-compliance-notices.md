# Third-party notice collection (stage 4)

Stage 3 verification #48394703557 failed one TAR fixture (ReadError). The ZIP format probe can move the stream cursor; commit 374aa3e rewinds it before TAR processing. All prior assertions remain in place; revalidation required.

After npm ci, run:

```sh
python3 scripts/test-collect-resource-notices.py
python3 scripts/collect-resource-notices.py --output /path/outside/checkout/new-review-directory
```

The collector reads non-dev entries in package-lock.json, including optional dependencies. It compares installed version and declared license, collects root LICENSE/COPYING/COPYRIGHT/NOTICE/OFL files and selected local provenance notices, deduplicates identical bytes by SHA-256, and writes a review-only index. It neither edits the checkout nor publishes the collected files. Missing notices are findings; --strict returns failure for collection gaps. Missing optional platform packages are distinguished from missing required packages.

The baseline contains 132 production-or-optional lockfile entries, including 75 OFL-1.1 entries. Review citeproc's CPAL-1.0 OR AGPL-1.0 choice, JSZip's MIT OR GPL alternative, opencc-js's MIT AND Apache-2.0 and pako's MIT AND Zlib obligations explicitly. Do not automatically choose a license, equate a lockfile list with a runtime SBOM, or claim full compliance from root notice files. Nested licenses, distribution attribution, image rights, IPA derivative obligations and generated data still need review.

The review bundle remains outside dist and is not a release artifact. No main CI or Cloudflare change.
