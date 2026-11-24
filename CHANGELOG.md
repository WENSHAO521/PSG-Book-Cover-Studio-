# Changes

## 0.2.0 development, phase 4

- Added a local-only direct export assistant and an export centre with four geometry modes.
- Added PDF, SVG, PNG, JPEG, TIFF and per-volume PDF ZIP exports with actual PDF audit reports.
- Verified explicit CropBox geometry in post-processing and retained browser print as a fallback.

## 0.2.0 development, phase 3

- Separated the project home from the editing workbench.
- Added live front-cover thumbnails, grid and list layouts, title and author search, sorting, status filters and project renaming.
- Changed the editor chrome to graphite and kept the brand colour for key actions.
- Defaulted the interface language to the browser locale with a persisted manual override.

## 0.2.0 development, phase 2

- Added effective DPI warnings for raster artwork placed on the cover, calculated from intrinsic image size and the actual contained dimensions in millimetres.
- Applied blocking preflight to standalone print HTML and checked all volumes before producing batch HTML.
- Preserved one project snapshot throughout batch rendering.

## 0.2.0 development, phase 1

- Added an IndexedDB project library with named projects, search, duplication, archive, trash and recovery.
- Added preservation of the old autosave and previous-project snapshot on the same browser origin. Migration keeps both legacy keys.
- Added bounded project history with recovery as a new copy.
- Added light and dark workbench palettes and adjustable project/property panels.
- Added Windows Chromium and PDF checks to CI.

Pending for the complete 0.2.0 release: licensed offline font packs and glyph audits, independent artwork templates, unified native/custom object editing, expanded brand/batch tools, new binding geometry, higher-fidelity single-click export, and verification of private Cloudflare entry and resource access.
