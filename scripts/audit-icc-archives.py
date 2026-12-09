#!/usr/bin/env python3
"""Bounded, read-only ICC inspection of explicitly supplied ZIP/TAR archives and raw files."""
import argparse
import hashlib
import io
import json
from pathlib import Path
import stat
import sys
import tarfile
import zipfile

import icc_image_extract

ROOT = Path(__file__).resolve().parents[1]
MAX_FILE = 64 * 1024 * 1024
MAX_TOTAL = 512 * 1024 * 1024
MAX_MEMBERS = 10000
MAX_DEPTH = 3


class Inspector:
    def __init__(self, manifest):
        self.known = {x["sha256"]: x for x in manifest["profiles"]}
        self.retired = {x["sha256"] for x in manifest["retired"]}
        if not self.known or not self.retired or self.retired & self.known.keys():
            raise ValueError("Missing or conflicting profile inventory")
        self.total = 0
        self.members = 0
        self.archives = 0
        self.findings = []
        self.profiles = []

    def issue(self, code, name):
        self.findings.append({"code": code, "path": name})

    def read(self, stream, size, name):
        self.members += 1
        if (size < 0 or size > MAX_FILE or self.total + size > MAX_TOTAL
                or self.members > MAX_MEMBERS):
            self.issue("inspection-limit", name)
            return None
        data = stream.read(size + 1)
        self.total += len(data)
        if len(data) != size:
            self.issue("size-mismatch", name)
            return None
        return data

    def profile(self, data, name, offset):
        sha = hashlib.sha256(data).hexdigest()
        row = self.known.get(sha)
        status = "retired" if sha in self.retired else row["disposition"] if row else "unknown"
        self.profiles.append({"path": name, "offset": offset, "sha256": sha, "status": status,
                              "condition": row["condition"] if row else None})
        if status != "trial":
            self.issue(status + "-profile", name)

    def raw(self, data, name):
        # Locate uncompressed ICC headers within any byte stream, including renamed files.
        # A structural header is necessary to reduce arbitrary 'acsp' false positives.
        pos = 0
        while True:
            hit = data.find(b"acsp", pos)
            if hit < 0:
                break
            pos = hit + 4
            start = hit - 36
            if start < 0 or start + 128 > len(data):
                continue
            size = int.from_bytes(data[start:start + 4], "big")
            if (size < 128 or size > MAX_FILE or start + size > len(data)
                    or data[start + 12:start + 16] not in {b"prtr", b"mntr", b"scnr", b"spac", b"link", b"abst", b"nmcl"}):
                continue
            self.profile(data[start:start + size], name, start)
            pos = start + size
        if name.lower().endswith((".icc", ".icm")) and not any(
                p["path"] == name and p["offset"] == 0 for p in self.profiles):
            self.issue("malformed-icc-file", name)

    def inspect(self, data, name, depth=0):
        stream = io.BytesIO(data)
        is_zip = zipfile.is_zipfile(stream)
        stream.seek(0)  # ZIP probing can move the cursor even when the input is not ZIP.
        is_tar = (data[:2] == b"\x1f\x8b" or data[:3] == b"BZh"
                  or data[:6] == b"\xfd7zXZ\x00" or data[257:262] == b"ustar"
                  or name.lower().endswith((".tar", ".tgz", ".tar.gz", ".tar.bz2", ".tar.xz")))
        if not is_zip and not is_tar:
            if name.lower().endswith((".zip", ".7z", ".rar", ".gz", ".bz2", ".xz")):
                self.issue("unsupported-or-invalid-archive", name)
            else:
                if data.startswith((icc_image_extract.PNG, icc_image_extract.JPEG)):
                    try:
                        remaining = min(MAX_FILE, MAX_TOTAL - self.total)
                        for label, profile in icc_image_extract.extract(data, remaining):
                            self.total += len(profile)
                            if (len(profile) < 128 or profile[36:40] != b"acsp"
                                    or int.from_bytes(profile[:4], "big") != len(profile)):
                                self.issue("malformed-image-icc", name + "!/" + label)
                            else:
                                self.profile(profile, name + "!/" + label, 0)
                    except ValueError:
                        self.issue("image-icc-inspection-error", name)
                else:
                    self.raw(data, name)
            return
        if depth >= MAX_DEPTH:
            self.issue("archive-depth-limit", name)
            return
        self.archives += 1
        try:
            if is_zip:
                with zipfile.ZipFile(stream) as archive:
                    for info in archive.infolist():
                        if info.is_dir():
                            continue
                        label = name + "!/" + info.filename
                        if self.members >= MAX_MEMBERS or self.total >= MAX_TOTAL:
                            self.issue("inspection-limit", label)
                            break
                        if stat.S_ISLNK(info.external_attr >> 16) or info.flag_bits & 1:
                            self.issue("unreadable-archive-member", label)
                            continue
                        with archive.open(info) as f:
                            chunk = self.read(f, info.file_size, label)
                        if chunk is not None:
                            self.inspect(chunk, label, depth + 1)
            else:
                # Streaming tar avoids extracting files or materializing all member metadata.
                with tarfile.open(fileobj=stream, mode="r|*") as archive:
                    for info in archive:
                        if info.isdir():
                            continue
                        label = name + "!/" + info.name
                        if self.members >= MAX_MEMBERS or self.total >= MAX_TOTAL:
                            self.issue("inspection-limit", label)
                            break
                        if not info.isfile() or info.sparse:
                            self.issue("unreadable-archive-member", label)
                            break
                        if info.size > MAX_FILE or self.total + info.size > MAX_TOTAL:
                            self.issue("inspection-limit", label)
                            break
                        f = archive.extractfile(info)
                        if f is None:
                            self.issue("unreadable-archive-member", label)
                            break
                        with f:
                            chunk = self.read(f, info.size, label)
                        if chunk is not None:
                            self.inspect(chunk, label, depth + 1)
        except (OSError, EOFError, ValueError, RuntimeError, NotImplementedError,
                zipfile.BadZipFile, tarfile.TarError) as exc:
            self.issue("archive-inspection-error:" + type(exc).__name__, name)

    def report(self):
        return {"schemaVersion": 1, "passed": not self.findings, "archives": self.archives,
                "membersRead": self.members, "bytesRead": self.total, "profiles": self.profiles,
                "issues": self.findings,
                "limitations": ["Explicit input files only; ZIP and TAR families with bounded nested inspection.",
                                "Raw header search plus PNG iCCP and pre-scan JPEG APP2; not PDF stream decoding.",
                                "Encoded, encrypted, unsupported or externally hosted assets are not certified.",
                                "No rights determination or deletion."]}


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("files", nargs="+", type=Path)
    parser.add_argument("--manifest", type=Path, default=ROOT / "src/icc/resource-manifest.json")
    args = parser.parse_args()
    try:
        inspector = Inspector(json.loads(args.manifest.read_text()))
        for path in args.files:
            if path.is_symlink() or not path.is_file():
                inspector.issue("non-regular-input", path.name)
                continue
            with path.open("rb") as f:
                data = inspector.read(f, path.stat().st_size, path.name)
            if data is not None:
                inspector.inspect(data, path.name)
        report = inspector.report()
        print(json.dumps(report, indent=2, ensure_ascii=False))
        return 0 if report["passed"] else 1
    except (OSError, ValueError, KeyError, TypeError) as exc:
        print(f"Archive audit failed: {exc}", file=sys.stderr)
        return 2


if __name__ == "__main__":
    sys.exit(main())
