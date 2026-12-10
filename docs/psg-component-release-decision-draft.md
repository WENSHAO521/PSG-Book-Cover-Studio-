# PSG component release decision record — DRAFT / NOT APPROVED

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

These four files were independently authored for compatibility trials. No clean-room certification or legal originality determination is made. Review the contribution history, use of AI assistance, source/API exposure, relevant rights and jurisdiction before asserting copyright or relicensing.

## Owner decision — intentionally unset

- Authorized legal entity/rights holder: UNCONFIRMED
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
