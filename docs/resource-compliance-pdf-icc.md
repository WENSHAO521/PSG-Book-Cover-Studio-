# PDF ICC and exact-version notice evidence (stage 6)

Stage 5 run 48395704183 passed all 31 dedicated synthetic tests and the notice collection step. Check the complete run conclusion separately before treating build verification as passed.

The five known notice gaps are locked to @citation-js/date 0.5.1, @citation-js/name 0.4.2, brotli 2.2.0, isarray 1.0.0 and qrcode-generator 2.0.4. All five lockfile declarations are MIT. scripts/inspect-notice-gaps.py verifies exact npm registry version and integrity against the lockfile and records upstream repository, gitHead when present, installed candidate notices/README files and source header locations. This is evidence, not an automated license grant. Missing or unverified upstream source is not replaced with generic MIT text.

The independent PDF scanner uses pikepdf/QPDF, not regex or changes to browser export code:

```sh
python3 scripts/test-audit-pdf-icc.py
python3 scripts/audit-pdf-icc.py /path/to/authorized/proof.pdf
```

It examines DestOutputProfile and ICCBased references, decodes ICC streams, checks length/signature and classifies SHA-256 fingerprints. Shared indirect streams are deduplicated. Input, object count/depth, decoded profile and total output budgets are checked; the CLI additionally applies Linux address-space and CPU limits. Run untrusted PDFs in an isolated process with a timeout. Unknown RGB or other ICC profiles are findings for review, not a legal conclusion. This scanner does not assess attachments, external profiles, old incremental revisions, arbitrary compressed image data or PDF/X compliance. It is separate from the archive inspector; recursive PDF scanning in historical archives is not yet integrated. No PDF bytes, ICC payloads or private manuscripts are committed.

Install pikepdf only in the independent verification environment; no application runtime dependency or production CI/Cloudflare change. Five synthetic PDF tests are included. Actual PDF and notice-gap verification are pending.
