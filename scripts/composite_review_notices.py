"""Pinned composite license evidence, for candidate collection only."""
import hashlib
import re

OPENCC = {
    "version":"1.4.2", "license":"MIT AND Apache-2.0",
    "integrity":"sha512-EdcspgdROiCCZDM+jZR6Pa670xW+EW2QhctPBQ8gRjg6lrx4IHEl+2s+kt5izk/TkxVRgdWuFgaGkaEdIUfdaw==",
    "notices":{
        "LICENSE":(1080,"960f7fc16d8baa126802316a7df9078a383af4fb6bc60033adb28e85c08d5e5e"),
        "LICENSES/Apache-2.0.txt":(9165,"b534e465949558eec2597b04f5092b5e161236a68dfbfd04d547592ac3964308"),
        "THIRD_PARTY_LICENSES.md":(10232,"42c7dbe71c178fcca97ba945e9ac9ff360fb69bbfea4cb50556f6c65bfa59806"),
    },
}
PAKO = {
    "version":"1.0.11", "license":"(MIT AND Zlib)",
    "integrity":"sha512-4hLB8Py4zZce5s4yd9XzopqwVv/yGNhV1Bl8NTmCq1763HeK2+EwVTv+leGeL13Dnh2wfbqowVPXCIO0z4taYw==",
    "notices":{"LICENSE":(1104,"a04665b3b2de56c66730c1f720f528175739e4104f79073614aa611da1e85539")},
    "header":(960,"170d7d544d380b38d5f76ab5eda29475b44ef537f4564163d6d9bece85c51c13"),
    "sources":{
        "adler32.js":"99618eb68a96858148e2dd56f478aa7e4321c434f5f2ee6c57f59c0c568f0596",
        "constants.js":"e0c4148ed267a27f03aba9f9a34cba4bade2090c0f12905907539e38c842abbc",
        "crc32.js":"213f85e8b2e52e2cf6f7634897197400f7ddaed587274f160045f0b548ec21da",
        "deflate.js":"4b9b71ae7f42e506fe1fb134f1c21b944ef2b7ef79667ba1fe59eb963c353d22",
        "gzheader.js":"8fa0b4995cea477be96b8783a7d6c7cf5fec96765c2108c3bd52e77104bfdbd3",
        "inffast.js":"b1beb3b55270e8338f23fc397132d179942d5866153ca4e9be264200b00c0d44",
        "inflate.js":"d31799a23f2ae87f0c52d21241c92278b41d23bb5365b452f2706d41b00c4245",
        "inftrees.js":"75f75d8ae4a7bed86f90a4a38f70c5d95e807515e9326801f9a073a7f2bf8bc7",
        "messages.js":"eec5f5d6b8120ada9cd48a3ca0a253c64777906e835477b090e053434d38cf6c",
        "trees.js":"718adbbf68f4343bf17d61edffd9d0788a96a93e4e191d857459d95257e614cf",
        "zstream.js":"5fa10c7a59ca99113cf92d1260e56cbd6282e15afa85dc8a0eb8e8d6d2321298",
    },
}
PINS={"node_modules/opencc-js":OPENCC,"node_modules/pako":PAKO}
def sha(data): return hashlib.sha256(data).hexdigest()
def need(ok,message):
    if not ok: raise ValueError(message)

def collect_pinned(slot,locked,installed,read):
    """Return exact original bytes and source provenance after ALL pins pass."""
    pin=PINS[slot]
    name=slot.rsplit("/",1)[1]
    need(installed.get("name")==name and installed.get("version")==locked.get("version")==pin["version"]
         and installed.get("license")==locked.get("license")==pin["license"]
         and locked.get("integrity")==pin["integrity"],"Composite package identity mismatch: "+slot)
    rows=[]
    for path,(length,digest) in pin["notices"].items():
        rel=slot+"/"+path
        raw=read(rel)
        need(len(raw)==length and sha(raw)==digest,"Composite notice mismatch: "+rel)
        rows.append((rel,raw,{"kind":"original-package-document"}))
    if "sources" in pin:
        for path,digest in pin["sources"].items():
            rel=slot+"/lib/zlib/"+path
            raw=read(rel)
            need(sha(raw)==digest,"Zlib source mismatch: "+rel)
            # Preserve original byte range, including comment prefixes and line endings.
            lines=raw.splitlines(keepends=True)
            end=next((i for i,line in enumerate(lines) if b"This notice may not be removed" in line),None)
            need(end is not None,"Missing Zlib notice end: "+rel)
            start=next((i for i,line in enumerate(lines[:end]) if re.search(rb"\(C\)|copyright",line,re.I)),None)
            need(start is not None,"Missing Zlib notice start: "+rel)
            notice=b"".join(lines[start:end+1])
            length,digest=pin["header"]
            need(len(notice)==length and sha(notice)==digest,"Zlib header mismatch: "+rel)
            rows.append((rel,notice,{"kind":"original-source-notice-excerpt","sourceSha256":sha(raw),
                                     "startLine":start+1,"endLine":end+1}))
    return rows
