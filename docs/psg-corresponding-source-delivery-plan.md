# Corresponding-source delivery plan — review only

Status: NOT APPROVED FOR RELEASE. This is not a source offer or a legal conclusion.

## Delivery contract

For an approved deployed revision, the application legal center should expose a stable, revision-specific source location available to recipients without an account or additional charge. The location must actually deliver the reviewed corresponding source for that revision, not merely link to a moving main branch, a private repository, an expired CI artifact, or a different release. Review the applicable AGPL-3.0 sections 1, 6 and 13 and third-party terms before implementing the final offer.

Proposed delivery metadata:
- exact application Git commit and Git tree;
- SHA-256 of actual package manifest and lockfile;
- digest of reviewed corresponding-source archive or other approved source delivery set;
- build tools and scripts needed to generate, install and run the covered work;
- exact local package source and build recipes, where required;
- applicable original notices and documented exclusions;
- source URL, availability verification, publication approval and approved build digest.

Do not place unpublished review archives, font files, access tokens, or unrelated private data in a public artifact. A private GitHub setting does not itself resolve the application's existing AGPL obligations.

## Identified source scopes

| Scope | Existing evidence | Remaining review |
| --- | --- | --- |
| Application and build controls | Git tracked tree, package manifest, lockfile, Vite config, TypeScript, Worker, Wrangler | Determine precise source scope and approved revision; verify all required inputs and excluded material. |
| PSG Date / Name Parser | Four pinned source blobs and isolated build recipes; [48518497749](https://github.com/WENSHAO521/PSG-Book-Cover-Studio-/actions/runs/48518497749) reconstructs all four historical JS digests. Exact report: [parser source-set review](third-party-notices/psg-parser-source-set-review-48518497749.json). | Integrate reviewed source and reproducible package generation into actual release revision; rights and license undecided. Historical private package-byte reconstruction verified by [48519663249](https://github.com/WENSHAO521/PSG-Book-Cover-Studio-/actions/runs/48519663249); [exact metadata report](third-party-notices/psg-parser-package-rebuild-48519663249.json). No approved release package or public source offer yet. |
| PSG Brotli WASM | Pinned upstream 04947d5b2cbcf0487435d26d6598ea624a6b191b, Cargo manifests and fixed Rust/wasm-bindgen recipe | Retain applicable upstream, linked dependency, generated-code and toolchain evidence; determine required corresponding source and distribution terms. |
| Little CMS | Local lcms-wasm repack, exact archive hash and provenance, upstream source location | Verify exact underlying source revision and nested Little CMS submodule/source and build inputs; package contains precompiled WASM, provenance alone does not prove source completeness. |
| npm / CSL / fonts / art | Resource inventory, lockfile, notice collection | Review license-specific source, notices and asset obligations. Lockfile is not an archive of source nor a complete runtime SBOM. |
| Cloudflare Worker and assets | Declared source entry and local dist inventory | Verify actual deployed artifact and deployment source association; external build/deploy settings not inspected. |

The proposed manifest generator is a read-only evidence tool. It enumerates the tracked Git tree, binds manifest/config identities to a commit, and verifies local archive lock integrity. It does not create or upload a source archive, fetch dependency sources, grant a license, determine complete corresponding source, or prove public availability.

## Release gate

Before any source offer is displayed as fulfilled, require an approved exact release, a reviewed corresponding-source set, approved hosting, successful unauthenticated HTTP retrieval and digest verification, plus retention of previous release offers as required. Preserve the current release hold. No deployment is authorized by this plan.

## Little CMS independent rebuild and private package handoff — 2026-12-10

The exact accepted review source and workflows are retained on this candidate branch. [48524192680](https://github.com/WENSHAO521/PSG-Book-Cover-Studio-/actions/runs/48524192680) confirms dense colour and chunk equivalence (4,523,620 CMYK channel values); [48525090963](https://github.com/WENSHAO521/PSG-Book-Cover-Studio-/actions/runs/48525090963) confirms four candidate output digests on both Ubuntu runner images. These are newly built outputs, not historical upstream binary matches. [48525796354](https://github.com/WENSHAO521/PSG-Book-Cover-Studio-/actions/runs/48525796354) confirms private `@psg/lcms-wasm@1.0.5-review.1` archive reconstruction (187,610 bytes, SHA-256 `b156c28d9eb477c718a4d067850c554205b6932ea65b7ed040246e4ccbd8705b`), 15 installed file digests, ESM and WASM initialization and RGB identity. The two exact acceptance reports are retained in `third-party-notices/psg-lcms-package-review-48525796354.json` and `third-party-notices/psg-lcms-package-install-review-48525796354.json`; metadata artifact ZIP 16395545841 independently verified (1,936 bytes, SHA-256 `34314966b99779c46caeb783ae3b3fefb1bb03af123764b9f3312313e91219d1`, CRC passed). The upstream notices, wrapper inputs and provenance are included in the private package; linked/generated toolchain and full source scope remain under review. The copied workflows retain their isolated branch triggers and staging guard; they are not new main CI or a deploy path. The actual product dependency is not switched, the review tarball is not committed or published, and no license election or release approval is inferred. Use this record to avoid repeating completed review-only tests during final integration.
