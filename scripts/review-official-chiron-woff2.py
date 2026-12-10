#!/usr/bin/env python3
"""Compare official Chiron TrueType-outline WOFF2 npm candidates with pinned Git trees.
Metadata only; no install, font conversion or publication."""
import base64,hashlib,io,json,re,struct,tarfile
from pathlib import PurePosixPath
from urllib.request import urlopen,Request

PINS=[
 ("chiron-hei-hk","2.6.9","2.609","106b59c99e6164b26a11d46214a98dd68386b31a","2a46bcb5f6191ada245fad2ce7bf8e5e12d900b4","fa096e89aaf4e235144b936efbe9832e6dff2e6e","Chiron Hei HK WS"),
 ("chiron-sung-hk","1.0.24","1.024","afbff1d96113607c7dab761c445604b20838ec76","b1819c95cf45b08958a4675370a9ff85e9fb92f2","fe6aff9a01cea150d8ad9ade51c15852f2e59eb8","Chiron Sung HK WS")]
def need(ok,msg):
    if not ok:raise ValueError(msg)
def sha(b):return hashlib.sha256(b).hexdigest()
def blob(b):return hashlib.sha1(b"blob "+str(len(b)).encode()+b"\0"+b).hexdigest()
def get(url,limit):
    with urlopen(Request(url,headers={"User-Agent":"PSG-Chiron-review/1.0"}),timeout=90) as r:
        need(r.status==200 and r.url==url,"Unexpected response URL")
        b=r.read(limit+1)
    need(0<len(b)<=limit,"Response exceeds bound")
    return b
def main():
    packages=[]
    for name,version,fontversion,commit,tree,license_blob,family in PINS:
        package=name+"-webfont-truetype"
        base="https://api.github.com/repos/chiron-fonts/"+name
        c=json.loads(get(base+"/git/commits/"+commit,200000))
        need(c["sha"]==commit,"Commit mismatch")
        root=json.loads(get(base+"/git/trees/"+c["tree"]["sha"],200000))
        need(any(x["path"]=="WOFF2_TTF" and x["sha"]==tree for x in root["tree"]),"Tree binding mismatch")
        t=json.loads(get(base+"/git/trees/"+tree+"?recursive=1",2000000))
        need(t["sha"]==tree and not t["truncated"],"Incomplete tree")
        expected={r["path"]:r for r in t["tree"] if r["type"]=="blob" and r["path"].endswith((".woff2",".css"))}
        need(sum(p.endswith(".woff2") for p in expected)==288 and sum(p.endswith(".css") for p in expected)==6,"Unexpected tree scope")
        notice=get("https://raw.githubusercontent.com/chiron-fonts/"+name+"/"+commit+"/LICENSE.md",64000)
        need(blob(notice)==license_blob and b"SIL OPEN FONT LICENSE Version 1.1" in notice,"Original license mismatch")
        meta=json.loads(get("https://registry.npmjs.org/"+package+"/"+version,200000))
        need(meta["name"]==package and meta["version"]==version and meta["license"]=="OFL-1.1","Registry identity mismatch")
        url="https://registry.npmjs.org/"+package+"/-/"+package+"-"+version+".tgz"
        need(meta["dist"]["tarball"]==url,"Unexpected registry tarball")
        raw=get(url,256*1024*1024)
        sri="sha512-"+base64.b64encode(hashlib.sha512(raw).digest()).decode()
        need(sri==meta["dist"]["integrity"],"Registry SRI mismatch")
        rows=[]; notices=[]; seen=set(); findings=[]; css_sources={}
        with tarfile.open(fileobj=io.BytesIO(raw),mode="r:gz") as tar:
            for e in tar:
                if e.isdir():continue
                path=e.name
                need(path.startswith("package/") and e.isfile() and path not in seen and 0<=e.size<=16*1024*1024,"Unsafe archive member")
                need(all(p not in ("","..",".") for p in path.split("/")),"Unsafe path")
                seen.add(path)
                p=path[len("package/"):]
                b=tar.extractfile(e).read()
                if PurePosixPath(p).name.lower() in ("license","license.md","license.txt","ofl.txt"):
                    notices.append({"path":p,"sha256":sha(b),"exactOriginal":b==notice})
                if not p.endswith((".woff2",".css")):continue
                original=expected.get(p)
                exact=bool(original and original["sha"]==blob(b) and original["size"]==len(b))
                row={"path":p,"bytes":len(b),"sha256":sha(b),"gitBlob":blob(b),"exactOfficialTreeMatch":exact}
                if not exact:findings.append({"path":p,"code":"official-tree-mismatch"})
                if p.endswith(".woff2"):
                    # Header only, not Brotli decompression, glyph validity or print compatibility.
                    valid=len(b)>=48 and b[:4]==b"wOF2" and b[4:8]==b"\0\1\0\0" and struct.unpack_from(">I",b,8)[0]==len(b)
                    row["woff2TrueTypeHeaderValid"]=valid
                    if not valid:findings.append({"path":p,"code":"invalid-woff2-truetype-header"})
                else:
                    s=b.decode("utf8")
                    families=set(re.findall(r"font-family:\s*['\"]([^'\"]+)['\"]",s))
                    refs=set(re.findall(r"url\(['\"]\.\./(woff2/[^'\"]+\.woff2)['\"]\)",s))
                    css_sources[p]=refs
                    row.update({"families":sorted(families),"referencedFonts":len(refs)})
                    if families!={family} or not refs:findings.append({"path":p,"code":"unexpected-css-family-or-references"})
                rows.append(row)
        actual={r["path"] for r in rows}
        for p in sorted(set(expected)-actual):findings.append({"path":p,"code":"missing-official-tree-member"})
        for p,refs in css_sources.items():
            for ref in sorted(refs-actual):findings.append({"path":p,"source":ref,"code":"missing-css-font"})
        if not any(n["exactOriginal"] for n in notices):findings.append({"code":"original-license-not-exact-in-package"})
        packages.append({"name":package,"version":version,"fontVersion":fontversion,"upstreamCommit":commit,"upstreamTree":tree,"family":family,
          "archiveSha256":sha(raw),"integrity":sri,"archiveBytes":len(raw),"officialLicenseGitBlob":license_blob,"officialLicenseSha256":sha(notice),
          "archiveNotices":notices,"rows":rows,"findings":findings,"counts":{"exactTreeMatches":sum(r["exactOfficialTreeMatch"] for r in rows),
          "validWoff2Headers":sum(r.get("woff2TrueTypeHeaderValid",False) for r in rows),"cssFiles":len(css_sources),"findings":len(findings)}})
    print(json.dumps({"schemaVersion":1,"status":"official-chiron-woff2-candidate-review-only","releaseReady":False,"distributionApproved":False,
      "packages":packages,"limitations":["Pinned npm versions originate from official upstream package.json; registry SRI checked and font/CSS blobs compared independently.",
      "Header validation is not full WOFF2 decoding or rendering. Any differences and missing exact notice remain explicit findings.",
      "Official WS CSS family and newer font version may alter saved-book layout. No migration or compatibility approval."]},indent=2))
if __name__=="__main__":main()
