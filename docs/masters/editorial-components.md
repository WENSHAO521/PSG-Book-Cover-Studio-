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
