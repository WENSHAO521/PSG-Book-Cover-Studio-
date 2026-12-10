# citeproc 2.4.63 license decision — review draft

> Superseded for the 2.0.0 release by [licensing-decisions.md](licensing-decisions.md). Kept as history.

Evidence: Actions [48453112238](https://github.com/WENSHAO521/PSG-Book-Cover-Studio-/actions/runs/48453112238), artifact 16357967071. Exact npm version 2.4.63, archive SHA-256 `7f2b7714bfd1f4480aad9c34972eb5d48dc1b85876ba21b5aa9aee74156e2ccf`, registry gitHead `73bc1b44bc7d54d0bfec4e070fd27f5efe024ff9`; all four npm files matched Git bytes.

The npm, lockfile and package.json declaration is CPAL-1.0 OR AGPL-1.0. The verified original citeproc_commonjs.js header instead expressly grants CPAL version 1 or later OR GNU AGPL version 3 or later, with Copyright (c) 2009-2019 Frank Bennett. Preserve this discrepancy as evidence, rather than silently editing registry metadata or lockfile. The original LICENSE document is 1,017 bytes, SHA-256 `b96ca8e1716f93449b480083c7510c18d129fa9afa4644d62c6347c06177ce30`; the next archive job must verify its exact text before recording a resolution.

Proposed path for authorized review: retain citeproc and use the AGPL version 3 option, subject to confirmation of the original LICENSE, applicable notices, corresponding source and any additional bundled component terms. This is a proposed choice, not an implemented license election or legal compatibility conclusion. No need to replace the entire CSL engine merely because the npm metadata is inconsistent.

The actual consumer in the current lock is @citation-js/plugin-csl. This review does not alter the independent PSG parser candidates, resolve their ownership or license election, or approve their distribution.

References: exact upstream source https://github.com/Juris-M/citeproc-js/tree/73bc1b44bc7d54d0bfec4e070fd27f5efe024ff9 ; GNU AGPL v3 https://www.gnu.org/licenses/agpl-3.0.html .

Decision: UNAPPROVED. Preserve original upstream notices; do not change package or lock metadata, publish, merge or deploy on the basis of this draft.
