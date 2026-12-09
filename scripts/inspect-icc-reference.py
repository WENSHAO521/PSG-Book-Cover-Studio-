#!/usr/bin/env python3
"""Inventory official CGATS source metadata without publishing measurement rows."""
import argparse
import hashlib
import json
from pathlib import Path
import re
import zipfile

MAX_BYTES = 16 * 1024 * 1024
MAX_MEMBERS = 256

def inspect(data):
    if len(data) > MAX_BYTES:
        raise ValueError("Reference file exceeds size limit")
    text = data.decode("utf-8-sig", errors="replace")
    lines = [s.strip() for s in text.splitlines()]
    headers = {}
    for line in lines:
        if line == "BEGIN_DATA":
            break
        m = re.match(r"^(FILE_DESCRIPTOR|DESCRIPTOR|ORIGINATOR|NUMBER_OF_FIELDS|NUMBER_OF_SETS)\s+(.+)$", line)
        if m:
            headers.setdefault(m[1], []).append(m[2].strip().strip('"'))
    fields = []
    if "BEGIN_DATA_FORMAT" in lines and "END_DATA_FORMAT" in lines:
        a, b = lines.index("BEGIN_DATA_FORMAT"), lines.index("END_DATA_FORMAT")
        fields = " ".join(lines[a+1:b]).split()
    data_rows = None
    if "BEGIN_DATA" in lines and "END_DATA" in lines:
        a, b = lines.index("BEGIN_DATA"), lines.index("END_DATA")
        data_rows = sum(bool(s) and not s.startswith("#") for s in lines[a+1:b])
    return {"sha256": hashlib.sha256(data).hexdigest(), "size": len(data),
            "headers": headers, "fields": fields, "dataRows": data_rows,
            "hasCMYKLab": {"CMYK_C","CMYK_M","CMYK_Y","CMYK_K","LAB_L","LAB_A","LAB_B"}.issubset(fields)}

def inspect_path(path):
    if path.stat().st_size > MAX_BYTES:
        raise ValueError("Input exceeds size limit")
    if path.suffix.lower() != ".zip":
        return {"file": path.name, **inspect(path.read_bytes())}
    entries = []
    with zipfile.ZipFile(path) as archive:
        members = archive.infolist()
        if len(members) > MAX_MEMBERS or sum(m.file_size for m in members) > MAX_BYTES:
            raise ValueError("ZIP exceeds inspection limits")
        for m in members:
            if not m.is_dir() and Path(m.filename).suffix.lower() in {".txt",".cgats",".it8",".ti3",".csv"}:
                # Read in memory; never extract paths from an archive.
                with archive.open(m) as source:
                    data = source.read(MAX_BYTES + 1)
                entries.append({"member": m.filename, **inspect(data)})
    return {"file":path.name,"sha256":hashlib.sha256(path.read_bytes()).hexdigest(),
            "members":entries}

def main():
    p=argparse.ArgumentParser()
    p.add_argument("files", nargs="+", type=Path)
    args=p.parse_args()
    result=[]
    for path in args.files:
        try:
            result.append(inspect_path(path))
        except (OSError, ValueError, zipfile.BadZipFile, RuntimeError) as exc:
            result.append({"file":path.name,"error":str(exc)})
    print(json.dumps({"schemaVersion":1,"status":"metadata-only","files":result},indent=2,ensure_ascii=True))
    return int(any("error" in item for item in result))

if __name__ == "__main__":
    raise SystemExit(main())
