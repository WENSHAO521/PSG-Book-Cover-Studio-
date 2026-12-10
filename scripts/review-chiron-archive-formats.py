#!/usr/bin/env python3
"""Check exact locked Chiron npm archives and reconcile mislabeled resources.
No conversion, install mutation, publication or approval."""
import base64,hashlib,io,json,struct,sys,tarfile
from pathlib import Path
ROOT=Path(__file__).resolve().parents[1]
PINS={
 "installed":"5cc3efb60aad3a8b58339b42503bc7364828466a50a560e072702ff937993403",
 "delivery":"9c9fb1a3e5b9770f76e9d034db40ee50262f2d3fc458678fe2bbcb7d7b7b6c07",
 "lock":"21b59489f023a120c83b7609d7d240576aaba0562cb4c6f8dca1806c439e991c"}
def need(ok,msg):
    if not ok: raise ValueError(msg)
def sha(b): return hashlib.sha256(b).hexdigest()
def load(p,pin):
    b=p.read_bytes();need(sha(b)==pin,"Input changed: "+str(p));return json.loads(b)
def sfnt(b):
    if len(b)<12 or b[:4]!=b'\0\1\0\0':return {"directoryValid":False,"tables":[]}
    n=struct.unpack_from(">H",b,4)[0]
    if not 0<n<=256 or 12+16*n>len(b):return {"directoryValid":False,"tables":[]}
    tags=[]; valid=True
    for i in range(n):
        tag,checksum,offset,size=struct.unpack_from(">4sIII",b,12+i*16)
        tags.append(tag.decode("ascii",errors="replace"))
        if offset<12+16*n or offset+size>len(b) or offset%4:valid=False
    return {"directoryValid":valid and len(set(tags))==n and set(["head","maxp","cmap","name","glyf","loca"]).issubset(tags),"tables":tags}
def main():
    need(len(sys.argv)==4,"Usage: review-chiron-archive-formats.py INSTALLED_JSON DELIVERY_JSON ARCHIVE_DIR")
    cat=load(Path(sys.argv[1]),PINS["installed"]);inv=load(Path(sys.argv[2]),PINS["delivery"])
    lock=load(ROOT/"package-lock.json",PINS["lock"])["packages"]
    need(cat["lockfileSha256"]==inv["lockfile"]["sha256"]==PINS["lock"],"Lock mismatch")
    need(all(x["releaseReady"] is False and x["distributionApproved"] is False for x in [cat,inv]),"Wrong review scope")
    groups={"@fontsource-variable/chiron-hei-hk":(244,121),"@fontsource-variable/chiron-sung-hk":(236,118)}
    bad=cat["rejectedFiles"];need(len(bad)==480 and {r["packageName"] for r in bad}==set(groups),"Rejected scope mismatch")
    delivered={}
    for r in inv["files"]:delivered.setdefault((r["sha256"],r["bytes"]),[]).append(r["path"])
    rows=[];packages=[]
    for name,(n,nd) in groups.items():
        p=lock["node_modules/"+name];path=Path(sys.argv[3])/(name.split("/")[-1]+"-"+p["version"]+".tgz")
        need(path.is_file() and 0<path.stat().st_size<=256*1024*1024,"Invalid archive size")
        raw=path.read_bytes()
        sri="sha512-"+base64.b64encode(hashlib.sha512(raw).digest()).decode()
        need(sri==p["integrity"],"Archive SRI mismatch: "+name)
        selected=[r for r in bad if r["packageName"]==name]
        need(len(selected)==n and all(r["version"]==p["version"] for r in selected),"Version mismatch")
        bypath={"package/"+r["path"]:r for r in selected};seen=set();archiveRows=[]
        with tarfile.open(fileobj=io.BytesIO(raw),mode="r:gz") as t:
            for entry in t:
                if entry.name not in bypath:continue
                need(entry.isfile() and entry.name not in seen and entry.size<=8*1024*1024,"Invalid archive entry")
                seen.add(entry.name);r=bypath[entry.name];b=t.extractfile(entry).read()
                need(len(b)==r["bytes"] and sha(b)==r["sha256"] and b[:4].hex()==r["headerHex"],"Installed/archive mismatch")
                hits=delivered.get((r["sha256"],r["bytes"]),[])
                archiveRows.append({**r,"archiveByteMatch":True,"sfnt":sfnt(b),"historicalDeliveryPaths":hits})
        need(seen==set(bypath),"Missing archive members")
        need(sum(len(r["historicalDeliveryPaths"]) for r in archiveRows)==nd,"Historical delivery mismatch")
        rows.extend(archiveRows)
        packages.append({"name":name,"version":p["version"],"integrity":sri,"archiveBytes":len(raw),"archiveSha256":sha(raw),
          "rejectedSourceFiles":n,"historicalDeliveryFiles":nd,"validSfntDirectories":sum(r["sfnt"]["directoryValid"] for r in archiveRows)})
    report={"schemaVersion":1,"status":"chiron-archive-format-review-only","releaseReady":False,"distributionApproved":False,
       "inputDigests":PINS,"packages":packages,"rows":rows,
       "counts":{"archiveExactMatches":len(rows),"historicalDeliveryFiles":sum(len(r["historicalDeliveryPaths"]) for r in rows),
       "historicalDeliveryBytes":sum(r["bytes"]*len(r["historicalDeliveryPaths"]) for r in rows),"validSfntDirectories":sum(r["sfnt"]["directoryValid"] for r in rows)},
       "limitations":["SFNT directory check is not full font decoding, sanitizer or shaping validation.",
          "Exact archived bytes prove a package-format mismatch, not legal or print clearance.",
          "No font binary conversion, rename, package upgrade or publication; historical output is not a live production inspection."]}
    print(json.dumps(report,indent=2))
if __name__=="__main__": main()
