# Exact release license declarations — three outstanding notices

Reassessment prompted by the owner: missing root LICENSE is not evidence of no open-source grant. Keep existing dependencies unchanged in this PR until the provenance review is complete. The experimental branch feat/licensed-dependency-migration is not a release candidate, has no PR, and contains an incomplete alternative decoder migration; do not merge or deploy it.

| Package | Exact upstream revision | Verified declaration |
| --- | --- | --- |
| @citation-js/date 0.5.1 | citation-js/date fb39b251c731bb08cba64ea5e93e3b1adcf06d86 | package.json blob 8d32665990029b24caa59defe80d30d84e90549d, MIT, author Lars Willighagen |
| @citation-js/name 0.4.2 | citation-js/name 5f9c40db372eec65913344e8b6815be4de3c26ca | package.json blob a941acf8ca46d8c5b0425320ed6493383b60452b, MIT, author Lars Willighagen |
| brotli 2.2.0 | foliojs/brotli.js b382e31f2aec134a22003303c1e8aaa8bfe9ea43 | package.json blob 3423788a099a3fa4911303214d1c09be7f2ef13f, MIT, author Devon Govett; readme.md also declares MIT |

Recursive exact commit trees returned without truncation; no separately named LICENSE/COPYING/COPYRIGHT/NOTICE document was found in these three trees. Citation.js official website https://larsgw.github.io/citation.js/ and project https://github.com/citation-js/citation-js declare MIT. This supports the license identification; the full original copyright notice and its applicability to the independently released submodules still need evidence. Do not invent copyright years or automatically substitute the main project's license file as if it were present in each package.

Brotli source inspection found Apache-2.0 headers with Google Inc. 2013 copyright in dec/decode.js (blob 6a5c11aa1f01261185d2c5f125cc2b643fce2eee), dec/bit_reader.js (blob 8f5b71c4d82da6954657e688cc955e99deec1890), and dec/dictionary.js (blob 98a40e3c7bb578aa6316025bcba226e45e7d99cc). Audit all included source and generated dictionary materials, retain the full Apache license and relevant notices plus original MIT notice, and reconcile the AGPL-3.0-only distribution obligations. This does not change npm's declared MIT field. Exact upstream tree: https://github.com/foliojs/brotli.js/tree/b382e31f2aec134a22003303c1e8aaa8bfe9ea43.

Decision: prefer retention with verified original notice coverage, then seek author confirmation if needed; replace only if the original obligations cannot be reliably satisfied. Reimplementation or a fork must not remove attribution or inherited obligations. The collector's three remaining notice gaps and releaseReady=false remain intact. No dependency or deployment change in #164; no legal clearance claimed.
