#!/usr/bin/env python3
"""Verify exact official CSL files and generate a separate attribution review candidate."""
import hashlib
import json
from pathlib import Path
import sys
from urllib.request import urlopen
from xml.etree import ElementTree as ET

ROOT=Path(__file__).resolve().parents[1]
NS={"c":"http://purl.org/net/xbiblio/csl"}
LICENSE="https://creativecommons.org/licenses/by-sa/3.0/"
PROJECT="https://citationstyles.org/"
PINS=[
  [
    "american-medical-association.csl",
    "ef052da4c9995c1ae2ed8421e044b1aaa331cf8d",
    11575,
    "styles",
    "df0f8b62d64dccc09ccf4ce1a315ebd5c475310b"
  ],
  [
    "apa.csl",
    "d663d1e1b728c5fbc70dea233e1c0d09121e8909",
    85817,
    "styles",
    "df0f8b62d64dccc09ccf4ce1a315ebd5c475310b"
  ],
  [
    "chicago-author-date.csl",
    "78652be4c1a2b5d7c47d5b74ffb7dcd94a67ed30",
    167761,
    "styles",
    "df0f8b62d64dccc09ccf4ce1a315ebd5c475310b"
  ],
  [
    "chicago-notes-bibliography.csl",
    "af4289099035133f51975bf133f235e85daf0eef",
    242663,
    "styles",
    "df0f8b62d64dccc09ccf4ce1a315ebd5c475310b"
  ],
  [
    "china-national-standard-gb-t-7714-2015-author-date.csl",
    "47cca65549cd43c99d90793880249a7e07052cd1",
    16728,
    "styles",
    "df0f8b62d64dccc09ccf4ce1a315ebd5c475310b"
  ],
  [
    "china-national-standard-gb-t-7714-2015-note.csl",
    "d4e4147113ded3924d35d422c3286cd1dbf700ed",
    16620,
    "styles",
    "df0f8b62d64dccc09ccf4ce1a315ebd5c475310b"
  ],
  [
    "china-national-standard-gb-t-7714-2015-numeric.csl",
    "cc05707d5feaa7cb78df27a8da7f44de6aeb4934",
    15530,
    "styles",
    "df0f8b62d64dccc09ccf4ce1a315ebd5c475310b"
  ],
  [
    "china-national-standard-gb-t-7714-2025-author-date.csl",
    "0daa58c53b9830613d66e35e087ec4ecfffe4150",
    18912,
    "styles",
    "df0f8b62d64dccc09ccf4ce1a315ebd5c475310b"
  ],
  [
    "china-national-standard-gb-t-7714-2025-note.csl",
    "8025a6d8584849ed1a50c04ca58188eebacd57be",
    18002,
    "styles",
    "df0f8b62d64dccc09ccf4ce1a315ebd5c475310b"
  ],
  [
    "china-national-standard-gb-t-7714-2025-numeric.csl",
    "c80760bad63954ab958b8ebcc1bad218de30f03e",
    17228,
    "styles",
    "df0f8b62d64dccc09ccf4ce1a315ebd5c475310b"
  ],
  [
    "harvard-cite-them-right.csl",
    "b177f1bdc692f67e3279bd8e7f4a93c2f36bb51c",
    10569,
    "styles",
    "c4b23ac4ba0de5b165fde037cbdc1df52645f861"
  ],
  [
    "ieee.csl",
    "7612c1512be1c1a5fa7c553b8a47a2170c0e52bd",
    17587,
    "styles",
    "1ccf4696be22ea0b55f83cc9163bde3061fddb0a"
  ],
  [
    "locales-en-US.xml",
    "0d74676be4376660f43f2fdb4bf7cade9cf15fe6",
    32649,
    "locales",
    "1d8cae8dcf374f0afc637d4b2085ccba99efde97"
  ],
  [
    "locales-zh-CN.xml",
    "6f2bb7696c69feec60bbd4c1fb929d6822c73f44",
    18641,
    "locales",
    "1d8cae8dcf374f0afc637d4b2085ccba99efde97"
  ],
  [
    "locales-zh-TW.xml",
    "5dd6ff20aabfca907cfd8919f4997dea003f437d",
    22273,
    "locales",
    "1d8cae8dcf374f0afc637d4b2085ccba99efde97"
  ],
  [
    "modern-language-association.csl",
    "233c13d8a6964849cb07803b857a564bfa331674",
    44381,
    "styles",
    "df0f8b62d64dccc09ccf4ce1a315ebd5c475310b"
  ],
  [
    "nlm-citation-sequence.csl",
    "1285bd9316ccfda091777881d65d38552449913c",
    18126,
    "styles",
    "df0f8b62d64dccc09ccf4ce1a315ebd5c475310b"
  ]
]
READMES=[
 ("styles","df0f8b62d64dccc09ccf4ce1a315ebd5c475310b","d8eacace4110a4abb693fb4ca9c653654595a8cf"),
 ("locales","1d8cae8dcf374f0afc637d4b2085ccba99efde97","3dba681bd510d36184f317dc2431aeeb2b7cfb1f"),
]
def require(ok,msg):
    if not ok: raise ValueError(msg)
def sha(b): return hashlib.sha256(b).hexdigest()
def blob(b): return hashlib.sha1(b"blob "+str(len(b)).encode()+b"\0"+b).hexdigest()
def get(repo,commit,name,limit):
    url="https://raw.githubusercontent.com/citation-style-language/"+repo+"/"+commit+"/"+name
    with urlopen(url,timeout=60) as response:
        require(response.status==200 and response.url==url,"Unexpected response: "+name)
        data=response.read(limit+1)
    require(0<len(data)<=limit,"Unexpected upstream size: "+name)
    return data
def clean(s):
    return " ".join((s or "").split())
def verify_and_extract(path,raw,expected):
    name,digest,size,repo,commit=expected
    require(len(raw)==size and blob(raw)==digest,"Local identity mismatch: "+name)
    require(b"<!DOCTYPE" not in raw.upper() and b"<!ENTITY" not in raw.upper(),"Unsafe XML: "+name)
    doc=ET.fromstring(raw)
    kind="locale" if repo=="locales" else "style"
    require(doc.tag=="{"+NS["c"]+"}"+kind,"Unexpected XML root: "+name)
    info=doc.find("c:info",NS)
    require(info is not None,"Missing metadata: "+name)
    rights=info.find("c:rights",NS)
    require(rights is not None and rights.attrib.get("license") in (LICENSE,LICENSE.replace("https:","http:")),"Unexpected CSL rights: "+name)
    title=clean(info.findtext("c:title",default="",namespaces=NS)) or doc.attrib.get("{http://www.w3.org/XML/1998/namespace}lang","")
    require(title,"Missing title/locale: "+name)
    people=[]
    for role in ("author","contributor","translator"):
        for person in info.findall("c:"+role,NS):
            n=clean(person.findtext("c:name",default="",namespaces=NS))
            require(n,"Missing person name: "+name)
            people.append({"role":role,"name":n})
    # Do not republish contributor email addresses; source XML retains its original metadata.
    return {"path":path,"kind":kind,"title":title,"people":people,
        "styleId":info.findtext("c:id",default="",namespaces=NS),
        "updated":info.findtext("c:updated",default="",namespaces=NS),
        "originalRightsText":clean(rights.text),"originalLicenseUri":rights.attrib["license"],
        "license":"CC-BY-SA-3.0","gitBlob":digest,"sha256":sha(raw),"bytes":size,
        "upstreamCommit":commit,"upstreamUrl":"https://github.com/citation-style-language/"+repo+"/blob/"+commit+"/"+name,
        "sourceModificationStatus":"exact-upstream-bytes","deliveryApproved":False}
def main():
    require(len(sys.argv)==2,"Usage: prepare-csl-attribution-review.py OUTDIR")
    out=Path(sys.argv[1]).resolve()
    require(not out.exists() and not out.is_relative_to(ROOT),"Choose a new output outside checkout")
    rows=[]
    for pin in PINS:
        name,digest,size,repo,commit=pin
        path="src/interior/csl/"+name
        source=ROOT/path
        require(source.is_file() and not source.is_symlink(),"Unsafe local file")
        raw=source.read_bytes()
        r=verify_and_extract(path,raw,pin)
        upstream=get(repo,commit,name,size)
        require(raw==upstream,"Upstream byte mismatch: "+name)
        rows.append(r)
    require(len(rows)==17 and len({r["path"] for r in rows})==17,"Incomplete file coverage")
    declarations=[]
    for repo,commit,digest in READMES:
        raw=get(repo,commit,"README.md",100000)
        require(blob(raw)==digest,"Upstream README changed")
        lines=raw.decode().splitlines()
        selected=[l for l in lines if l.startswith("All ") and "Creative Commons Attribution-ShareAlike 3.0 Unported" in l or l.startswith("For attribution,") and "CSL project" in l]
        require(len(selected)==2,"Upstream attribution requirement not found")
        declarations.append({"repository":repo,"commit":commit,"gitBlob":digest,"sha256":sha(raw),"attributionRequirementVerified":True,
            "sourceUrl":"https://github.com/citation-style-language/"+repo+"/blob/"+commit+"/README.md"})
    lines=["PSG Citation Style Language attribution — review candidate",
        "Citation Style Language (CSL) project: "+PROJECT,
        "CSL styles and locales are separately licensed under Creative Commons Attribution-ShareAlike 3.0 Unported.",
        "License: "+LICENSE,"",
        "Source files listed below are byte-identical to the cited upstream revisions.",
        "Bundling/serialization does not replace the original license; final delivery and any transformation obligations require review.",
        "The application is not claiming ownership of these CSL resources.",""]
    for r in rows:
        lines.extend([r["title"]+" ("+Path(r["path"]).name+")",
            "Credits: "+("; ".join(p["name"]+" ["+p["role"]+"]" for p in r["people"]) or "See upstream metadata"),
            "Source: "+r["upstreamUrl"],"License: "+r["originalLicenseUri"],
            "Source modifications: none detected against the pinned upstream file.",""])
    notice=("\n".join(lines)+"\n").encode()
    report={"schemaVersion":1,"status":"csl-original-source-attribution-review-only",
        "releaseReady":False,"distributionApproved":False,"project":PROJECT,
        "license":"CC-BY-SA-3.0","licenseUri":LICENSE,
        "sourceFiles":rows,"upstreamAttributionDeclarations":declarations,
        "notice":{"path":"csl-attribution-review.txt","sha256":sha(notice),"bytes":len(notice)},
        "limitations":["Exact source identity only, not verification of emitted JS serialization or public notice access.",
            "No update of Harvard or IEEE; the pinned older upstream versions are retained.",
            "No legal clearance, publication, or change to application license."]}
    out.mkdir()
    (out/"csl-attribution-review.txt").write_bytes(notice)
    (out/"csl-provenance-review.json").write_text(json.dumps(report,indent=2,ensure_ascii=False)+"\n",encoding="utf-8")
    print(json.dumps({"styles":sum(r["kind"]=="style" for r in rows),"locales":sum(r["kind"]=="locale" for r in rows),
        "exactUpstreamFiles":len(rows),"notice":report["notice"],"releaseReady":False}))
if __name__=="__main__": main()
