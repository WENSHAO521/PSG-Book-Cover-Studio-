# Print Engine flap and typography parity: results and fixes (2026-12-10)

Refs #162. Evidence: `docs/evidence/print-parity-matrix-2026-12-10.json`.

## What was measured

`e2e/print-engine-pdf-compare.spec.ts` was run for all 34 selectable cover templates with flaps at
300 DPI. Four of them (classic, pcm-c-jiandu, pcm-f-yuemen, pcm-g-songyun) were also run as
paperback at 300 DPI and with flaps at 600 DPI, for 42 runs in all. Each run exports the real
browser PDF and the real FOGRA51 CMYK raster PDF from the same synthetic CJK and Latin book. Both
PDFs are then rendered with Poppler.

Each panel is thresholded at its own ink/paper midpoint. The script searches shifts up to 0.25 mm
for the best overlap and records that shift. Overlap (IoU) also drops with tone, antialiasing and
image resampling, so only the shift is a geometry measure. The low-IoU panels were then checked
by eye, side by side.

## Results

- Every panel's best shift is 0.085 mm or less at 300 DPI (one device pixel) and 0.042 mm or less
  at 600 DPI. The proposed threshold is 0.25 mm.
- The one larger value, pcm-c-jiandu front at 300 DPI, is a uniform image block where the overlap
  is flat across shifts. At 600 DPI the same panel measures 0.042 mm.
- The earlier low flap IoU (0.41 and 0.55 in the #156/#157 baseline) is tone and antialiasing. The
  flaps line up, and line counts and wrapping are identical.

## Real differences found, now fixed

1. **Title size differed between native print and CMYK** (pcm-d-chuangjing, pcm-c-huayi and
   others that use the layout-engine text stack). `TextStack` lowers its scale `k` when the stack
   overflows. That overflow could be measured with fallback fonts before the real fonts loaded.
   `k` never came back up, so the editor and the native PDF kept a title 7% smaller (18.93 pt)
   than the freshly mounted CMYK raster (20.37 pt), and every line below it moved.
   `src/cover/layout/render.tsx` now includes the font version in the stack signature, so `k`
   starts again from 1 after fonts load. After the fix, all 34 templates give identical
   auto-fit sizes in both paths. `e2e/print-fit-parity.spec.ts` covers chuangjing, songyun and
   classic, and it fails without the fix.
2. **Classic (文衡) clipped long Latin titles.** At the 40% size floor, "Governance and
   Institutions" was still cut to "Governance and Instit" in both outputs. The engine preflight
   does not check this element. `src/template/classicFit.ts` now wraps such a line to at most two
   lines at the largest size that fits (starting from 70%) instead of clipping it. Lines that fit
   are unchanged. Covered by `e2e/classic-title-wrap.spec.ts`.

## Not in scope here

- Tone differences between the vector PDF and the CMYK raster come from the colour conversion,
  not from layout.
- In pcm-g-xuege the CMYK raster shows blocky noise in the dark sky of the artwork. That is an
  image-quality question for the raster or compression path, and it is not a layout difference.
- No original user manuscript was used. Only the synthetic fixture was used, and no manuscript or
  font file was uploaded.
