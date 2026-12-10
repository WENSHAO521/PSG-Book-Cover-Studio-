#!/usr/bin/env python3
"""Prepare an opt-in local CSS replacement for QJ Chuanming using unmodified I.Ming 8.10.

Never downloads, copies, modifies or publishes font bytes. Does not edit the checkout.
The resulting stylesheet is intended to replace src/fonts/chuanming/chuanming.css
in a recipient's local development copy after the recipient places the verified
original at src/fonts/chuanming/source/I.Ming-8.10.ttf.
"""
import argparse
import hashlib
import json
from pathlib import Path
import sys

PIN={"bytes":25887784,"gitBlob":"8bd6ad7fe243a36e4c1a5be0b154ec9b5d849e40",
     "upstreamCommit":"55fcbf7ffeee83046a94a087bfa88841358e09de",
     "upstreamPath":"8.10/I.Ming-8.10.ttf",
     "licenseBlob":"54fa17bed23e98ad0d64fe8a2d49ba1ca4e45f87"}
ROOT=Path(__file__).resolve().parents[1]
CSS="""/* Local recipient replacement; do not publish this review stylesheet.
 * The original I.Ming 8.10 file is unmodified; the CSS alias preserves the
 * existing application family reference, not the original font's name table.
 * Original font remains under IPA Font License v1.0.
 */
@font-face {
  font-family: 'QJ Chuanming';
  font-style: normal;
  font-weight: 400;
  font-display: swap;
  src: url('./source/I.Ming-8.10.ttf') format('truetype');
}
"""

def need(ok,msg):
    if not ok: raise ValueError(msg)

def verify_original(path):
    need(path.is_file() and not path.is_symlink(),"Original must be a regular file")
    need(path.stat().st_size==PIN["bytes"],"Original font size mismatch")
    sha=hashlib.sha256()
    blob=hashlib.sha1(b"blob "+str(PIN["bytes"]).encode()+b"\0")
    total=0
    with path.open("rb") as f:
        for chunk in iter(lambda:f.read(1024*1024),b""):
            total+=len(chunk)
            need(total<=PIN["bytes"],"Original grew during reading")
            sha.update(chunk)
            blob.update(chunk)
    need(total==PIN["bytes"] and blob.hexdigest()==PIN["gitBlob"],"Original font identity mismatch")
    return {"bytes":total,"sha256":sha.hexdigest(),"gitBlob":blob.hexdigest()}

def prepare(original,output,root=ROOT):
    need(not output.exists() and not output.is_symlink(),"Choose a new output file")
    need(not output.resolve().is_relative_to(root.resolve()),"Output must be outside the checkout")
    need(output.suffix==".css","Output must be a CSS file")
    fp=verify_original(original)
    license=(root/"src/fonts/chuanming/IPA_Font_License_Agreement_v1.0.md").read_bytes()
    need(hashlib.sha1(b"blob "+str(len(license)).encode()+b"\0"+license).hexdigest()==PIN["licenseBlob"],"IPA license changed")
    with output.open("x",encoding="utf-8",newline="\n") as f:
        f.write(CSS)
    return {"status":"local-original-replacement-candidate-only","releaseReady":False,
            "distributionApproved":False,"original":fp,"upstreamCommit":PIN["upstreamCommit"],
            "licenseGitBlob":PIN["licenseBlob"],"stylesheetSha256":hashlib.sha256(CSS.encode()).hexdigest(),
            "checkoutModified":False,"fontCopied":False,
            "limitations":["Recipient must explicitly install original at source/I.Ming-8.10.ttf and replace CSS in local checkout.",
            "Browser rendering and PDF/EPUB export must be verified separately; do not deploy the local replacement."]}

def main():
    parser=argparse.ArgumentParser(description=__doc__)
    parser.add_argument("original",type=Path)
    parser.add_argument("output",type=Path)
    args=parser.parse_args()
    try:
        print(json.dumps(prepare(args.original,args.output),indent=2))
    except (OSError,ValueError) as e:
        print(str(e),file=sys.stderr)
        return 1
    return 0
if __name__=="__main__": sys.exit(main())
