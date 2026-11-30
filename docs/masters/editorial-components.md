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
