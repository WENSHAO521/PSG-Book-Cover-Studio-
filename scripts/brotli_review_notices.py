"""Exact, review-only nested notices for the isolated local Brotli candidate.

No license election, deployment authorization, or complete linked SBOM claim.
"""
import base64
import hashlib
import json
from pathlib import Path

PACKAGE = "node_modules/@psg/brotli-wasm"
VERSION = "2.3.2-review.1"
ARCHIVE = "vendor/psg-brotli-wasm-2.3.2-review.1.tgz"
RETAINED = "docs/third-party-notices/brotli-dec-wasm-2.3.2-rust/retained-byte-original.json"
RETAINED_SHA = "f83a5f1486471bb4a9bbee00da8173a1937e3efd9845c33144dc27664657671e"
INSTALL = "docs/third-party-notices/brotli-dec-wasm-2.3.2-rust/local-install-review.json"
INSTALL_BLOB = "013f090092487abdf9f924b1371ff8542ab293f2"
MAX_PINNED_NOTICE = 16 * 1024 * 1024


def require(ok, message):
    if not ok:
        raise ValueError(message)


def safe_file(root, rel):
    root = root.resolve()
    relative = Path(rel)
    require(not relative.is_absolute() and ".." not in relative.parts, "Unsafe notice path: " + rel)
    p = root / relative
    require(p.resolve().is_relative_to(root), "Notice escapes checkout: " + rel)
    for parent in (p, *p.parents):
        if parent == root:
            break
        require(not parent.is_symlink(), "Symlink notice path: " + rel)
    require(p.is_file(), "Missing notice or evidence: " + rel)
    return p


def sha(data):
    return hashlib.sha256(data).hexdigest()


def git_blob(data):
    return hashlib.sha1(b"blob " + str(len(data)).encode("ascii") + b"\0" + data).hexdigest()


def exact_notice_rows(root, locked):
    """Return exact retained notice rows; fail if identity, file list or bytes differ."""
    raw = safe_file(root, RETAINED).read_bytes()
    require(sha(raw) == RETAINED_SHA, "Retained evidence SHA-256 mismatch")
    report = json.loads(raw)
    install_raw = safe_file(root, INSTALL).read_bytes()
    require(git_blob(install_raw) == INSTALL_BLOB, "Install evidence Git blob mismatch")
    install = json.loads(install_raw)
    require(all(e.get("releaseReady") is False and e.get("distributionApproved") is False
                for e in (report, install)), "Review-only invariant")
    require(install["package"] == "@psg/brotli-wasm" and install["version"] == VERSION,
            "Unexpected historical package identity")
    meta = json.loads(safe_file(root, PACKAGE + "/package.json").read_bytes())
    require(meta["name"] == "@psg/brotli-wasm" and meta["version"] == VERSION and
            meta.get("private") is True and meta.get("license") == "SEE LICENSE IN THIRD-PARTY-NOTICES.md",
            "Unexpected installed review package")
    require(locked.get("version") == VERSION and locked.get("resolved") == "file:" + ARCHIVE and
            locked.get("integrity") == install["lockIntegrity"], "Review package lock identity mismatch")
    archive = safe_file(root, ARCHIVE).read_bytes()
    require("sha512-" + base64.b64encode(hashlib.sha512(archive).digest()).decode() == locked["integrity"],
            "Local tarball integrity mismatch")
    rows = [f for f in report["files"] if f["path"].startswith("LICENSES/") or
            f["path"] == "THIRD-PARTY-NOTICES.md"]
    require(len(rows) == 19 and len({f["path"] for f in rows}) == 19, "Unexpected notice inventory")
    expected = {f["path"] for f in rows if f["path"].startswith("LICENSES/")}
    license_root = root / PACKAGE / "LICENSES"
    require(license_root.is_dir() and not license_root.is_symlink(), "Missing or symlink license directory")
    actual = set()
    for p in license_root.rglob("*"):
        require(not p.is_symlink(), "Symlink in nested notice directory")
        if p.is_file():
            actual.add(p.relative_to(root / PACKAGE).as_posix())
    require(actual == expected, "Nested notice set mismatch")
    result = []
    for f in rows:
        rel = PACKAGE + "/" + f["path"]
        p = safe_file(root, rel)
        require(0 < f["bytes"] <= MAX_PINNED_NOTICE and p.stat().st_size == f["bytes"],
                "Notice size mismatch: " + rel)
        data = p.read_bytes()
        require(sha(data) == f["sha256"], "Notice SHA-256 mismatch: " + rel)
        result.append({"source": rel, "relative": f["path"], "bytes": len(data), "sha256": sha(data)})
    return result
