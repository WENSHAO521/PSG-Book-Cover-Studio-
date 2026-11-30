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

## R4 — real manuscript case rails

Four declared aside masters now consume complete manuscript text boxes (case, exercise, summary, note, editor) through the existing fenced academic block syntax. A real inline reading anchor is inserted only when the entire case fits in the measured side rail; otherwise the original block remains in the main body and a warning is recorded. Mixed-content boxes and boxes with note references remain inline. Ordinary page footnotes retain the full-width bottom area. Mirroring and side widths use the same physical grid in measurement and HTML rendering; index scanning includes sidebar contents. Chapters without eligible cases do not reserve a sidebar. Chapters with cases reserve the rail on ordinary body pages, including pages without a case; per-page space reclamation, continuation of long boxes, image/table sidebars and inline vertical alignment remain future work. The reflow EPUB still presents blocks inline rather than a print-sized side rail.

| Master | Rail | Gutter |
| --- | ---: | ---: |
| 觀察 | 50 mm | 6 mm |
| 研修 | 52 mm | 6 mm |
| 城市 | 50 mm | 6 mm |
| 藝術文創 | 56 mm | 8 mm |

The gallery fixture includes an explicitly marked sample case, shared across all masters; its example text is not automatically inserted into user manuscripts. Playwright checks all four side widths, mirrors, reading anchors, actual content, notes, and oversized-box fallback. Previous CI #407 passed typecheck, lint, unit tests and production build; its single E2E failure was the old gallery smoke assertion matching both chapter and contents titles. The selector now targets the opening page. Latest case integration and selector fix require CI.

## R4 — asymmetric flow pilot

Data Studies (psg-shuju) uses a 7:5 proportional twelve-unit body flow on eligible horizontal two-column pages. Actual trim, effective margins and one gutter are inputs; the narrower column must hold at least twelve full-width ems. Inadequate geometry falls back to equal columns and warns. Both measurement and output use the same CSS track widths and divider position. Table measure is refreshed at each column change; preflight uses the wider flow conservatively until actual-placement image checks exist. Recto/verso preserve left-to-right reading order. This is a two-track proportional pilot, NOT a twelve-independent-track grid, arbitrary spans, parallel text or cross-spread composition. Other masters retain existing equal-width columns. Actual browser tests exercise width ratio, binding parity, fallback and text completion. CI #421 passed E2E (including case rails); its typecheck failed on page definite assignment, corrected in 5a9f0f6. Latest integrated CI remains required.

## R4 — independent twelve-track grid and explicit figure placement

CI #439 passed the complete earlier grid integration, including 7:5 Data Studies. CI #453 passed the Maritime twelve-track pilot and actual DOM geometry tests. The Maritime pilot now resolves twelve independent tracks with eleven physical gutters; the 8+4 flow partition shares the same geometry with measurement and output. Valid contiguous spans can be computed by moduleSpanRect. It uses the actual trim and effective margins, preserves left-to-right reading order, and falls back to equal-width columns with a warning when the narrower flow cannot hold twelve full-width ems. It does not change other masters' default flow geometry.

The new explicit image syntax is `![圖說](figure.jpg){tracks=3:8 width=90%}`. Track indices in the manuscript are one-based; this means start on track 3 and span 8 tracks (3 through 10). For an eligible Maritime body page, a measured page-top band is placed in the real CSS grid and later body text continues underneath. The band may move to the next page to preserve manuscript order. An invalid span, unsupported template, pending floats, caption notes, or inadequate vertical space falls back to ordinary inline image layout and records a warning. Preflight uses the larger of possible inline and requested track widths as a conservative estimate. EPUB retains ordinary reflow figures. No arbitrary overlaps, side-wrapping around a partial band, multi-block regions, baseline snapping or spread-wide layout is implemented yet. New figure E2E checks geometry, order, invalid-span fallback and overflow; its CI is pending. No visual acceptance, full PDF/EPUB verification or deployment is claimed.

## R4 — parallel-text comparison pilot

CI #465 passed the preceding explicit modular image band changes, including the actual browser geometry and source order checks. The Comparative master now accepts explicit paired text using a fenced block:

```markdown
::: parallel
Original paragraph.
::: translation
譯文段落。
:::
```

Chinese aliases 對照/对照 and 譯文/译文 are supported. Each pair consists of two nonempty paragraphs with inline formatting. The parser does not silently consume malformed or mixed-content blocks. Paired bands are measured in the production page-top region, using equal widths and the actual seven-millimetre gutter. Consecutive pairs may share a page; ordinary body text continues below. If a pair cannot fit, contains note references, or the template/setting is unsupported, both source and translation are preserved as ordinary splittable paragraphs in original order with a warning. Both sides participate in font loading, indexing, punctuation and inline math checks. EPUB uses sequential labeled paragraphs. The comparison gallery includes a labeled additional fixture. This pilot does not implement synchronized splitting of a single long pair across pages, facing-page original/translation, arbitrary languages inferred from text, or mixed tables and figures inside pairs. Latest parser, rendering and E2E changes await integrated CI; no human proof or PDF/EPUB validation yet.

## R4 — page-relative line-grid rhythm pilot

CI #484 passed the preceding parallel-text implementation including parser tests and the actual comparison-band E2E. The Academy and International masters now pilot a shared page-relative line-box grid. Body line height derives from the selected font size and leading. During actual pagination, the next block's measured top is advanced to the next grid line without reducing requested spacing; the measured margin is retained in page HTML. Noncollapsing body flex flow preserves margins in measurement and output. The ordinary first line, heading, quotation and other body-block starts are targeted; this does not claim identical glyph baselines across fonts or optical alignment of every line containing inline math, fallback fonts or ruby. Page-top bands are not independently snapped; the first body block after them is snapped relative to the page body origin. Footnote typography, vertical writing, other masters, full facing-page proof and physical print verification remain outside this pilot. The gallery identifies the pilot and new geometry/E2E tests measure actual page-relative offsets, two-column consistency and text preservation. Latest integrated CI is pending.

## R4 — facing-page text pilot

CI #498 passed all previous line-box grid tests and production checks. Comparative now supports explicit `::: facing` (對頁/对页) with `::: translation` (譯文/译文), preserving the existing inline pair syntax. Each side is independently measured against the full body height and occupies its own physical page. The volume composer inserts an unnumbered-visible blank when necessary before the source leaf, ensuring source verso (left) and translation recto (right) for the existing horizontal left-bound convention, independent of displayed folio. Inserted blank leaves count in pagination; heading and section running-head maps resolve local chapter pages to actual composed positions, and index collection scans the actual pages. Ordinary prose continues after the pair. The gallery groups the actual adjacent leaves and EPUB retains sequential labeled reading. Oversize, note-bearing, unsupported templates or pending floats fall back to same-page paired or sequential text, with warnings. This is a facing text pilot, not a spread-wide image, right-bound or vertical layout, synchronized continuation of an overlong pair, printer imposition, or verified PDF/EPUB export. Latest E2E verifies physical parity, remapped TOC, non-one start folio, note fallback and trailing placeholder removal; CI pending.

## R4 — continuous spread image pilot

CI #513 passed typecheck, lint, unit tests and production build; one E2E failed because the heading lookup matched the earlier TOC page rather than the body heading. The test now restricts the lookup to body pages. The Maritime and Creative Arts masters accept `![caption](figure.jpg){spread=true width=100%}`. Geometry fits one undistorted source into two body panels with a common physical scale and complementary offsets; the figure uses at most 65% of body height before caption measurement. The composer positions the left leaf on verso and right on recto; inner binding margins remain outside the logical image canvas, so this is a non-bleed spread with a visible binding gap, not continuous ink through the fold. Caption appears only on the right. Notes, unsupported templates, missing images, incompatible track requests and pending floats fall back to ordinary figures with a warning. The original source is retained and EPUB remains a single ordinary reflow figure. Preflight estimates effective PPI at the larger of the spread scale and ordinary placement. Gallery samples use a clearly labeled synthetic geometry illustration, not licensed artwork. New unit and E2E tests cover physical geometry, parity, caption, manuscript order and TOC mapping; latest CI pending. No press bleed, gutter compensation, imposition, right-bound layout or physical printed proof claimed.

## R4 — long facing-text continuation

CI #534 passed the corrected facing-text test and both spread-image master tests. Comparative now preflights each side of an explicit facing block independently, using the existing inline run slicer, actual body measurements, punctuation and Latin word break rules. It allocates consecutive source-verso/translation-recto pairs with continuation labels and an explicit exhausted-side marker when one side finishes earlier. All slices must fit before pages are committed; indivisible oversized content or more than 256 slices per side falls back to the existing ordinary flow with a warning. Footnote-bearing pairs still fall back. This is synchronized leaf sequence, NOT semantic sentence alignment or arbitrary multi-paragraph bilingual matching. EPUB remains sequential. The new browser test reconstructs both sides' exact prepared text, verifies bold markup, physical parity, page bounds, exhausted-side markers and following TOC mapping. Latest CI pending; no printed/PDF proof claimed.

## R4 — long note continuation pilot

CI #540 passed the long-facing-text browser suite but typecheck rejected a boolean-or-undefined test expression; the test now explicitly compares recto to true. Horizontal body notes can use measured first fragments and dedicated continuation leaves immediately following the reference page, before later body pages or floating content. The first fragment is measured against the actual marginal rail or full-width footnote geometry; the remainder uses full-width note typography, with the original reference label and explicit continuation markers. The same inline-run slicer and punctuation break rules preserve formatting and text. All fragments are preflighted before use and the committed note plan is retained if marginal placement falls back to bottom notes. A 256-continuation guard or indivisible oversized content triggers the existing warning/fallback; such content may still overflow and requires manual intervention. Page-numbered references retain the label of their original reference page. Chapter endnotes and vertical notes are unchanged. This pilot uses dedicated note leaves, not conventional running footnotes sharing subsequent prose pages; combined multiple notes and cross-column floats require further validation. New browser tests reconstruct complete notes in Jingwei and Wenheng, verify numbering, bounds, bold text, and actual following TOC mapping. Latest CI pending; no PDF or print proof claimed.

## R4 — vertical-rl physical grid pilot

CI #555 failed two prefer-const assertions and the composite long-note integrity assertion. External note margins are now included in the measurement and continuation pages reserve an additional line; the test reports individual invariants without removing any checks. CI #560 passed both studio and E2E suites after those fixes, including long facing and long note continuation. Yunzhang and Waxu now have an opt-in vertical-rl physical geometry kernel for existing vertical direction settings. The kernel resolves right-bound mirrored physical margins, one or two top-to-bottom flow panels, the real gap and line-box spacing; the measurement engine advances block right edges to the next line position, preserving measured margins in final markup. Horizontal defaults are unchanged. When geometry is too narrow, the pilot issues a warning and does not apply line snapping. Other vertical masters, vertical note continuation, glyph baseline alignment, facing pairs for right-bound books, and physical print verification remain open. New pure geometry and actual browser tests verify upper/lower panels, mirrored margins, page-relative right-edge alignment and text completion. Latest integrated CI pending.
