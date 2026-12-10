#!/usr/bin/env python3
"""Apply a reversible Chiron dependency migration to a dedicated clean CI checkout.
This is a review fixture, not a production migration or release authorization."""
import hashlib,json,os,re,subprocess,sys
from pathlib import Path
ROOT=Path(__file__).resolve().parents[1]
PINS={
 "chiron-hei-hk":("2.6.9","2.609","sha512-rMXhcePqPFM+oIjy9VOe54HZxwB7WAWIcbdv0BK6Xe9wwPSpC2RTOrakuvdcHuQ7D18AmWnwD4OeHuMcbZfpKQ==","bf243f645af9188fb07fb8d56ba233c79396d349f6f73a7422681ccf41d916be","fa096e89aaf4e235144b936efbe9832e6dff2e6e","Chiron Hei HK"),
 "chiron-sung-hk":("1.0.24","1.024","sha512-Og++dT+67yFW92grQdIf20IIhc8XrpdHNLyGvJkPH/A0+IyowkbzGAB1kEvCT9NUgMATW2fVIlVspbn1onRZiw==","5aa61c4381a9cef52a5099f7991ded8ecca4dc9d35f00f7dcdb5a6b358a66a11","fe6aff9a01cea150d8ad9ade51c15852f2e59eb8","Chiron Sung HK")}
def need(ok,msg):
    if not ok:raise ValueError(msg)
def sha(b):return hashlib.sha256(b).hexdigest()
def blob(b):return hashlib.sha1(b"blob "+str(len(b)).encode()+b"\0"+b).hexdigest()
def load(p):return json.loads(p.read_bytes())
def write(p,v):p.write_text(json.dumps(v,indent=2,ensure_ascii=False)+"\n")
def replace(path,old,new):
    p=ROOT/path;s=p.read_text()
    need(s.count(old)==1,"Patch anchor changed: "+path+" "+old[:100])
    p.write_text(s.replace(old,new))
def main():
    # Explicitly allow only the two dedicated isolated review branches.
    allowed_refs={"verify/psg-chiron-migration-v1","verify/psg-chiron-pdf-candidate-v1"}
    need(os.getenv("GITHUB_ACTIONS")=="true" and os.getenv("GITHUB_REF_TYPE")=="branch" and os.getenv("GITHUB_REF_NAME") in allowed_refs,"Dedicated isolated CI only")
    need(len(sys.argv)==3,"Usage: apply-chiron-migration-fixture.py REPORT OUT")
    need(not subprocess.check_output(["git","status","--porcelain"],cwd=ROOT).strip(),"Clean checkout required")
    report=load(Path(sys.argv[1]));out=Path(sys.argv[2]).resolve()
    need(not out.exists() and not out.is_relative_to(ROOT),"External output required")
    need(report["releaseReady"] is False and report["distributionApproved"] is False and len(report["packages"])==2,"Unexpected candidate evidence")
    oldlock=load(ROOT/"package-lock.json");pkg=load(ROOT/"package.json")
    for name,(version,fontversion,sri,archive_sha,noticeblob,family) in PINS.items():
        old="@fontsource-variable/"+name;new=name+"-webfont-truetype"
        need(old in pkg["dependencies"] and new not in pkg["dependencies"],"Unexpected dependency identity")
        del pkg["dependencies"][old];pkg["dependencies"][new]=version
    write(ROOT/"package.json",pkg)
    subprocess.run(["npm","install","--package-lock-only","--ignore-scripts","--no-audit","--no-fund"],cwd=ROOT,check=True)
    lock=load(ROOT/"package-lock.json")
    changed={k for k in set(oldlock["packages"])|set(lock["packages"]) if oldlock["packages"].get(k)!=lock["packages"].get(k)}
    allowed={""}|{"node_modules/"+n for name in PINS for n in ("@fontsource-variable/"+name,name+"-webfont-truetype")}
    need(changed==allowed,"Unexpected dependency resolution changes: "+str(sorted(changed-allowed)))
    for name,(v,fv,sri,arc,nb,fam) in PINS.items():
        r=lock["packages"]["node_modules/"+name+"-webfont-truetype"]
        need(r["version"]==v and r["integrity"]==sri and r["license"]=="OFL-1.1","Candidate lock mismatch")
    subprocess.run(["npm","ci","--ignore-scripts","--no-audit","--no-fund"],cwd=ROOT,check=True)
    catalog=[];css_reports=[]
    for name,(v,fv,sri,arc,nb,fam) in PINS.items():
        new=name+"-webfont-truetype";d=ROOT/"node_modules"/new
        p=next(p for p in report["packages"] if p["name"]==new)
        need(p["version"]==v and p["integrity"]==sri and p["archiveSha256"]==arc and p["officialLicenseGitBlob"]==nb and p["findings"]==[{"code":"original-license-not-exact-in-package"}],"Wrong source evidence")
        notice=(ROOT/"docs/third-party-notices"/(name+"-official-OFL-review.md")).read_bytes()
        need(blob(notice)==nb and sha(notice)==p["officialLicenseSha256"],"Notice mismatch")
        files=[]
        for r in p["rows"]:
            path=r["path"]
            need(re.fullmatch(r"(?:css/[a-zA-Z0-9_.-]+\.css|woff2/[a-zA-Z0-9_./-]+\.woff2)",path) and ".." not in path.split("/"),"Invalid source path")
            b=(d/path).read_bytes()
            need(r["exactOfficialTreeMatch"] and len(b)==r["bytes"] and sha(b)==r["sha256"] and blob(b)==r["gitBlob"],"Candidate member changed")
            if path.endswith(".woff2"):
                need(r["woff2TrueTypeHeaderValid"] and b[:4]==b"wOF2","Invalid WOFF2")
                files.append({"path":path,"bytes":len(b),"sha256":sha(b)})
        need(len(files)==288,"Incomplete official font inventory")
        catalog.append({"name":new,"version":v,"integrity":sri,"license":"OFL-1.1","noticeSha256":sha(notice),"noticeBytes":len(notice),"files":files})
        css=(d/"css/vf.css").read_text()
        need(f"font-family: '{fam} WS'" in css,"Missing upstream family")
        css=css.replace(f"font-family: '{fam} WS'",f"font-family: '{fam} Variable'")
        pattern=r"url\('\.\./(woff2/[a-zA-Z0-9_./-]+\.woff2)'\)"
        refs=set(re.findall(pattern,css))
        need(refs and refs.issubset({f["path"] for f in files}),"Unknown CSS reference")
        need(all((d/ref).stat().st_size<=1_000_000 for ref in refs),"Oversize CSS slice; no silent coverage drop")
        css=re.sub(pattern,lambda m:"url('"+new+"/"+m[1]+"')",css)
        (ROOT/"src/fonts/library"/(name+".css")).write_text(css)
        replace("src/core/fontLibrary.ts","pkg: '@fontsource-variable/"+name+"'","pkg: '"+new+"'")
        replace("src/core/fontLibrary.ts","url: 'https://github.com/chiron-fonts/"+name+"'","url: 'https://github.com/chiron-fonts/"+name+"', version: '"+fv+"'")
        css_reports.append({"id":name,"family":fam+" Variable","referencedFiles":len(refs),"generatedCssSha256":sha(css.encode())})
    # Reproducible generator changes, only in the isolated candidate.
    for name,(_,_,_,_,_,family) in PINS.items():
        replace("scripts/build-library-css.mjs",
            "pkg: '@fontsource-variable/"+name+"', css: ['wght.css'], cjk: true",
            "pkg: '"+name+"-webfont-truetype', css: ['css/vf.css'], cjk: true, officialFamily: '"+family+"'")
    replace("scripts/build-library-css.mjs","for (const f of FONTS) {",'''const selected=process.argv.slice(2);
if(selected.some(id=>!FONTS.some(f=>f.id===id)))throw Error('Unknown font ID');
for (const f of FONTS.filter(f=>!selected.length||selected.includes(f.id))) {''')
    replace("scripts/build-library-css.mjs","  const faces = [];",'''  if(f.officialFamily){
    let css=readFileSync(join(dir,f.css[0]),'utf8');
    const original="font-family: '"+f.officialFamily+" WS'";
    if(!css.includes(original))throw Error('Missing official font family');
    css=css.replaceAll(original,"font-family: '"+f.officialFamily+" Variable'");
    const pattern=/url\\('\\.\\.\\/(woff2\\/[a-zA-Z0-9_./-]+\\.woff2)'\\)/g;
    const refs=[...css.matchAll(pattern)].map(m=>m[1]);
    if(!refs.length)throw Error('Missing official font references');
    for(const ref of new Set(refs)){
      if(ref.split('/').includes('..'))throw Error('Invalid official font path');
      const b=readFileSync(join(dir,ref));
      if(b.length>MAX||b.subarray(0,4).toString()!=='wOF2')throw Error('Invalid official font slice: '+ref);
    }
    css=css.replace(pattern,(_,ref)=>"url('"+f.pkg+"/"+ref+"')");
    writeFileSync(join(OUT,f.id+'.css'),css);
    console.log(f.id,new Set(refs).size,'official WOFF2 resources');
    continue;
  }
  const faces = [];''')
    subprocess.run(["node","scripts/build-library-css.mjs",*PINS],cwd=ROOT,check=True)
    for r in css_reports:
        need(sha((ROOT/"src/fonts/library"/(r["id"]+".css")).read_bytes())==r["generatedCssSha256"],"Generator output mismatch")
    # Add exact upstream notices to the existing collector's evidence format.
    provenance_path=ROOT/"docs/third-party-notices/provenance.json"
    provenance=load(provenance_path)
    commits={"chiron-hei-hk":"106b59c99e6164b26a11d46214a98dd68386b31a","chiron-sung-hk":"afbff1d96113607c7dab761c445604b20838ec76"}
    for name,(v,fv,sri,arc,nb,fam) in PINS.items():
        package=name+"-webfont-truetype"
        need(not any(r["package"]==package for r in provenance["noticeEvidence"]),"Duplicate provenance")
        provenance["noticeEvidence"].append({"package":package,"version":v,"upstream":"chiron-fonts/"+name,"commit":commits[name],"upstreamPath":"LICENSE.md","gitBlob":nb,
          "localPath":"docs/third-party-notices/"+name+"-official-OFL-review.md","status":"upstream-notice-located; distribution-review-pending","lockIntegrity":sri,"declaredLicense":"OFL-1.1"})
    write(provenance_path,provenance)
    # Explicit new package-to-notice mapping. Do not counterfeit an npm LICENSE.
    replace("src/interior/epubFonts.ts","/** Known specialized roles",'''const officialChironNotices = import.meta.glob<string>([
  '/docs/third-party-notices/chiron-hei-hk-official-OFL-review.md',
  '/docs/third-party-notices/chiron-sung-hk-official-OFL-review.md',
], {query:'?raw',import:'default'});

/** Known specialized roles''')
    replace("src/interior/epubFonts.ts","    const key = '/node_modules/' + (pkg.startsWith('@') ? pkg : '@fontsource/' + pkg) + '/LICENSE';\n    const read = licenseFiles[key];","""    const official = /^chiron-(hei|sung)-hk-webfont-truetype$/.test(pkg);
    const key = official ? '/docs/third-party-notices/'+font.id+'-official-OFL-review.md' :
      '/node_modules/' + (pkg.startsWith('@') ? pkg : '@fontsource/' + pkg) + '/LICENSE';
    const read = official ? officialChironNotices[key] : licenseFiles[key];""")
    replace("src/interior/epubFonts.ts","packageName:pkg.startsWith('@')?pkg:'@fontsource/'+pkg","packageName:official||pkg.startsWith('@')?pkg:'@fontsource/'+pkg")
    replace("src/interior/epubFontProvenance.ts",r"need(/^@fontsource(?:-variable)?\/[a-z0-9-]+$/.test(s.packageName)",r"need(/^(?:@fontsource(?:-variable)?\/[a-z0-9-]+|chiron-(?:hei|sung)-hk-webfont-truetype)$/.test(s.packageName)")
    replace("src/interior/epubLocalFontBinding.ts",r"matches.every(f=>/^files\/[a-zA-Z0-9_.-]+\.woff2$/.test(f))",r"matches.every(f=>/^files\/[a-zA-Z0-9_.-]+\.woff2$/.test(f)||(/^chiron-(?:hei|sung)-hk-webfont-truetype$/.test(p.name)&&/^woff2\/(?:[a-zA-Z0-9_-]+\/)*[a-zA-Z0-9_.-]+\.woff2$/.test(f)))")
    # Candidate-only legal center: exact upstream notices, independently reachable.
    replace("scripts/root-legal-assets.ts","      const fileName = 'legal/index.html';",'''      for (const id of ['chiron-hei-hk', 'chiron-sung-hk']) {
        const fileName = 'legal/fonts/' + id + '-OFL.txt';
        if (Object.hasOwn(bundle, fileName)) throw new Error('Conflicting font notice: ' + fileName);
        const source = readFileSync(fileURLToPath(new URL('docs/third-party-notices/' + id + '-official-OFL-review.md', root)));
        if (!source.length) throw new Error('Missing original Chiron OFL notice');
        this.emitFile({ type: 'asset', fileName, source });
      }
      const fileName = 'legal/index.html';''')
    replace("scripts/root-legal-assets.ts",'''          '<li><a href="./NOTICE.txt">版權與附加條款 — NOTICE</a></li></ul>',''', '''          '<li><a href="./NOTICE.txt">版權與附加條款 — NOTICE</a></li></ul>',
          '<h2>昭源字體 / Chiron Fonts</h2>',
          '<ul><li><a href="./fonts/chiron-hei-hk-OFL.txt">昭源黑體 / Chiron Hei HK — OFL 1.1</a></li>',
          '<li><a href="./fonts/chiron-sung-hk-OFL.txt">昭源宋體 / Chiron Sung HK — OFL 1.1</a></li></ul>',''')
    # Fixture-only independent catalog: existing Fontsource collector plus verified official packages.
    allcat=json.loads(subprocess.check_output(["node","scripts/inventory-epub-local-fonts.mjs"],cwd=ROOT))
    need(not any("chiron" in r["packageName"] for r in allcat["rejectedFiles"]),"Legacy package still installed")
    allcat["packages"].extend(catalog)
    out.mkdir()
    write(out/"installed-fontsource-review.json",allcat)
    write(out/"migration-review.json",{"status":"chiron-isolated-migration-review-only","releaseReady":False,"distributionApproved":False,"changedLockSlots":sorted(changed),"lockSha256":sha((ROOT/"package-lock.json").read_bytes()),"css":css_reports,"verifiedOfficialAssets":sum(len(p["files"]) for p in catalog),"remainingRejectedFontsourceFiles":len(allcat["rejectedFiles"]),"limitations":["Fixture changes not committed; generator, collector provenance and legal center are candidate-only; saved-book revision policy and complete notice clearance remain open.","No final approval or deployment."]})
if __name__=="__main__":main()
