"""Bind the compiled KaTeX OFL notice to the exact verified font release."""
import hashlib
import json
import re

SLOT="node_modules/katex"
PIN={
 "version":"0.19.1",
 "integrity":"sha512-jG8uKntjSEcm2EpQOh0XturpPuuC9r3Sq5HLHdsFdWZT27E672SF19QEi+of0/YeOy15lDgRhKvr5614uRrEfA==",
 "manifest":"docs/third-party-notices/katex-0.19.1-font-provenance.json",
 "manifestBlob":"bf3efbea975ab4f838025b552e8a27ab2041b7e8",
 "notice":"docs/third-party-notices/katex-0.19.1-font-OFL-review.txt",
 "noticeSha":"0e30944bd814510c4b86d6c54f151fe7650776472feb3420d39c929a83268110",
 "noticeBytes":8352,
 "mitSha":"766ccc1f306c885aa45542a9846bbd0a505b27a0374f146778171c2254ce18e3",
 "commit":"8000fbd4e29cca2c0cb1e88b745af3ed2f436b66",
 "tree":"ce7844cbe47a25da1c958384f4d04fac6226e643",
 "fonts":40,"families":12,
}
def sha(b): return hashlib.sha256(b).hexdigest()
def blob(b): return hashlib.sha1(b"blob "+str(len(b)).encode()+b"\0"+b).hexdigest()
def need(ok,msg):
    if not ok: raise ValueError(msg)

def collect_katex(locked,installed,read):
    p=PIN
    need(installed.get("name")=="katex" and installed.get("version")==locked.get("version")==p["version"]
         and installed.get("license")==locked.get("license")=="MIT"
         and locked.get("integrity")==p["integrity"],"KaTeX identity mismatch")
    raw=read(p["manifest"])
    need(blob(raw)==p["manifestBlob"],"KaTeX provenance manifest changed")
    j=json.loads(raw)
    need(j["schemaVersion"]==1 and j["releaseReady"] is False and j["distributionApproved"] is False
         and j["version"]==p["version"] and j["lockIntegrity"]==p["integrity"]
         and j["upstreamCommit"]==p["commit"] and j["upstreamTree"]==p["tree"]
         and j["fontLicenseEvidence"]=="OFL-1.1" and j["programLicenseSha256"]==p["mitSha"],
         "KaTeX provenance identity mismatch")
    mit=read(SLOT+"/LICENSE")
    notice=read(p["notice"])
    need(sha(mit)==p["mitSha"],"KaTeX program notice changed")
    need(sha(notice)==p["noticeSha"]==j["notice"]["sha256"]
         and len(notice)==p["noticeBytes"]==j["notice"]["bytes"],"KaTeX font notice changed")
    paths=set()
    families=set()
    for f in j["files"]:
        path=f["path"]
        need(re.fullmatch(r"node_modules/katex/dist/fonts/KaTeX_[A-Za-z0-9]+-[A-Za-z]+\.(ttf|woff2)",path)
             and path not in paths,"Unexpected or duplicate KaTeX font path")
        data=read(path)
        need(sha(data)==f["sha256"] and blob(data)==f["gitBlob"],"KaTeX font changed: "+path)
        paths.add(path)
        families.add(f["family"])
    need(len(paths)==p["fonts"] and len(families)==p["families"]
         and families==set(j["reservedFontNames"]),"KaTeX font coverage mismatch")
    return [(SLOT+"/LICENSE",mit,{"kind":"original-package-document","licenseScope":"program"}),
            (p["notice"],notice,{"kind":"compiled-font-notice-candidate","licenseScope":"verified-font-files",
             "fontLicense":"OFL-1.1","fontCount":len(paths),"familyCount":len(families),
             "provenanceGitBlob":p["manifestBlob"],"upstreamCommit":p["commit"]})]
