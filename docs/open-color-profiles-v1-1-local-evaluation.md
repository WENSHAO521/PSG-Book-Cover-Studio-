# Isolated generation and digital evaluation

Reference and plan verification #48398658470 passed all five tests and six plans. Ubuntu 24.04 ArgyllCMS 3.1.0+repack-1build4, tool and sRGB mapping fingerprints are pinned in expansion-toolchain-48398658470.json. This records identity, not clearance for distribution.

The local generation wrapper rechecks exact archive, reference member, mapping and executable fingerprints; runs txt2ti3, colprof and profcheck without shell interpolation; checks CMYK printer header, size and fingerprint; writes only to a new directory outside the checkout. Explicit local-evaluation mode is required. Fogra's free-use statement supports this isolated evaluation; no derivative redistribution approval is asserted. Do not upload the generated profile, reference data or logs containing measurements. The independent matrix uses temporary runner storage only and removes it at job end.

The browser test consumes the temporary manifest and profile via an intercepted test-only route, verifies their fingerprint and executes the existing application's Little CMS WASM and pure-K postprocessing. Both relative and perceptual intents use the existing sampled proof, acceptance TAC and Max K limits, and quantization tolerance. No clipping, no runtime registration. A sample pass is not an entire-LUT bound, physical proof, A2B fit or PDF/X certification. The generated copyright tag is experimental local evaluation only, not CC0.

Commands for authorized local evaluation on the pinned toolchain:

```sh
python3 scripts/generate-icc-expansion-local.py FOGRA56 --archive /path/to/official.zip --srgb /usr/share/color/argyll/ref/sRGB.icm --output /path/outside/checkout/new-candidate --local-evaluation
PSG_ICC_EXPANSION=1 PSG_ICC_EXPANSION_DIR=/path/outside/checkout/new-candidate PSG_ICC_EXPANSION_REPORT=/path/outside/checkout/digital.json npx playwright test e2e/icc-expansion-local.spec.ts --project=desktop
```

The new six-condition matrix is verification only. Results are pending; no new binary or admission is committed. Existing nine experimental trial conditions remain unchanged. Separate A2B characterization, actual output, full-sheet regression and release-rights review remain mandatory.