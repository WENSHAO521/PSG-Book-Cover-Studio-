#!/usr/bin/env python3
"""Exact lcms-wasm npm release provenance review. No rebuild or redistribution."""
import base64
import hashlib
import io
import json
from pathlib import Path
import re
import subprocess
import tarfile
import tempfile
from urllib.request import urlopen

ROOT=Path(__file__).resolve().parents[1]
UPSTREAM="https://github.com/mattdesl/lcms-wasm.git"
VERSION="1.0.5"
def require(ok,message):
    if not ok: raise ValueError(message)
def get(url,limit):
    with urlopen(url,timeout=60) as response:
        require(response.status==200,"HTTP fetch failed")
        data=response.read(limit+1)
    require(len(data)<=limit,"Oversized response")
    return data
def sha(data): return hashlib.sha256(data).hexdigest()
def integrity(data): return "sha512-"+base64.b64encode(hashlib.sha512(data).digest()).decode()
def git(root,*args): return subprocess.check_output(["git",*args],cwd=root,timeout=120)
def checkout(root,url,commit):
    require(re.fullmatch(r"[0-9a-f]{40}",commit),"Invalid upstream commit")
    root.mkdir()
    git(root,"init","-q")
    git(root,"fetch","--depth=1",url,commit)
    require(git(root,"rev-parse","FETCH_HEAD").decode().strip()==commit,"Fetched commit mismatch")

def main():
    provenance=json.loads((ROOT/"vendor/lcms-wasm-1.0.5-provenance.json").read_bytes())
    meta=json.loads(get("https://registry.npmjs.org/lcms-wasm/"+VERSION,2*1024*1024))
    require(meta["name"]=="lcms-wasm" and meta["version"]==VERSION,"Registry identity mismatch")
    require(meta["dist"]["integrity"]==provenance["upstreamIntegrity"],"Registry integrity changed")
    archive=get("https://registry.npmjs.org/lcms-wasm/-/lcms-wasm-1.0.5.tgz",16*1024*1024)
    require(integrity(archive)==provenance["upstreamIntegrity"],"Registry archive mismatch")
    commit=meta.get("gitHead","")
    require(re.fullmatch(r"[0-9a-f]{40}",commit),"No exact registry gitHead; do not infer from main")
    files={}
    with tarfile.open(fileobj=io.BytesIO(archive),mode="r:gz") as tar:
        for member in tar.getmembers():
            if member.isdir(): continue
            require(member.isfile() and member.name.startswith("package/") and ".." not in Path(member.name).parts and member.size<=16*1024*1024,"Unexpected archive member")
            require(member.name not in files,"Duplicate archive member")
            data=tar.extractfile(member).read()
            require(len(data)==member.size,"Truncated archive member")
            files[member.name]=data
    for name,digest in provenance["unchangedFiles"].items():
        require(sha(files[name])==digest,"Original archive member mismatch: "+name)
    candidate=(ROOT/"vendor/lcms-wasm-1.0.5-psg.tgz").read_bytes()
    require(sha(candidate)==provenance["candidateSHA256"],"Local repack changed")
    with tempfile.TemporaryDirectory(prefix="psg-lcms-source-") as tmp:
        root=Path(tmp)
        src=root/"upstream"
        checkout(src,UPSTREAM,commit)
        tree=git(src,"ls-tree",commit,"Little-CMS").decode().strip()
        match=re.fullmatch(r"160000 commit ([0-9a-f]{40})\tLittle-CMS",tree)
        require(match is not None,"Missing exact Little-CMS submodule")
        sub=match[1]
        modules=git(src,"show",commit+":.gitmodules").decode()
        urls=re.findall(r"^\s*url\s*=\s*(\S+)\s*$",modules,re.M)
        require(len(urls)==1 and urls[0].rstrip("/").removesuffix(".git")=="https://github.com/mm2/Little-CMS","Unexpected submodule origin")
        matches=[]
        for name in sorted(files):
            rel=name.removeprefix("package/")
            try: data=git(src,"show",commit+":"+rel)
            except subprocess.CalledProcessError:
                matches.append({"path":rel,"presentInGit":False,"exact":False})
                continue
            matches.append({"path":rel,"presentInGit":True,"exact":data==files[name],"npmSha256":sha(files[name]),"gitSha256":sha(data)})
        required=["build.sh","lib/api.js","lib/constants.js","lib/post.js","lib/export.txt","LICENSE.md",".gitmodules","dist/lcms.wasm","dist/lcms.js","dist/lcms.min.js"]
        by={r["path"]:r for r in matches}
        # Record mismatches instead of falsely claiming gitHead reproduces npm.
        source=root/"little-cms"
        checkout(source,"https://github.com/mm2/Little-CMS.git",sub)
        rows=git(source,"ls-tree","-r","-l",sub).decode().splitlines()
        source_paths=[r.split("\t",1)[1] for r in rows if "\t" in r]
        notices=[]
        for path in source_paths:
            if re.match(r"^(COPYING|LICENSE|NOTICE|COPYRIGHT)([._-].*)?$",Path(path).name,re.I):
                data=git(source,"show",sub+":"+path)
                notices.append({"path":path,"bytes":len(data),"sha256":sha(data)})
        build=files["package/build.sh"].decode()
        wasm=files["package/dist/lcms.wasm"]
        # Presence of producer strings is only a clue, not proof of compiler identity.
        hints=sorted(set(x.decode("ascii") for x in re.findall(rb"(?:Emscripten|emscripten|clang|LLVM)[ -~]{0,80}",wasm)))[:30]
        print(json.dumps({"schemaVersion":1,"status":"lcms-exact-release-source-review-only","releaseReady":False,
            "distributionApproved":False,"correspondingSourceComplete":False,"npmVersion":VERSION,"npmGitHead":commit,
            "npmArchiveSha256":sha(archive),"npmIntegrity":integrity(archive),"candidateArchiveSha256":sha(candidate),
            "upstreamSourceTree":git(src,"rev-parse",commit+"^{tree}").decode().strip(),
            "littleCmsCommit":sub,"littleCmsTree":git(source,"rev-parse",sub+"^{tree}").decode().strip(),
            "littleCmsSourceFiles":len(source_paths),"littleCmsCFiles":sum(p.startswith("src/") and p.endswith(".c") for p in source_paths),
            "littleCmsNotices":notices,"npmGitFileComparison":matches,
            "requiredSourceAndBinaryFilesExact":all(by.get(k,{}).get("exact") is True for k in required),
            "buildRecipe":build,"wasmProducerStringHints":hints,
            "limitations":["Registry gitHead and exact file comparison identify provenance, not compiler reproduction.",
              "No source archive or binaries uploaded; no exact Emscripten toolchain established.",
              "No nested dependency legal scope or corresponding-source completeness determination."]},indent=2))

if __name__=="__main__": main()
