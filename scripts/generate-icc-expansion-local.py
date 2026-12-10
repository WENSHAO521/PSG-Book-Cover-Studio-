#!/usr/bin/env python3
"""Generate a single isolated experimental ICC; never writes into the repository."""
import argparse
import hashlib
import importlib.util
import io
import json
from pathlib import Path
import shutil
import subprocess
import sys
import tempfile
import zipfile

ROOT = Path(__file__).resolve().parents[1]
spec = importlib.util.spec_from_file_location("planner", Path(__file__).with_name("plan-icc-expansion.py"))
planner = importlib.util.module_from_spec(spec)
spec.loader.exec_module(planner)
PINS = ROOT / "src/icc/evidence/expansion-toolchain-48398658470.json"


def sha(path):
    return hashlib.sha256(path.read_bytes()).hexdigest()


def validate_output(output):
    target = output.resolve()
    if target.is_relative_to(ROOT) or output.exists() or output.is_symlink():
        raise ValueError("Output must be a new directory outside the checkout")
    return target


def generate(condition, archive, mapping, output, *, local_evaluation):
    if not local_evaluation:
        raise ValueError("Explicit local evaluation mode required")
    output = validate_output(output)
    config = json.loads(planner.PLAN.read_text())
    pins = json.loads(PINS.read_text())
    plan = planner.make_plan(config, condition, archive, mapping)
    if plan["mappingSha256"] != pins["mapping"]["sha256"]:
        raise ValueError("Mapping fingerprint differs from verified toolchain")
    tools = {}
    for name, expected in pins["tools"].items():
        executable = shutil.which(name)
        if not executable or sha(Path(executable).resolve()) != expected:
            raise ValueError("Toolchain fingerprint mismatch: " + name)
        tools[name] = str(Path(executable).resolve())
    row = next(x for x in config["candidates"] if x["condition"] == condition)
    # Reverify the exact inputs when copying to a fresh private work directory.
    data = archive.read_bytes()
    rgb = mapping.read_bytes()
    if planner.digest(data) != plan["referenceArchiveSha256"] or planner.digest(rgb) != plan["mappingSha256"]:
        raise ValueError("Inputs changed after planning")
    with zipfile.ZipFile(io.BytesIO(data)) as z:
        ref = z.read(row["reference"]["member"])
    if planner.digest(ref) != plan["referenceSha256"]:
        raise ValueError("Reference member changed")
    with tempfile.TemporaryDirectory(prefix="psg-icc-expansion-") as tmp:
        work = Path(tmp)
        (work / "reference.txt").write_bytes(ref)
        (work / "mapping.icc").write_bytes(rgb)
        for command in plan["commands"]:
            # No shell, network action, source data output or release upload.
            result = subprocess.run([tools[command[0]], *command[1:]], cwd=work,
                                    stdout=subprocess.PIPE, stderr=subprocess.PIPE,
                                    timeout=1800)
            if result.returncode:
                raise ValueError(f"{command[0]} failed (exit {result.returncode}); inspect locally")
        profile = work / "candidate.icc"
        if not profile.is_file() or not 132 <= profile.stat().st_size <= planner.MAX_BYTES:
            raise ValueError("Invalid generated ICC size")
        b = profile.read_bytes()
        if int.from_bytes(b[:4],"big") != len(b) or b[12:20] != b"prtrCMYK" or b[36:40] != b"acsp":
            raise ValueError("Generated ICC header mismatch")
        report = {**plan,"status":"generated-local-unvalidated","toolchain":pins["version"],
                  "toolFingerprints":pins["tools"],"iccSha256":planner.digest(b),"iccSize":len(b),
                  "releaseAllowed":False}
        output.mkdir(parents=True, exist_ok=False)
        (output / "candidate.icc").write_bytes(b)
        (output / "manifest.json").write_text(json.dumps(report,indent=2)+"\n")
    return report


def main():
    p = argparse.ArgumentParser(description=__doc__)
    p.add_argument("condition")
    p.add_argument("--archive", required=True, type=Path)
    p.add_argument("--srgb", required=True, type=Path)
    p.add_argument("--output", required=True, type=Path)
    p.add_argument("--local-evaluation", action="store_true")
    a = p.parse_args()
    try:
        print(json.dumps(generate(a.condition,a.archive,a.srgb,a.output,
                                  local_evaluation=a.local_evaluation),indent=2))
        return 0
    except (OSError,ValueError,KeyError,zipfile.BadZipFile,subprocess.SubprocessError) as exc:
        print(f"Isolated generation failed: {exc}",file=sys.stderr)
        return 2


if __name__ == "__main__":
    sys.exit(main())
