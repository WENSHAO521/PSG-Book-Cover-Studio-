# PSG component release decision record — DRAFT / NOT APPROVED

> Superseded for the 2.0.0 release by [licensing-decisions.md](licensing-decisions.md). Kept as history.

Technical baseline: isolated joint trial commit `934612ef9a28cdec90f5b59e7a4e21be0db91016`, Actions [48448551533](https://github.com/WENSHAO521/PSG-Book-Cover-Studio-/actions/runs/48448551533).
All three candidates passed the joint functional trial, including actual built Worker proof. This is not a release authorization. The feature branch still uses its prior dependency identities.

## Existing project terms

At the tested revision the root package declares AGPL-3.0-only and author 全景印務. The repository LICENSE blob is `0ad25db4bd1d86c452db3f9602ccdbe172438f52`; NOTICE blob `396b0e09970bb190916a9dcbc7e311534ebc8fe0` records the project's existing attribution and section 7 terms. This is a record of existing project declarations, not verification of legal ownership of every component.

The two temporary PSG npm packages declare UNLICENSED and private: true. Private prevents npm publication; it does not prevent a browser receiving bundled JavaScript. The repository's existing AGPL grants cannot be assumed revoked by changing visibility or package metadata.

References: https://www.gnu.org/licenses/agpl-3.0.html ; https://docs.npmjs.com/cli/v11/configuring-npm/package-json/

## Component scope

| Component | Candidate terms and ownership status | Proposed decision for authorized review |
|---|---|---|
| @psg/date-parser | UNLICENSED review package; no separate ownership or release grant confirmed | Consider AGPL-3.0-only as project-aligned default, subject to owner authority and source/notice scope review. |
| @psg/name-parser | UNLICENSED review package; no separate ownership or release grant confirmed | Same approach as date parser. A permissive license such as MIT is a separate possible election, not implied by the upstream package name. |
| @psg/brotli-wasm | SEE LICENSE IN THIRD-PARTY-NOTICES.md; upstream Rust/crate/dictionary/generated-glue notices retained | Preserve upstream license terms and applicable attributions; do not label the whole archive solely PSG proprietary, MIT or AGPL without scope determination. |

Exact source files for the proposed parser review:
- src/interior/review/psgDateParser.ts — Git blob `9b3fd84383b3bb272b4ee6c9a46cb657e9cbc742`
- src/interior/review/psgDateAdapter.ts — Git blob `3297abee99b89ef8e75b68cfd2438ccfcea75239`
- src/interior/review/psgNameParser.ts — Git blob `55225881a081a40136bd2f70d45d5c5d272e707d`
- src/interior/review/psgNameAdapter.ts — Git blob `149ab299360e4545bb87e6cdcde9adb4fddab359`

These four files were developed for compatibility trials. Independent authorship, clean-room status and legal originality have not been certified. Review the contribution history, use of AI assistance, source/API exposure, relevant rights and jurisdiction before asserting copyright or relicensing.

## Consolidated evidence and remaining decisions (2026-12-10)

The following are verified engineering results, not approved legal dispositions:

- [Joint functional trial 48448551533](https://github.com/WENSHAO521/PSG-Book-Cover-Studio-/actions/runs/48448551533): three private candidates, 1,290 tests, actual Worker and local HTTP notice proof. Candidate source and package bytes are still not installed on the feature branch.
- [Legal center integration 48452137415](https://github.com/WENSHAO521/PSG-Book-Cover-Studio-/actions/runs/48452137415): application LICENSE and NOTICE delivery and targeted browser tests. Source delivery is not implemented.
- [Little CMS notice 48452616904](https://github.com/WENSHAO521/PSG-Book-Cover-Studio-/actions/runs/48452616904): exact wrapper and core MIT notices. Toolchain and final linkage review remain incomplete.
- [citeproc license archive 48453928991](https://github.com/WENSHAO521/PSG-Book-Cover-Studio-/actions/runs/48453928991): original 2.4.63 LICENSE and entrypoint grant AGPL v3 or later as an alternative to CPAL v1 or later, despite npm metadata. Propose selecting AGPL v3; preserve original metadata and notices. Election is not yet recorded.
- [Notice selection 48454434145](https://github.com/WENSHAO521/PSG-Book-Cover-Studio-/actions/runs/48454434145): 8 selection and 12 collector tests passed; two packages, three candidate documents. This does not cover all installed dependencies.
- [Joint notice integration 48454863450](https://github.com/WENSHAO521/PSG-Book-Cover-Studio-/actions/runs/48454863450) failed because overlaying files populated the Git index. The isolated correction `c068e52` uses worktree-only restoration and asserts a clean index before migration; the original strict migration check remains unchanged. [Corrected run 48455189564](https://github.com/WENSHAO521/PSG-Book-Cover-Studio-/actions/runs/48455189564) passed. The downloaded artifact 16359105603 contains seven JSON reports; three technical reports match the historical archive byte-for-byte. The current joint candidate catalog records 132 non-dev entries, 158 notice references, 132 unique document digests, and two actual UNLICENSED PSG parser gaps. Candidate selection validates 19 unique notice documents across Brotli, citeproc and Little CMS; 129 entries are not selected. No candidate is delivery-approved. These results conclude the narrow joint notice reconciliation, not full runtime attribution or public delivery.

### Required owner decisions, distinct from technical testing

1. Confirm the authorized rights holder and scope of authority over the four pinned parser files; resolve any contributor/third-party rights. Approve or decline AGPL-3.0-only for each PSG parser.
2. Confirm the proposed AGPL v3 election for citeproc 2.4.63. Preserve applicable original notices and meet the resulting obligations.
3. Approve redistribution scope of the self-built Brotli package after its retained upstream, dictionary, generated-code, toolchain and linked-content review.
4. Approve an actual release-specific corresponding-source set, hosting location and retention policy. Repository visibility alone is not sufficient evidence of source availability.
5. Approve the precise final release revision only after actual dependency migration, full delivery manifest, asset rights, applicable notice/source delivery, and deployment verification.

Do not infer these decisions from repeated instructions to continue engineering, successful tests or repository ownership. No further repeated core functional test can resolve a missing rights decision. Review-only work may proceed without making an election. The existing deployment hold remains.

## Owner declaration received — 2026-12-10

The project representative states that PSG-owned copyright belongs to the PSG website/organization and that 全景印務 is a product under PSG. Record Panorama Scholarly Group (PSG) as the declared umbrella rights holder for its own original contributions; do not treat the product name as a separate legal entity. See `third-party-notices/psg-owner-declaration-2026-12-10.json` for the bounded declaration, five brand file identities and seven mixed-content documentation file identities. The official website footer identifies Panorama Scholarly Group Ltd. (©2025~2026). The product retains its existing 2026 copyright year. Corporate registration, per-file distribution grants and third-party rights are not independently verified. Existing AGPL and historical NOTICE remain unchanged. This declaration is not a license election or release approval.

## Owner decision — remaining fields

- Declared PSG umbrella rights holder: Panorama Scholarly Group Ltd. (user declaration and official website attribution; corporate registration not independently verified)
- Date parser release license: UNDECIDED
- Name parser release license: UNDECIDED
- Brotli package notice scope and redistribution approval: UNCONFIRMED
- Application and corresponding-source delivery decision: UNCONFIRMED
- Approval for exact release revision: NOT GRANTED

Do not replace these fields with a guessed legal entity or automatically approve based on a successful build. No license election is implemented by this document.

## Remaining release acceptance

1. Resolve the two actual installed PSG parser notice gaps with approved package terms, accurate notices, exact source references and package/lock/inventory fingerprints. Retain historical Citation.js MIT evidence separately.
2. Review applicable AGPL corresponding-source and network-use obligations, additional NOTICE terms, third-party assets, citeproc obligations, WASM transitive attribution, and distinguish runtime-delivered components from build-only candidates. No complete runtime SBOM is claimed.
3. Finalize the actual product dependency migration and reproduce the exact approved package bytes, clean install, build and tests on the intended feature revision. Ensure applicable licenses/attributions and source access are delivered to users, not just retained in repository docs.
4. Inspect the actual Cloudflare build/deploy entrypoint and previous deployment/artifact scope. Enforce an approved revision at that entrypoint. The temporary npm deployment hold does not cover external or direct Wrangler deployments.

No merge, publication or deployment until these gates are satisfied. This is a technical review record and a proposal, not legal advice or a license grant.

## Parser source reconstruction — 2026-12-10

[Run 48518497749](https://github.com/WENSHAO521/PSG-Book-Cover-Studio-/actions/runs/48518497749) succeeded: both isolated parser source sets (four original TypeScript blobs, total 8,718 bytes) compiled with pinned TypeScript 5.7.3 / Node 22.22.2 to four JavaScript files (8,695 bytes), matching all historical SHA-256 digests and the parse/format exports. The exact JSON report is retained at `third-party-notices/psg-parser-source-set-review-48518497749.json` (4,334 bytes; Git blob `db3ac6d1ce2c570fc96a6d0e5d193b8e66a76f38`; SHA-256 `efa59299efba61876bbf6e39b60dca7ea9b47e0640c7b6e997b02c5275d993e3`). Artifact 16389583239 ZIP SHA-256 `f8d51a08921fde1a11008a115cb78e87f83e5935f217194f243c2a13b59be395` independently checked, CRC passed. Historical package archive hashes are references only, not newly rebuilt tarballs. No new grant, publication, authorship certification or complete corresponding-source assertion. The two parser license elections and distribution approval remain undecided. Retain npm deployment hold.

## Complete private parser package reconstruction — 2026-12-10

[Run 48519663249](https://github.com/WENSHAO521/PSG-Book-Cover-Studio-/actions/runs/48519663249) succeeded using Node 22.22.2, npm 10.9.7 and TypeScript 5.7.3. The reconstructed private review tarballs match both historical SHA-256 and SHA-512 integrity values: date 2,305 bytes, name 1,763 bytes. Repeated packing in the same environment also matched. The downloaded metadata ZIP (1,086 bytes; artifact 16392300114; SHA-256 `dc195e108734726ad90d5ca99c7a2352276ecd73e60d33d4d67f992675484fbc`) passed independent hash and CRC verification. The exact 2,614-byte JSON report is retained at `third-party-notices/psg-parser-package-rebuild-48519663249.json`, Git blob `175700ddc89efa386968211b4627754d774405f0`, SHA-256 `76d4af86958db9ead66dde40f605f8428aee652132fe2bdf0c906c0cccd6c59a`. This supersedes the prior limitation on historical tarball reconstruction only. No cross-platform reproducibility, release tarball with approved terms, license election, complete corresponding source offer or redistribution approval is claimed. Historical UNLICENSED metadata retained solely for the exact review trial. No archives published or uploaded.
