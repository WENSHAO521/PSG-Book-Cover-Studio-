# Archive and historical artifact audit (stage 3)

Stage 2 run [48394110760](https://github.com/WENSHAO521/PSG-Book-Cover-Studio-/actions/runs/48394110760) completed successfully, including build and dist audit. Its full-history checkout recorded all eight known retired ECI blobs reachable, zero at HEAD. That is historical exposure, not evidence of a license violation or anonymous availability.

## Read-only archive inspection

```sh
python3 scripts/test-audit-icc-archives.py
python3 scripts/audit-icc-archives.py vendor/lcms-wasm-1.0.5-psg.tgz
python3 scripts/audit-icc-archives.py /path/to/authorized-downloaded-artifact.zip
```

The inspector examines explicit ZIP and TAR inputs, nested containers and raw uncompressed ICC headers even if renamed or embedded in a byte stream. It never extracts files to disk, executes archive members or modifies source. Retired, isolated, unknown and malformed profiles are findings. Member reads are limited to 64 MiB, cumulative read budget 512 MiB, 10,000 reads and three archive levels. Oversized/unreadable/unsupported items are not passes. Archive metadata parsing/decompression itself is not a sandbox; run against untrusted artifacts in an isolated process with OS resource/time limits. No PDF stream decoding, JPEG/PNG compressed ICC reconstruction, base64 decoding, encrypted archives, 7z/RAR or remote deployment scan. A clean report applies only to inspected representations.

## Historical Actions artifacts

docs/resource-compliance-artifact-inventory.json contains six-page metadata inventory (506 distinct records; 206 priority build archives, 380 name-based review candidates, overlaps possible). The API expiry flag is not proof of public accessibility. No archived bytes have been inspected yet. Review priority build archives first, respecting account permissions, limits and retention. Never republish restricted profiles or remove historical evidence during audit. An approved remediation plan must distinguish Git references, downloadable artifacts, active/old Cloudflare versions, cache and third-party copies.

This stage does not claim completion of third-party notice distribution, full archive coverage, Cloudflare cleanup or legal review. No changes to production CI or deployment configuration.
