#!/usr/bin/env python3
"""Verify exact application notices served by isolated Vite preview. No deployment."""
import hashlib
from html.parser import HTMLParser
import json
from pathlib import Path
from urllib.request import build_opener, HTTPRedirectHandler

ROOT=Path(__file__).resolve().parents[1]
BASE="http://127.0.0.1:4173"

class NoRedirect(HTTPRedirectHandler):
    def redirect_request(self,*args,**kwargs):
        return None

class Links(HTMLParser):
    def __init__(self):
        super().__init__()
        self.links=[]
    def handle_starttag(self,tag,attrs):
        if tag=="a":
            self.links.append(dict(attrs).get("href"))

def require(condition,message):
    if not condition:
        raise ValueError(message)

def sha(data):
    return hashlib.sha256(data).hexdigest()

def get(path,mime,limit):
    with build_opener(NoRedirect()).open(BASE+path,timeout=20) as response:
        require(response.status==200 and response.headers.get_content_type()==mime,
                "Unexpected HTTP response for "+path)
        data=response.read(limit+1)
        require(len(data)<=limit,"Oversized HTTP response")
        return data

def main():
    docs=[]
    for name in ("LICENSE","NOTICE"):
        original=(ROOT/name).read_bytes()
        require(original,"Missing original document")
        path="/legal/"+name+".txt"
        local=(ROOT/"dist"/path.lstrip("/")).read_bytes()
        require(local==original,"Built document differs: "+name)
        served=get(path,"text/plain",len(original))
        require(served==original,"Served document differs: "+name)
        docs.append({"name":name,"path":path,"bytes":len(original),"sha256":sha(original)})
    index=(ROOT/"dist/legal/index.html").read_bytes()
    require(get("/legal/index.html","text/html",len(index))==index,"Legal index response mismatch")
    parser=Links()
    parser.feed(index.decode("utf-8"))
    require(all(x in parser.links for x in ("./LICENSE.txt","./NOTICE.txt")),"Legal index links missing")
    require("Based on PSG Book Cover Studio, © 全景印務" in index.decode("utf-8"),"Attribution missing")
    require("Copyright © 2026 Panorama Scholarly Group Ltd." in index.decode("utf-8"),"Owner attribution missing")
    require("https://panorama-sg.com/" in parser.links,"Owner website link missing")
    print(json.dumps({"status":"application-root-legal-http-review-only","releaseReady":False,
        "distributionApproved":False,"documents":docs,"indexSha256":sha(index),
        "httpBytesVerified":True,"limitations":["Local Vite preview only; no Cloudflare deployment.",
          "Root notices only; no corresponding-source or complete third-party notice review.",
          "Legal index accessibility from application UI not tested."]},indent=2,ensure_ascii=False))

if __name__=="__main__":
    main()
