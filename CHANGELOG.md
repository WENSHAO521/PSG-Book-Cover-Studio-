# Changelog

全景印務 PSG Book Cover Studio. Copyright © 2026 Panorama Scholarly Group Limited.
Versions follow [Semantic Versioning](https://semver.org/). Dates are UTC.

## Unreleased

### Added
- 書末空白紙 (end blank leaf) in 正文排版 › 書末頁: the printed interior now ends with one blank leaf (two blank pages) after the last page, back matter and index included, so the reader does not turn straight onto the back cover. When the last page falls on a recto, its blank verso is added first, so there are always two blank pages after the back of the last printed leaf and the total stays even. The pages carry no folio or running head, are not counted in the body folio range (a following volume that continues the numbering starts where it did before), and are not flagged as consecutive blank pages in 品質檢查. The switch is on by default, also for saved projects without the setting: after the next typeset the page count written to the trim (and so the automatic spine width, preflight page check, colophon 印張 and print spec sheet) grows by two, or three when the parity page is also needed. Volumes whose page count was entered by hand keep it and show the usual 改用排版頁數 chip. The electronic PDF and EPUB get no blank leaf. Typeset results saved before this change are shown as out of date in 品質檢查.
- 贈書頁 (presentation leaf) in 正文排版 › 書前頁: an on/off switch with two modes. 留白手寫 prints 「＿＿惠存」, three writing rules, 「＿＿敬贈」 and a date line for the giver to fill in by hand (print only), or, under 手寫頁樣式, the same rules with no printed words (只有格線) or a single blank name line (只留名字線); 印好贈言 prints the recipient, inscription, giver and date as typed, and goes into print, fixed-layout PDF and EPUB. The leaf sits on a recto with a blank verso and no folio, either as the first leaf of the book or after the title page and colophon; labels follow the book language (繁、简、日、韓、English), and a trailing 惠存/敬贈 the user already wrote is not repeated. The extra leaf adds two pages, so page count and the automatic spine width update with it.
- J 典藏特裝: seven new cover masters (J1–J7, nos. 191–197), one per reference cover the user supplied of a set of special-edition history books, laid out like its reference (title position and scale, author and publisher placement, colours): 青布 (dark blue cloth, Song title left, a large faint running-script title watermark on the right), 輿圖 (a dense old map with double-line rivers, walled towns and small vertical place names under a single gold brush title column), 石刻 (a gold line panorama of an inscribed rock across navy dry-brush strokes, brush title top left), 海帆 (two staggered gold title rows over a line landscape with coloured junks), 拓字 (the title as huge silver rubbing characters on the left of orange cloth), 裂帛 (the red top sheet torn from top right to the left edge, revealing ruled text columns and a painting, title split) and 篆印 (the title as huge plain white characters on ochre cloth). Patterns, line drawings and the background text (classical place names, the public-domain Thousand Character Classic) are drawn in code; the characters carved on the J3 rock come from the book's own title, subtitle and keywords; the four whose reference covers carry a picture also place one public-domain (CC0) painting from the Metropolitan Museum's collection, tinted in a Dunhuang mineral colour (azurite, malachite or earth red) through a new `mineral` option on art zones. J1, J3 and J4 add a fine Dunhuang scrolling-vine or pearl-roundel band, also drawn in code. J4's lower picture is one of four line drawings, coloured junks, a walled city gate tower, a camel caravan or a pavilion landscape, chosen from the book's title, subtitle and keywords (junks when nothing matches); the other three stay hidden and can be switched on in 專業編輯, and the gold and emboss preset follows whichever one shows. The J masters' decorations now follow 專業編輯's hide, opacity and move settings. No publisher names, marks, calligraphy or artwork from the references are used. Each master has its own sample book and finish preset, and works for left- and right-bound covers.
- Interior paper stocks for the spine calculator now cover six regions, grouped in the 內文紙張 picker: mainland China (the nine existing stocks plus cream offset, Munken-type bulky, matt coated, 157 g coated, newsprint and dictionary paper), Taiwan and Hong Kong (道林、書紙、畫刊、雪銅, in 磅), Japan (上質紙、書籍用紙、嵩高紙、文庫用紙、coated, in 四六判 kg), Korea (모조지、미색 모조지、경량지、아트지、스노우지), Europe (woodfree, book wove, high-bulk, silk, gloss, bible paper) and the US and Canada (offset, natural hi-bulk, matte and gloss text, in lb with PPI). Each stock shows its surface, shade, approximate g/m² and per-leaf caliper. The chosen stock is saved as `spec.paper`, so stocks of the same caliper stay apart; older projects without it match by caliper as before. The print spec sheet names the stock with its region, g/m² and caliper.
- Publication acceptance run (`publication-acceptance` CI job on `test/publication-acceptance*` branches or manual dispatch; see `docs/publication-acceptance.md`): every selectable cover, left- and right-bound, compares the native PDF with the CMYK raster PDF panel by panel; every interior master sets a 24-chapter synthetic long manuscript and checks preview against print page by page (text and line breaks at two zoom levels), paragraph fidelity, overflow, and the colour, monochrome and mixed native PDFs (page count, size, per-page text, neutral grey).
- Korean trim sizes (신국판、국판、크라운판、4×6판、4×6배판) in 全球常用尺寸.

### Fixed
- Interior preview zoom no longer changes line breaks. The 正文排版 preview scaled pages with CSS `zoom`, which made Chromium re-wrap text at the scaled glyph widths: with a 24-chapter manuscript every one of the 13 masters showed 125–360 paragraphs breaking differently from the print DOM at 68% and 40%, and some full pages showed an extra line spilling past the text block that the PDF does not have. Pages are now laid out at actual size and scaled with `transform`, so the preview wraps exactly like the output.
- SVG pictures in Word manuscripts import as SVG. Word stores an SVG picture with a low-resolution PNG fallback, and the Word import read only the fallback, so those figures printed blurry. The import now finds the SVG original behind each fallback (matched by content, not order) and keeps the PNG only when there is none.
- CMYK cover PDFs no longer squash the spine authors. The raster pass copies each box's size from `getComputedStyle`, which prints three decimals, while Chromium lays out in 1/64 px: a 221.65625px spine author block came back as 221.656px and laid out one unit short, so the longest author line wrapped and 「陳霏霏　編著」 piled into an extra column on right-bound covers (every template at an 18.4 mm spine). Copied sizes are now snapped back to the exact layout unit.
- SVG figures stay vector on black-and-white interior pages. Monochrome and mixed output turned images grey with a CSS `grayscale` filter, and Chromium rasterises any filtered image when it prints, so SVG charts and line art came out soft in the PDF. SVG images on black-and-white pages now get their colours converted to neutral grey in the SVG source itself (attributes, inline styles and `<style>` rules) and skip the filter; only bitmaps embedded inside an SVG are still filtered.
- Element names no longer show internal keys. The 專業編輯 layer list and the 特殊工藝 element table showed decorative layers as raw keys such as `deco:shadow・` and `deco:print・`; all 17 decorative layers now have names (裝飾・書影格線、裝飾・版畫山、裝飾・雲雷紋…). Structure elements (框線、色塊、飾線、點題字、圖框線) and the second barcode (全套 ISBN 與條碼) now read the same in both panels, and the finish preflight and finish notes name legacy targets (封面書名、書脊作者…) instead of codes like `title`. An unknown key falls back to a generic name, and a test renders every master and fails when an element has no name.
- Reflowable EPUB images: SVG and WebP figures and chapter-opening images are now packaged as high-resolution PNG on a white background (SVG at least 1600 px wide, long edge at most 3200 px). Several reading systems, including web-based readers, showed SVG in `<img>` as a broken image because they serve archive entries without the `image/svg+xml` type; WebP is not a core media type before EPUB 3.3. PNG and JPEG images are packaged as before. A figure that cannot be converted now stops the export with its file name instead of producing a broken image.

### Removed
- Fixed-layout EPUB (固定版式 EPUB): the 預覽固定版式 and 下載固定版式 EPUB buttons, the page-by-page preview, the packager and its audit, math, CSS and rights modules (`src/interior/epubFixed*.ts`), and the fixed-page font role in the EPUB font collector. The reflowable EPUB, the electronic PDF, print and CMYK output are unchanged. Projects never stored a fixed-layout setting, so saved projects open as before. Use the electronic PDF where the printed page layout must be kept.

## 2.0.0 — 2026-12-10

First formal release under Panorama Scholarly Group Limited.

### Components and dependencies
- Four PSG components replace external binaries and unlicensed parser packages. Each one is installed from `vendor/psg-*-1.0.0.tgz` and rebuilt from pinned sources (`packages/`, `scripts/psg-packages/`):
  - `@psg/date-parser` 1.0.0 and `@psg/name-parser` 1.0.0 (AGPL-3.0-only) take the `@citation-js/date` / `@citation-js/name` slots through npm `overrides`; citation output is unchanged.
  - `@psg/brotli-wasm` 1.0.0, a PSG build of brotli-dec-wasm 2.3.2 (Rust 1.94.0, wasm-bindgen 0.2.114), replaces the npm `brotli-dec-wasm` binary for WOFF2 import. The upstream licences and crate notices are kept.
  - `@psg/lcms-wasm` 1.0.0, a PSG rebuild of lcms-wasm 1.0.5 / Little CMS (Emscripten 3.1.73), replaces `vendor/lcms-wasm-1.0.5-psg.tgz`. All 4,523,620 compared CMYK channel values match the previous engine.
- Rebuilt outputs match the accepted digests byte for byte. The packer refuses any other bytes (`packages/psg-release-manifest.json`).
- 昭源黑體／昭源宋體 now come from the authors' official web font packages (`chiron-*-webfont-truetype`) instead of the Fontsource repackage.

### Legal and licensing
- Copyright holder is **Panorama Scholarly Group Limited** for PSG's own original work. Third-party code and assets keep their own rights. The historical 全景印務 attribution and the NOTICE section 7 terms stay unchanged.
- New Legal Center at `/legal/`, generated from each production build. It lists every bundled npm component with its original licence files, fonts, ICC profiles, CSL styles, Met CC0 artwork, the PSG components and their upstream sources. It also serves the complete corresponding source archive for the deployed commit, plus source for the copyleft third-party components.
- citeproc 2.4.63 is used under its AGPL v3 option (`docs/licensing-decisions.md`).
- App header and library footer link to the Legal Center.

### Product features in this release
- G 文學書衣 6 cover masters (161–166) and the 宋韻圖文 interior template `psg-cn-songya` (PR #168).
- PSG Print Engine: bounded font embedding and physical-output regression (PR #166).
- PSG Open Color Profiles 1.1: isolated generation and integrated proof (PR #165).
- Resource compliance 1.0: provenance inventories, ICC/PDF/archive audits and notice collection (PR #164, #167).
- Retired the unused concept thumbnails `public/masters/concept/m01–m48.png`.

### Removed
- The temporary `npm run deploy` release hold and its verifier. Deployment is gated by review and merge to `main`.
- Review-only GitHub workflows (`verify-psg-lcms-*`) and review-only scripts and configs bound to the replaced dependencies. Acceptance evidence stays under `docs/`.
- Dependencies `brotli-dec-wasm`, `lcms-wasm` (local repack) and `@fontsource-variable/chiron-*`.

### Known issues (non-blocking, next release)
- `e2e/editorial-masters.spec.ts`: the 美式智庫 (`psg-us-chicago`) comparison sheet reports its completeness marker outside the last body page. This also fails on `main` before 2.0.0 (e68c72c). The template itself renders and paginates normally.

## 1.1.0 and earlier

Development releases before the PSG formal release. See Git history and merged pull requests #1–#160.
