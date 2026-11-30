# R3/R4 — physical grid integration

This branch now incorporates the tested geometry kernel from #43, plus actual outer-note pagination for the five masters whose declared columns are 'side': 經緯、書院、風物、Interdisciplinary、徽派書韻. The main body remains one flow; the outer rail reserves physical width and mirrors between recto and verso. It receives only actual manuscript footnotes. Opening, TOC, index and special pages do not inherit the rail. Explicit two-column and endnote settings take precedence; insufficient width triggers a visible warning and ordinary footnotes. Long indivisible notes may fall back to footnotes with a warning; overflow is flagged, not claimed to be solved. Anchored note alignment, continuation of long notes, four 'aside' masters, asymmetric grids, vertical grids and complete PDF/EPUB proofing remain open.

# Museum source staging result

Workflow 46331145634 completed retrieval of seven JPEGs but artifact upload failed because GitHub Actions storage quota was exhausted. The following dimensions and SHA-256 values were reported by the staging command, in its explicit object order. These are download evidence, not approved or preserved image files.

| The Met ID | Pixels | SHA-256 |
| --- | --- | --- |
| 49458 | 1882 × 1344 | db294eee61848306b8d7bbec7b7ce1bcc947051a2681b9958a3ec0edaf112615 |
| 36155 | 3944 × 2868 | e0b1fbbde9932385d89689184588649457a513c2a537feb70e6741a3eafa3d77 |
| 737796 | 1872 × 4000 | d0cb49728fcd27cf61b00706a429338cebf33f3fa35cc7bb1793d988b8ee228f |
| 36164 | 1368 × 4000 | 0fea49a7d0acae5317c558cd8261d8c7b191542eb394bf5b8c9f852ce9624463 |
| 36001 | 3926 × 1804 | f6d7795bd6f1e165a630bcde3bc841789d5d4843c9acca8ff396d64aa7f047e7 |
| 697702 | 2486 × 3682 | 25b597eb1cf0e02fb0733373d02338af985b542f453d87f40f2ec50a16a79a9b |
| 49472 | 4000 × 2351 | 68363e6c5668d2e74f567c58d74cfcf911bf9d8542d83bfe8ac8af9a8c02b714 |

No artifact was retained. Obtain images again via the source staging script or workflow after quota becomes available. Do not approve them automatically. CI #388 also found the old static gallery contract; the test now checks 48 selectable masters and real pagination instead of 192 hand-built spreads. All new integration changes remain subject to latest CI and human proof review.
