#!/usr/bin/env python3
"""Inventory license-related passages in pinned official ECI PDF documentation.
No PDF, ICC or full document text is uploaded. Search results require human review.
"""
import hashlib
import json
from pathlib import Path
import re
import subprocess
import sys
import tempfile
import zipfile

ROOT = Path(__file__).resolve().parents[1]
EVIDENCE = ROOT / "src/icc/evidence/retired-eci-license-48380243946.json"
PATTERN = re.compile(r"licen[cs][eiz]|redistribut|distribut|copyright|permission|rights reserved|free of charge|without restriction|lizenz|urheberrecht|weitergab|weiterverbreit|verbreit|genehmigung|schriftlich|verkauf|kostenlos|nutzungsrecht", re.I)
SELECT = {
    "eci_offset_2009.zip": {"ECI_Offset_2009_EN.pdf", "ECI_Offset_2009_DE.pdf", "ISOcoated_v2_300_info.pdf", "ISOcoated_v2_info.pdf", "PSO_Uncoated_ISO12647_eci_info.pdf"},
    "pso-coated_v3.zip": {"PSOcoated_v3_info.pdf"},
    "pso-uncoated_v3_fogra52.zip": {"PSOuncoated_v3_FOGRA52_info.pdf"},
    "eci-offset-profiles_supplement2020-surface-finishing_v3b.zip": {"ECI Application Notes for Offset Profiles with Surface Finishing_13.pdf", "ECI Anwendungshinweis zu Veredelungsprofilen_13.pdf", "PSO_Coated_v3_Glossy_laminate_info.pdf", "PSO_Coated_v3_Matte_laminate_info.pdf"},
    "eci_cmyk_v2.zip": set(),
}
def digest(data):
    return hashlib.sha256(data).hexdigest()

def main(folder):
    original = json.loads(EVIDENCE.read_text())
    reports = []
    for package in original["packages"]:
        name = package["package"]
        path = folder / name
        if not path.is_file() or path.stat().st_size > 64 * 1024**2:
            raise ValueError("Missing or oversized pinned archive: " + name)
        if digest(path.read_bytes()) != package["sha256"]:
            raise ValueError("Archive fingerprint mismatch: " + name)
        with zipfile.ZipFile(path) as z:
            entries = z.infolist()
            if len(entries)>1024 or sum(i.file_size for i in entries)>128*1024**2:
                raise ValueError("Archive limits exceeded")
            report = {"package": name, "archiveSha256": package["sha256"], "documents": [], "selectedPdfCount":len(SELECT[name])}
            reports.append(report)
            for expected in sorted(SELECT[name]):
                found = [d for d in package["documents"] if not d["name"].startswith("__MACOSX/") and Path(d["name"]).name == expected]
                if len(found) != 1:
                    raise ValueError("Missing or ambiguous pinned PDF: " + expected)
                d = found[0]
                info = z.getinfo(d["name"])
                if info.file_size != d["size"] or info.file_size>16*1024**2:
                    raise ValueError("PDF size mismatch")
                data = z.read(info)
                if digest(data) != d["sha256"]:
                    raise ValueError("PDF fingerprint mismatch")
                with tempfile.TemporaryDirectory() as tmp:
                    pdf = Path(tmp)/"source.pdf"
                    pdf.write_bytes(data)
                    text = subprocess.check_output(["pdftotext","-layout","-enc","UTF-8",str(pdf),"-"],timeout=30).decode("utf-8")
                pages = text.split("\f")
                if pages and not pages[-1].strip():
                    pages.pop()
                if not pages:
                    raise ValueError("No extracted PDF pages")
                hits = []
                total = 0
                for page,content in enumerate(pages,1):
                    for line in content.splitlines():
                        line = " ".join(line.split())
                        for m in PATTERN.finditer(line):
                            total += 1
                            if len(hits) < 50:
                                # Keep only a short locator phrase, not the complete document.
                                hits.append({"page":page,"term":m.group(0),"locator":line[max(0,m.start()-30):min(len(line),m.end()+45)]})
                report["documents"].append({"name":d["name"],"sha256":d["sha256"],"pages":len(pages),"textCharacters":len(text),"emptyPages":[j for j,p in enumerate(pages,1) if not p.strip()],"matchCount":total,"hits":hits,"truncated":total>len(hits)})
    print(json.dumps({"schemaVersion":1,"status":"pinned-document-keyword-locators-only","packages":reports,"legalDetermination":False,"limitations":["Keyword absence is not absence of restrictions.","No OCR or visual page inspection.","No separate owner permissions verified."]},indent=2,ensure_ascii=False))
if __name__=="__main__":
    main(Path(sys.argv[1]))
