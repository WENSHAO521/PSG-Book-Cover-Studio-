#!/usr/bin/env python3
"""Read-only retired ICC identity and license inventory. No profile or archive output."""
import hashlib
import json
from pathlib import Path
import struct
import subprocess
import sys
import zipfile

root = Path(__file__).resolve().parents[1]
inventory = json.loads((root / "src/icc/evidence/retired-eci-inventory.json").read_text())
packages = {
    "eci_offset_2009.zip": ["ISOcoated_v2_300_eci.icc", "ISOcoated_v2_eci.icc", "PSO_Uncoated_ISO12647_eci.icc"],
    "pso-coated_v3.zip": ["PSOcoated_v3.icc"],
    "pso-uncoated_v3_fogra52.zip": ["PSOuncoated_v3_FOGRA52.icc"],
    "eci-offset-profiles_supplement2020-surface-finishing_v3b.zip": ["PSO_Coated_v3_Glossy_laminate.icc", "PSO_Coated_v3_Matte_laminate.icc"],
    "eci_cmyk_v2.zip": ["eciCMYK_v2.icc"],
}

def sha(b):
    return hashlib.sha256(b).hexdigest()

def blob(b):
    return hashlib.sha1(b"blob " + str(len(b)).encode() + b"\0" + b).hexdigest()

def copyright_tag(b):
    if len(b) < 132 or b[36:40] != b"acsp":
        raise ValueError("Invalid ICC header")
    n = struct.unpack_from(">I", b, 128)[0]
    if n > 4096 or 132 + 12*n > len(b):
        raise ValueError("Invalid tag table")
    for i in range(n):
        sig, off, length = struct.unpack_from(">4sII", b, 132+12*i)
        if sig != b"cprt":
            continue
        if length < 8 or length > 65536 or off+length > len(b):
            raise ValueError("Invalid copyright tag")
        tag = b[off:off+length]
        if tag[:4] == b"text":
            return tag[8:].rstrip(b"\0").decode("latin-1")
        if tag[:4] == b"mluc":
            count, record_size = struct.unpack_from(">II", tag, 8)
            if record_size < 12 or count > 256 or 16+count*record_size > len(tag):
                raise ValueError("Invalid mluc records")
            result = {}
            for j in range(count):
                lang, country, size, offset = struct.unpack_from(">2s2sII", tag, 16+j*record_size)
                if offset+size > len(tag) or size%2:
                    raise ValueError("Invalid mluc string")
                result[(lang+country).decode("ascii", "replace")] = tag[offset:offset+size].decode("utf-16-be")
            return result
        return {"unparsedTagType": tag[:4].decode("ascii", "replace")}
    return None

def main(folder):
    old = {}
    for p in inventory["oldProfiles"]:
        data = subprocess.check_output(["git", "cat-file", "blob", p["gitBlob"]], cwd=root)
        if blob(data) != p["gitBlob"] or len(data) != p["size"]:
            raise ValueError("Retired blob identity mismatch")
        old[Path(p["path"]).name] = dict(p, sha256=sha(data), embeddedCopyright=copyright_tag(data))
    reports = []
    for filename, names in packages.items():
        archive = folder / filename
        report = {"package": filename, "source": "https://eci.org/lib/exe/" + filename, "expected": names}
        reports.append(report)
        if not archive.is_file():
            report["status"] = "download-unavailable"
            continue
        try:
            if archive.stat().st_size > 64*1024*1024:
                raise ValueError("Archive size limit")
            report["sha256"] = sha(archive.read_bytes())
            with zipfile.ZipFile(archive) as z:
                entries = z.infolist()
                if len(entries)>1024 or sum(i.file_size for i in entries)>128*1024*1024:
                    raise ValueError("Archive expanded size limit")
                report["documents"] = [{"name":i.filename,"size":i.file_size,"sha256":sha(z.read(i))} for i in entries if not i.is_dir() and Path(i.filename).suffix.lower() in (".pdf",".txt",".rtf",".html",".md",".doc",".docx") and i.file_size<=16*1024*1024]
                report["matches"] = []
                for name in names:
                    found = [i for i in entries if Path(i.filename).name.casefold()==name.casefold()]
                    if len(found)!=1 or found[0].file_size>16*1024*1024:
                        report["matches"].append({"file":name,"status":"missing-or-ambiguous"})
                        continue
                    b=z.read(found[0])
                    report["matches"].append({"file":name,"archiveEntry":found[0].filename,"sha256":sha(b),"gitBlob":blob(b),"matchesRetiredBlob":blob(b)==old[name]["gitBlob"],"embeddedCopyright":copyright_tag(b)})
                report["status"]="inventory-complete"
        except (OSError, ValueError, zipfile.BadZipFile, RuntimeError) as exc:
            report["status"]="inspection-failed"
            report["error"]=str(exc)
    print(json.dumps({"schemaVersion":1,"status":"identity-and-license-document-inventory-only","retired":list(old.values()),"packages":reports,"legalDetermination":False},indent=2,ensure_ascii=False))

if __name__=="__main__":
    main(Path(sys.argv[1]))
