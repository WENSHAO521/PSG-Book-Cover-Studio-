# Document font delivery review boundary — 2026-12-10

Scope: exact feature revision 3a29fa80c86b8674aa9757cb8a3d2a442a7b050c. Review-only, no license election, output authorization or public deployment.

## Existing controls verified from source

- `src/core/onlineFontAdmission.ts`: exact asset digest and conservative OS/2 fsType=0, cmap/name and descriptor checks. Admission is not publication approval.
- `src/core/onlineFontReference.ts`: bound npm SRI and manifest digest.
- `src/interior/epubFonts.ts`: local Fontsource OFL notices collected separately, selected WOFF2 resources.
- `src/interior/epubPinnedFonts.ts`: pinned resource selection and OFL notice, actual cmap checks in collector.
- `src/interior/epub.ts`: writes collected notices under META-INF/psg-font-licenses/.
- `src/interior/epubCheck.ts`: checks pinned CSS family, packaged WOFF2 and corresponding named OFL notice; checks WOFF2 signature. Does not reconstruct per-asset source hash and original license mapping for all fonts.
- `src/interior/epubFixed.ts`: requires at least one nonempty named license file if font assets exist; this alone does not establish coverage for each asset.
- `src/interior/epubFixedAudit.ts`: compares expected asset bytes and expected notice text against packed bytes. Fidelity to supplied inputs is not proof of their authority or one-to-one coverage.
- `src/ui/pdfFontAudit.ts`: resource embedding and ToUnicode diagnostic; explicitly not proof of expected glyph use/extraction. `src/ui/pdfFinish.ts` rejects unembedded fonts in electronic output. Neither diagnostic establishes license obligations of individual source families.
- `src/core/fontChecks.ts`: checks custom font fsType and license confirmation warning. Do not infer a grant from metadata alone.

## Next targeted implementation boundary

1. Establish a per-resource review manifest at the collector boundary: exact source package/version or local font ID, source asset digest, packaged asset path and digest, original notice digest, font-face identity and transformation status. Do not infer ownership or authorize missing notices.
2. Verify actual ZIP bytes, declared font manifest and CSS references, exact notice association, and fail negative fixtures (missing/swapped notice; substituted font bytes; unpinned online face; unreferenced or unexpected font). Exercise both reflow and fixed layout, preserving existing warnings/unsupported font behavior. Do not treat an OFL keyword or a single notice as all-family coverage.
3. Separate vector/searchable PDF, raster CMYK and image export scopes. Actual embedded font subset/name and license analysis is distinct from PDF resource presence. Review OFL document exception, RFN implications of modified font redistribution, IPA original replacement requirements and custom font authorization individually before selecting final delivery mechanism; do not assume every raster PDF must carry a font license or every font has identical terms.
4. Existing browser e2e collector checks are not final ZIP/PDF license audit; use focused fixtures rather than repeating historical full product builds.

Concept exclusion candidate `35339a4663008844287040b7ac452cbc393e11e8` is a separate reversible tree; no deletion in feature branch. Current candidate inventory 200 selected assets, 12 unresolved current image records; prior 60 remain historical evidence. Accepted run 48467398733 tested two masters, zero concept requests and zero HTTP failed responses. No final release certified.

Note 2026-12-11: the fixed-layout EPUB output (`src/interior/epubFixed*.ts`) has been removed. The `epubFixed` entries above describe the reviewed revision only; font provenance review now covers the reflowable EPUB.

ReleaseReady=false; distributionApproved=false.