#!/usr/bin/env python3
"""Generate separate CycloneDX 1.6 retained-file and source-candidate review BOMs."""
import hashlib
import json
from pathlib import Path
import sys

ROOT = Path(__file__).resolve().parents[1]
MANIFEST = ROOT / "docs/brotli-controlled-package-review-manifest.json"
REPORT_SHA = "f83a5f1486471bb4a9bbee00da8173a1937e3efd9845c33144dc27664657671e"
MANIFEST_SHA = "e5ba19984d5271857e520245415927fc8938609aa7ec30d50162438334354f32"
def load(path, expected):
    data = path.read_bytes()
    if hashlib.sha256(data).hexdigest() != expected:
        raise ValueError("Unexpected input SHA-256: " + str(path))
    return json.loads(data)
def prop(name, value):
    return {"name":"psg:review:"+name,"value":str(value)}
def bom(ref, name, description, components):
    return {"$schema":"http://cyclonedx.org/schema/bom-1.6.schema.json","bomFormat":"CycloneDX",
            "specVersion":"1.6","version":1,
            "metadata":{"component":{"type":"library","bom-ref":ref,"name":name,"version":"2.3.2","description":description},
                        "properties":[prop("releaseReady","false"),prop("distributionApproved","false"),prop("evidenceRun","48432520513")]},
            "components":components,
            "compositions":[{"aggregate":"incomplete","assemblies":[ref]}]}
def generate(report_path, output):
    manifest=load(MANIFEST,MANIFEST_SHA)
    report=load(report_path,REPORT_SHA)
    if any(x.get("releaseReady") is not False or x.get("distributionApproved") is not False for x in (manifest,report)):
        raise ValueError("Invalid review state")
    if len(report["files"])!=25 or len({f["path"] for f in report["files"]})!=25 or len(manifest["components"])!=17:
        raise ValueError("Unexpected evidence count")
    files={f["path"]:f for f in report["files"]}
    for c in manifest["candidateFiles"]:
        if files["pkg/"+c["name"]]["sha256"] != c["sha256"]:
            raise ValueError("Candidate file mismatch")
    d=report["dictionary"]
    if not d["contiguousMatch"] or d["bytes"]!=122784 or d["containingSections"]!=[11]:
        raise ValueError("Dictionary evidence mismatch")
    product=[{"type":"file","bom-ref":"file:"+f["path"],"name":f["path"],
              "hashes":[{"alg":"SHA-256","content":f["sha256"]}],
              "properties":[prop("bytes",f["bytes"]),prop("scope","review-package-file-observed")]} for f in report["files"]]
    product.append({"type":"data","bom-ref":"embedded:brotli-dictionary","name":"Brotli static dictionary",
                    "description":"Exact contiguous dictionary bytes found inside the observed WASM Data Section; not a standalone shipped file.",
                    "hashes":[{"alg":"SHA-256","content":d["sha256"]}],
                    "properties":[prop("bytes",d["bytes"]),prop("wasmOffset",d["offset"]),prop("historicalLicenseContext","Apache-2.0; final applicable attribution review pending")]})
    sources=[]
    for c in manifest["components"]:
        sources.append({"type":"library","bom-ref":"source:"+c["name"]+"@"+c["version"],"name":c["name"],"version":c["version"],
                        "purl":"pkg:cargo/"+c["name"]+"@"+c["version"],
                        "properties":[prop("upstreamDeclaredLicense",c["declaredLicense"]),prop("observedCompilation",c["observedCompilation"]),
                                      prop("finalBinaryLinkage",c["finalBinaryLinkage"]),prop("attributionReview",c["attributionReview"])]})
    product_bom=bom("review:retained-files","PSG Brotli retained-file review","Observed isolated review package files and one confirmed embedded data component. Excludes the generated report itself. Not an installed or distributed package or a complete binary-linked SBOM.",product)
    source_bom=bom("review:source-candidates","PSG Brotli source-candidate review","Cargo source graph and observed compilation classification. Host-only observations are not assertions of runtime inclusion. No final linked dependency graph is claimed.",sources)
    output.mkdir(parents=True,exist_ok=True)
    for name,doc in (("retained-files.cdx.json",product_bom),("source-candidates.cdx.json",source_bom)):
        (output/name).write_text(json.dumps(doc,indent=2,ensure_ascii=False)+"\n",encoding="utf-8")
    print(json.dumps({"releaseReady":False,"distributionApproved":False,"retainedFileComponents":len(product)-1,"confirmedEmbeddedDataComponents":1,"sourceCandidates":len(sources),"targetLibraryArchivesRecordedSeparately":len(report["targetLibraryArchives"]),"composition":"incomplete"}))
if __name__=="__main__":
    generate(Path(sys.argv[1]),Path(sys.argv[2]))
