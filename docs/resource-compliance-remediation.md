# Resource Compliance 1.0 — remediation handoff

The core is a read-only inventory and review toolkit, not a legal certificate or production release gate. No CI changes are proposed for main.

## Artifact sample

206 priority build records map to 122 distinct source commits. Three selected records from the stage 3 metadata snapshot are:

| Artifact | Source SHA | Retired blobs at source tip |
|---|---|---:|
| 15232461038 | 248c08964d807d7cbd431bf728d9e5730b496475 | 8 |
| 15221456380 | 50a6d07977726dd02daaf49136e2f2f56f3a854f | 8 |
| 15039577686 | 6b28f219b712edf78d0c2671d29ad498c8c278b1 | 0 |

All three source trees were retrieved without truncation. This is source evidence, not proof of archive contents. The verification-only runner downloads the selected ZIPs using read-only Actions permission, verifies the recorded SHA-256 digest, inspects members without disk extraction, reports findings and deletes only its temporary local copies. No archived content is uploaded, committed or printed. Nonzero content findings are expected review results; incomplete downloads, digest mismatches and inspection errors are distinct. The scanner has a 256 MiB archive size cap and the existing per-member, total-read and nesting limits. PDFs within ZIPs are not decoded by QPDF in this path.

## Remaining owner decisions (not performed)

- Review exact-version notice evidence and the unresolved three upstream notice gaps; integrate verified notices and confirm runtime attribution/source obligations. The root notice collector still has five findings.
- Determine authorized historical artifact cleanup scope only after content evidence. Do not delete all 506 records or rewrite history without a separate explicit decision.
- Inspect current and prior Cloudflare deployments, cache and public asset routes using authorized account access; no such access was established here.
- Decide whether history rewrite is appropriate; all eight retired ECI objects remain reachable in the historical Git scan. Deleting branches alone is not sufficient.
- Keep the review tool disconnected from production until readiness criteria are approved. The current strict review always refuses release.

The next independent product work is #161 (Open Color Profiles 1.1) and #162 (Print Engine parity). Resource compliance remediation remains tracked in #163. Do not expand the core toolkit indefinitely or conflate technical validation with legal clearance.
