# Chiron official webfont candidate acceptance record

Review only. No production approval, font binary publication, dependency replacement in feature/main, or deployment.

## Accepted baseline

- Official package identity review: Actions 48507877094, 576 WOFF2 and 12 CSS members match pinned upstream trees. Original npm packages lacked separate OFL files; original texts retained independently.
- Browser alias review: Actions 48508537397, both families actually loaded. Tested Chinese widths and wrapped heights unchanged; English width changes observed. No general pagination equivalence.
- Integrated candidate: Actions 48510236327, checkout 42f846c21f1d8445219c64f5608af281ab10baa2, 288 exact official delivered WOFF2 files, zero invalid WOFF2 signatures. Both actual EPUB modes each matched nine resources and two notices; no collector warnings or package audit errors. Legal center exact HTTP notice bytes verified.
- Candidate lock SHA-256: 737ba8062f804e2d154c9e07edbb187d1ee89f548e5d64985c849c00e018ed32. Changed slots: root, two retired Fontsource packages and two official packages only. 576 verified installed official assets; zero rejected remaining Fontsource files. Each official generated CSS references 144 resources.

## Verified artifact identities

Actions 48510236327 artifact 16384794724 downloaded and ZIP checked against published digest; all three members parse as JSON, ZIP CRC checks pass. These are original artifact identities, not claims that the artifact has been permanently archived.

| Member | Bytes | SHA-256 |
| --- | ---: | --- |
| ZIP | 17265 | 5cb6af39d626c830707be53af7bf72b947e4544d35228dd14c2ec6a25bd6dd09 |
| migration-review.json | 1183 | 6a1de10df55d2facb9960fea7816522df81c5142948c681f85cee1ddf116875c |
| built-review.json | 48658 | 998c9a5671c1b01981dd7ecf1a8b07e10cec7f828d94d0ea914eedafc17044de |
| legal-review.json | 531 | dd3a26047eebf1f510e549a83883de70a10b3db4045d2818164261467e126006 |

All report releaseReady and distributionApproved values are false.

## Remaining candidate gate

Actions 48511056872 stopped before migration because the new PDF review branch was outside the original fixture branch prefix. This was a guard failure, not a failed PDF output. Commit a17f5fc4a25e5647944ad64176c02db604a64ccd now allows exactly two dedicated branch names, requires GitHub Actions and branch ref type, and retains clean checkout and external output requirements. Rerun 48511885836 checks reproducible generator, collector and actual electronic PDF, then retains a source-only patch if successful.

PDF name/extraction checks do not prove complete subset provenance or pagination equivalence. Candidate patch, production integration and final book revision/reflow policy remain open. No repeated full build needed before examining this targeted result.
