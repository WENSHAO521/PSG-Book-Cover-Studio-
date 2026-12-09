#!/usr/bin/env python3
"""Repack the pinned upstream archive for isolated CI; never alter runtime files."""
import base64
import gzip
import hashlib
import io
import json
import pathlib
import sys
import tarfile

source, target, report = map(pathlib.Path, sys.argv[1:])
locked = json.loads(pathlib.Path("package-lock.json").read_text())["packages"]["node_modules/lcms-wasm"]
expected = "sha512-bQpBF4BvoHY//Gq7k67VD9l+BEk6dmaROAB+ci83ZajOurOUPAcwfi3z5VzzAf27qccIE867kYc+jk6/wPelcA=="
raw = source.read_bytes()
assert len(raw) < 16 * 1024 * 1024
assert locked["version"] == "1.0.5"
assert locked["integrity"] in (expected, "sha512-7Zl0TivhTVJMf2aU8aAoIvzH4E+MO5aAh/cBeQettFAm4UEFrQVKcAlXbK2U3dFDvWw19V0Fu8iFVDdbUstT9w==")
assert "sha512-" + base64.b64encode(hashlib.sha512(raw).digest()).decode() == expected
files = {}
total = 0
with tarfile.open(fileobj=io.BytesIO(raw), mode="r:gz") as archive:
    for member in archive:
        path = pathlib.PurePosixPath(member.name)
        assert not path.is_absolute() and ".." not in path.parts and path.parts[0] == "package"
        if member.isdir():
            continue
        assert member.isfile() and member.name not in files
        total += member.size
        assert total <= 64 * 1024 * 1024
        files[member.name] = archive.extractfile(member).read()

manifest = json.loads(files["package/package.json"])
assert manifest["name"] == "lcms-wasm" and manifest["version"] == "1.0.5"
assert manifest["dependencies"] == {"tape": "^5.9.0"}
assert not {"preinstall", "install", "postinstall", "prepare"}.intersection(manifest.get("scripts", {}))
assert {"package/dist/lcms.js", "package/dist/lcms.wasm"}.issubset(files)
assert any(p.lower().startswith("package/license") for p in files)
manifest.setdefault("devDependencies", {})["tape"] = manifest.pop("dependencies")["tape"]
files["package/package.json"] = (json.dumps(manifest, indent=2) + "\n").encode()

# Preserve every other byte, including original JS, WASM, source and notices.
target.parent.mkdir(parents=True, exist_ok=True)
with target.open("wb") as out, gzip.GzipFile(filename="", fileobj=out, mode="wb", mtime=0) as compressed:
    with tarfile.open(fileobj=compressed, mode="w") as archive:
        for name, data in sorted(files.items()):
            info = tarfile.TarInfo(name)
            info.size = len(data)
            info.mode = 0o644
            info.mtime = 0
            archive.addfile(info, io.BytesIO(data))

report.write_text(json.dumps({
    "upstreamIntegrity": expected,
    "candidateSHA256": hashlib.sha256(target.read_bytes()).hexdigest(),
    "changed": ["package/package.json"],
    "unchangedFiles": {p: hashlib.sha256(b).hexdigest() for p, b in files.items() if p != "package/package.json"},
}, indent=2) + "\n")
