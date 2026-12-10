#!/usr/bin/env python3
"""Collect candidate third-party notices from an installed, locked dependency tree.

Outputs a review bundle, not a license clearance or deployable legal notice.
"""
import argparse
import hashlib
import json
from pathlib import Path
import re
import sys
from brotli_review_notices import PACKAGE as BROTLI_REVIEW_PACKAGE, MAX_PINNED_NOTICE, exact_notice_rows

from composite_review_notices import PINS as COMPOSITE_PINS, collect_pinned
from katex_review_notices import SLOT as KATEX_SLOT, collect_katex

ROOT = Path(__file__).resolve().parents[1]
LEGAL = re.compile(r"^(licen[cs]es?|copying|copyright|notice|ofl|third[-_ ]party[-_ ]notices?)(?:[._ -].*)?$", re.I)
MAX_DOC = 4 * 1024 * 1024
UPSTREAM_PROVENANCE = 'docs/third-party-notices/provenance.json'
LCMS_CORE = {
    "slot": "node_modules/lcms-wasm",
    "version": "1.0.5",
    "lockIntegrity": "sha512-7Zl0TivhTVJMf2aU8aAoIvzH4E+MO5aAh/cBeQettFAm4UEFrQVKcAlXbK2U3dFDvWw19V0Fu8iFVDdbUstT9w==",
    "wasmSha256": "dbcbee3fb3a49459a60bb6b29d6ab25fe7c219b0cc0c2b9579c0cc78f7390ddd",
    "wrapperNoticeSha256": "0ab16b2bfb8b51ce0889f89b59724f9f8f15a5af5d32965f75b7949010fe0383",
    "sourceCommit": "c2a54017d73080f97c5cd34a78ff2fb51564aade",
    "localPath": "docs/third-party-notices/little-cms-c2a5401-LICENSE.txt",
    "sha256": "6dbd60437f8ef91d8de1f08ad75882547fd4931bfcc3566a0735f28db1484d31",
    "bytes": 1080,
}
CITEPROC = {
    "slot": "node_modules/citeproc",
    "version": "2.4.63",
    "declaredLicense": "CPAL-1.0 OR AGPL-1.0",
    "integrity": "sha512-68F95Bp4UbgZU/DBUGQn0qV3HDZLCdI9+Bb2ByrTaNJDL5VEm9LqaiNaxljsvoaExSLEXe1/r6n2Z06SCzW3/Q==",
    "entrypointSha256": "55abba1a8b8b48c14323fd053f9646013b4b7a0c977938064ecf5195a502b9f1",
    "licenseSha256": "b96ca8e1716f93449b480083c7510c18d129fa9afa4644d62c6347c06177ce30",
    "sourceCommit": "73bc1b44bc7d54d0bfec4e070fd27f5efe024ff9",
    "localPath": "docs/third-party-notices/citeproc-2.4.63-LICENSE.txt",
}
LOCAL = (
    "LICENSE", "NOTICE", "src/icc/open-v2/LICENSE-CC0-1.0.txt",
    "src/fonts/brush/OFL.txt", "src/fonts/brush/README.md",
    "src/fonts/chuanming/IPA_Font_License_Agreement_v1.0.md",
    "src/fonts/chuanming/README.md", "vendor/README.md",
    "src/cover/masters/art/provenance.json",
)


def safe_under(root, rel):
    path = root / rel
    if Path(rel).is_absolute() or ".." in Path(rel).parts or not path.resolve().is_relative_to(root.resolve()):
        raise ValueError("Unsafe resource path: " + rel)
    for parent in [path, *path.parents]:
        if parent == root:
            break
        if parent.is_symlink():
            raise ValueError("Symlink resource path: " + rel)
    return path


def collect(root, output):
    root = root.resolve()
    if output.exists() or output.is_symlink() or output.resolve().is_relative_to(root):
        raise ValueError("Choose a new output directory outside the checkout")
    lock = json.loads((root / "package-lock.json").read_text(encoding="utf-8"))
    output.mkdir(parents=True)
    files, packages, findings = [], [], []
    upstream = {}
    provenance_path = safe_under(root, UPSTREAM_PROVENANCE)
    if provenance_path.exists():
        provenance = json.loads(provenance_path.read_text(encoding='utf-8'))
        if provenance.get('schemaVersion') != 1:
            raise ValueError('Unknown upstream notice provenance schema')
        for candidate in provenance['noticeEvidence']:
            key = 'node_modules/' + candidate['package']
            if key in upstream:
                raise ValueError('Duplicate upstream notice candidate: ' + key)
            upstream[key] = candidate

    def read_bounded(rel, max_doc=MAX_DOC):
        source = safe_under(root, rel)
        if not source.is_file() or not 0 < source.stat().st_size <= max_doc:
            raise ValueError("Missing, empty or oversized notice: " + rel)
        return source.read_bytes()

    def store(rel, data, evidence=None):
        digest = hashlib.sha256(data).hexdigest()
        dest = output / "documents" / digest
        dest.parent.mkdir(exist_ok=True)
        if not dest.exists():
            dest.write_bytes(data)
        row = {"source": rel, "sha256": digest, "bytes": len(data), "file": "documents/" + digest}
        if evidence is not None:
            row["evidence"] = evidence
        files.append(row)
        return row

    def copy(rel, *, max_doc=MAX_DOC, expected=None):
        data = read_bounded(rel, max_doc)
        if expected is not None and (hashlib.sha256(data).hexdigest() != expected["sha256"] or len(data) != expected["bytes"]):
            raise ValueError("Notice changed during collection: " + rel)
        return store(rel, data)

    for rel in LOCAL:
        try:
            copy(rel)
        except (OSError, ValueError) as exc:
            findings.append({"code": "local-notice-unavailable", "path": rel, "detail": str(exc)})

    for rel, locked in sorted(lock["packages"].items()):
        if not rel or locked.get("dev"):
            continue
        folder = safe_under(root, rel)
        row = {"path": rel, "version": locked.get("version"), "declaredLicense": locked.get("license"),
               "optional": bool(locked.get("optional")), "notices": [], "status": "review-required"}
        packages.append(row)
        if not folder.is_dir():
            row["status"] = "optional-not-installed" if row["optional"] else "missing-required-package"
            if not row["optional"]:
                findings.append({"code": row["status"], "path": rel})
            continue
        try:
            installed = json.loads(safe_under(root, rel + "/package.json").read_text(encoding="utf-8"))
            row["installedVersion"] = installed.get("version")
            row["installedLicense"] = installed.get("license")
            if row["installedVersion"] != row["version"] or row["installedLicense"] != row["declaredLicense"]:
                findings.append({"code": "package-metadata-mismatch", "path": rel})
            if rel == BROTLI_REVIEW_PACKAGE:
                exact = exact_notice_rows(root, locked)
                for notice in exact:
                    row['notices'].append(copy(notice['source'], max_doc=MAX_PINNED_NOTICE, expected=notice))
                row['noticeOrigin'] = 'exact-retained-nested-review-package'
                row['status'] = 'nested-notice-candidate-review-required'
                continue
            if rel == KATEX_SLOT:
                verified = collect_katex(locked, installed, read_bounded)
                for source, data, evidence in verified:
                    row["notices"].append(store(source, data, evidence))
                row["noticeOrigin"] = "pinned-program-and-compiled-font-notice-candidate"
                row["status"] = "font-notice-scope-review-required"
                continue
            if rel in COMPOSITE_PINS:
                verified = collect_pinned(rel, locked, installed, read_bounded)
                for source, data, evidence in verified:
                    row["notices"].append(store(source, data, evidence))
                row["noticeOrigin"] = "pinned-composite-package-and-source-notices"
                row["status"] = "composite-notice-scope-review-required"
                continue
            for p in sorted(folder.iterdir()):
                if LEGAL.fullmatch(p.name) and p.is_file():
                    row["notices"].append(copy(p.relative_to(root).as_posix()))
            if rel == CITEPROC["slot"]:
                if (locked.get("version") != CITEPROC["version"] or
                        locked.get("integrity") != CITEPROC["integrity"] or
                        locked.get("license") != CITEPROC["declaredLicense"] or
                        installed.get("name") != "citeproc" or
                        installed.get("version") != CITEPROC["version"] or
                        installed.get("license") != CITEPROC["declaredLicense"]):
                    raise ValueError("citeproc release identity mismatch")
                entry = safe_under(root, rel + "/citeproc_commonjs.js")
                original = safe_under(root, CITEPROC["localPath"])
                if (not entry.is_file() or not 0 < entry.stat().st_size <= MAX_DOC or
                        hashlib.sha256(entry.read_bytes()).hexdigest() != CITEPROC["entrypointSha256"] or
                        not original.is_file() or original.stat().st_size != 1017 or
                        hashlib.sha256(original.read_bytes()).hexdigest() != CITEPROC["licenseSha256"] or
                        not any(n["sha256"] == CITEPROC["licenseSha256"] for n in row["notices"])):
                    raise ValueError("citeproc source or original LICENSE identity mismatch")
                row["status"] = "license-election-review-required"
                row["noticeOrigin"] = "package-root-matches-exact-upstream-license"
                row["licenseEvidence"] = {"sourceCommit": CITEPROC["sourceCommit"],
                    "textualOptions": ["CPAL-1.0-or-later", "AGPL-3.0-or-later"],
                    "metadataDiscrepancy": True, "selectedLicense": None}
            if rel == LCMS_CORE["slot"]:
                if (locked.get("version") != LCMS_CORE["version"] or
                        locked.get("integrity") != LCMS_CORE["lockIntegrity"] or
                        installed.get("name") != "lcms-wasm" or installed.get("version") != LCMS_CORE["version"] or
                        installed.get("license") != "MIT" or locked.get("license") != "MIT"):
                    raise ValueError("Little CMS installed release identity mismatch")
                wasm = safe_under(root, rel + "/dist/lcms.wasm")
                if (not wasm.is_file() or not 0 < wasm.stat().st_size <= 16 * 1024 * 1024 or
                        hashlib.sha256(wasm.read_bytes()).hexdigest() != LCMS_CORE["wasmSha256"] or
                        not any(n["sha256"] == LCMS_CORE["wrapperNoticeSha256"] for n in row["notices"])):
                    raise ValueError("Little CMS WASM or wrapper notice identity mismatch")
                row["notices"].append(copy(LCMS_CORE["localPath"], expected=LCMS_CORE))
                row["noticeOrigin"] = "package-root-plus-exact-core-source-notice-candidate"
                row["status"] = "core-notice-scope-review-required"
                row["coreSourceCommit"] = LCMS_CORE["sourceCommit"]
            if not row["notices"]:
                candidate = upstream.get(rel)
                if candidate is None:
                    findings.append({"code": "no-root-notice-document", "path": rel})
                else:
                    # An exact upstream candidate is review evidence, not a claim that
                    # the published package contained a root license or is cleared.
                    if (candidate["version"] != row["version"] or
                            candidate["version"] != row["installedVersion"] or
                            candidate["declaredLicense"] != row["declaredLicense"] or
                            candidate["declaredLicense"] != row["installedLicense"] or
                            not locked.get("integrity") or
                            candidate["lockIntegrity"] != locked["integrity"] or
                            not re.fullmatch(r"[0-9a-f]{40}", candidate["commit"]) or
                            not re.fullmatch(r"[0-9a-f]{40}", candidate["gitBlob"])):
                        raise ValueError("Upstream notice release identity mismatch: " + rel)
                    notice_path = candidate["localPath"]
                    if not Path(notice_path).is_relative_to("docs/third-party-notices"):
                        raise ValueError("Upstream notice outside evidence directory")
                    src = safe_under(root, notice_path)
                    if not src.is_file() or not 0 < src.stat().st_size <= MAX_DOC:
                        raise ValueError("Invalid upstream notice document")
                    data = src.read_bytes()
                    blob = hashlib.sha1(b"blob " + str(len(data)).encode("ascii") + b"\0" + data).hexdigest()
                    if blob != candidate["gitBlob"]:
                        raise ValueError("Upstream notice Git blob mismatch: " + rel)
                    row["notices"].append(copy(notice_path))
                    row["noticeOrigin"] = "exact-upstream-candidate-not-package-root"
                    row["upstreamEvidence"] = candidate
                    row["status"] = "upstream-notice-candidate-review-required"
        except (OSError, ValueError, TypeError) as exc:
            findings.append({"code": "package-notice-unavailable", "path": rel, "detail": str(exc)})

    report = {"schemaVersion": 1, "status": "candidate-review-only",
              "lockfileSha256": hashlib.sha256((root / "package-lock.json").read_bytes()).hexdigest(),
              "packages": packages, "documents": files, "findings": findings,
              "limitations": ["Non-dev lockfile entries include optional/platform packages; not a bundle SBOM.",
                              "Root notices, exact-version upstream candidates, pinned composite notices, KaTeX font notice candidates, and pinned nested Brotli review notices are collected; other nested notices, SPDX choices, attribution and source obligations need review.",
                              "Collected bytes are not certified as the complete license or approved for publication.",
                              "No production deployment or source change."]}
    (output / "index.json").write_text(json.dumps(report, indent=2, ensure_ascii=False) + "\n", encoding="utf-8")
    return report


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--output", required=True, type=Path)
    parser.add_argument("--strict", action="store_true", help="Fail on reported collection gaps; not a legal gate.")
    args = parser.parse_args()
    try:
        report = collect(ROOT, args.output)
        print(json.dumps({"status": report["status"], "packages": len(report["packages"]),
                          "documents": len(report["documents"]), "findings": report["findings"]}, indent=2))
        return 1 if args.strict and report["findings"] else 0
    except (OSError, ValueError, KeyError, TypeError) as exc:
        print(f"Notice collection failed: {exc}", file=sys.stderr)
        return 2


if __name__ == "__main__":
    sys.exit(main())
