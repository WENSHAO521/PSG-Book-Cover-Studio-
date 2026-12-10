# Little CMS runtime dependency

The committed archive is a local repack of the original npm `lcms-wasm@1.0.5` (MIT). The sole content change is moving `tape` from runtime to development dependencies in the package manifest. Original JavaScript, WASM, source, README and license notice remain byte-identical. It is not a new upstream release.

- Upstream: https://github.com/mattdesl/lcms-wasm
- Original archive: https://registry.npmjs.org/lcms-wasm/-/lcms-wasm-1.0.5.tgz
- Candidate evidence: GitHub Actions run 48340237895, artifact 16302697771.
- Exact hashes and baseline provenance: `lcms-wasm-1.0.5-provenance.json`.
- Reproduction: download the original archive and run `python3 scripts/prepare-lcms-candidate.py ORIGINAL.tgz OUTPUT.tgz REPORT.json` from the repository root; compare the recorded hashes. Gzip container bytes may depend on the Python/zlib version.
- Normal installation: `npm ci` using the checked-in archive and lockfile; no extra bootstrap step.
- CI checks the local archive, lockfile, original installed bytes and real FOGRA51/52 CMYK output against the upstream baseline. Both audit scopes must report zero.

Do not remove the original license notice or change the package without repeating the real engine proof. This does not grant any additional rights to independently supplied ICC profiles or certify PDF/X conformance.
