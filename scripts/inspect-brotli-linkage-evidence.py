#!/usr/bin/env python3
"""Read exact final WASM function names and correlate names with a pre-bindgen link map.
Symbol presence is evidence, not an exhaustive dependency or copyright determination.
"""
import hashlib
import json
from pathlib import Path
import re
import sys

EXPECTED = "b05d9cb2ad059042d3f371597732124a498a8523ffc18d26e8add249d0fe8c93"
PREFIXES = ("brotli_dec_wasm","brotli_decompressor","alloc_no_stdlib","alloc_stdlib",
            "wasm_bindgen","wasm_bindgen_shared","console_error_panic_hook","once_cell","unicode_ident",
            "cfg_if","core","alloc","std","compiler_builtins","dlmalloc","panic_abort","panic_unwind",
            "hashbrown","rustc_demangle","memchr","unwind","proc_macro2","quote","syn","rustversion","bumpalo",
            "wasm_bindgen_macro","wasm_bindgen_macro_support")

def require(condition, message):
    if not condition:
        raise ValueError(message)

def sha(data):
    return hashlib.sha256(data).hexdigest()

def uleb(data, p, end):
    n = 0
    for i in range(5):
        require(p < end, "truncated uleb")
        b = data[p]
        p += 1
        n |= (b & 127) << (7*i)
        if b < 128:
            require(n <= 0xffffffff, "u32 overflow")
            return n,p
    raise ValueError("invalid uleb")

def string(data, p, end):
    n,p = uleb(data,p,end)
    require(p+n <= end, "truncated string")
    return data[p:p+n].decode("utf-8"),p+n

def names(data):
    require(data[:8] == b"\x00asm\x01\x00\x00\x00","invalid WASM")
    pos=8
    found=[]
    while pos<len(data):
        kind=data[pos]
        length,start=uleb(data,pos+1,len(data))
        end=start+length
        require(end<=len(data),"truncated section")
        pos=end
        if kind!=0:
            continue
        section,p=string(data,start,end)
        if section!="name":
            continue
        while p<end:
            sub=data[p]
            length,start=uleb(data,p+1,end)
            limit=start+length
            require(limit<=end,"truncated name subsection")
            p=limit
            if sub!=1:
                continue
            count,q=uleb(data,start,limit)
            require(count<=100000,"excessive function name count")
            for _ in range(count):
                i,q=uleb(data,q,limit)
                name,q=string(data,q,limit)
                found.append({"index":i,"name":name})
            require(q==limit,"trailing function name bytes")
    require(found and len({f["index"] for f in found})==len(found),"missing or duplicate function names")
    return found

def report(wasm_path, raw_path, map_path, output):
    wasm=wasm_path.read_bytes()
    require(sha(wasm)==EXPECTED,"Final WASM fingerprint changed; cannot use this as exact-candidate evidence")
    raw=raw_path.read_bytes()
    linkmap=map_path.read_bytes()
    require(0<len(linkmap)<32*1024*1024,"invalid map size")
    lines=linkmap.decode("utf-8").splitlines()
    functions=names(wasm)
    groups=[]
    for prefix in PREFIXES:
        # Do not interpret a type path nested inside a symbol as proof of its owning crate.
        # Both legacy Rust mangling and human-readable names are observed, not decoded here.
        readable=re.compile(r"^(?:<)?" + re.escape(prefix) + r"::")
        legacy=re.compile(r"^_?ZN"+str(len(prefix))+re.escape(prefix))
        matches=[f for f in functions if readable.search(f["name"]) or legacy.search(f["name"])]
        groups.append({"namespace":prefix,"finalNamedFunctions":matches,
                       "interpretation":"namespace observation only; LTO, inlining and generated code prevent completeness claims"})
    doc={"schemaVersion":1,"status":"exact-final-wasm-symbol-and-pre-bindgen-map-review",
         "releaseReady":False,"distributionApproved":False,"finalWasmSha256":sha(wasm),
         "preBindgenWasmSha256":sha(raw),"preBindgenMapSha256":sha(linkmap),
         "preBindgenMapBytes":len(linkmap),"mapLineCount":len(lines),
         "functionNameCount":len(functions),"functionNames":functions,"namespaceObservations":groups,
         "limitations":["Linker map describes pre-bindgen output, not the post-bindgen binary.",
                        "Named functions do not prove all inlined or embedded components; absence is not exclusion.",
                        "Namespace attribution is not a legal ownership or complete SBOM determination."]}
    output.write_text(json.dumps(doc,indent=2,ensure_ascii=False)+"\n",encoding="utf-8")
    print(json.dumps({"status":doc["status"],"releaseReady":False,"finalWasmSha256":sha(wasm),
                      "mapLines":len(lines),"functionNames":len(functions),
                      "namespaces":{g["namespace"]:len(g["finalNamedFunctions"]) for g in groups if g["finalNamedFunctions"]}},indent=2))

if __name__=="__main__":
    report(*(Path(p) for p in sys.argv[1:]))
