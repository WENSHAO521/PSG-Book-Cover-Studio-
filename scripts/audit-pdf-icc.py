#!/usr/bin/env python3
"""Inspect ICC streams referenced by PDF OutputIntents and ICCBased color spaces.

Requires pikepdf (QPDF). Run on a Linux isolated verification runner.
This is a resource fingerprint check, not a PDF/X conformance test.
"""
import argparse
import hashlib
import json
from pathlib import Path
import sys

ROOT = Path(__file__).resolve().parents[1]
MAX_INPUT = 64 * 1024 * 1024
MAX_PROFILE = 32 * 1024 * 1024
MAX_TOTAL = 128 * 1024 * 1024
MAX_NODES = 200000
MAX_DEPTH = 80


def inspect(path, manifest):
    import pikepdf
    known = {x["sha256"]: x for x in manifest["profiles"]}
    retired = {x["sha256"] for x in manifest["retired"]}
    if not known or not retired or retired & known.keys():
        raise ValueError("Missing or conflicting profile inventory")
    if not path.is_file() or path.is_symlink() or path.stat().st_size > MAX_INPUT:
        raise ValueError("Invalid or oversized PDF input")
    seen, profiles, findings = set(), {}, []
    nodes, total = 0, 0

    def issue(code, location):
        findings.append({"code": code, "location": location})

    def profile(obj, role):
        nonlocal total
        if not isinstance(obj, pikepdf.Stream):
            issue("invalid-profile-reference", role)
            return
        key = tuple(obj.objgen)
        if key in profiles:
            if role not in profiles[key]["roles"]:
                profiles[key]["roles"].append(role)
            return
        if key == (0, 0):
            issue("direct-profile-stream", role)
            return
        try:
            if total >= MAX_TOTAL:
                issue("profile-budget-exceeded", role)
                return
            data = obj.read_bytes()
        except (pikepdf.PdfError, RuntimeError, ValueError):
            issue("profile-decode-failed", role)
            return
        total += len(data)
        if len(data) > MAX_PROFILE or total > MAX_TOTAL:
            issue("profile-budget-exceeded", role)
            return
        if len(data) < 128 or data[36:40] != b"acsp" or int.from_bytes(data[:4], "big") != len(data):
            issue("malformed-profile", role)
            return
        sha = hashlib.sha256(data).hexdigest()
        row = known.get(sha)
        status = "retired" if sha in retired else row["disposition"] if row else "unknown"
        profiles[key] = {"object": list(key), "sha256": sha, "bytes": len(data),
                         "status": status, "condition": row["condition"] if row else None,
                         "roles": [role]}
        if status != "trial":
            issue(status + "-profile", role)

    def visit(obj, depth=0):
        nonlocal nodes
        nodes += 1
        if nodes > MAX_NODES or depth > MAX_DEPTH:
            raise ValueError("PDF object traversal limit exceeded")
        if not isinstance(obj, (pikepdf.Dictionary, pikepdf.Array, pikepdf.Stream)):
            return
        if obj.is_indirect:
            key = tuple(obj.objgen)
            if key in seen:
                return
            seen.add(key)
        if isinstance(obj, pikepdf.Array):
            if len(obj) and obj[0] == pikepdf.Name("/ICCBased"):
                if len(obj) != 2:
                    issue("invalid-icc-based-array", "ICCBased")
                else:
                    profile(obj[1], "ICCBased")
            for value in obj:
                visit(value, depth + 1)
        else:
            if "/DestOutputProfile" in obj:
                profile(obj["/DestOutputProfile"], "DestOutputProfile")
            for _, value in obj.items():
                visit(value, depth + 1)

    with pikepdf.open(path, attempt_recovery=False) as pdf:
        if pdf.is_encrypted:
            raise ValueError("Encrypted PDF is outside audit scope")
        visit(pdf.Root)
        for obj in pdf.objects:
            visit(obj)
    return {"schemaVersion": 1, "passed": not findings, "profiles": list(profiles.values()),
            "issues": findings, "decodedProfileBytes": total, "visitedNodes": nodes,
            "parserVersion": pikepdf.__version__,
            "limitations": ["OutputIntent DestOutputProfile and ICCBased references in parsed objects only.",
                            "Does not decode arbitrary attachments, historical incremental revisions or external profiles.",
                            "Unknown profiles require review; no rights or PDF/X certification.",
                            "No profile bytes written to disk."]}


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("pdf", type=Path)
    parser.add_argument("--manifest", type=Path, default=ROOT / "src/icc/resource-manifest.json")
    args = parser.parse_args()
    try:
        # QPDF allocates decoded buffers before Python can examine their length.
        # Bound the entire parser process on Linux; use an additional runner timeout.
        import resource
        resource.setrlimit(resource.RLIMIT_AS, (1024 ** 3, 1024 ** 3))
        resource.setrlimit(resource.RLIMIT_CPU, (30, 35))
        report = inspect(args.pdf, json.loads(args.manifest.read_text()))
        print(json.dumps(report, indent=2, ensure_ascii=False))
        return 0 if report["passed"] else 1
    except Exception as exc:
        print(f"PDF ICC audit incomplete: {type(exc).__name__}: {exc}", file=sys.stderr)
        return 2


if __name__ == "__main__":
    sys.exit(main())
