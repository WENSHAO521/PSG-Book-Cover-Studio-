#!/usr/bin/env python3
"""Unified read-only pre-release review; never deploys or grants legal clearance."""
import argparse
import hashlib
import json
from pathlib import Path
import subprocess
import sys
import tempfile

ROOT = Path(__file__).resolve().parents[1]


def run_json(root, script, *args):
    run = subprocess.run([sys.executable, str(root / "scripts" / script), *map(str, args)],
                         cwd=root, capture_output=True, text=True, timeout=180)
    if run.returncode not in (0, 1):
        raise ValueError(f"{script} could not complete (exit {run.returncode})")
    report = json.loads(run.stdout)
    if not isinstance(report, dict):
        raise ValueError(f"{script} produced invalid report")
    return {"exitCode": run.returncode, "report": report}


def review(root):
    checks = {}
    blockers = []
    for name, script, args in (
        ("sourceICC", "audit-icc-resources.py", ("source",)),
        ("distributionICC", "audit-icc-resources.py", ("dist",)),
        ("resourceInventory", "audit-resource-inventory.py", ()),
        ("historicalICC", "audit-legacy-icc-history.py", ()),
        ("vendorArchive", "audit-icc-archives.py", (root / "vendor/lcms-wasm-1.0.5-psg.tgz",)),
    ):
        checks[name] = run_json(root, script, *args)
        if checks[name]["exitCode"] != 0:
            blockers.append(name + ":technical-findings")
    # Validate exact installed notice provenance separately from notice collection.
    # A successful identity check is evidence, not approval of license coverage.
    proc = subprocess.run(["node", str(root / "scripts" / "verify-wasm-dependency-notices.mjs")],
                          cwd=root, capture_output=True, text=True, timeout=120)
    if proc.returncode != 0:
        raise ValueError("Exact dependency notice verification failed (exit " + str(proc.returncode) + ")")
    exact = json.loads(proc.stdout)
    if (exact.get("status") != "exact-wasm-candidate-evidence-only" or
            exact.get("releaseReady") is not False or
            exact.get("oldBrotliAbsent") is not True or
            exact.get("wasmSha256") != "79b29cb1790560f0a0f32b4a31d935e2782875e4a367fde23c81d986b327ec3f"):
        raise ValueError("Incomplete exact dependency notice evidence")
    checks["exactDependencyNotices"] = {"exitCode": 0, "report": exact}
    with tempfile.TemporaryDirectory(prefix="psg-notice-review-") as tmp:
        target = Path(tmp) / "collection"
        collected = run_json(root, "collect-resource-notices.py", "--output", target)
        index = json.loads((target / "index.json").read_text())
        if index["lockfileSha256"] != hashlib.sha256((root / "package-lock.json").read_bytes()).hexdigest():
            raise ValueError("Stale notice collection")
        for doc in index["documents"]:
            digest = doc["sha256"]
            if doc["file"] != "documents/" + digest or len(digest) != 64:
                raise ValueError("Invalid notice document reference")
            data = (target / doc["file"]).read_bytes()
            if hashlib.sha256(data).hexdigest() != digest or len(data) != doc["bytes"]:
                raise ValueError("Notice collection integrity mismatch")
        checks["notices"] = collected
        if index["findings"]:
            blockers.append("notices:collection-gaps")
    # The review is deliberately not a release approval system. Keep the
    # current production path unchanged until the owner reviews these scopes.
    blockers.extend(("distribution:notice-obligations-not-reviewed",
                     "distribution:citation-js-subpackage-notice-scope-unconfirmed",
                     "distribution:wasm-transitive-and-toolchain-attribution-not-reviewed",
                     "distribution:asset-rights-and-runtime-sbom-not-reviewed",
                     "legacy:deployment-and-artifact-content-not-reviewed"))
    historical = checks["historicalICC"]["report"]
    return {"schemaVersion": 1, "mode": "review-only", "releaseReady": False,
            "technicalChecksPassed": all(c["exitCode"] == 0 for c in checks.values()),
            "knownHistoricalMatches": len(historical["reachableRetired"]),
            "blockers": blockers, "checks": checks,
            "limitations": ["No build, upload or deployment is performed.",
                            "Existing dist must be rebuilt for the exact intended revision before review.",
                            "No production integration or override; release mode always refuses pending review.",
                            "No determination of legal compliance or PDF/X conformance."]}


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--require-release-ready", action="store_true")
    args = parser.parse_args()
    try:
        report = review(ROOT)
        print(json.dumps(report, indent=2, ensure_ascii=False))
        return 1 if not report["technicalChecksPassed"] or args.require_release_ready else 0
    except (OSError, ValueError, KeyError, TypeError, subprocess.SubprocessError) as exc:
        print(f"Distribution review incomplete: {exc}", file=sys.stderr)
        return 2


if __name__ == "__main__":
    sys.exit(main())
