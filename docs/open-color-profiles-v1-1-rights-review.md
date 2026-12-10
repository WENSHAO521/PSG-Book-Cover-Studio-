# Expansion release-rights review and integrated next batch

The FOGRA54 integrated pilot #48401738789 has concluded successfully, with same-byte digital, A2B (1617 patches, mean DE00 0.318812, P95 0.690199, max 1.300222), and two Custom PDF structural proofs. No physical or independent PDF/X certification. FOGRA45/46 first generation and FOGRA48 retry are pending at this checkpoint.

## Rights boundary

Fogra's official terms (https://fogra.org/en/downloads/work-tools/characterisation-data) permit free use and redistribution of unchanged characterization data with attribution, and mention third-party profile creation. The terms limit use of FOGRAxx to identification of the reference data, with no endorsement. These statements do not explicitly settle licensing of generated ICC output, including the contributing measurement organizations' rights. Argyll's official documentation (https://www.argyllcms.com/doc/ArgyllDoc.html) disclaims tool authors' claims over generated profiles but acknowledges the characterization data gatherer's and profile creator's rights. Argyll is a build-time tool here, not distributed as part of the web application. The exact installed sRGB mapping profile and its copyright notice remain to be verified; do not conflate it with other sRGB files.

Obtain written confirmation for the six specific reference datasets and independent ICC redistribution, attribution and proposed open license, including commercial distribution and profile modification. Official contact: https://fogra.org/en/contact (info@fogra.org). Draft inquiry below; not sent.

> We are developing an independent color management workflow for book production. We use your publicly available FOGRA45, 46, 48, 54, 56 and 57 characterization datasets unchanged as input to ArgyllCMS, generating our own experimental CMYK printer profiles rather than modifying or redistributing ECI profiles. May we distribute those independently generated ICC files with commercial and non-commercial software, including under a permissive open license (e.g. CC0 or another suitable license)? We will identify Fogra as the reference-data source, preserve any required contributor attribution, and expressly disclaim Fogra approval or certification. Please specify any restrictions, attribution requirements, and whether consent from other listed data contributors is necessary.

Until rights are confirmed, releaseAllowed=false and derivativeDistributionApproved=false remain mandatory. No license choice, binary release or formal registered OutputIntent is made by this checkpoint.

## Integrated next batch

Run FOGRA54/56/57 in an independent three-job matrix with full-sheet proof after the already demonstrated digital/A2B/Custom PDF sequence. Regeneration produces a new hash; no prior evidence is borrowed across hashes. FOGRA48 retry is already running separately and FOGRA45/46 are not duplicated. Only bounded summaries are emitted (no neutral sample arrays, reference measurements, ICC or PDF bytes). The exact installed mapping profile cprt and package copyright metadata are inspected separately. Build workflow and registry remain unchanged.
