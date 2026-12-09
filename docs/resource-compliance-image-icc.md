# Image ICC inspection and notice review gaps (stage 5)

Independent stage 4 run 48395127424, job 148629324700, succeeded, including all 24 dedicated tests, source inventory, historical audit, actual vendor TAR inspection, npm install, build and distribution audit. Notice collection returned 132 production-or-optional package records, 136 document records (not necessarily unique bytes), and five no-root-notice-document findings: @citation-js/date, @citation-js/name, brotli, isarray, qrcode-generator. This run used review mode, not --strict. Do not interpret missing root notices as absent rights or a legal finding. Before publishing the collected notices, inspect exact installed versions, nested files, upstream source revisions and the applicable license choice. No notice is fabricated or silently substituted.

## Image ICC extraction

```sh
python3 scripts/test-icc-image-extract.py
python3 scripts/audit-icc-archives.py /path/to/authorized/image.png /path/to/authorized/image.jpg
```

The archive inspector recognizes PNG iCCP by signature, validates chunk bounds and ICC CRC and uses bounded zlib decompression. JPEG APP2 extraction assembles numbered ICC segments before the first image scan, rejects duplicates/incomplete sequences and applies an output size cap. Extracted profiles are matched by SHA-256 to the current trial, isolated and retired inventory; unregistered profiles are flagged for review, not assumed infringing. Malformed profile headers or extraction failures are findings. Image pixel data, PDF stream filters, JPEG markers after the first SOS, WebP, TIFF, Base64, and remote assets are outside this scope. No generated or downloaded ICC bytes are committed. No deployment or main workflow changes.

Seven additional synthetic image tests are included; independent verification pending.
