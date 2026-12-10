#!/usr/bin/env python3
"""Prepare a loopback-only Chiron compatibility fixture; never write font binaries to checkout."""
import hashlib,io,json,re,sys,tarfile
from pathlib import Path
from urllib.request import urlopen

ROOT=Path(__file__).resolve().parents[1]
PINS=[
 ("hei","5.3.2","2.6.9","465205f51e609554b9134bf410a3f2d5796c836c38bc916efa7fb90845779688","bf243f645af9188fb07fb8d56ba233c79396d349f6f73a7422681ccf41d916be","fa096e89aaf4e235144b936efbe9832e6dff2e6e"),
 ("sung","5.3.1","1.0.24","093400157267769ac0c44a3863a3cab4f24348cbcc04bd7b4445bc1ad21ebb27","5aa61c4381a9cef52a5099f7991ded8ecca4dc9d35f00f7dcdb5a6b358a66a11","fe6aff9a01cea150d8ad9ade51c15852f2e59eb8")]
def need(ok,msg):
    if not ok:raise ValueError(msg)
def sha(b):return hashlib.sha256(b).hexdigest()
def blob(b):return hashlib.sha1(b"blob "+str(len(b)).encode()+b"\0"+b).hexdigest()
def archive(url,digest):
    with urlopen(url,timeout=90) as r:
        need(r.status==200 and r.url==url,"Unexpected response")
        b=r.read(128*1024*1024+1)
    need(len(b)<=128*1024*1024 and sha(b)==digest,"Archive mismatch")
    return tarfile.open(fileobj=io.BytesIO(b),mode="r:gz")
def members(t):
    result={}
    for e in t:
        if e.isdir():continue
        need(e.isfile() and e.name.startswith("package/") and e.name not in result and all(x not in ("",".","..") for x in e.name.split("/")) and e.size<=16*1024*1024,"Unsafe member")
        if e.name.endswith((".css",".woff2")):
            result[e.name]=t.extractfile(e).read()
    return result
def main():
    need(len(sys.argv)==2,"Choose fixture output")
    out=Path(sys.argv[1]).resolve()
    need(not out.exists() and not out.is_relative_to(ROOT),"Output must be new and outside checkout")
    out.mkdir()
    rows=[]
    for kind,oldversion,newversion,oldsha,newsha,noticeblob in PINS:
        name="chiron-"+kind+"-hk"
        family="Chiron "+kind.title()+" HK"
        pkg=name+"-webfont-truetype"
        notice=(ROOT/"docs/third-party-notices"/(name+"-official-OFL-review.md")).read_bytes()
        need(blob(notice)==noticeblob,"Original notice changed")
        old=members(archive("https://registry.npmjs.org/@fontsource-variable/"+name+"/-/"+name+"-"+oldversion+".tgz",oldsha))
        new=members(archive("https://registry.npmjs.org/"+pkg+"/-/"+pkg+"-"+newversion+".tgz",newsha))
        legacy=(ROOT/"src/fonts/library"/(name+".css")).read_text()
        css=new["package/css/vf.css"].decode()
        for mode,text,assets in [("legacy",legacy,old),("candidate",css,new)]:
            folder=out/kind/mode;folder.mkdir(parents=True)
            if mode=="legacy":
                pattern=r"url\('@fontsource-variable/"+name+r"/(files/[a-zA-Z0-9_.-]+\.woff2)'\)"
            else:
                pattern=r"url\('\.\./(woff2/[a-zA-Z0-9_./-]+\.woff2)'\)"
                need(f"font-family: '{family} WS'" in text,"Unexpected official family")
                text=text.replace(f"font-family: '{family} WS'",f"font-family: '{family} Variable'")
            refs=set(re.findall(pattern,text))
            need(refs,"Missing references")
            for ref in sorted(refs):
                need("package/"+ref in assets,"Missing asset "+ref)
                data=assets["package/"+ref]
                if mode=="candidate":need(data[:4]==b"wOF2","Invalid candidate")
                dest=folder/ref;dest.parent.mkdir(parents=True,exist_ok=True);dest.write_bytes(data)
            text=re.sub(pattern,lambda m:"url('"+m[1]+"')",text)
            (folder/"faces.css").write_text(text)
            (folder/"index.html").write_text('<!doctype html><meta charset="utf-8"><link rel="stylesheet" href="faces.css"><style>body{margin:0}</style>')
            if mode=="candidate":(folder/"OFL.txt").write_bytes(notice)
            rows.append({"kind":kind,"mode":mode,"fontResources":len(refs),"family":family+" Variable",
                "cssSha256":sha(text.encode()),"noticeSha256":sha(notice) if mode=="candidate" else None})
    (out/"fixture.json").write_text(json.dumps({"rows":rows,"releaseReady":False,"distributionApproved":False},indent=2))
if __name__=="__main__":main()
