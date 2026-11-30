# R5 — Scholarly Editorial Components

CI #571 passed the R4 vertical-grid pilot and existing suites. R5 adds seven explicitly authored semantic box kinds, with Traditional/Simplified Chinese and English aliases and existing fenced-class syntax.

| Kind | Chinese name | Editorial treatment |
| --- | --- | --- |
| policy-brief | 政策摘要 | Restrained shaded brief and rule |
| legal-provision | 法條 | Source text rule |
| judgment | 判例 | Distinct double-rule treatment |
| historical-source | 史料 | Indented source typography |
| apparatus | 校勘記 | Compact critical commentary |
| learning-objective | 學習目標 | Openable framed list |
| catalogue-entry | 作品著錄 | Numbered catalogue entry |

The existing eleven box kinds remain available. Numbered kinds use a canonical kind counter, not the language spelling of the label. A title suffix such as `{#hyp:one}` registers a cross-reference with the existing `[@hyp:one]` resolver. The first rendered fragment carries its anchor. Title footnotes are included in measurement, and list markers no longer replace the box heading. Titles participate in punctuation and indexing transformations. EPUB retains sequential semantic styles.

Example:

```markdown
::: 政策摘要 研究背景 {#brief:one}
作者提供的政策摘要。
:::
參見 [@brief:one]。
```

Proof: /masters/?master=psg-wenheng&components (explicitly marked fictitious proof text). Unit and browser tests are submitted; latest CI is pending. These are manuscript-defined semantic text blocks, not automated legal citations, chronology tables, structured artwork metadata, critical apparatus database, or nested multi-block layout. Mixed content (figures/tables/code within boxes) retains the existing ordinary flow; robust grouped pagination and repeated continuation headings require additional work. No generated research content is inserted into user manuscripts. No visual or print acceptance claimed.

## R5 — structured data tables

CI #590 verified the preceding seven semantic text components. Three additional structured table families use the existing table pagination and numbering pipeline:

| Directive | Required columns | Recommended author headers |
| --- | ---: | --- |
| policy-matrix / 政策矩陣 / 政策矩阵 | 4 | Problem, instrument, implementation, evaluation |
| timeline / 歷史年表 / 历史年表 | 3 | Date, event, source |
| variants / 異文表 / 异文表 | 4 | Location, witness A, witness B, critical note |

The author supplies every header and cell. No sorting, chronology normalization, automatic legal analysis or inferred critical readings are performed. A malformed table is preserved as visible source paragraphs, rather than silently truncating excess cells; unclosed directives preserve remaining text but do not parse it as ordinary headings. The title supports the usual anchor suffix and the existing table numbering and reference resolver. Horizontal tables use fixed proportional columns, top-aligned wrapping and semantic row/column headers. Repeated headers and notes use the production pagination pipeline; ordinary and vertical table behavior is retained (vertical does not use fixed-width semantic headers). EPUB preserves the table with reflow styling.

```markdown
::: timeline 文獻紀年 {#chronology}
| 年代 | 事件 | 來源 |
| --- | --- | --- |
| 作者提供 | 作者提供 | 作者提供 |
:::
```

The optional component proof now contains all three families. Unit tests cover row arity, source order, references and header repetition; E2E checks gallery DOM and a 65-row multipage chronology for text completeness, actual bounds and repeated headers. Latest CI pending. These are typed table structures, not standalone data databases or automatic charts. Oversized indivisible rows and mixed-content grouping still require further work. No PDF/EPUB physical-output or human proof acceptance claimed.

## R5 — research relationships and catalogue records

CI #605 passed all earlier structured table tests, including the 65-row chronology. Three additional strict table schemas share the production table pagination, numbering, anchor resolution, and EPUB renderer:

| Directive | Required columns | Recommended author-supplied headers |
| --- | ---: | --- |
| research-model / 研究模型 | 4 | Hypothesis, explanatory variable, outcome variable, expected direction |
| artwork-record / 作品資料 / 作品资料 | 2 | Field, recorded value |
| edition-record / 版本資料 / 版本资料 | 3 | Field, edition description, evidence |

Research paths retain the order and direction explicitly stated by the author. They are a structured relationship matrix, not a generated SEM diagram or a statistical analysis. Artwork records preserve original values, empty fields, and uncertain rights information. Edition records distinguish recorded facts from their supporting evidence; no ISBN, provenance, date or rights status is inferred. Incorrect column counts use the existing lossless visible-source fallback. Horizontal print tables apply dedicated proportions, first-column row headers and repeatable column headers; vertical behavior and EPUB reflow use the existing pipeline. All six structured families are available in the optional component gallery, with fictitious proof data. Unit tests and browser assertions are submitted; latest CI and physical output proof are pending.

```markdown
::: research-model Hypothesis paths {#model:1}
| Hypothesis | Explanatory variable | Outcome | Direction |
| --- | --- | --- | --- |
| H1 | X | Y | To be tested |
:::
```

## R5 — explicit vector research diagrams

CI #617 passed all six earlier structured table families. The new model-diagram / 研究路徑圖 / 研究路径图 directive accepts explicit node and directed edge records. Nodes use a 3×3 grid (one-based column and row), unique ASCII identifiers and short plain-text labels. Edges are directed, labeled and listed in a numbered legend. The parser rejects duplicate coordinates, unknown nodes, reverse duplicate edges and paths intersecting unrelated node boxes. Invalid input remains visible as source. SVG is generated from escaped text and bounded geometry, not arbitrary author SVG or executable markup.

```markdown
::: model-diagram Conceptual relationships {#model:one}
node | X | 1 | 1 | Explanatory variable
node | M | 2 | 2 | Mediator
node | Y | 3 | 1 | Outcome
edge | X | M | H1: to be tested
edge | M | Y | H2: to be tested
edge | X | Y | H3: to be tested
:::
```

The production paginator measures a full-width diagram band with its caption and legend; narrow trim, vertical direction, pending floats, caption notes or inadequate height fall back to a complete textual node and edge description. Figure numbering and anchor resolution share the existing figure sequence. EPUB uses inline SVG and declares the SVG manifest property alongside MathML when applicable. The proof gallery includes an explicitly hypothetical graph. Unit and browser tests are submitted; latest CI pending. This is a bounded author-positioned graph, not automatic causal inference, SEM estimation, automatic graph layout, moderation-specific routing, or a guarantee against edge-edge crossings/legend marker collisions. No physical PDF or EPUB reader proof has been accepted yet.

## R5 — artwork and facsimile plates with descriptive records

CI #639 passed the preceding research diagram integration. Two paired plate directives, artwork-plate / 藝術圖版 / 艺术图版 and facsimile-plate / 史料圖版 / 史料图版, associate exactly one explicit image with author-supplied field/value records. Each subsequent pipe row must contain exactly two cells, with a nonempty field label; no header or separator is needed. Missing values are retained. The directive title may include a figure anchor; an explicit image caption is retained alongside that title. The figure receives ordinary figure numbering and reference resolution. Record runs participate in punctuation, indexing, font loading, footnote and inline-math handling.

```markdown
::: artwork-plate Catalogue entry {#plate:one}
![Author-provided alternative text](artwork.jpg)
| Material | Author-provided |
| Dimensions | |
| Rights | Unconfirmed |
:::
```

Horizontal body bands of at least 120 mm use measured 3:2 artwork or 1:1 facsimile grids and preserve image aspect ratio. If missing, too tall, narrow, vertical, note-bearing or incompatible with pending floats, the original image and splittable records are placed sequentially with a warning. Malformed source is kept as visible text. EPUB packages the same ordinary image and reflows its descriptive list. Preflight estimates PPI conservatively against the full content width, not the final measured image size; it is not a press proof. The component gallery uses explicitly fictitious synthetic image samples, not real artworks or historical originals. Unit and production gallery tests are submitted; latest CI pending. No automatic rights verification, arbitrary nested mixed blocks, synchronized cross-page plate record continuation or verified PDF/EPUB export is claimed.

## R5 — scholarly box continuation headings

CI #666 passed both jobs, including the paired artwork and facsimile gallery tests. Long authored semantic boxes now receive a repeated heading on the first committed text fragment on each subsequent physical page. Groups are tracked by their original prepared blocks, not the translated label, so adjacent boxes of the same type do not share continuation state. Probe and final markup use the same heading and spacing; same-page column changes do not repeat it. The continuation uses the original label and plain title without duplicating anchors, footnote references or index markers. EPUB remains continuous and does not insert print-only repetitions. A new E2E fixture checks multi-paragraph and same-kind consecutive boxes, actual text reconstruction, distinct anchors, title notes and overflow. Latest CI pending. This is continuation of authored text boxes, not complete grouping of arbitrary nested tables, code and images; mixed content still follows existing flow. No visual or physical print acceptance claimed.

## R5 — mixed-content scholarly box membership

CI #674 passed both jobs, including text-box continuation. An authored box containing ordinary figures, tables, display equations, code or rules now retains explicit group membership in the prepared manuscript. A box beginning with a nonparagraph component receives its own title before that component. Text-only box behavior is unchanged. The production renderer wraps mixed members with a restrained logical rule, and the paginator measures a continued heading inside the first mixed fragment on each new page, including split tables or code. The original order takes priority over independent image floats and cross-column placement; a mixed box is not eligible for the text-only case sidebar. Explicit spread and track placement within a mixed group warn and use ordinary figure flow. EPUB preserves the member styling without print-only repetitions. A new browser test verifies 48 source table rows, formula, figure, code, surrounding paragraphs, distinct group identities, title anchors and continuation headings. Latest integrated CI pending. This is an ordered ordinary mixed-content pilot, not arbitrary nested fenced directives, whole-group keep-together, wide-table splitting into horizontal panels or synchronized complex floating layout. Oversized elements may still require manual adjustment and preflight review. No physical PDF/EPUB acceptance claimed.

## R5 — 48 master-specific component profiles

CI #688 passed the preceding mixed-content integration. All 48 existing master IDs now map to individual horizontal component profiles: six treatments (classic, plain, rule, frame, band, archive), eight disciplinary emphases, measured padding and rhythm, artwork/record ratio, and model legend density. These rules are consumed by the shared bookClass/bookVars and actual measured print CSS; source content, numbering and references remain unchanged. The profile test checks full catalog coverage and distinct tuples; the production gallery test measures classic, minimal and band treatments in actual paginated output. A unique tuple is not proof of 48 visually independent designs. Vertical and EPUB styling remain unchanged, and facsimile retains its 1:1 grid. No scholarly elements are generated unless present in the manuscript. Latest CI, 48-master human proof, and PDF/EPUB output acceptance are pending. The next major priority is R6 page hierarchy and the remaining artwork redesigns, not more speculative generic components.

## R6 — set and volume contents hierarchy (first integration)

CI #700 passed both jobs for the R5 component profiles. R6 starts with the existing composed contents rather than a new independent page-number source. Set and volume rows now carry their scope on every physical page; the existing independent depth settings and actual chapter-page mapping remain authoritative. Part entries retain visible folios and leaders; quiet/grid/chart masters use subdued dotted or solid rules instead of suppressing the leader. Long titles can wrap while folios remain intact. Parent entries request keep-with-next when followed by a child, using the existing measured atom flow; this is best effort for oversized entries, not an absolute whole-group guarantee. Contents iteration permits up to eight passes and reports failure to stabilize. The new browser fixture checks the two scopes, independent depth, part locators, imported other-volume folio, long headings and real page mapping. Latest CI pending. The multi-volume cross-composition algorithm itself, complete per-master contents design review, title pages and remaining art work are still open. The Git tree API rejected the parent commit SHA as a base tree (422); no ref was changed by that attempt, so ordinary individual commits were used.

## R6.2 — master-specific contents profiles

CI #708 passed the preceding set/volume contents hierarchy tests. All 48 catalog identities now have explicit horizontal contents profiles with six treatments (traditional, aligned, quiet, catalogue, chapter-rule, section-rule), four font roles, line height, nested indentation, chapter and part spacing, folio width, visible dotted/solid/dashed leaders, and natural/aligned numbering. The shared bookClass/bookVars and print stylesheet apply these values in measurement and final output, to both set and volume contents. No change to source hierarchy or folio calculation. All profiles are individually specified; a distinct configuration is not evidence of an independently approved visual design. Vertical contents retain prior styling. Tests cover all 48 profile tuples and six representative measured layouts, including long headings, visible locators, bounds and original folio sequence. Latest CI pending; human visual review across the full collection and multivolume convergence remain open.

## R6.3 — preliminary and full title leaves

CI #720 passed both jobs for the preceding 48 horizontal contents profiles. Print projects now support optional half title, author-supplied series title and separate named volume title leaves, in that order before the existing full title. Each optional leaf begins on recto and has a blank reverse; the existing full-title/copyright pair is retained. Missing series or volume names never produce invented bibliographic information. Older projects default to all three additions off, and the controls persist on reload. Seven horizontal master-series title treatments change alignment, typographic weight, whitespace and rule geometry; preliminary pages use restrained heading sizes. Vertical full-title style and EPUB frontmatter remain unchanged (the new preliminary settings are print-only). The gallery exposes the real title leaves with ?titles. The browser test exercises seven series, six extra front leaves, hidden folios, actual contents mapping, body start/end folios and settings round-trip. Latest CI pending. No automatic fitting for arbitrarily long titles or author lists, independent 48-title visual approval or physical print proof is claimed.

## R6.3 — preliminary and full title leaves

The branch already included optional half-title, explicitly named series title, and volume title leaves, seven series-specific horizontal title treatments, UI controls and a real proof gallery option (`/masters/?master=psg-wenheng&titles`). CI #733 passed E2E including seven-series recto sequencing, blank versos, hidden folios, preservation of body numbering and saved settings, but failed the older project round-trip test due to three added default fields. Optional settings now preserve their absence in old projects and explicit values in new ones. A measured title-leaf preflight uses the production page geometry and marks oversized metadata as overflow with an actionable warning; text remains intact in markup but is not automatically reduced or split. Tests now assert no overflow on normal title proofs and explicit overflow for extreme title length. Latest integrated CI pending. Vertical title pages retain prior typography; print-only preliminaries do not alter EPUB. No physical PDF or human visual acceptance claimed.

## R6.4 — independent opening placement

CI #751 passed both jobs for the title leaf compatibility and overflow checks. Optional automatic part design maps seven horizontal series to five measured part structures with additional series-specific typography. Manual styles and the original default centered part are retained. Independent part recto preference inherits chapter recto when absent; optional prose recto inserts a blank before the first ordinary body leaf immediately following a dedicated decorated chapter opening when needed. Facing text, spread images and note continuation leaves are excluded. Physical chapter-page mapping includes inserted blanks. New settings are optional and round-trip through project serialization. Concurrent branch changes also add an inline chapter-opening mode and a final opening-heading overflow check; they are retained. New E2E verifies series mapping, legacy/manual styles, part recto, prose recto, settings and folios. Latest integrated CI pending. This is placement and typographic integration, not redesign or visual approval of the remaining 39 artworks; no physical PDF proof claimed.

## R6.4 — part and chapter opening flow

CI #751 passed the title page compatibility and overflow tests. The branch also received independent part-recto and post-opening body-recto settings and an automatic part style option during this work; these changes were retained after re-reading the concurrent UI revision. The new optional chapterOpening policy defaults to the existing dedicated illustrated master leaf. Inline mode instead uses measured chapter typography with body text on the same leaf, without independent opening art. Explicit settings are preserved on project round trip; vertical opening flow is unchanged. The final composer measures actual opening headings with physical leaf parity and flags out-of-area titles, without silently shrinking or removing text. The new E2E fixture checks both modes, part-intro separation, body recto policy, original content, persisted settings and actual folio mapping. Latest integrated CI pending. This is an alternate flow in the new master, not a return to legacy master revision. No new artwork designs, artwork collision detection or physical PDF acceptance are claimed.

## R6.5 — semantic front, body and back matter

CI #784 passed both jobs for the opening flow integration. New imports now classify 13 special section roles using explicit heading boundaries, Chinese and English aliases, and numbered appendix headings. Existing saved placement and explicitly chosen front/body/back regions remain authoritative; no migration reorders them. Introduction and conclusion default to unnumbered body matter; preface, foreword, editorial note, dedication and acknowledgements default to front matter; afterword and reference apparatus default to back matter. Acknowledgements may be explicitly placed at the end. Explicit author chapter numbers retain ordinary chapter treatment. Special headings use restrained in-flow typography instead of independent chapter artwork; EPUB carries semantic identity alongside its region. Tests cover ordinary lookalike titles, placement round trip, actual front/body/back folios and unnumbered headings. Latest integrated CI pending. No automatic creation of missing manuscript sections, change to existing manuscript content, individual 48-master matter design acceptance, or PDF/EPUB physical validation claimed.

## R6.6 — bibliography and appendix integration

CI #802 passed E2E but one historical cross-reference assertion expected the unnumbered introduction to be Chapter 1. The fixture now models the actual numbering map and expects the introduction title, while retaining ordinary chapter/figure/table references. The existing Citation.js/citeproc pipeline already contains 14 CSL style definitions; no new citation style or standards-conformance guarantee is introduced. Explicit author appendix designators namespace figures, tables, equations, numbered boxes and generated section numbers; the same labeler resolves cross-references. No automatic appendix letter is inferred. Bibliography paragraphs use the existing hanging indent; when an ordinary entry fits a fresh frame, prefer moving it intact rather than splitting at a page or column boundary. Oversized entries still use the existing splitter. Reference-heading detection is narrowed to semantic bibliography titles and exact 文獻/文献. New tests cover appendix anchors, 36 multipage bibliography entries, order, completeness and bounds. Latest integrated CI pending. CSL rendering conformance, unlettered appendix auto-numbering, physical print and EPUB reader validation remain outside this increment.

## R6.7 — professional index hierarchy and locators

CI #812 passed both jobs for R6.6 bibliography and appendix integration. The existing index uses manuscript marks and term matching, physical-page hits, stroke/pinyin sorting, optional volume labels and measured index pagination. This increment retains that pipeline and replaces the flattened two-level representation with a recursive hierarchy. The syntax `制度!治理!責任` preserves separate parent/child nodes; `甲→乙` is a redirect and `甲⇒乙` (or `甲=>乙`) is a related-entry reference. Substantive entries retain hits and descendants when a redirect conflicts, converting that redirect to a see-also reference. Missing targets, self-references and redirect cycles are warnings on the assembled index. Folio ranges now require both physical adjacency and consecutive Arabic or Roman numeric labels within one volume. UI preview follows the same tree; visual indentation is capped at four levels to protect column width. Existing stroke and pinyin data/order remain unchanged. Tests cover nested paths, reference diagnostics, nonconsecutive locators and 90 nested entries with two-volume locators in measured index leaves. Latest integrated CI pending. This is one configurable index per scope, not independent author/name/subject index collections; it does not implement repeated ancestor labels on each new index page, automated semantic indexing or EPUB-linked indexes. Actual PDF and human proof remain pending.

## R6.7 — index integrity follow-up

CI #828 passed both jobs for recursive index entries, cross-volume locators and see/see-also references. This follow-up retains the first explicit redirect target and preserves additional distinct targets as see-also links, deduplicating the primary target. It also flags an indivisible index or contents entry that cannot fit an empty frame, instead of silently treating the forced placement as successful. Preflight messages distinguish index and contents overflow. New E2E coverage checks duplicate redirect targets and a deliberately oversized index entry with its source text retained in markup. Oversized entries still require editorial adjustment; automatic splitting of a single long locator list is not implemented. Latest integrated CI pending. No multiple independently generated thematic indexes or physical print acceptance claimed.

## R6.8 — whole-set composition consistency

CI #838 passed both jobs for index integrity. The production typesetting hook now delegates to a testable shared whole-set composer. All volumes' contents, including the selected volume, are compared on each iteration; up to eight passes, with an explicit warning if the set fails to converge. Identical chapter text in different chapters no longer shares a cache key for chapter-tagged leaves. A book-wide index retains volume labels when front matter may repeat Roman folios, even if body pagination is continuous. Existing independent/continuous start-page semantics and physical parity are preserved. A two-volume E2E fixture exercises both paging modes, actual set-TOC rows against final contents, page mapping, parity and last-volume index placement. Latest integrated CI pending. This does not establish print/PDF or all 48 visual designs acceptance.
