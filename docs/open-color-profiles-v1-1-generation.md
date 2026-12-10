# Expansion 1.1 reference and generation plan

Run 48398128832 verified the official Fogra ZIP and all six members, each containing 1617 CMYK/Lab reference rows (9702 total). Exact metadata is pinned in evidence/expansion-reference-48398128832.json. TR003 and TR006 original APTech URLs returned HTTP 404, not successful downloads.

Provisional engineering caps: 300% for FOGRA56/57 (FOGRA51 parent), FOGRA54 270%, FOGRA48 260%, FOGRA45/46 300%. Generation target is ten percentage points below each cap, Max K 100%, same upstream GCR. These are deliberately conservative initial parameters, not certification, an ECI equivalent or approved press settings. Sources: https://fogra.org/en/downloads/work-tools/characterisation-data ; https://registry.color.org/profile-registry/ ; https://shop.proof.de/en/information/further-information/paper-white-of-proof-profiles/ .

Fogra permits free use and unchanged redistribution of reference data with attribution. ArgyllCMS documentation states author(s) make no claims on profiles created by their tool, while recognizing rights of the characterization data gatherer and profile creator: https://www.argyllcms.com/doc/ArgyllDoc.html . Do not infer a derivative ICC redistribution grant from these statements alone. Record source data and mapping profile rights separately; no new ICC binary is committed or enabled.

Run the plan-only tool:

```sh
python3 scripts/plan-icc-expansion.py FOGRA56 --archive /path/to/official.zip --srgb /path/to/sRGB.icm
python3 scripts/test-plan-icc-expansion.py
```

It verifies the exact archive/member hashes, RGB mapping header and generation parameters. It outputs a command plan, never executes colprof and always reports releaseAllowed=false. Independent runner probes installed ArgyllCMS version and mapping identity; if no suitable version is available, actual generation stays blocked. Preserve the existing builder's >=3.1.0 requirement. No production CI or runtime change.
