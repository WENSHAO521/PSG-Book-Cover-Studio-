# Synthetic documentation migration review — 2026-12-10

Status: review only. No distribution approval, license election, asset removal, release or deployment.

## Scope and exact evidence

- Copyright alignment and image classification: `06ad1c7e802f3a74c18a53b88393b7f80bd64716`.
- Synthetic HTML source: `docs/project-introduction/synthetic-publication-samples.html`, corrected candidate `5a75f3b9ff95825aceffc9f890e822a9e1c496dd`, blob `66a7ae940b3eacce0ea5793f6f89fb1c3a5b6fbb`.
- Initial verification [48516521162](https://github.com/WENSHAO521/PSG-Book-Cover-Studio-/actions/runs/48516521162) failed the horizontal overflow assertion on `panel spine`. The corrected source makes the spine container horizontal with a column flex direction and sets vertical writing mode on individual children. It does not hide overflow.
- Corrected verification [48517049270](https://github.com/WENSHAO521/PSG-Book-Cover-Studio-/actions/runs/48517049270), workflow commit `66184896b0540a46ee9d5031de10c1cab8b3fa94`: pending at this checkpoint. Existing strict assertions retained.

## Historical assets must not be confused with replacements

| Current path | Original Git blob | Proposed treatment |
| --- | --- | --- |
| docs/colophon-comparison.png | a235e2c03b7e647d927f8d5a9f677b458337515c | Retire from current public documentation after replacement review; preserve historical evidence by exact identity. |
| docs/cover-masters/baseline/wenheng-classic-flapped.png | 692f9c77608e77ff442c18d11443c846ad42216f | Separate public illustration from historical engine regression evidence. Do not overwrite with a diagram or claim pixel equivalence. |

The initial successful tracked UTF-8 basename scan found three substantive references to the second asset:
- `docs/cover-masters/audit.md` line 13: historical editor capture, required for pixel comparisons.
- `docs/cover-masters/design-specification.md` line 39: visual baseline of original Wenheng.
- `docs/cover-masters/samples.md` line 9: historical visual comparison claim.

Other matches are resource inventory and historical compliance evidence, not publication links. Preserve those records verbatim. The scan does not prove absence of dynamic, directory-level, binary, or historical references. The cover master README also links to the baseline directory.

## Migration acceptance gates

1. Finish strict rendering checks and inspect both actual generated images. Record browser, dimensions, exact hashes and scope of reproducibility.
2. Use synthetic diagrams only for current explanatory documentation. They are not product screenshots or actual typesetting output.
3. For an actual regression reference, render a separate synthetic fixture through the real cover engine; pin fixture input, exact application revision, browser, fonts, viewport and image hashes. Do not compare different book content pixel-for-pixel or silently replace historical acceptance evidence.
4. If retiring current tracked originals, first review all references including directory-level links; update current explanatory references and resource inventory atomically. Keep historical claims clearly dated and exact identifiers preserved. Historical availability, repository exposure and any lawful archival arrangement require separate review; deleting current paths does not erase history.
5. Repeat resource audit, link validation and relevant visual regression checks. Keep release and distribution holds.

No approval of new asset licenses, third-party rights or old book redistribution is inferred. Existing source and image register remain unchanged.
