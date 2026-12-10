# PSG Open Color Profiles 1.1

Issue #161. Baseline #157: 14 inventoried conditions, nine admitted for experimental trial only. The 1.1 expansion lists six further distinct printing conditions (FOGRA56/57 for coated book covers with matte/gloss OPP, FOGRA54/48/45/46 for web offset substrates). These are reference candidates only, not generated or admitted ICC profiles. Recover TR003/TR006 reference data and preserve the existing CRPC1/3/5 acceptance caps. FOGRA53/59 exchange spaces and same-condition TAC variants are excluded from the target count.

Source: https://fogra.org/en/downloads/work-tools/characterisation-data (official June 2024 archive). Fogra permits use and redistribution of unchanged characterization data with attribution. Separate review of derivative ICC rights, generator and mapping profile is required. No endorsement, certification, ECI equivalence or physical proof is implied.

```sh
python3 scripts/inspect-icc-expansion.py /path/to/FOGRA39_to_FOGRA60_v2.zip
python3 scripts/inspect-icc-reference.py /path/to/TR003.zip /path/to/TR006.zip
```

The independent verification runner attempts official downloads and reports bounded metadata and fingerprints only. No reference data, generated profiles or binary assets are committed or uploaded. Existing registry, export menu and production workflows remain unchanged. No admission until both rendering intents, ink caps, A2B fit, actual PDF output and full-sheet proof satisfy the existing evidence requirements. Unknown derivatives stay isolated.

Related #164 historical artifact verification run 48397509557: two sampled build archives contained eight retired ECI profiles each; the third contained none. This is a separate remediation issue (#163), not permission to redistribute old ICCs.
