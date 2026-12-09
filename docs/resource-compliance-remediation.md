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

- Review exact-version notice evidence and the unresolved three upstream notice gaps; integrate verified notices and confirm runtime attribution/source obligations. The root notice collector now has three unresolved findings; two exact upstream candidates were collected and verified in run 48409545191. Runtime build-derived inventory passed in run 48415367630; the final attribution/SBOM and external runtime resources remain under review.
- Determine authorized historical artifact cleanup scope only after content evidence. Do not delete all 506 records or rewrite history without a separate explicit decision.
- Inspect current and prior Cloudflare deployments, cache and public asset routes using authorized account access; no such access was established here.
- Decide whether history rewrite is appropriate; all eight retired ECI objects remain reachable in the historical Git scan. Deleting branches alone is not sufficient.
- Keep the review tool disconnected from production until readiness criteria are approved. The current strict review always refuses release.

The next independent product work is #161 (Open Color Profiles 1.1) and #162 (Print Engine parity). Resource compliance remediation remains tracked in #163. Do not expand the core toolkit indefinitely or conflate technical validation with legal clearance.

## Current artifact remediation checkpoint — 2026-12-10

Refreshed the repository Actions artifact listing, six pages, 512 records enumerated. All three previously content-scanned sample IDs were located and their current reported SHA-256 matched the stored content-scan evidence in `resource-compliance-artifact-evidence-48397509557.json`.

| Artifact ID | Workflow run | Current bytes | Expiration UTC | Content evidence | Proposed action |
|---|---:|---:|---|---|---|
| 15232461038 | 46069302488 | 122510618 | 2027-02-25T21:17:17Z | 8 retired ICC | Priority removal after owner authorization |
| 15221456380 | 46042486690 | 122510423 | 2027-02-25T17:31:18Z | 8 retired ICC | Priority removal after owner authorization |
| 15039577686 | 45649698321 | 59394 | 2027-02-23T15:55:17Z | No retired ICC detected in one scanned member | Retain; not blanket clearance |

All three are marked not expired by GitHub. The two confirmed retired-resource archives total 245021041 bytes. This checkpoint verifies current metadata and historical content-evidence identity, not a fresh archive download or public-access test. No other artifact is approved for deletion from name, source history, age, or heuristics alone. Retain the evidence record before any authorized removal. Do not rewrite history or delete workflow runs, releases, branches or Cloudflare deployments as part of this two-ID proposal. Cloudflare deployment, cached URLs, external copies and the remaining historical artifacts require independent review.

No remote deletion, dependency change, new ICC admission, main commit or Cloudflare change was performed. This is an owner decision checkpoint, not a release approval.
