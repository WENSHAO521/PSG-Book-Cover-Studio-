#!/usr/bin/env python3
"""Review-only local package staging. Does not publish or grant rights."""
import hashlib, json, os, pathlib, tarfile, io, gzip, base64
assert os.environ.get("GITHUB_ACTIONS")=="true" and os.environ.get("GITHUB_REF_NAME")=="verify/psg-lcms-package-v1"
root=pathlib.Path("."); tmp=pathlib.Path(os.environ["RUNNER_TEMP"])
source=root/"upstream-lcms"
expected={"lcms.js":"c8b9b22c6047a539a87b0480c3ac41d308b8b4f399a066d8625c14a0a2ff3f6c","lcms.wasm":"c96b86b2ef6ab5ba3f8a990c021135a28c72cc3d58ae8cf05f4134b6c3992b14","lcms.min.js":"65b762863a5e84644e9afd05e2185b4e671a135589e5c779a063cb0ae6474283","lcms.min.js.map":"40d17f674ad4e053964f1838df187e0046f4ed36da942bf0b39a18dfa79879ae"}
sha=lambda b:hashlib.sha256(b).hexdigest()
files={}
for name,want in expected.items():
    b=(source/"dist"/name).read_bytes();assert sha(b)==want;files["dist/"+name]=b
for path,want in {"LICENSE.md":"0ab16b2bfb8b51ce0889f89b59724f9f8f15a5af5d32965f75b7949010fe0383","Little-CMS/LICENSE":"6dbd60437f8ef91d8de1f08ad75882547fd4931bfcc3566a0735f28db1484d31","build.sh":"4be8f94c2de6dd5d670827bee5db96555210d38211677abf0084ea8f664ca18e","lib/api.js":"5abb7b489b9aebffcadee265502ed5101fa641a5846b5b4724833368f6f0cc58","lib/constants.js":"cd9ccb6c326a8f6fe106e5c3fd70c972ceecbb48b095afd7e98e40b2a0cfe5da","lib/post.js":"6f66e79703871b83696e524c17b701f3cf5bb9f066e897232febff678c7d0baa","lib/export.txt":"e5c5f728b4e5e16cfec92313dee55501456a6b59805428e38a8ad42d2ec4dda6"}.items():
    b=(source/path).read_bytes();assert sha(b)==want;files[path]=b
meta=json.loads((source/"package.json").read_bytes())
assert meta["name"]=="lcms-wasm" and meta["version"]=="1.0.5" and meta["license"]=="MIT"
files["UPSTREAM-PACKAGE.json"]=(source/"package.json").read_bytes()
manifest={"name":"@psg/lcms-wasm","version":"1.0.5-review.1","private":True,"type":"module","main":"./dist/lcms.js","license":"SEE LICENSE IN THIRD-PARTY-NOTICES.md","description":"PSG independently rebuilt Little CMS review candidate; not approved for distribution","author":meta["author"],"psgReviewOnly":True}
files["package.json"]=(json.dumps(manifest,indent=2)+"\n").encode()
files["THIRD-PARTY-NOTICES.md"]=b"Review-only package. Existing applicable upstream license grants are preserved, not replaced.\n\nOriginal lcms-wasm MIT notice: LICENSE.md.\nLittle CMS MIT notice: Little-CMS/LICENSE.\nGenerated Emscripten/LLVM and linked content attribution and corresponding-source review remain open. No distribution approval or new license grant is asserted.\n"
prov={"upstream":"https://github.com/mattdesl/lcms-wasm","upstreamCommit":"762214c66e907674c8a5538223c624291f5039dd","coreCommit":"c2a54017d73080f97c5cd34a78ff2fb51564aade","emsdkCommit":"6abe5123c34a7751a2d5b679e856b2591ba04145","emscripten":"3.1.73","esbuild":"0.20.0","candidateReferenceRun":48524192680,"crossRunnerRun":48525090963,"releaseReady":False,"distributionApproved":False,"correspondingSourceComplete":False,"sourceScope":"Build recipe and wrapper inputs included; upstream core source and toolchain not bundled in this test package."}
files["PSG-BUILD-PROVENANCE.json"]=(json.dumps(prov,indent=2)+"\n").encode()
def pack(path):
    with path.open("wb") as raw,gzip.GzipFile(fileobj=raw,filename="",mtime=0,compresslevel=9) as gz,tarfile.open(fileobj=gz,mode="w",format=tarfile.PAX_FORMAT) as tar:
        for name,b in sorted(files.items()):
            m=tarfile.TarInfo("package/"+name);m.size=len(b);m.mode=0o644;m.mtime=0;m.uid=m.gid=0;tar.addfile(m,io.BytesIO(b))
a=tmp/"psg-lcms-review.tgz";b=tmp/"psg-lcms-review-repeat.tgz";pack(a);pack(b)
assert a.read_bytes()==b.read_bytes()
with tarfile.open(a,"r:gz") as tar:
    assert set(tar.getnames())=={"package/"+p for p in files}
    for m in tar:
        assert m.isfile() and tar.extractfile(m).read()==files[m.name.removeprefix("package/")]
report={"status":"lcms-private-package-review-only","releaseReady":False,"distributionApproved":False,"correspondingSourceComplete":False,"name":manifest["name"],"version":manifest["version"],"archiveSha256":sha(a.read_bytes()),"archiveIntegrity":"sha512-"+base64.b64encode(hashlib.sha512(a.read_bytes()).digest()).decode(),"archiveBytes":a.stat().st_size,"repeatArchiveMatch":True,"files":[{"path":p,"sha256":sha(v),"bytes":len(v)} for p,v in sorted(files.items())],"scope":"Private candidate, original notices retained, no publication or production dependency migration."}
(tmp/"lcms-package-review.json").write_text(json.dumps(report,indent=2)+"\n")
print(json.dumps(report,indent=2))
